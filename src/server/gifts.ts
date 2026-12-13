import type { Express, Response } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { firebaseDb } from './firebaseStore';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { sendTemplateResult } from './mailTemplateStore';
import { jpyToVnd } from './exchangeRate';
import { balanceText } from './billing';
import { postAnnouncement } from './announcements';
import { notifyAdmin, MailBatch, notifyMailBatch } from './telegram';
import { runPool } from './mailEvents';
import { cleanText } from '../data/announcements';
import {
  type Gift, type GiftTarget, type GiftInboxEntry, MAX_GIFT_MESSAGE, MAX_INBOX,
  applyGift, cleanGift, giftAnnouncement, giftLines, giftText,
} from '../data/gifts';

// Admin tặng quà: một học viên (mail riêng + cửa sổ quà khi mở app) hoặc mọi học viên (mail cho tất cả + bài bảng tin).
// Firestore: gifts/{id} = đợt tặng (trạng thái, số đếm, lease), gifts/{id}/recipients/{uid} = sổ người đã nhận.
// Sổ người nhận được tạo trong cùng transaction cộng quà, nên chạy lại (hết giờ, cron, admin bấm tiếp) không bao giờ cộng hai lần.
const users = () => firebaseDb().collection('app_users');
const gifts = () => firebaseDb().collection('gifts');
const ledger = () => firebaseDb().collection('wallet_tx');
const fail = (res: Response, status: number, error: string) => res.status(status).json({ success: false, error });
const MAIL_CONCURRENCY = 5;
const LEASE_MS = 70_000;
const MAIL_LABEL = 'Quà tặng';

export type GiftJob = {
  id: string; target: GiftTarget; uid?: string; recipient?: string; gift: Gift; message: string;
  announce: boolean; email: boolean; by: string; createdAt: string; status: 'running' | 'done';
  total?: number; given?: number; mailed?: number; mailFailed?: number; runs?: number; lease?: number; announcementId?: string; doneAt?: string;
};
type Recipient = { at: string; received: Gift; mail: 'sent' | 'failed' | 'off' | null; reason?: string };

const messageVar = (m: string) => m ? { vi: `💌 Lời nhắn: ${m}`, en: `💌 Note: ${m}`, ja: `💌 メッセージ：${m}` } : '';

/** Cộng quà cho một học viên đúng một lần; trả hồ sơ sau khi cộng và sổ nhận quà (null = không có học viên). */
async function giveOne(job: GiftJob, uid: string): Promise<{ user: any; rec: Recipient; fresh: boolean } | null> {
  const ref = users().doc(uid), recRef = gifts().doc(job.id).collection('recipients').doc(uid);
  return firebaseDb().runTransaction(async tx => {
    const [snap, recSnap] = await Promise.all([tx.get(ref), tx.get(recRef)]);
    const u = snap.data();
    if (!u) return null;
    if (recSnap.exists) return { user: { ...u, uid }, rec: recSnap.data() as Recipient, fresh: false };
    const { patch, received } = applyGift(u, job.gift);
    const at = new Date().toISOString();
    const update: Record<string, unknown> = { ...patch };
    // Tặng riêng: học viên thấy cửa sổ "Bạn nhận quà" ở lần mở app kế tiếp. Tặng tất cả đã có bài bảng tin.
    if (job.target === 'one' && giftLines(received).length) {
      const entry: GiftInboxEntry = { id: job.id, text: giftText(received), lines: giftLines(received), ...(job.message && { message: job.message }), at };
      update.giftInbox = [...(Array.isArray(u.giftInbox) ? u.giftInbox : []), entry].slice(-MAX_INBOX);
    }
    if (Object.keys(update).length) tx.update(ref, update);
    if (received.yen) tx.set(ledger().doc(), { uid, type: 'gift', giftId: job.id, amountYen: received.yen, by: job.by, at });
    const rec: Recipient = { at, received, mail: job.email ? null : 'off' };
    tx.create(recRef, rec);
    return { user: { ...u, ...patch, uid }, rec, fresh: true };
  });
}

/** Mail báo quà cho một người (chỉ khi sổ chưa ghi kết quả mail). */
async function mailOne(job: GiftJob, user: any, rec: Recipient, rate: number, batch: MailBatch) {
  const lines = giftLines(rec.received);
  const recRef = gifts().doc(job.id).collection('recipients').doc(user.uid);
  // Không nhận thêm được gì (đồ đã có, VIP trọn đời…) thì không gửi mail báo quà rỗng.
  if (!lines.length) { await recRef.update({ mail: 'off', reason: 'không có quà mới' }); return; }
  const r = await sendTemplateResult('gift', user, { gifts: lines.map(l => `- ${l}`).join('\n'), message: messageVar(job.message), balance: balanceText(user.coins, rate) });
  batch.add(user, MAIL_LABEL, r);
  await recRef.update({ mail: r.ok ? 'sent' : 'failed', ...(r.reason && { reason: r.reason }) });
}

