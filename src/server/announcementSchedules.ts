import type { Express, Response } from 'express';
import { firebaseDb } from './firebaseStore';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { notifyAdmin } from './telegram';
import { postAnnouncement, parseAnnouncementInput, dropAnnouncementCache } from './announcements';
import { getVipSale, setVipSale } from './billing';
import { coupons, describeCoupon } from './coupons';
import { liveTop3, rewardText } from './leaderboard';
import { previousWeekKey, previousMonthKey } from './progressGuard';
import { vnDate, addDays } from '../utils/streak';
import { activeSale, saleUntilText, type VipSale } from '../data/vip';
import type { Coupon } from '../data/coupon';
import { CHANGELOG } from '../data/changelog';
import { endedTitle } from '../data/announcementAuto';
import { ANNOUNCEMENT_TEMPLATES } from '../data/announcementTemplates';
import {
  type FillVars, type ScheduleRule, cleanRule, dateVars, saleFillVars, describeRule, dm, dueNow, fillTokens, nextRun, unfilled, vnClock, ymd, windowEnd,
} from '../data/announcementFill';

// Tự điền mẫu thông báo bằng số liệu thật + lịch đăng hàng tuần / hàng tháng.
// Firestore announcement_schedules/{id}: { templateId, rule, board?, percent?, post (chữ có {{khoá}}), on, lastRun?, lastPostId?, saleUntil?, ended? }.
// Cron mỗi giờ (/api/cron/tick) gọi runAnnouncementSchedules: tới giờ thì điền số liệu lúc đó rồi đăng (hiện cửa sổ + bảng tin).
// Lịch khuyến mãi: mở đợt giảm giá VIP (mail mở bán / đếm ngược do promoMail tự gửi), đăng bài; hết đợt thì bỏ ghim, tắt cửa sổ.
const schedules = () => firebaseDb().collection('announcement_schedules');
const fail = (res: Response, status: number, error: string) => res.status(status).json({ success: false, error });
export type Board = 'week' | 'month';
const MEDALS = ['🥇', '🥈', '🥉'];

/** Top 3 kỳ vừa chốt thưởng (nếu có), không thì top 3 đang dẫn của kỳ hiện tại. */
async function boardVars(board: Board, today: string): Promise<FillVars> {
  const prev = board === 'week' ? previousWeekKey(today) : previousMonthKey(today);
  const settled = (await firebaseDb().collection('leaderboard_rewards').doc(`${board}-${prev}`).get().catch(() => null))?.data();
  const winners: { name: string; score: number; rank: number }[] = settled?.winners?.length ? settled.winners : [];
  const rows = winners.length ? winners : (await liveTop3(board, today)).map((w, i) => ({ ...w, rank: i + 1 }));
  const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7, monday = addDays(today, -dow);
  const ky = board === 'week'
    ? (winners.length ? `tuần qua (${dm(addDays(monday, -7))}–${dm(addDays(monday, -1))})` : `tuần này (${dm(monday)}–${dm(addDays(monday, 6))})`)
    : (winners.length ? `tháng ${Number(prev.slice(5))}/${prev.slice(0, 4)}` : `tháng ${Number(today.slice(5, 7))}/${today.slice(0, 4)}`);
  const out: FillVars = { ky, ky_next: board === 'week' ? (winners.length ? 'Tuần này' : 'Tuần sau') : (winners.length ? 'Tháng này' : 'Tháng sau') };
  if (rows.length) out.top_list = rows.map(w => `- ${MEDALS[w.rank - 1]} **${w.name}** – ${Number(w.score).toLocaleString('vi-VN')} EXP${winners.length ? ` (thưởng ${rewardText(board, w.rank)})` : ''}`).join('\n');
  return out;
}

/** Mã coupon đang mở cho mọi người (mã có bật "báo học viên"), mới nhất trước. Không có → bỏ dòng coupon. */
async function couponVars(now: Date): Promise<FillVars> {
  const list = (await coupons().where('announce', '==', true).get().catch(() => null))?.docs.map(d => d.data() as Coupon) || [];
  const c = list.filter(c => c.active !== false && !c.newUsersOnly && (!c.expiresAt || Date.parse(c.expiresAt) > now.getTime()) && (c.maxUses == null || (Number(c.used) || 0) < c.maxUses))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0];
  return c ? { coupon: c.code, coupon_offer: describeCoupon(c) } : { coupon: '', coupon_offer: '' };
}

