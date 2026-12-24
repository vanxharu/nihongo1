import crypto from 'node:crypto';
import type { Express, Response } from 'express';
import { FieldValue, type Transaction, type DocumentSnapshot } from 'firebase-admin/firestore';
import { firebaseDb } from './firebaseStore';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { notifyAdmin, userLines } from './telegram';
import { affiliateSettings, parseAffiliateSettings, attachError, normalizeRef, parseWithdraw, commissionFor, refereeDiscount, REF_CODE_RE, REF_ALPHABET, type AffiliateSettings } from '../data/affiliate';

// Chương trình giới thiệu. Dữ liệu:
// - app_users/{uid}: refCode (mã của mình), referredBy/referredAt/referredCode (ai mời mình),
//   affBalanceVnd (hoa hồng chưa rút), affEarnedVnd (tổng đã nhận), affPaidVnd (tổng đã rút), affBank (tài khoản nhận lần trước).
// - ref_codes/{CODE} → { uid }: tra mã trên link ra người giới thiệu.
// - affiliate_tx: sổ hoa hồng (type 'commission' cộng, 'payout' trừ khi gửi yêu cầu rút, 'refund' hoàn khi admin từ chối / học viên huỷ).
// - affiliate_payouts: yêu cầu rút về ngân hàng (pending → paid | rejected | cancelled).
const users = () => firebaseDb().collection('app_users');
const refCodes = () => firebaseDb().collection('ref_codes');
const affTx = () => firebaseDb().collection('affiliate_tx');
const payouts = () => firebaseDb().collection('affiliate_payouts');
const topups = () => firebaseDb().collection('topup_requests');
const settingsDoc = () => firebaseDb().collection('server_settings').doc('affiliate');
const fail = (res: Response, status: number, error: string) => res.status(status).json({ success: false, error });
const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} ₫`;
const nameOf = (u: any) => u?.name || String(u?.email || '').split('@')[0] || 'học viên';
/** Tên rút gọn cho người giới thiệu xem danh sách bạn đã mời (không lộ email). */
const maskName = (u: any) => { const n = String(nameOf(u)); return n.length <= 2 ? n[0] + '*' : n.slice(0, 2) + '*'.repeat(Math.min(4, n.length - 2)); };

let cache: { at: number; value: AffiliateSettings } | null = null;
/** Cấu hình affiliate (admin chỉnh trong Quản trị → Affiliate). Cache 30 giây. */
export async function getAffiliateSettings(): Promise<AffiliateSettings> {
  if (!cache || Date.now() - cache.at > 30_000) {
    try { cache = { at: Date.now(), value: affiliateSettings((await settingsDoc().get()).data() as any) }; }
    catch { return affiliateSettings(null); }
  }
  return cache.value;
}

/** % giảm lần mua VIP đầu của học viên này (0 nếu không được mời hoặc đã từng có VIP). */
export const refereePercentFor = async (u: any) => refereeDiscount(u, await getAffiliateSettings());

/** Đọc người giới thiệu trong transaction (gọi trước mọi lệnh ghi). */
export async function readReferrer(tx: Transaction, u: any): Promise<DocumentSnapshot | null> {
  return u?.referredBy ? tx.get(users().doc(String(u.referredBy))) : null;
}

/**
 * Cộng hoa hồng cho người giới thiệu khi admin duyệt một khoản chuyển khoản (gọi trong transaction duyệt nạp, sau khi đã đọc hết).
 * Trả số hoa hồng đã cộng (0 nếu không đủ điều kiện).
 */
export function creditCommission(tx: Transaction, referrer: DocumentSnapshot | null, referee: any, topup: { id: string; amountVnd: number; purpose?: string }, s: AffiliateSettings, at: string): number {
  const r = referrer?.data();
  if (!r) return 0;
  const amount = commissionFor(referee, topup.amountVnd, s, new Date(at));
  if (!amount) return 0;
  tx.update(referrer!.ref, { affBalanceVnd: FieldValue.increment(amount), affEarnedVnd: FieldValue.increment(amount) });
  tx.set(affTx().doc(), { uid: r.uid, type: 'commission', amountVnd: amount, baseVnd: topup.amountVnd, percent: s.percent, fromUid: referee.uid, fromName: maskName(referee), topupId: topup.id, purpose: topup.purpose || 'yen', at });
  return amount;
}

/** Báo Telegram sau khi cộng hoa hồng. */
export async function notifyCommission(referrer: any, referee: any, amount: number, baseVnd: number) {
  await notifyAdmin('🤝 Cộng hoa hồng giới thiệu', { 'Hoa hồng': vnd(amount), 'Trên khoản': vnd(baseVnd), 'Người được mời': `${nameOf(referee)} (${referee.email || referee.uid})`, 'Số dư hoa hồng mới': vnd((Number(referrer.affBalanceVnd) || 0) + amount) }, userLines(referrer));
}

/** Mã giới thiệu của học viên; tạo mới nếu chưa có. */
async function ensureRefCode(uid: string): Promise<string> {
  const uref = users().doc(uid);
  return firebaseDb().runTransaction(async tx => {
    const u = (await tx.get(uref)).data();
    if (u?.refCode) return String(u.refCode);
    for (let i = 0; i < 6; i++) {
      const code = Array.from(crypto.randomBytes(6), b => REF_ALPHABET[b % REF_ALPHABET.length]).join('');
      const cref = refCodes().doc(code);
      if ((await tx.get(cref)).exists) continue;
      tx.set(cref, { uid, at: new Date().toISOString() });
      tx.update(uref, { refCode: code });
      return code;
    }
    throw new Error('NO_CODE');
  });
}

const publicPayout = (p: any) => ({ id: p.id, amountVnd: p.amountVnd, status: p.status, bankName: p.bankName, bankBin: p.bankBin || null, bankAccount: p.bankAccount, accountName: p.accountName, createdAt: p.createdAt, decidedAt: p.decidedAt || null, note: p.note || '' });

export function registerAffiliate(app: Express) {
  // Trang Giới thiệu bạn bè: mã, cấu hình, số dư, bạn đã mời, lịch sử hoa hồng và yêu cầu rút.
  app.get('/api/affiliate/me', requireAuth, async (req: any, res) => {
    try {
      const uid = req.dbUser.uid;
      const [s, code] = await Promise.all([getAffiliateSettings(), ensureRefCode(uid)]);
      const [me, invited, txs, outs] = await Promise.all([
        users().doc(uid).get(),
        users().where('referredBy', '==', uid).select('name', 'email', 'referredAt', 'isVip', 'vipUntil').limit(500).get(),
        affTx().where('uid', '==', uid).limit(300).get(),
        payouts().where('uid', '==', uid).limit(50).get(),
      ]);
      const u = me.data() || {};
      const tx = txs.docs.map(d => d.data()).sort((a, b) => String(b.at).localeCompare(String(a.at)));
      const earnedFrom = new Map<string, number>();
      for (const t of tx) if (t.type === 'commission') earnedFrom.set(t.fromUid, (earnedFrom.get(t.fromUid) || 0) + t.amountVnd);
      const friends = invited.docs.map(d => ({ uid: d.id, ...d.data() })).sort((a: any, b: any) => String(b.referredAt).localeCompare(String(a.referredAt)))
        .map((f: any) => ({ name: maskName(f), at: f.referredAt, earnedVnd: earnedFrom.get(f.uid) || 0 }));
      res.set('Cache-Control', 'no-store').json({
        success: true, code, settings: s,
        balanceVnd: Number(u.affBalanceVnd) || 0, earnedVnd: Number(u.affEarnedVnd) || 0, paidVnd: Number(u.affPaidVnd) || 0,
        bank: u.affBank || null, referredBy: !!u.referredBy, refereePercent: refereeDiscount(u, s),
        friends: friends.slice(0, 100), friendCount: friends.length, payingCount: friends.filter(f => f.earnedVnd > 0).length,
        history: tx.filter(t => t.type === 'commission').slice(0, 30).map(t => ({ amountVnd: t.amountVnd, baseVnd: t.baseVnd, fromName: t.fromName, at: t.at })),
        payouts: outs.docs.map(d => publicPayout(d.data())).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 10),
      });
    } catch { fail(res, 503, 'Không tải được thông tin giới thiệu.'); }
  });

  // % giảm VIP lần đầu của người được mời (trang Nâng cấp VIP dùng để hiện giá).
  app.get('/api/affiliate/discount', requireAuth, async (req: any, res) => {
    try { res.set('Cache-Control', 'no-store').json({ success: true, percent: await refereePercentFor(req.dbUser) }); }
    catch { res.json({ success: true, percent: 0 }); }
  });

  // Gắn người giới thiệu (client gọi sau khi đăng nhập nếu đã mở link ?ref=MÃ).
  app.post('/api/affiliate/attach', requireAuth, async (req: any, res) => {
    const code = normalizeRef(req.body?.code);
    if (!REF_CODE_RE.test(code)) return fail(res, 400, 'Mã giới thiệu không hợp lệ.');
    try {
      const s = await getAffiliateSettings();
      if (!s.enabled) return fail(res, 400, 'Chương trình giới thiệu đang tạm dừng.');
      const owner = (await refCodes().doc(code).get()).data();
      const approved = await topups().where('uid', '==', req.dbUser.uid).where('status', '==', 'approved').limit(1).get();
      if (!approved.empty) return fail(res, 400, 'Link giới thiệu chỉ áp dụng cho tài khoản chưa từng thanh toán.');
      const uref = users().doc(req.dbUser.uid);
      const result = await firebaseDb().runTransaction(async tx => {
        const [me, referrer] = await Promise.all([tx.get(uref).then(d => d.data()), owner ? tx.get(users().doc(String(owner.uid))).then(d => d.data()) : null]);
        if (!me) return { error: 'Không tìm thấy tài khoản.' };
        const error = attachError({ ...me, uid: req.dbUser.uid } as any, referrer ? { uid: referrer.uid, referredBy: referrer.referredBy } : null);
        if (error) return { error };
        const at = new Date().toISOString();
        tx.update(uref, { referredBy: referrer!.uid, referredAt: at, referredCode: code });
        return { me: { ...me, referredBy: referrer!.uid, referredAt: at }, referrer: referrer! };
      });
      if ('error' in result) return fail(res, 400, result.error!);
      const { me, referrer } = result as { me: any; referrer: any };
      await notifyAdmin('🤝 Học viên mới qua link giới thiệu', { 'Mã giới thiệu': code, 'Người giới thiệu': `${nameOf(referrer)} (${referrer.email || referrer.uid})` }, userLines(me));
      res.json({ success: true, refereePercent: refereeDiscount(me, s) });
    } catch { fail(res, 503, 'Không gắn được mã giới thiệu.'); }
  });

  // Gửi yêu cầu rút hoa hồng: trừ số dư ngay, admin chuyển khoản tay rồi bấm Đã trả (từ chối thì hoàn lại).
  app.post('/api/affiliate/withdraw', requireAuth, async (req: any, res) => {
    try {
      const s = await getAffiliateSettings();
      const uref = users().doc(req.dbUser.uid);
      const ref = payouts().doc();
      const result = await firebaseDb().runTransaction(async tx => {
        // Kiểm trong transaction: bấm hai lần liền nhau không tạo hai yêu cầu.
        const [u, pending] = await Promise.all([tx.get(uref).then(d => d.data()), tx.get(payouts().where('uid', '==', req.dbUser.uid).where('status', '==', 'pending').limit(1))]);
        if (!u) return { error: 'Không tìm thấy tài khoản.' };
        if (!pending.empty) return { error: 'Bạn đang có một yêu cầu rút chờ xử lý.' };
        const balance = Number(u.affBalanceVnd) || 0;
        const parsed = parseWithdraw(req.body, balance, s);
        if ('error' in parsed) return { error: parsed.error };
        const at = new Date().toISOString();
        const row = { id: ref.id, uid: u.uid, email: u.email || '', name: nameOf(u), amountVnd: parsed.amountVnd, ...parsed.bank, status: 'pending', createdAt: at };
        tx.set(ref, row);
        tx.update(uref, { affBalanceVnd: balance - parsed.amountVnd, affBank: parsed.bank });
        tx.set(affTx().doc(), { uid: u.uid, type: 'payout', amountVnd: -parsed.amountVnd, payoutId: ref.id, at });
        return { row, user: { ...u, affBalanceVnd: balance - parsed.amountVnd } };
      });
      if ('error' in result) return fail(res, 400, result.error!);
      const { row, user } = result as { row: any; user: any };
      await notifyAdmin('💵 Yêu cầu rút hoa hồng (chờ chuyển khoản)', { 'Số tiền': vnd(row.amountVnd), 'Ngân hàng': row.bankName, 'Số tài khoản': row.bankAccount, 'Chủ tài khoản': row.accountName, 'Số dư còn lại': vnd(user.affBalanceVnd) }, userLines(user), { 'Việc cần làm': 'Chuyển khoản rồi bấm Đã trả trong Quản trị → Affiliate' });
      res.json({ success: true, payout: publicPayout(row), balanceVnd: user.affBalanceVnd });
    } catch { fail(res, 503, 'Không gửi được yêu cầu rút.'); }
  });

  // Học viên huỷ yêu cầu rút đang chờ: hoàn số dư.
  app.post('/api/affiliate/payouts/:id/cancel', requireAuth, async (req: any, res) => {
    try {
      const r = await decidePayout(String(req.params.id), 'cancelled', 'học viên', '', req.dbUser.uid);
      if ('error' in r) return fail(res, 400, r.error);
      res.json({ success: true });
    } catch { fail(res, 503, 'Không huỷ được yêu cầu.'); }
  });

  // ---- Admin ----
  app.get('/api/admin/affiliate', requireAuth, requireAdmin, async (req, res) => {
    try {
      const status = ['pending', 'paid', 'rejected', 'cancelled'].includes(String(req.query.status)) ? String(req.query.status) : 'pending';
      const [s, outs, top] = await Promise.all([
        getAffiliateSettings(),
        payouts().where('status', '==', status).limit(200).get(),
        users().where('affEarnedVnd', '>', 0).select('uid', 'name', 'email', 'refCode', 'affBalanceVnd', 'affEarnedVnd', 'affPaidVnd').limit(300).get(),
      ]);
      res.set('Cache-Control', 'no-store').json({
        success: true, settings: s,
        payouts: outs.docs.map(d => d.data()).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))),
        affiliates: top.docs.map(d => d.data()).sort((a: any, b: any) => (b.affEarnedVnd || 0) - (a.affEarnedVnd || 0)).slice(0, 100),
      });
    } catch { fail(res, 503, 'Không tải được dữ liệu affiliate.'); }
  });

  app.post('/api/admin/affiliate/settings', requireAuth, requireAdmin, async (req: any, res) => {
    const parsed = parseAffiliateSettings(req.body);
    if ('error' in parsed) return fail(res, 400, parsed.error);
    try {
      const s = parsed.settings;
      await settingsDoc().set({ ...s, updatedAt: new Date().toISOString(), updatedBy: req.dbUser.email || req.dbUser.uid });
      cache = null;
      await notifyAdmin('🤝 Admin đổi cấu hình affiliate', { Admin: req.dbUser.email || req.dbUser.uid, 'Trạng thái': s.enabled ? 'đang chạy' : 'tạm dừng', 'Hoa hồng': `${s.percent}% trong ${s.months} tháng`, 'Rút tối thiểu': vnd(s.minWithdrawVnd), 'Giảm VIP lần đầu cho người được mời': `${s.refereePercent}%` });
      res.json({ success: true, settings: s });
    } catch { fail(res, 503, 'Không lưu được cấu hình.'); }
  });

  // approve: true = đã chuyển khoản xong (paid); false = từ chối, hoàn số dư. note: ghi chú cho học viên.
  app.post('/api/admin/affiliate/payouts/:id/decide', requireAuth, requireAdmin, async (req: any, res) => {
    try {
      const r = await decidePayout(String(req.params.id), req.body?.approve === true ? 'paid' : 'rejected', req.dbUser.email || req.dbUser.uid, String(req.body?.note || '').trim().slice(0, 200));
      if ('error' in r) return fail(res, 400, r.error);
      res.json({ success: true });
    } catch { fail(res, 503, 'Không xử lý được yêu cầu.'); }
  });
}

/** Xử lý yêu cầu rút: paid (ghi tổng đã rút) hoặc rejected/cancelled (hoàn số dư). ownerUid: chỉ chủ yêu cầu mới huỷ được. */
async function decidePayout(id: string, status: 'paid' | 'rejected' | 'cancelled', by: string, note: string, ownerUid?: string): Promise<{ error: string } | { ok: true }> {
  const ref = payouts().doc(id);
  const result = await firebaseDb().runTransaction(async tx => {
    const p = (await tx.get(ref)).data();
    if (!p || (ownerUid && p.uid !== ownerUid)) return { error: 'Không tìm thấy yêu cầu.' };
    if (p.status !== 'pending') return { error: 'Yêu cầu này đã được xử lý.' };
    const uref = users().doc(p.uid);
    const u = (await tx.get(uref)).data();
    const at = new Date().toISOString();
    tx.update(ref, { status, decidedAt: at, decidedBy: by, ...(note && { note }) });
    if (u) {
      if (status === 'paid') tx.update(uref, { affPaidVnd: FieldValue.increment(p.amountVnd) });
      else {
        tx.update(uref, { affBalanceVnd: FieldValue.increment(p.amountVnd) });
        tx.set(affTx().doc(), { uid: p.uid, type: 'refund', amountVnd: p.amountVnd, payoutId: id, at });
      }
    }
    return { p, u };
  });
  if ('error' in result) return { error: result.error! };
  const { p, u } = result as { p: any; u: any };
  const title = status === 'paid' ? '✅ Đã trả hoa hồng' : status === 'rejected' ? '❌ Từ chối rút hoa hồng (đã hoàn số dư)' : '↩️ Học viên huỷ yêu cầu rút hoa hồng';
  await notifyAdmin(title, { 'Số tiền': vnd(p.amountVnd), 'Tài khoản nhận': `${p.bankName} ${p.bankAccount} (${p.accountName})`, 'Người xử lý': by, ...(note && { 'Ghi chú': note }) }, u ? userLines(u) : { 'Học viên': p.name, Email: p.email });
  return { ok: true };
}