/** Giữ lease một đợt (chống hai lượt chạy cùng lúc). null = đã xong hoặc đang có lượt khác chạy. */
async function claim(id: string): Promise<GiftJob | null> {
  const ref = gifts().doc(id);
  return firebaseDb().runTransaction(async tx => {
    const d = await tx.get(ref);
    const job = d.data() as GiftJob | undefined;
    if (!job || job.status === 'done' || Date.now() - (Number(job.lease) || 0) < LEASE_MS) return null;
    tx.update(ref, { lease: Date.now(), runs: FieldValue.increment(1) });
    return { ...job, id: d.id };
  });
}

export type GiftRun = { id: string; status: 'running' | 'done' | 'busy'; total: number; given: number; mailed: number; mailFailed: number; unfinished: number };

/**
 * Chạy (hoặc chạy tiếp) một đợt tặng tới `deadline`. Phần chưa kịp làm để lượt sau (admin bấm tiếp / cron mỗi giờ).
 * Mỗi lượt gửi một tin Telegram tóm tắt; lượt cuối ghi "Hoàn tất".
 */
export async function runGiftJob(id: string, deadline = Date.now() + 50_000): Promise<GiftRun> {
  const job = await claim(id);
  if (!job) {
    const cur = (await gifts().doc(id).get()).data() as GiftJob | undefined;
    return { id, status: cur?.status === 'done' ? 'done' : 'busy', total: cur?.total || 0, given: cur?.given || 0, mailed: cur?.mailed || 0, mailFailed: cur?.mailFailed || 0, unfinished: 0 };
  }
  const ref = gifts().doc(id);
  try {
    // Bài bảng tin đăng đúng một lần (id lưu lại trong đợt).
    if (job.target === 'all' && job.announce && !job.announcementId) {
      try {
        const annId = await postAnnouncement(giftAnnouncement(job.gift, job.message), job.by);
        await ref.update({ announcementId: annId });
        job.announcementId = annId;
      } catch (e: any) { console.error('[gift announce]', String(e?.message || e).slice(0, 120)); }
    }
    let uids: string[];
    if (job.target === 'one') uids = job.uid ? [job.uid] : [];
    else {
      // Chỉ học viên có tài khoản trước lúc tặng; người đăng ký sau không nhận.
      const snap = await users().select('createdAt').get();
      uids = snap.docs.filter(d => { const c = d.get('createdAt'); return !c || String(c) <= job.createdAt; }).map(d => d.id);
    }
    const recs = await ref.collection('recipients').get();
    const settled = new Set(recs.docs.filter(d => (d.data() as Recipient).mail !== null).map(d => d.id));
    const todo = uids.filter(u => !settled.has(u));
    const { rate } = await jpyToVnd();
    const batch = new MailBatch();
    let given = 0, missing = 0;
    const unfinished = await runPool(todo, MAIL_CONCURRENCY, deadline, async uid => {
      try {
        const r = await giveOne(job, uid);
        if (!r) { missing++; return; }
        if (r.fresh && giftLines(r.rec.received).length) given++;
        if (r.rec.mail === null) await mailOne(job, r.user, r.rec, rate, batch);
      } catch (e: any) {
        batch.add({ name: uid }, MAIL_LABEL, { ok: false, reason: `lỗi máy chủ: ${String(e?.message || e).slice(0, 60)}` });
        console.error('[gift]', id, uid, String(e?.message || e).slice(0, 120));
      }
    });
    batch.unfinished = unfinished;
    // Lỗi máy chủ giữa chừng (sổ chưa ghi) thì lượt sau làm lại người đó.
    const errored = batch.items.filter(i => !i.ok && i.reason?.startsWith('lỗi máy chủ')).length;
    const done = !unfinished && !errored;
    const total = uids.length - missing;
    const patch: Record<string, unknown> = {
      total, given: FieldValue.increment(given), mailed: FieldValue.increment(batch.sent), mailFailed: FieldValue.increment(batch.failed - errored),
      lease: 0, status: done ? 'done' : 'running', ...(done && { doneAt: new Date().toISOString() }),
    };
    await ref.update(patch);
    const after = (await ref.get()).data() as GiftJob;
    const info = {
      Admin: job.by, 'Người nhận': job.target === 'one' ? job.recipient || job.uid : `tất cả học viên (${total})`, 'Quà': giftText(job.gift),
      'Lời nhắn': job.message || undefined, 'Bài bảng tin': job.target === 'all' ? (job.announce ? (job.announcementId ? 'đã đăng' : 'đăng không được') : 'không đăng') : undefined,
      'Đã cộng quà (lượt này)': given, 'Mail': job.email ? undefined : 'không gửi (admin tắt)',
      'Tiến độ': done ? `hoàn tất, ${after.given || 0} người nhận quà` : `còn lại ${unfinished + errored}, sẽ chạy tiếp`,
    };
    if (job.email) await notifyMailBatch(`🎁 Admin tặng quà${(job.runs || 0) > 0 ? ' (chạy tiếp)' : ''}`, info, batch);
    else await notifyAdmin(`🎁 Admin tặng quà${(job.runs || 0) > 0 ? ' (chạy tiếp)' : ''}`, info);
    return { id, status: done ? 'done' : 'running', total, given: after.given || 0, mailed: after.mailed || 0, mailFailed: after.mailFailed || 0, unfinished: unfinished + errored };
  } catch (e) {
    await ref.update({ lease: 0 }).catch(() => {});
    throw e;
  }
}