/** Toàn bộ số liệu để điền mẫu. sale: đợt giảm giá sẽ mở (lịch khuyến mãi), mặc định đợt đang chạy. */
export async function announcementVars(opts: { board?: Board; sale?: VipSale; now?: Date } = {}): Promise<FillVars> {
  const now = opts.now || new Date(), today = vnDate(now);
  const sale = opts.sale !== undefined ? activeSale(opts.sale, now) : await getVipSale();
  const feature = CHANGELOG.find(e => e.kind === 'new')?.text;
  const [board, coupon] = await Promise.all([boardVars(opts.board || 'week', today), couponVars(now)]);
  return { ...dateVars(now), ...(feature && { feature }), ...saleFillVars(sale, now), ...coupon, ...board };
}

type Schedule = {
  id: string; templateId: string; rule: ScheduleRule; board?: Board; percent?: number; post: Record<string, any>; on: boolean;
  lastRun?: string; lastPostId?: string; saleUntil?: string; ended?: boolean; createdAt?: number;
  /** Gửi mail cho học viên mỗi lần đăng (khuyến mãi: mail mở bán / đếm ngược; mẫu khác: mail "Thông báo mới"). Mặc định: có với lịch khuyến mãi. */
  mail?: boolean;
};
const toSchedule = (d: any): Schedule => ({ id: d.id, ...d.data() });
const templateName = (id: string) => ANNOUNCEMENT_TEMPLATES.find(t => t.id === id)?.name || 'Thông báo';

/** Điền lịch thành bài đăng (để xem trước hoặc đăng thật). */
async function render(s: Schedule, now: Date, sale?: VipSale) {
  const vars = await announcementVars({ board: s.board, now, ...(sale !== undefined && { sale }) });
  const title = fillTokens(String(s.post.title || ''), vars), body = fillTokens(String(s.post.body || ''), vars);
  return { title, body, missing: [...new Set([...unfilled(title), ...unfilled(body)])] };
}

/** Chạy các lịch đến giờ (gọi mỗi giờ / mỗi phút; mỗi lịch chỉ đăng một lần cho mỗi lượt). */
export async function runAnnouncementSchedules(now = new Date()): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const list = (await schedules().get()).docs.map(toSchedule);
  for (const s of list) {
    const label = `${templateName(s.templateId)} · ${describeRule(s.rule)}`;
    // Hết đợt khuyến mãi: bỏ ghim, không hiện cửa sổ nữa, ghi "đã kết thúc".
    if (s.lastPostId && s.saleUntil && !s.ended && Date.parse(s.saleUntil) <= now.getTime()) {
      try {
        const ref = firebaseDb().collection('announcements').doc(s.lastPostId), doc = await ref.get();
        if (doc.exists && !doc.data()?.auto?.ended) await ref.update({ pinned: false, popup: false, title: endedTitle(String(doc.data()?.title || ''), s.templateId), 'auto.ended': true, updatedAt: Date.now() });
        await schedules().doc(s.id).update({ ended: true });
        dropAnnouncementCache();
        out[s.id] = 'hết đợt: đã bỏ ghim';
        await notifyAdmin('🏁 Hết đợt khuyến mãi định kỳ', { 'Lịch': label, 'Bài': 'đã bỏ ghim, tắt cửa sổ' }).catch(() => {});
      } catch (e: any) { out[s.id] = `lỗi kết thúc: ${String(e?.message || e).slice(0, 80)}`; }
    }
    const due = s.on ? dueNow(s.rule, now) : null;
    if (!due || s.lastRun === due) continue;
    // Giữ lượt (cron-job.org có thể gọi mỗi phút): ai ghi lastRun trước thì người đó đăng.
    const ref = schedules().doc(s.id);
    const claimed = await firebaseDb().runTransaction(async tx => {
      const cur = (await tx.get(ref)).data();
      if (!cur || cur.lastRun === due) return false;
      tx.update(ref, { lastRun: due });
      return true;
    });
    if (!claimed) continue;
    try {
      let sale: VipSale | undefined;
      if (s.percent) {
        const running = await getVipSale();
        const until = windowEnd(s.rule, due);
        if (running && running.until !== until) {
          out[s.id] = 'bỏ qua: đang có đợt giảm giá khác';
          await notifyAdmin('⚠️ Lịch khuyến mãi không chạy', { 'Lịch': label, 'Lý do': `đang có đợt giảm ${running.percent}% đến ${saleUntilText(running.until)}` }).catch(() => {});
          continue;
        }
        sale = { percent: s.percent, until };
      }
      const r = await render(s, now, sale);
      if (r.missing.length) {
        out[s.id] = `bỏ qua: chưa điền ${r.missing.join(', ')}`;
        await notifyAdmin('⚠️ Lịch thông báo không đăng', { 'Lịch': label, 'Thiếu số liệu': r.missing.join(', ') }).catch(() => {});
        continue;
      }
      const mail = s.mail ?? !!sale;
      if (sale) await setVipSale({ ...sale, by: 'lịch khuyến mãi', mail });
      const id = await postAnnouncement({ ...s.post, title: r.title, body: r.body }, 'lịch tự động');
      // Liên kết bài với đợt giảm giá (xoá bài thì tắt đợt) và mail: mẫu thường gửi mail "Thông báo mới" (cron gửi ngay sau đó).
      if (sale) await setVipSale({ ...sale, by: 'lịch khuyến mãi', mail, announcementId: id });
      await firebaseDb().collection('announcements').doc(id).update({ auto: { templateId: s.templateId, ...(sale && { sale }), ...(mail && { mail: sale ? 'sale' : 'running', mailSent: 0 }) } });
      await ref.update({ lastPostId: id, ...(sale ? { saleUntil: sale.until, ended: false } : {}) });
      out[s.id] = `đã đăng ${id}`;
      await notifyAdmin('📢 Đã tự đăng thông báo', { 'Lịch': label, 'Tiêu đề': r.title, ...(sale && { 'Giảm giá': `${sale.percent}% đến ${saleUntilText(sale.until)} (mail tự gửi)` }) }).catch(() => {});
    } catch (e: any) {
      out[s.id] = `lỗi: ${String(e?.message || e).slice(0, 80)}`;
      await ref.update({ lastRun: null }).catch(() => {}); // lượt sau trong giờ thử lại
    }
  }
  return out;
}

