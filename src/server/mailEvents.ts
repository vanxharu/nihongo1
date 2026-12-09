import crypto from 'node:crypto';
import type { Express } from 'express';
import { firebaseDb } from './firebaseStore';
import { jpyToVnd } from './exchangeRate';
import { requireAuth } from '../middleware/auth';
import { sendTemplate } from './mailTemplateStore';
import { balanceText, untilText } from './billing';
import { vnDate, addDays, computeStreak } from '../utils/streak';
import { LIFETIME, FREE_AI_PER_DAY, daysLeft, hasVipAccess } from '../data/vip';

// Mail theo sự kiện (chào mừng, đăng nhập lạ, đổi mật khẩu), lịch gửi hằng ngày (cron Vercel) và hạn mức AI miễn phí.
const users = () => firebaseDb().collection('app_users');
const vnTime = (d = new Date()) => d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const parse = (v: unknown, fallback: any) => { if (typeof v !== 'string') return v ?? fallback; try { return JSON.parse(v); } catch { return fallback; } };

/** "Chrome · Android" từ User-Agent: đủ để nhận ra thiết bị mới mà không lưu UA đầy đủ. */
export function deviceLabel(ua: string) {
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Trình duyệt khác';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Khác';
  return `${browser} · ${os}`;
}

/** Số thẻ (từ vựng + kanji) đến hạn trước cuối ngày `day` (giờ Việt Nam), kèm id vài thẻ. */
export function dueCards(user: any, day: string) {
  const end = new Date(`${addDays(day, 1)}T00:00:00+07:00`).getTime();
  const ids: string[] = [];
  for (const field of ['vocabStatus', 'kanjiStatus']) {
    const map = parse(user?.[field], {});
    for (const [id, s] of Object.entries<any>(map && typeof map === 'object' ? map : {})) {
      const t = s && typeof s === 'object' ? new Date(s.nextReviewDate).getTime() : NaN;
      if (Number.isFinite(t) && t < end) ids.push(id);
    }
  }
  return ids;
}

export type DailyPlan = { learning?: 'winback' | 'streak' | 'review'; weekly?: boolean; vip?: 'soon' | 'today' | 'expired'; inactiveDays: number; due: string[]; streak: number };
/** Quyết định mail nào gửi hôm nay cho một user (hàm thuần, chạy lúc ~20h giờ VN). */
export function planDaily(user: any, now = new Date()): DailyPlan {
  const today = vnDate(now);
  const days: string[] = (parse(user.studyDays, []) as any[]).filter(d => typeof d === 'string').sort();
  const last = days[days.length - 1];
  const inactiveDays = last ? Math.round((Date.parse(today) - Date.parse(last)) / 86_400_000) : 999;
  const log = user.mailLog || {};
  const due = dueCards(user, today);
  const streak = computeStreak(days, today);
  const plan: DailyPlan = { inactiveDays, due, streak };

  if (user.isVip && user.vipUntil && user.vipUntil !== LIFETIME) {
    const left = daysLeft(user.vipUntil, now);
    const stage = left <= 0 ? 'expired' : left <= 1 ? 'today' : left <= 3 ? 'soon' : null;
    if (stage && user.vipNotified !== `${stage}:${user.vipUntil}`) plan.vip = stage;
  }
  if (!user.email || user.emailOptOut) return plan;
  const studiedToday = last === today;
  if (log.daily !== today && last) {
    if (inactiveDays >= 7) { if (log.winback !== last) plan.learning = 'winback'; }
    else if (!studiedToday && streak >= 2) plan.learning = 'streak';
    else if (!studiedToday && due.length) plan.learning = 'review';
  }
  const weekDays = days.filter(d => d > addDays(today, -7)).length;
  if (new Date(`${today}T12:00:00+07:00`).getUTCDay() === 0 && log.weekly !== today && weekDays > 0) plan.weekly = true;
  return plan;
}

export async function useAiQuota(uid: string): Promise<{ ok: boolean; left: number }> {
  const ref = users().doc(uid), today = vnDate();
  return firebaseDb().runTransaction(async tx => {
    const u = (await tx.get(ref)).data();
    if (!u) return { ok: false, left: 0 };
    if (hasVipAccess(u)) return { ok: true, left: Infinity };
    const used = u.aiUsage?.d === today ? Number(u.aiUsage.n) || 0 : 0;
    if (used >= FREE_AI_PER_DAY) return { ok: false, left: 0 };
    tx.update(ref, { aiUsage: { d: today, n: used + 1 } });
    return { ok: true, left: FREE_AI_PER_DAY - used - 1 };
  });
}

