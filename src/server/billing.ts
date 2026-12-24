import crypto from 'node:crypto';
import type { Express, Response } from 'express';
import { firebaseDb } from './firebaseStore';
import { jpyToVnd } from './exchangeRate';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { createAnnouncement } from './announcements';
import { postSaleAnnouncement, onSaleReplaced } from './announcementAuto';
import { runPromoMail } from './promoMail';
import { validUnsubscribe } from './mailer';
import { sendTemplate, sendTemplateResult } from './mailTemplateStore';
import { notifyAdmin, userLines, MailBatch, notifyMailBatch, sendTelegram, formatAdminMessage } from './telegram';
import { topupButtons, ensureWebhook } from './topupTelegram';
import { webhookSecret, webhookUrl } from './supportChat';
import { recordActivity } from './activityFeed';
import { readCoupon, recordRedemption, describeCoupon, registerCoupons } from './coupons';
import { registerAffiliate, getAffiliateSettings, readReferrer, creditCommission, notifyCommission } from './affiliate';
import { refereeDiscount } from '../data/affiliate';
import { couponError, bestPlan, normalizeCode } from '../data/coupon';
import { VIP_PLANS, TOPUP_MIN_VND, TOPUP_MAX_VND, LIFETIME, isLifetimeVip, extendVip, yenFromVnd, chargeForPlan, activeSale, salePlan, saleUntilText, settleVipTopup, YEN_PACKS, findYenPack, yenPackPriceVnd, validVipAmount, type VipSale } from '../data/vip';

// Ví (nạp tiền bằng chuyển khoản VietQR, admin duyệt tay), mua gói VIP, admin cộng ngày VIP, mail khuyến mãi.
const users = () => firebaseDb().collection('app_users');
const topups = () => firebaseDb().collection('topup_requests');
const ledger = () => firebaseDb().collection('wallet_tx');
const nameOf = (u: any) => u?.name || String(u?.email || '').split('@')[0] || 'bạn';
export const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} ₫`;
/** Ngày hết hạn VIP để điền vào mail; trọn đời theo từng ngôn ngữ. */
export const untilText = (iso?: string | null) => !iso || iso === LIFETIME ? { vi: 'trọn đời', en: 'lifetime', ja: '無期限' } : new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const untilVi = (iso?: string | null) => { const v = untilText(iso); return typeof v === 'string' ? v : v.vi; };
export const balanceText = (yen: number, rate: number) => `${(Math.round((Number(yen) || 0) * rate / 100) * 100).toLocaleString('vi-VN')} ₫`;
const fail = (res: Response, status: number, error: string) => res.status(status).json({ success: false, error });
const newCode = () => 'NH' + crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6);

/** Thông tin ngân hàng nhận tiền (biến môi trường): BANK_ID (mã/BIN VietQR, vd "vcb" hoặc "970436"), BANK_ACCOUNT, BANK_ACCOUNT_NAME. */
export function bankConfig() {
  const id = process.env.BANK_ID, account = process.env.BANK_ACCOUNT;
  if (!id || !account) return null;
  return { bankId: id, account, accountName: process.env.BANK_ACCOUNT_NAME || '' };
}
export function qrUrl(amountVnd: number, code: string) {
  const b = bankConfig();
  if (!b) return null;
  return `https://img.vietqr.io/image/${encodeURIComponent(b.bankId)}-${encodeURIComponent(b.account)}-compact2.png?amount=${amountVnd}&addInfo=${encodeURIComponent(code)}&accountName=${encodeURIComponent(b.accountName)}`;
}

// ---- Giảm giá VIP (admin bật trong Gửi khuyến mãi) ----
const saleDoc = () => firebaseDb().collection('server_settings').doc('vip-sale');
let saleCache: { at: number; value: VipSale } | null = null;
/** Đợt giảm giá đang chạy, hoặc null. Cache 30 giây; hạn chót vẫn kiểm theo giờ thật. */
export async function getVipSale(): Promise<VipSale> {
  if (!saleCache || Date.now() - saleCache.at > 30_000) {
    try { saleCache = { at: Date.now(), value: ((await saleDoc().get()).data() as VipSale) || null }; }
    catch { return null; }
  }
  return activeSale(saleCache.value);
}
/** Bật / tắt đợt giảm giá từ máy chủ (lịch khuyến mãi định kỳ, đăng thông báo khuyến mãi, xoá bài của đợt). */
export async function setVipSale(sale: NonNullable<VipSale> & { by: string }) {
  await saleDoc().set(JSON.parse(JSON.stringify(sale)));
  saleCache = null;
}
/** Đợt giảm giá đang lưu (kể cả đã hết hạn), không qua cache. */
export async function rawVipSale(): Promise<VipSale> {
  return ((await saleDoc().get()).data() as VipSale) || null;
}
/** Biến cho mẫu mail "vip_sale": phần trăm, hạn, bảng giá sau giảm. */
export function saleMailVars(sale: VipSale): Record<string, string | Record<string, string>> {
  if (!sale) return {};
  const EN: Record<string, string> = { month: '1 month', half: '6 months', year: '1 year', lifetime: 'Lifetime' };
  const JA: Record<string, string> = { month: '1か月', half: '6か月', year: '1年', lifetime: '無期限' };
  const rows = (name: (p: typeof VIP_PLANS[number]) => string) => VIP_PLANS.map(p => `- VIP ${name(p)}: ${vnd(p.priceVnd)} → **${vnd(salePlan(p, sale).priceVnd)}**`).join('\n');
  return { percent: String(sale.percent), sale_until: saleUntilText(sale.until), prices: { vi: rows(p => p.label), en: rows(p => EN[p.id]), ja: rows(p => JA[p.id]) } };
}