/** Cron mỗi giờ: chạy tiếp các đợt tặng tất cả chưa xong (admin đóng trang giữa chừng). */
export async function resumeGiftJobs(deadline: number) {
  const snap = await gifts().where('status', '==', 'running').limit(5).get();
  const out: GiftRun[] = [];
  for (const d of snap.docs) {
    if (Date.now() > deadline - 5_000) break;
    out.push(await runGiftJob(d.id, deadline));
  }
  return out;
}

const jobView = (d: any) => { const j = d.data() || {}; const { lease, ...rest } = j; return { ...rest, id: d.id, text: giftText(j.gift || {}), running: Date.now() - (Number(lease) || 0) < LEASE_MS }; };

export function registerGifts(app: Express) {
  // Danh sách gọn để admin chọn người nhận (không kèm ảnh, tiến độ học).
  app.get('/api/admin/gifts/users', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const snap = await users().select('email', 'name', 'username', 'memberCode', 'isVip').get();
      res.json({ success: true, users: snap.docs.map(d => ({ uid: d.id, ...d.data() })) });
    } catch { fail(res, 503, 'Không tải được danh sách học viên.'); }
  });

  app.get('/api/admin/gifts', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const snap = await gifts().orderBy('createdAt', 'desc').limit(30).get();
      res.json({ success: true, gifts: snap.docs.map(jobView) });
    } catch { fail(res, 503, 'Không tải được lịch sử tặng quà.'); }
  });

  app.post('/api/admin/gifts', requireAuth, requireAdmin, async (req: any, res) => {
    const started = Date.now();
    const target: GiftTarget = req.body?.target === 'all' ? 'all' : 'one';
    const parsed = cleanGift(req.body?.gift);
    if ('error' in parsed) return fail(res, 400, parsed.error);
    const message = cleanText(req.body?.message, MAX_GIFT_MESSAGE);
    try {
      let recipient = '';
      const uid = target === 'one' ? String(req.body?.uid || '') : '';
      if (target === 'one') {
        const u = uid ? (await users().doc(uid).get()).data() : undefined;
        if (!u) return fail(res, 404, 'Không tìm thấy học viên.');
        recipient = [u.name, u.email].filter(Boolean).join(' · ') || uid;
      }
      const job: Omit<GiftJob, 'id'> = {
        target, ...(uid && { uid, recipient }), gift: parsed.gift, message,
        announce: target === 'all' && req.body?.announce !== false, email: req.body?.email !== false,
        by: req.dbUser.email || req.dbUser.uid, createdAt: new Date().toISOString(), status: 'running', given: 0, mailed: 0, mailFailed: 0, runs: 0, lease: 0,
      };
      const ref = await gifts().add(JSON.parse(JSON.stringify(job)));
      const run = await runGiftJob(ref.id, started + 50_000);
      res.json({ success: true, ...run });
    } catch (e: any) { console.error('[admin gifts]', e); fail(res, 503, `Không tặng được quà: ${String(e?.message || e).slice(0, 120)}`); }
  });

  // Đợt tặng tất cả chưa xong (hết 50 giây): trang admin tự gọi tiếp, cron mỗi giờ cũng chạy tiếp.
  app.post('/api/admin/gifts/:id/continue', requireAuth, requireAdmin, async (req: any, res) => {
    try { res.json({ success: true, ...(await runGiftJob(String(req.params.id))) }); }
    catch (e: any) { fail(res, 503, `Không chạy tiếp được: ${String(e?.message || e).slice(0, 120)}`); }
  });

  // Học viên đã xem cửa sổ quà: xoá hộp quà.
  app.post('/api/user/gifts/seen', requireAuth, async (req: any, res) => {
    try {
      await users().doc(req.dbUser.uid).update({ giftInbox: [] });
      res.json({ success: true });
    } catch { fail(res, 503, 'Không lưu được.'); }
  });
}