export function registerMailEvents(app: Express, wordLabel: (id: string) => string | undefined) {
  // Client gọi ngay sau khi đăng nhập / đăng ký: mail chào mừng lần đầu, cảnh báo khi đăng nhập từ thiết bị mới.
  app.post('/api/user/login-event', requireAuth, async (req: any, res) => {
    try {
      const ref = users().doc(req.dbUser.uid);
      const label = deviceLabel(String(req.headers['user-agent'] || ''));
      const key = crypto.createHash('sha256').update(label).digest('hex').slice(0, 16);
      const action = await firebaseDb().runTransaction(async tx => {
        const u = (await tx.get(ref)).data();
        if (!u) return null;
        const known: string[] = Array.isArray(u.knownDevices) ? u.knownDevices : [];
        const patch: any = {};
        let welcome = false, alert = false;
        if (!u.welcomeSent) { patch.welcomeSent = true; welcome = Date.now() - Date.parse(u.createdAt || 0) < 2 * 86_400_000; }
        if (!known.includes(key)) { patch.knownDevices = [...known, key].slice(-10); alert = known.length > 0; }
        if (Object.keys(patch).length) tx.update(ref, patch);
        return { u, welcome, alert };
      });
      if (action?.welcome) await sendTemplate('welcome', action.u, {});
      if (action?.alert) await sendTemplate('login', action.u, { time: vnTime(), device: label, ip: String(req.ip || '') });
      res.json({ success: true });
    } catch { res.json({ success: false }); }
  });

  // Client gọi sau khi đổi mật khẩu thành công (Firebase): token phải mới cấp (đăng nhập lại để đổi) mới gửi.
  app.post('/api/user/password-changed', requireAuth, async (req: any, res) => {
    const fresh = Date.now() / 1000 - Number(req.user?.auth_time || 0) < 600;
    if (fresh) await sendTemplate('password', req.dbUser, { time: vnTime() });
    res.json({ success: true });
  });

  // Cron Vercel (vercel.json, 13:00 UTC = 20:00 giờ VN): nhắc ôn, giữ chuỗi, gọi quay lại, tổng kết tuần (Chủ nhật), hạn VIP.
  app.get('/api/cron/daily-mail', async (req, res) => {
    const secret = process.env.CRON_SECRET;
    if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).json({ error: 'Unauthorized' });
    const started = Date.now(), today = vnDate();
    const { rate } = await jpyToVnd();
    const counts: Record<string, number> = {};
    const add = (k: string) => { counts[k] = (counts[k] || 0) + 1; };
    const snap = await users().get();
    for (const doc of snap.docs) {
      // shortcut: một lượt cron xử lý tuần tự tối đa ~50 giây; cần chia lô khi có hàng nghìn user.
      if (Date.now() - started > 50_000) { add('skipped_timeout'); continue; }
      const u = doc.data();
      const plan = planDaily(u);
      const patch: any = {};
      const balance = balanceText(u.coins, rate);
      try {
        if (plan.vip) {
          if (plan.vip === 'expired') patch.isVip = false;
          patch.vipNotified = `${plan.vip}:${u.vipUntil}`;
          if (await sendTemplate(`vip_${plan.vip}`, u, { until: untilText(u.vipUntil), days_left: daysLeft(u.vipUntil), balance })) add(`vip_${plan.vip}`);
        }
        if (plan.learning) {
          const vars = plan.learning === 'winback' ? { days: plan.inactiveDays }
            : plan.learning === 'streak' ? { streak: plan.streak, due: plan.due.length }
            : { due: plan.due.length, words: plan.due.map(wordLabel).filter(Boolean).slice(0, 4).join(' · ') || '—' };
          if (await sendTemplate(plan.learning, { ...u, uid: doc.id }, vars)) {
            add(plan.learning);
            patch.mailLog = { ...(u.mailLog || {}), ...patch.mailLog, daily: today, ...(plan.learning === 'winback' && { winback: (parse(u.studyDays, []) as string[]).sort().pop() }) };
          }
        }
        if (plan.weekly) {
          const days = (parse(u.studyDays, []) as string[]).filter(d => d > addDays(today, -7)).length;
          const learned = Object.keys(parse(u.vocabStatus, {}) || {}).length;
          if (await sendTemplate('weekly', { ...u, uid: doc.id }, { days, streak: plan.streak, learned, due_tomorrow: dueCards(u, addDays(today, 1)).length, balance })) { add('weekly'); patch.mailLog = { ...(u.mailLog || {}), ...patch.mailLog, weekly: today }; }
        }
        if (Object.keys(patch).length) await doc.ref.update(patch);
      } catch (e: any) { add('errors'); console.error('[cron mail]', doc.id, String(e?.message || e).slice(0, 120)); }
    }
    res.json({ success: true, users: snap.size, ...counts });
  });
}
