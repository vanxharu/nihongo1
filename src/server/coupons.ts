import type { Express, Response } from 'express';
import { FieldValue, type Transaction } from 'firebase-admin/firestore';
import { firebaseDb } from './firebaseStore';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { notifyAdmin, userLines } from './telegram';
import { getVipSale } from './billing';
import { refereePercentFor } from './affiliate';
import { VIP_PLANS, LIFETIME, isLifetimeVip, extendVip, type VipPlanId } from '../data/vip';
import { couponError, couponText, bestPlan, normalizeCode, parseCouponInput, type Coupon } from '../data/coupon';

// Coupon: admin tạo trong Quản trị → Coupon. Mã giảm giá áp khi mua VIP (QR: tính lượt lúc admin duyệt; ví: tính ngay),
// mã quà tặng nhập ở tab VIP là nhận ngay. Mỗi tài khoản dùng mỗi mã 1 lần (coupon_redemptions/{CODE}__{uid}).
export const coupons = () => firebaseDb().collection('coupons');
export const redemptions = () => firebaseDb().collection('coupon_redemptions');
export const redemptionRef = (code: string, uid: string) => redemptions().doc(`${code}__${uid}`);
const users = () => firebaseDb().collection('app_users');
const ledger = () => firebaseDb().collection('wallet_tx');
const fail = (res: Response, status: number, error: string) => res.status(status).json({ success: false, error });
const planLabel = (id: VipPlanId) => VIP_PLANS.find(p => p.id === id)?.label || id;
export const describeCoupon = (c: Coupon) => couponText(c, planLabel);
/** Phần thông tin mã cho học viên xem (không lộ số lượt, người tạo, ghi chú). */
const publicCoupon = (c: Coupon) => ({ code: c.code, kind: c.kind, percent: c.percent, amountVnd: c.amountVnd, plans: c.plans, giftYen: c.giftYen, giftVipDays: c.giftVipDays, expiresAt: c.expiresAt, text: describeCoupon(c) });

/** Đọc mã + đã dùng chưa (trong transaction nếu có). */
export async function readCoupon(code: string, uid: string, tx?: Transaction): Promise<{ coupon: Coupon | null; redeemed: boolean }> {
  if (!code) return { coupon: null, redeemed: false };
  const cref = coupons().doc(code), rref = redemptionRef(code, uid);
  const [c, r] = tx ? await Promise.all([tx.get(cref), tx.get(rref)]) : await Promise.all([cref.get(), rref.get()]);
  return { coupon: (c.data() as Coupon) || null, redeemed: r.exists };
}

/** Ghi một lượt dùng (gọi trong transaction, sau khi đã đọc hết). */
export function recordRedemption(tx: Transaction, code: string, u: any, extra: Record<string, unknown>) {
  tx.set(redemptionRef(code, u.uid), { code, uid: u.uid, email: u.email || '', name: u.name || '', at: new Date().toISOString(), ...extra });
  tx.update(coupons().doc(code), { used: FieldValue.increment(1) });
}