export function registerAnnouncementSchedules(app: Express) {
  // Số liệu để trang soạn thông báo tự điền mẫu.
  app.get('/api/admin/announcements/vars', requireAuth, requireAdmin, async (req: any, res) => {
    try { res.json({ success: true, vars: await announcementVars({ board: req.query.board === 'month' ? 'month' : 'week' }) }); }
    catch (e) { console.error('[announcement vars]', e); fail(res, 503, 'Không tải được số liệu.'); }
  });

  app.get('/api/admin/announcement-schedules', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const now = new Date();
      const list = (await schedules().orderBy('createdAt', 'desc').get()).docs.map(toSchedule);
      const out = await Promise.all(list.map(async s => {
        const next = nextRun(s.rule, now);
        const sale = s.percent && next ? { percent: s.percent, until: windowEnd(s.rule, ymd(vnClock(new Date(next)))) } : undefined;
        const preview = await render(s, next ? new Date(next) : now, sale);
        return { ...s, name: templateName(s.templateId), when: describeRule(s.rule), next, preview };
      }));
      res.json({ success: true, schedules: out });
    } catch (e) { console.error('[announcement schedules]', e); fail(res, 503, 'Không tải được lịch đăng.'); }
  });

  app.post('/api/admin/announcement-schedules', requireAuth, requireAdmin, async (req: any, res) => {
    const b = req.body || {};
    const percent = b.percent === undefined || b.percent === null || b.percent === '' ? 0 : Math.round(Number(b.percent));
    if (percent && !(percent >= 1 && percent <= 90)) return fail(res, 400, 'Giảm giá từ 1 đến 90%.');
    const rule = cleanRule(b.rule, !!percent);
    if (!rule) return fail(res, 400, percent ? 'Chọn ngày bắt đầu, ngày kết thúc và giờ đăng.' : 'Chọn lịch lặp lại và giờ đăng.');
    const parsed = parseAnnouncementInput(b.post);
    if ('error' in parsed) return fail(res, 400, parsed.error);
    const row = {
      templateId: String(b.templateId || '').slice(0, 40), rule, board: b.board === 'month' ? 'month' : 'week', percent,
      post: { ...parsed.value, boostTotal: Math.max(0, Math.round(Number(b.post?.boostTotal) || 0)) }, on: b.on !== false,
      mail: b.mail === undefined ? !!percent : b.mail === true,
    };
    try {
      if (typeof b.id === 'string' && b.id) await schedules().doc(b.id).set(row, { merge: true });
      else await schedules().add({ ...row, createdAt: Date.now(), by: req.dbUser.email || req.dbUser.uid });
      res.json({ success: true });
    } catch (e) { console.error('[announcement schedule save]', e); fail(res, 503, 'Không lưu được lịch.'); }
  });

  app.post('/api/admin/announcement-schedules/:id/toggle', requireAuth, requireAdmin, async (req: any, res) => {
    try { await schedules().doc(String(req.params.id)).update({ on: req.body?.on === true }); res.json({ success: true }); }
    catch { fail(res, 503, 'Không lưu được.'); }
  });
  app.post('/api/admin/announcement-schedules/:id/delete', requireAuth, requireAdmin, async (req, res) => {
    try { await schedules().doc(String(req.params.id)).delete(); res.json({ success: true }); }
    catch { fail(res, 503, 'Không xoá được lịch.'); }
  });
}