/** Tìm yêu cầu chờ duyệt khớp một khoản chuyển vào (nội dung chứa mã NHxxxxxx, số tiền ≥ số yêu cầu). Dành cho webhook ngân hàng sau này. */
export async function matchTransfer(content: string, amountVnd: number) {
  const code = String(content || '').toUpperCase().match(/NH[0-9A-F]{6}/)?.[0];
  if (!code) return null;
  const snap = await topups().where('code', '==', code).where('status', '==', 'pending').limit(1).get();
  const t = snap.docs[0]?.data();
  return t && amountVnd >= t.amountVnd ? t : null;
}

/**
 * Duyệt / từ chối một yêu cầu nạp: cộng ví, gói VIP tự kích hoạt, ghi sổ, gửi mail, báo Telegram.
 * Admin gọi qua Quản trị → Nạp tiền. Khi gắn SePay/Casso: webhook kiểm chữ ký → matchTransfer(nội dung, số tiền) → decideTopup(id, true, 'SePay').
 */
/** Trạng thái hiện tại của một yêu cầu nạp (cho tin Telegram khi đã xử lý ở nơi khác). */
export async function topupStatus(id: string) {
  const t = (await topups().doc(id).get()).data();
  return t ? { status: String(t.status), decidedBy: t.decidedBy, decidedAt: t.decidedAt } : null;
}

export async function decideTopup(id: string, approve: boolean, by: string): Promise<{ error: string } | { mailed: boolean; vipActivated: boolean }> {
  const [{ rate }, aff] = await Promise.all([jpyToVnd(), getAffiliateSettings()]);
  const ref = topups().doc(id);
  const result = await firebaseDb().runTransaction(async tx => {
    const t = (await tx.get(ref)).data();
    if (!t) return { error: 'Không tìm thấy yêu cầu.' };
    if (t.status !== 'pending') return { error: 'Yêu cầu này đã được xử lý.' };
    const decided = { status: approve ? 'approved' : 'rejected', decidedAt: new Date().toISOString(), decidedBy: by };
    if (!approve) { tx.update(ref, decided); return { t, user: null, vipPlan: null }; }
    const uref = users().doc(t.uid);
    const u = (await tx.get(uref)).data();
    if (!u) return { error: 'Tài khoản này đã bị xoá nên không cộng tiền được. Hãy từ chối yêu cầu, và hoàn tiền nếu đã nhận chuyển khoản.' };
    // Mã giảm giá: tính lượt lúc duyệt (huỷ / từ chối thì không mất lượt). Tiền đã chuyển theo giá có mã nên vẫn giữ giá đó.
    const cp = t.couponCode ? await readCoupon(t.couponCode, t.uid, tx) : null;
    // Người giới thiệu (nếu có): đọc trước mọi lệnh ghi của transaction.
    const referrer = await readReferrer(tx, u);
    // Gói Yên: cộng đúng số Yên + quà đã chốt lúc tạo mã. Còn lại: quy ₫ ra Yên theo tỉ giá hôm nay.
    const credit = t.purpose === 'yen' && Number(t.yen) > 0 ? Number(t.yen) + (Number(t.bonusYen) || 0) : yenFromVnd(t.amountVnd, rate);
    tx.set(ledger().doc(), { uid: t.uid, type: 'topup', topupId: t.id, amountYen: credit, amountVnd: t.amountVnd, rate, at: decided.decidedAt });
    // Nạp để nâng VIP: cộng ví rồi mua luôn gói đã chọn với giá chốt lúc tạo mã; phần dư ở lại ví.
    const base = t.purpose === 'vip' ? VIP_PLANS.find(p => p.id === t.plan) : undefined;
    const plan = base && { ...base, priceVnd: Number(t.planPriceVnd) || base.priceVnd };
    const settled = plan ? settleVipTopup(u, credit, plan, rate) : { coins: (Number(u.coins) || 0) + credit, charge: null };
    const patch: Record<string, unknown> = { coins: settled.coins };
    if (plan && settled.charge !== null) {
      Object.assign(patch, { isVip: true, vipUntil: settled.vipUntil, vipNotified: null });
      tx.set(ledger().doc(), { uid: t.uid, type: 'vip', plan: plan.id, amountYen: -settled.charge, amountVnd: plan.priceVnd, ...(plan.priceVnd !== base!.priceVnd && { listVnd: base!.priceVnd }), ...(t.couponCode && { couponCode: t.couponCode }), rate, topupId: t.id, at: decided.decidedAt });
    }
    if (cp?.coupon && !cp.redeemed) recordRedemption(tx, t.couponCode, { ...u, uid: t.uid }, { kind: 'discount', topupId: t.id, plan: t.plan || null, priceVnd: Number(t.planPriceVnd) || 0, listVnd: Number(t.listVnd || base?.priceVnd) || 0 });
    tx.update(uref, patch);
    // Hoa hồng giới thiệu: % số tiền chuyển khoản thật, trong thời hạn kể từ lúc người được mời gắn link.
    const commission = creditCommission(tx, referrer, { ...u, uid: t.uid }, t as any, aff, decided.decidedAt);
    tx.update(ref, { ...decided, creditedYen: credit, rate, ...(plan && { vipActivated: settled.charge !== null }), ...(commission && { commissionVnd: commission, referrerUid: u.referredBy }) });
    return { t, user: { ...u, ...patch }, vipPlan: plan && settled.charge !== null ? plan : null, commission, referrer: commission ? referrer!.data() : null };
  });
  if ('error' in result) return { error: result.error! };
  const { t, user, vipPlan, commission, referrer } = result as { t: any; user: any; vipPlan: { label: string } | null; commission?: number; referrer?: any };
  if (commission && referrer) await notifyCommission(referrer, user, commission, t.amountVnd);
  if (user && vipPlan) await recordActivity({ ...user, uid: t.uid }, { kind: 'vip', plan: vipPlan.label });
  const mailed = !user
    ? await sendTemplate('topup_rejected', { uid: t.uid, email: t.email, name: t.name }, { amount: vnd(t.amountVnd), code: t.code })
    : vipPlan
      ? await sendTemplate('vip_activated', user, { plan: vipPlan.label, until: untilText(user.vipUntil), balance: balanceText(user.coins, rate) })
      : await sendTemplate('topup', user, { amount: vnd(t.amountVnd), code: t.code, balance: balanceText(user.coins, rate) });
  const purpose = t.purpose === 'vip' ? `Nâng VIP ${t.planLabel || t.plan}${t.couponCode ? ` (mã ${t.couponCode})` : ''}` : t.yen ? `Gói ¥${t.yen}${t.bonusYen ? ` + tặng ¥${t.bonusYen}` : ''}` : 'Nạp Yên vào ví';
  await notifyAdmin(user ? '✅ Đã duyệt nạp tiền' : '❌ Đã từ chối nạp tiền', { 'Số tiền': vnd(t.amountVnd), 'Mục đích': purpose, 'Mã chuyển khoản': t.code, 'Người duyệt': by,
    ...(user && t.purpose === 'vip' && { 'Kích hoạt VIP': vipPlan ? `đã kích hoạt, hạn ${untilVi(user.vipUntil)}` : 'chưa (ví không đủ hoặc đã có VIP trọn đời), tiền đã vào ví' }),
    ...(user && { 'Số dư mới': balanceText(user.coins, rate) }), 'Mail cho học viên': mailed ? 'đã gửi' : 'không gửi được' }, user ? userLines(user) : { 'Học viên': t.name, Email: t.email });
  return { mailed, vipActivated: !!vipPlan };
}