export function registerCoupons(app: Express) {
  // Học viên kiểm tra mã: trả mô tả và giá từng gói sau mã (đã so với đợt giảm giá, lấy mức rẻ hơn).
  app.get('/api/billing/coupon', requireAuth, async (req: any, res) => {
    const code = normalizeCode(req.query.code);
    if (!code) return fail(res, 400, 'Hãy nhập mã.');
    try {
      const { coupon, redeemed } = await readCoupon(code, req.dbUser.uid);
      const error = couponError(coupon, { user: req.dbUser, redeemed });
      if (error) return fail(res, 400, error);
      const [sale, refPct] = await Promise.all([getVipSale(), refereePercentFor(req.dbUser)]);
      const prices = Object.fromEntries(VIP_PLANS.map(p => { const b = bestPlan(p, sale, coupon, new Date(), refPct); return [p.id, { priceVnd: b.plan.priceVnd, source: b.source }]; }));
      res.json({ success: true, coupon: publicCoupon(coupon!), ...(coupon!.kind === 'discount' && { prices }) });
    } catch { fail(res, 503, 'Không kiểm tra được mã, thử lại sau.'); }
  });

  // Nhập mã quà tặng: cộng Yên và/hoặc ngày VIP ngay.
  app.post('/api/billing/coupon/redeem', requireAuth, async (req: any, res) => {
    const code = normalizeCode(req.body?.code);
    if (!code) return fail(res, 400, 'Hãy nhập mã.');
    try {
      const uref = users().doc(req.dbUser.uid);
      const result = await firebaseDb().runTransaction(async tx => {
        const [{ coupon, redeemed }, us] = await Promise.all([readCoupon(code, req.dbUser.uid, tx), tx.get(uref)]);
        const u = us.data();
        if (!u) return { error: 'Không tìm thấy tài khoản.' };
        const error = couponError(coupon, { user: u, redeemed });
        if (error) return { error };
        if (coupon!.kind !== 'gift') return { error: 'Đây là mã giảm giá: chọn gói VIP rồi nhập mã khi thanh toán.' };
        const at = new Date().toISOString();
        const patch: Record<string, unknown> = {};
        if (coupon!.giftYen) {
          patch.coins = (Number(u.coins) || 0) + coupon!.giftYen;
          tx.set(ledger().doc(), { uid: u.uid, type: 'coupon', couponCode: code, amountYen: coupon!.giftYen, at });
        }
        if (coupon!.giftVipDays && !isLifetimeVip(u)) Object.assign(patch, { isVip: true, vipUntil: extendVip(u, coupon!.giftVipDays), vipNotified: null });
        if (Object.keys(patch).length) tx.update(uref, patch);
        recordRedemption(tx, code, u, { kind: 'gift', giftYen: coupon!.giftYen || 0, giftVipDays: coupon!.giftVipDays || 0 });
        return { coupon: coupon!, user: { ...u, ...patch } };
      });
      if ('error' in result) return fail(res, 400, result.error!);
      const { coupon, user } = result as { coupon: Coupon; user: any };
      await notifyAdmin('🎟️ Học viên dùng mã quà tặng', { 'Mã': code, 'Quà': describeCoupon(coupon), 'Lượt đã dùng': `${(coupon.used || 0) + 1}${coupon.maxUses != null ? `/${coupon.maxUses}` : ''}`,
        ...(coupon.giftVipDays && { 'Hạn VIP mới': user.vipUntil === LIFETIME ? 'trọn đời' : !user.vipUntil ? 'trọn đời' : new Date(user.vipUntil).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) }) }, userLines(user));
      res.json({ success: true, text: describeCoupon(coupon), user: { coins: user.coins, isVip: user.isVip, vipUntil: user.vipUntil } });
    } catch { fail(res, 503, 'Không dùng được mã, thử lại sau.'); }
  });

  // ---- Admin ----
  app.get('/api/admin/coupons', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const snap = await coupons().limit(500).get();
      res.json({ success: true, coupons: snap.docs.map(d => ({ ...d.data(), text: describeCoupon(d.data() as Coupon) })).sort((a: any, b: any) => String(b.createdAt).localeCompare(String(a.createdAt))) });
    } catch { fail(res, 503, 'Không tải được danh sách mã.'); }
  });

  app.post('/api/admin/coupons', requireAuth, requireAdmin, async (req: any, res) => {
    const parsed = parseCouponInput(req.body);
    if ('error' in parsed) return fail(res, 400, parsed.error);
    const c: Coupon = { ...parsed.coupon, createdAt: new Date().toISOString(), createdBy: req.dbUser.email || req.dbUser.uid };
    try {
      const ref = coupons().doc(c.code);
      const created = await firebaseDb().runTransaction(async tx => {
        if ((await tx.get(ref)).exists) return false;
        tx.set(ref, JSON.parse(JSON.stringify(c)));
        return true;
      });
      if (!created) return fail(res, 409, 'Mã này đã có, hãy đặt tên khác.');
      await notifyAdmin('🎟️ Admin tạo mã coupon', { Admin: c.createdBy, 'Mã': c.code, 'Nội dung': describeCoupon(c), 'Tổng lượt': c.maxUses ?? 'không giới hạn',
        'Hạn': c.expiresAt ? new Date(c.expiresAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : 'không hạn', ...(c.newUsersOnly && { 'Đối tượng': 'chỉ tài khoản chưa từng có VIP' }) });
      res.json({ success: true, coupon: { ...c, text: describeCoupon(c) } });
    } catch { fail(res, 503, 'Không tạo được mã.'); }
  });

  // Bật/tắt mã, đổi tổng lượt hoặc hạn.
  app.post('/api/admin/coupons/:code', requireAuth, requireAdmin, async (req: any, res) => {
    const ref = coupons().doc(normalizeCode(req.params.code));
    const patch: Record<string, unknown> = {};
    if (typeof req.body?.active === 'boolean') patch.active = req.body.active;
    if (typeof req.body?.announce === 'boolean') patch.announce = req.body.announce;
    if ('maxUses' in (req.body || {})) {
      const m = req.body.maxUses === null || req.body.maxUses === '' ? null : Math.round(Number(req.body.maxUses));
      if (m !== null && !(m >= 1)) return fail(res, 400, 'Tổng lượt từ 1 trở lên.');
      patch.maxUses = m;
    }
    if ('expiresAt' in (req.body || {})) {
      const d = req.body.expiresAt ? new Date(String(req.body.expiresAt)) : null;
      if (d && !Number.isFinite(d.getTime())) return fail(res, 400, 'Hạn không hợp lệ.');
      patch.expiresAt = d ? d.toISOString() : null;
    }
    if (!Object.keys(patch).length) return fail(res, 400, 'Không có gì để đổi.');
    try {
      if (!(await ref.get()).exists) return fail(res, 404, 'Không tìm thấy mã.');
      await ref.update(patch);
      res.json({ success: true });
    } catch { fail(res, 503, 'Không cập nhật được mã.'); }
  });

  app.get('/api/admin/coupons/:code/redemptions', requireAuth, requireAdmin, async (req, res) => {
    try {
      const snap = await redemptions().where('code', '==', normalizeCode(req.params.code)).limit(500).get();
      res.json({ success: true, redemptions: snap.docs.map(d => d.data()).sort((a, b) => String(b.at).localeCompare(String(a.at))) });
    } catch { fail(res, 503, 'Không tải được lượt dùng.'); }
  });
}