export function registerBilling(app: Express) {
  registerCoupons(app);
  registerAffiliate(app);
  // ---- User ----
  app.get('/api/billing/config', async (_req, res) => {
    const b = bankConfig();
    const { rate } = await jpyToVnd();
    res.json({ plans: VIP_PLANS, sale: await getVipSale(), rate, yenPacks: YEN_PACKS.map(p => ({ ...p, priceVnd: yenPackPriceVnd(p.yen, rate) })), bank: b && { bankId: b.bankId, account: b.account, accountName: b.accountName } });
  });

  // Lịch sử nạp + số dư/VIP mới nhất (trang thanh toán gọi lại vài giây một lần khi có mã chờ duyệt để tự cập nhật).
  app.get('/api/billing/topups', requireAuth, async (req: any, res) => {
    try {
      const [snap, me] = await Promise.all([topups().where('uid', '==', req.dbUser.uid).limit(50).get(), users().doc(req.dbUser.uid).get()]);
      const list = snap.docs.map(d => d.data()).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 10);
      const u = me.data();
      res.json({ success: true, topups: list.map(t => ({ ...t, qr: t.status === 'pending' ? qrUrl(t.amountVnd, t.code) : null })), ...(u && { user: { coins: u.coins, isVip: u.isVip, vipUntil: u.vipUntil } }) });
    } catch { fail(res, 503, 'Không tải được lịch sử nạp tiền.'); }
  });

  // Ảnh QR để học viên lưu về máy (tải qua server vì trình duyệt không cho tải thẳng ảnh khác tên miền).
  app.get('/api/billing/qr', async (req, res) => {
    const amount = Math.round(Number(req.query.amount)), code = String(req.query.code || '');
    const url = /^NH[0-9A-F]{6}$/.test(code) && amount >= TOPUP_MIN_VND && amount <= TOPUP_MAX_VND ? qrUrl(amount, code) : null;
    if (!url) return res.status(400).send('Mã không hợp lệ.');
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(String(r.status));
      res.set({ 'Content-Type': 'image/png', 'Content-Disposition': `attachment; filename="QR-${code}.png"`, 'Cache-Control': 'private, max-age=3600' });
      res.send(Buffer.from(await r.arrayBuffer()));
    } catch { res.status(502).send('Không tải được ảnh QR.'); }
  });

  // Tạo mã chuyển khoản. Hai loại:
  // - purpose "vip" + plan + amountVnd: số tiền ≥ giá gói (giá chốt lúc tạo mã). Duyệt xong tự kích hoạt gói, phần dư vào ví Yên.
  // - purpose "yen" + yen (một trong YEN_PACKS): giá ₫ theo tỉ giá lúc tạo mã; duyệt xong cộng đúng yen + bonus.
  // Đã có yêu cầu chờ duyệt giống hệt thì trả lại yêu cầu đó, không tạo mã mới.
  app.post('/api/billing/topup', requireAuth, async (req: any, res) => {
    const purpose = req.body?.purpose === 'vip' ? 'vip' : 'yen';
    const base = purpose === 'vip' ? VIP_PLANS.find(p => p.id === req.body?.plan) : undefined;
    const pack = purpose === 'yen' ? findYenPack(req.body?.yen) : undefined;
    if (purpose === 'vip' && !base) return fail(res, 400, 'Gói VIP không hợp lệ.');
    if (purpose === 'yen' && !pack) return fail(res, 400, 'Gói Yên không hợp lệ.');
    if (base && isLifetimeVip(req.dbUser)) return fail(res, 400, 'Bạn đã có VIP trọn đời.');
    if (!bankConfig()) return fail(res, 503, 'Chưa cấu hình tài khoản nhận tiền. Hãy báo admin.');
    try {
      // Mã giảm giá (không bắt buộc): không cộng dồn với đợt sale, lấy giá rẻ hơn.
      const couponCode = base ? normalizeCode(req.body?.coupon) : '';
      let cp: Awaited<ReturnType<typeof readCoupon>> | null = null;
      if (couponCode) {
        cp = await readCoupon(couponCode, req.dbUser.uid);
        const err = couponError(cp.coupon, { user: req.dbUser, redeemed: cp.redeemed, planId: base!.id }) || (cp.coupon!.kind !== 'discount' ? 'Đây là mã quà tặng: bấm Áp dụng ở ô nhập mã để nhận quà.' : null);
        if (err) return fail(res, 400, err);
      }
      // Người được giới thiệu: giảm % lần mua VIP đầu (không cộng dồn, lấy giá rẻ nhất).
      const refPct = base ? refereeDiscount(req.dbUser, await getAffiliateSettings()) : 0;
      const best = base && bestPlan(base, await getVipSale(), cp?.coupon, new Date(), refPct);
      const plan = best?.plan;
      const usedCoupon = best?.source === 'coupon' ? couponCode : '';
      const referralPct = best?.source === 'referral' ? refPct : 0;
      let amountVnd: number;
      if (plan) {
        amountVnd = Math.round(Number(req.body?.amountVnd)) || plan.priceVnd;
        if (!validVipAmount(amountVnd, plan.priceVnd)) return fail(res, 400, `Số tiền từ ${vnd(plan.priceVnd)} (giá gói) đến ${vnd(TOPUP_MAX_VND)}, chẵn nghìn.`);
      } else amountVnd = yenPackPriceVnd(pack!.yen, (await jpyToVnd()).rate);
      const ref = topups().doc();
      // Đếm yêu cầu đang chờ và tạo mã trong cùng một transaction: bấm hai lần liền nhau vẫn chỉ ra một mã.
      const made = await firebaseDb().runTransaction(async tx => {
        const pending = await tx.get(topups().where('uid', '==', req.dbUser.uid).where('status', '==', 'pending').limit(5));
        const same = pending.docs.map(d => d.data()).find(t => (t.purpose || 'yen') === purpose && (plan ? t.plan === plan.id && t.amountVnd === amountVnd && (t.couponCode || '') === usedCoupon : t.yen === pack!.yen));
        if (same) return { same };
        if (usedCoupon && pending.docs.some(d => d.data().couponCode === usedCoupon)) return { status: 400, error: 'Bạn đang có một mã chuyển khoản khác dùng mã giảm giá này. Huỷ mã đó trước nhé.' };
        if (pending.size >= 3) return { status: 429, error: 'Bạn đang có 3 yêu cầu chờ duyệt. Huỷ bớt hoặc đợi admin duyệt rồi nạp tiếp nhé.' };
        const row = { id: ref.id, uid: req.dbUser.uid, email: req.dbUser.email || '', name: nameOf(req.dbUser), amountVnd, code: newCode(), status: 'pending', purpose,
          ...(plan && { plan: plan.id, planLabel: plan.label, planPriceVnd: plan.priceVnd, listVnd: base!.priceVnd }),
          ...(usedCoupon && { couponCode: usedCoupon }),
          ...(referralPct && { referralPercent: referralPct }),
          ...(pack && { yen: pack.yen, bonusYen: pack.bonus }), createdAt: new Date().toISOString() };
        tx.set(ref, row);
        return { row, waiting: pending.size + 1 };
      });
      if ('error' in made) return fail(res, made.status!, made.error!);
      if (made.same) return res.json({ success: true, topup: { ...made.same, qr: qrUrl(made.same.amountVnd, made.same.code) } });
      const { row, waiting } = made;
      const what = plan
        ? `Nâng VIP ${plan.label} (giá ${vnd(plan.priceVnd)}${usedCoupon ? `, mã ${usedCoupon}: ${describeCoupon(cp!.coupon!)}` : ''}${referralPct ? `, giảm ${referralPct}% người được giới thiệu` : ''}${amountVnd > plan.priceVnd ? `, dư ${vnd(amountVnd - plan.priceVnd)} vào ví` : ''}, duyệt xong tự kích hoạt)`
        : `Gói ¥${pack!.yen}${pack!.bonus ? ` + tặng ¥${pack!.bonus}` : ''}`;
      await ensureWebhook(webhookUrl(req), webhookSecret());
      await sendTelegram(formatAdminMessage('💸 Yêu cầu nạp tiền mới (chờ duyệt)', { 'Số tiền': vnd(amountVnd), 'Mục đích': what, 'Mã chuyển khoản': row.code, 'Mã yêu cầu': row.id, 'Yêu cầu đang chờ của học viên': waiting }, userLines(req.dbUser), { 'Việc cần làm': 'Kiểm tra tài khoản ngân hàng có khoản đúng số tiền và nội dung, rồi bấm Duyệt ngay dưới tin này (hoặc Quản trị → Nạp tiền)' }), { reply_markup: topupButtons(row.id) });
      res.json({ success: true, topup: { ...row, qr: qrUrl(amountVnd, row.code) } });
    } catch { fail(res, 503, 'Không tạo được yêu cầu nạp tiền.'); }
  });

  // Học viên huỷ yêu cầu đang chờ (vd đổi số tiền rồi tạo mã mới).
  app.post('/api/billing/topups/:id/cancel', requireAuth, async (req: any, res) => {
    try {
      const ref = topups().doc(String(req.params.id));
      const result = await firebaseDb().runTransaction(async tx => {
        const t = (await tx.get(ref)).data();
        if (!t || t.uid !== req.dbUser.uid) return { error: 'Không tìm thấy yêu cầu.' };
        if (t.status !== 'pending') return { error: 'Yêu cầu này đã được xử lý.' };
        tx.update(ref, { status: 'cancelled', decidedAt: new Date().toISOString(), decidedBy: 'học viên' });
        return { t };
      });
      if ('error' in result) return fail(res, 400, result.error!);
      res.json({ success: true });
    } catch { fail(res, 503, 'Không huỷ được yêu cầu.'); }
  });

  app.post('/api/billing/buy-vip', requireAuth, async (req: any, res) => {
    const base = VIP_PLANS.find(p => p.id === req.body?.plan);
    if (!base) return fail(res, 400, 'Gói không hợp lệ.');
    const couponCode = normalizeCode(req.body?.coupon);
    try {
      const [sale, { rate }, aff] = await Promise.all([getVipSale(), jpyToVnd(), getAffiliateSettings()]);
      const ref = users().doc(req.dbUser.uid);
      let plan = salePlan(base, sale), usedCoupon = '', couponDesc = '', referralPct = 0;
      const result = await firebaseDb().runTransaction(async tx => {
        const [u, cp] = await Promise.all([tx.get(ref).then(d => d.data()), couponCode ? readCoupon(couponCode, req.dbUser.uid, tx) : null]);
        if (!u) return { error: 'Không tìm thấy tài khoản.' };
        if (cp) {
          const err = couponError(cp.coupon, { user: u, redeemed: cp.redeemed, planId: base.id }) || (cp.coupon!.kind !== 'discount' ? 'Đây là mã quà tặng: bấm Áp dụng ở ô nhập mã để nhận quà.' : null);
          if (err) return { error: err };
        }
        const refPct = refereeDiscount(u, aff);
        const best = bestPlan(base, sale, cp?.coupon, new Date(), refPct);
        plan = best.plan; usedCoupon = best.source === 'coupon' ? couponCode : ''; couponDesc = usedCoupon ? describeCoupon(cp!.coupon!) : '';
        referralPct = best.source === 'referral' ? refPct : 0;
        if (isLifetimeVip(u)) return { error: 'Bạn đã có VIP trọn đời.' };
        const balance = Number(u.coins) || 0;
        const charge = chargeForPlan(balance, plan, rate);
        if (charge === null) return { error: `Cần ${vnd(plan.priceVnd)}, ví đang có ${balanceText(balance, rate)}. Hãy nạp thêm.` };
        const vipUntil = extendVip(u, plan.days);
        const patch = { coins: balance - charge, isVip: true, vipUntil, vipNotified: null };
        tx.update(ref, patch);
        tx.set(ledger().doc(), { uid: u.uid, type: 'vip', plan: plan.id, amountYen: -charge, amountVnd: plan.priceVnd, ...(plan.priceVnd !== base.priceVnd && { listVnd: base.priceVnd }), ...(usedCoupon && { couponCode: usedCoupon }), ...(referralPct && { referralPercent: referralPct }), rate, at: new Date().toISOString() });
        if (usedCoupon) recordRedemption(tx, usedCoupon, u, { kind: 'discount', plan: plan.id, priceVnd: plan.priceVnd, listVnd: base.priceVnd, wallet: true });
        return { user: { ...u, ...patch } };
      });
      if ('error' in result) return fail(res, 400, result.error!);
      await recordActivity({ ...result.user, uid: req.dbUser.uid }, { kind: 'vip', plan: plan.label });
      const mailed = await sendTemplate('vip_activated', result.user, { plan: plan.label, until: untilText(result.user.vipUntil), balance: balanceText(result.user.coins, rate) });
      await notifyAdmin('👑 Học viên mua VIP', { 'Gói': plan.label, 'Giá': vnd(plan.priceVnd), ...(plan.priceVnd !== base.priceVnd && { 'Giá gốc': vnd(base.priceVnd) }), ...(usedCoupon && { 'Mã giảm giá': `${usedCoupon} (${couponDesc})` }), ...(referralPct && { 'Ưu đãi': `giảm ${referralPct}% người được giới thiệu` }), 'Số dư còn': balanceText(result.user.coins, rate), 'Mail kích hoạt': mailed ? 'đã gửi' : 'không gửi được' }, userLines(result.user));
      res.json({ success: true, user: result.user, priceVnd: plan.priceVnd, coupon: usedCoupon || null });
    } catch { fail(res, 503, 'Không mua được gói, thử lại sau.'); }
  });

  // Link huỷ nhận mail nhắc học / khuyến mãi (mail tài khoản như nạp tiền, đăng nhập vẫn gửi).
  // GET chỉ hiện nút: bộ quét link của hộp thư tự mở link trong mail, không được để nó huỷ thay học viên.
  // POST là nút đó, và nút "Huỷ đăng ký" của Gmail / Yahoo (RFC 8058, header List-Unsubscribe-Post).
  const unsubPage = (inner: string) => `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PokoNihongo</title><div style="font-family:Arial,sans-serif;max-width:420px;margin:0 auto;padding:24px;line-height:1.6">${inner}</div></html>`;
  app.get('/api/email/unsubscribe', (req, res) => {
    if (!req.query.u || !validUnsubscribe(String(req.query.u), String(req.query.t || ''))) return res.status(400).send('Link không hợp lệ.');
    res.set('Cache-Control', 'no-store').type('html').send(unsubPage('<p>Bạn muốn ngừng nhận mail nhắc học và khuyến mãi của PokoNihongo?</p><form method="post"><button style="font-size:16px;padding:12px 20px;border:0;border-radius:10px;background:#0f766e;color:#fff;cursor:pointer">Huỷ nhận mail</button></form>'));
  });
  app.post('/api/email/unsubscribe', async (req, res) => {
    const uid = String(req.query.u || ''), token = String(req.query.t || '');
    if (!uid || !validUnsubscribe(uid, token)) return res.status(400).send('Link không hợp lệ.');
    try {
      await users().doc(uid).update({ emailOptOut: true });
      await notifyAdmin('📭 Học viên huỷ nhận mail (qua link trong mail)', {}, userLines((await users().doc(uid).get()).data()));
      res.type('html').send(unsubPage('<p>Đã huỷ nhận mail nhắc học và khuyến mãi. Bạn có thể bật lại trong Cài đặt của app.</p>'));
    } catch { res.status(503).send('Không cập nhật được, thử lại sau.'); }
  });
  app.post('/api/user/email-prefs', requireAuth, async (req: any, res) => {
    try {
      const optOut = req.body?.optOut === true;
      await users().doc(req.dbUser.uid).update({ emailOptOut: optOut });
      if (optOut !== !!req.dbUser.emailOptOut) await notifyAdmin(optOut ? '📭 Học viên tắt mail nhắc học' : '📬 Học viên bật lại mail nhắc học', userLines(req.dbUser));
      res.json({ success: true });
    }
    catch { fail(res, 503, 'Không lưu được cài đặt mail.'); }
  });

  // ---- Admin ----
  app.get('/api/admin/topups', requireAuth, requireAdmin, async (req, res) => {
    try {
      const status = ['pending', 'approved', 'rejected', 'cancelled'].includes(String(req.query.status)) ? String(req.query.status) : 'pending';
      const snap = await topups().where('status', '==', status).limit(200).get();
      res.json({ success: true, topups: snap.docs.map(d => d.data()).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))) });
    } catch { fail(res, 503, 'Không tải được yêu cầu nạp tiền.'); }
  });

  app.post('/api/admin/topups/:id/decide', requireAuth, requireAdmin, async (req: any, res) => {
    try {
      const r = await decideTopup(String(req.params.id), req.body?.approve === true, req.dbUser.email || req.dbUser.uid);
      if ('error' in r) return fail(res, 400, r.error);
      res.json({ success: true, ...r });
    } catch { fail(res, 503, 'Không xử lý được yêu cầu.'); }
  });

  // Cộng (hoặc trừ, số âm) ngày VIP; "lifetime": true = trọn đời; off: true = tắt VIP.
  app.post('/api/admin/users/vip', requireAuth, requireAdmin, async (req: any, res) => {
    const uid = String(req.body?.uid || ''), days = Math.round(Number(req.body?.days) || 0);
    const lifetime = req.body?.lifetime === true, off = req.body?.off === true;
    const fromToday = req.body?.fromToday === true;
    if (fromToday && days <= 0) return fail(res, 400, 'Số ngày phải lớn hơn 0.');
    if (!uid || (!off && !lifetime && (!days || Math.abs(days) > 36500))) return fail(res, 400, 'Số ngày không hợp lệ.');
    try {
      const ref = users().doc(uid);
      const user = await firebaseDb().runTransaction(async tx => {
        const u = (await tx.get(ref)).data();
        if (!u) return null;
        let patch: any;
        if (off) patch = { isVip: false, vipUntil: null };
        else {
          const vipUntil = fromToday ? new Date(Date.now() + days * 86_400_000).toISOString() : extendVip(u, lifetime ? 'lifetime' : days);
          patch = { vipUntil, isVip: new Date(vipUntil).getTime() > Date.now(), vipNotified: null };
        }
        tx.update(ref, patch);
        return { ...u, ...patch };
      });
      if (!user) return fail(res, 404, 'Không tìm thấy học viên.');
      await notifyAdmin('🎛️ Admin chỉnh VIP học viên', { Admin: req.dbUser.email || req.dbUser.uid, 'Thao tác': off ? 'hủy VIP' : fromToday ? `đổi sang ${days} ngày từ hôm nay` : lifetime ? 'VIP trọn đời' : `${days > 0 ? '+' : ''}${days} ngày` }, userLines(user));
      if (!off && user.isVip && (lifetime || days > 0)) {
        const { rate } = await jpyToVnd();
        await sendTemplate('vip_activated', user, { plan: lifetime ? { vi: 'trọn đời', en: 'Lifetime', ja: '無期限' } : { vi: `+${days} ngày`, en: `+${days} days`, ja: `+${days}日` }, until: untilText(user.vipUntil), balance: balanceText(user.coins, rate) });
      }
      res.json({ success: true, user: { uid: user.uid, isVip: user.isVip, vipUntil: user.vipUntil } });
    } catch { fail(res, 503, 'Không cập nhật được VIP.'); }
  });

  // Admin cộng (số dương) hoặc trừ (số âm) Yên vào ví; số dư không xuống dưới 0.
  app.post('/api/admin/users/coins', requireAuth, requireAdmin, async (req: any, res) => {
    const uid = String(req.body?.uid || ''), amount = Math.round(Number(req.body?.amount) || 0);
    if (!uid || !amount || Math.abs(amount) > 1_000_000) return fail(res, 400, 'Số Yên không hợp lệ.');
    try {
      const ref = users().doc(uid);
      const result = await firebaseDb().runTransaction(async tx => {
        const u = (await tx.get(ref)).data();
        if (!u) return null;
        const coins = (Number(u.coins) || 0) + amount;
        if (coins < 0) return { error: 'Số dư không đủ để trừ.' };
        tx.update(ref, { coins });
        tx.set(ledger().doc(), { uid, type: 'admin', amountYen: amount, by: req.dbUser.email || req.dbUser.uid, at: new Date().toISOString() });
        return { user: { ...u, coins } };
      });
      if (!result) return fail(res, 404, 'Không tìm thấy học viên.');
      if ('error' in result) return fail(res, 400, result.error!);
      await notifyAdmin('💴 Admin chỉnh ví Yên học viên', { Admin: req.dbUser.email || req.dbUser.uid, 'Thao tác': `${amount > 0 ? '+' : '-'}¥${Math.abs(amount)}`, 'Số dư mới': `¥${result.user.coins}` }, userLines(result.user));
      res.json({ success: true, coins: result.user.coins });
    } catch { fail(res, 503, 'Không cập nhật được ví.'); }
  });

  // Giảm giá VIP: percent 1–90 đến until (ISO); percent 0 = tắt.
  app.get('/api/admin/vip-sale', requireAuth, requireAdmin, async (_req, res) => {
    try { res.json({ success: true, sale: ((await saleDoc().get()).data() as VipSale) || null }); }
    catch { fail(res, 503, 'Không tải được giảm giá.'); }
  });
  app.post('/api/admin/vip-sale', requireAuth, requireAdmin, async (req: any, res) => {
    const percent = Math.round(Number(req.body?.percent) || 0), until = new Date(String(req.body?.until || ''));
    if (percent && (percent < 1 || percent > 90 || !Number.isFinite(until.getTime()) || until.getTime() <= Date.now())) return fail(res, 400, 'Cần % từ 1 đến 90 và giờ kết thúc ở tương lai.');
    try {
      const by = req.dbUser.email || req.dbUser.uid;
      const prev = activeSale(await rawVipSale());
      // Liên kết với thông báo: bật đợt → tự đăng bài mẫu Khuyến mãi VIP (bỏ chọn thì thôi); đợt cũ có bài thì bài đó tự kết thúc.
      let announcementId: string | undefined, announced = false;
      if (percent && req.body?.announce !== false) {
        try { announcementId = await postSaleAnnouncement({ percent, until: until.toISOString() }, by); announced = true; }
        catch (e: any) { console.error('[vip-sale announce]', String(e?.message || e).slice(0, 120)); }
      }
      const sale = percent ? { percent, until: until.toISOString(), by, ...(announcementId && { announcementId }) } : { percent: 0, until: new Date(0).toISOString() };
      await saleDoc().set(sale);
      saleCache = null;
      await onSaleReplaced(prev, percent ? sale : null);
      await notifyAdmin(percent ? '🏷️ Bật giảm giá VIP' : '🏷️ Tắt giảm giá VIP', { Admin: req.dbUser.email, ...(percent && { 'Giảm': `${percent}%`, 'Đến': until.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }), 'Thông báo': announced ? 'đã đăng (tự bỏ ghim khi hết đợt)' : 'không đăng' }) });
      // Mail mở bán gửi luôn (không đợi cron), phần còn lại cron gửi tiếp.
      if (percent) await runPromoMail(Date.now() + 40_000).catch(e => console.error('[vip-sale promo mail]', e?.message || e));
      res.json({ success: true, sale, announced });
    } catch { fail(res, 503, 'Không lưu được giảm giá.'); }
  });

  // Mail khuyến mãi theo mẫu "promo": {subject} {content} admin nhập khi gửi. test: true = chỉ gửi cho admin đang bấm.
  app.post('/api/admin/email/promo', requireAuth, requireAdmin, async (req: any, res) => {
    const subject = String(req.body?.subject || '').trim().slice(0, 150), content = String(req.body?.content || '').trim().slice(0, 5000);
    if (!subject || !content) return fail(res, 400, 'Cần tiêu đề và nội dung.');
    try {
      const { rate } = await jpyToVnd();
      // {user}, {balance} trong tiêu đề / nội dung admin nhập được điền theo từng học viên.
      const vars = (u: any) => {
        const own: Record<string, string> = { user: u.name || String(u.email || '').split('@')[0], balance: balanceText(u.coins, rate) };
        const put = (t: string) => t.replace(/\{(user|balance)\}/g, (_m, k) => own[k]);
        return { subject: put(subject), content: put(content), balance: own.balance };
      };
      if (req.body?.test === true) {
        const ok = await sendTemplate('promo', { ...req.dbUser, emailOptOut: false }, vars(req.dbUser));
        return res.json({ success: ok, sent: ok ? 1 : 0, total: 1, ...(!ok && { error: 'Gửi thử không được: kiểm tra SMTP hoặc mẫu "Khuyến mãi" đang tắt.' }) });
      }
      const snap = await users().select('uid', 'email', 'name', 'emailOptOut', 'coins').get();
      const targets = snap.docs.map(d => d.data()).filter(u => u.email && !u.emailOptOut).sort((a, b) => String(a.uid).localeCompare(String(b.uid)));
      // shortcut: mỗi lần bấm gửi 300 mail từ vị trí offset (giới hạn 60 giây của Vercel và hạn mức SMTP); admin bấm "Gửi tiếp" cho phần sau. Cần hàng đợi khi có hàng nghìn user.
      const offset = Math.max(0, Math.floor(Number(req.body?.offset) || 0));
      const batch = targets.slice(offset, offset + 300);
      const report = new MailBatch();
      for (let i = 0; i < batch.length; i += 5) {
        await Promise.all(batch.slice(i, i + 5).map(async u => report.add(u, 'Khuyến mãi', await sendTemplateResult('promo', u, vars(u)))));
      }
      const sent = report.sent, next = offset + batch.length;
      // Đợt gửi đầu tiên: tự đăng nội dung lên thông báo (cửa sổ khi mở web + bảng tin trang chủ). Bỏ chọn ở trang admin thì không đăng.
      let announced = false;
      if (offset === 0 && req.body?.announce !== false) {
        const general = (t: string) => t.replace(/\{user\}/g, 'bạn').replace(/\{balance\}/g, 'trong ví').replace(/[ \t]{2,}/g, ' ');
        const r = await createAnnouncement({ title: general(subject), body: general(content), pose: 'fish', kicker: 'ƯU ĐÃI', tone: 'red', linkUrl: '/nang-cap', linkLabel: 'Xem ưu đãi', popup: true }, req.dbUser.email || req.dbUser.uid).catch(() => ({ error: 'lỗi' }));
        announced = 'id' in r;
      }
      await notifyMailBatch('📣 Admin gửi mail khuyến mãi', { Admin: req.dbUser.email, 'Tiêu đề': subject, 'Phạm vi': `từ vị trí ${offset}, ${batch.length}/${targets.length} học viên` }, report);
      res.json({ success: true, sent, total: targets.length, nextOffset: next < targets.length ? next : null, announced });
    } catch { fail(res, 503, 'Không gửi được mail khuyến mãi.'); }
  });
}

