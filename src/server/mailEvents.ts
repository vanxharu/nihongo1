import { settleLeaderboardRewards, settledLines } from './leaderboard';
import crypto from 'node:crypto';
import type { Express } from 'express';
import { firebaseDb } from './firebaseStore';
import { jpyToVnd } from './exchangeRate';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { sendTemplate, sendTemplateResult } from './mailTemplateStore';
import { MAIL_DEFS, SEND_NOW_KEYS, type MailKey, type MailVars } from '../data/mailTemplates';
import { balanceText, untilText, getVipSale, saleMailVars } from './billing';
import { vnDate, addDays, computeStreak } from '../utils/streak';
import { LIFETIME, FREE_AI_PER_DAY, daysLeft, hasVipAccess } from '../data/vip';
import { notifyAdmin, userLines, MailBatch, notifyMailBatch } from './telegram';
import { resumeGiftJobs } from './gifts';
import { runPromoMail } from './promoMail';
import { runAnnouncementSchedules } from './announcementSchedules';
import { runAnnouncementAuto, postHonorAfterSettle } from './announcementAuto';
import { runMaintenanceAuto } from './maintenance';
import { runChallengeAuto } from './challenges';
import { sendZns, zaloTemplateId, ZALO_JOB_LABEL, type ZaloJob } from './zalo';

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

export type DailyPlan = { learning?: 'winback' | 'absent' | 'skipped' | 'streak_lost' | 'streak' | 'review'; lostStreak?: number; weekly?: boolean; vip?: 'soon' | 'today' | 'expired'; inactiveDays: number; due: string[]; streak: number };
/** Quyết định mail nào gửi hôm nay cho một user (hàm thuần, chạy lúc ~20h giờ VN). */
/** Khung giờ (giờ VN): dawn 6h = bỏ học hôm qua; morning 9h = mất chuỗi, vắng 3 ngày, gọi quay lại, VIP; evening 20h = nhắc học / chuỗi sắp mất; weekly 19h Chủ nhật. Không truyền = tất cả. */
export type MailSlot = 'dawn' | 'morning' | 'evening' | 'weekly';
/** Biến mail của một học viên cho nút "Gửi ngay": số thật của từng người. */
export function userMailVars(key: MailKey, user: any, rate: number, wordLabel: (id: string) => string | undefined, now = new Date()): MailVars {
  const today = vnDate(now);
  const days: string[] = (parse(user.studyDays, []) as any[]).filter(d => typeof d === 'string').sort();
  const last = days[days.length - 1];
  const due = dueCards(user, today);
  return {
    due: due.length, words: due.map(wordLabel).filter(Boolean).slice(0, 4).join(' · ') || '—',
    streak: computeStreak(days, key === 'streak_lost' && last ? last : today),
    days: key === 'weekly' ? days.filter(d => d > addDays(today, -7)).length : last ? Math.round((Date.parse(today) - Date.parse(last)) / 86_400_000) : '—',
    learned: Object.keys(parse(user.vocabStatus, {}) || {}).length, due_tomorrow: dueCards(user, addDays(today, 1)).length,
    balance: balanceText(user.coins, rate), until: user.vipUntil ? untilText(user.vipUntil) : '—', days_left: user.vipUntil ? daysLeft(user.vipUntil, now) : '—',
  };
}

export function planDaily(user: any, now = new Date(), slot?: MailSlot): DailyPlan {
  const on = (s: MailSlot) => !slot || slot === s;
  const today = vnDate(now);
  const days: string[] = (parse(user.studyDays, []) as any[]).filter(d => typeof d === 'string').sort();
  const last = days[days.length - 1];
  const inactiveDays = last ? Math.round((Date.parse(today) - Date.parse(last)) / 86_400_000) : 999;
  const log = user.mailLog || {};
  const due = dueCards(user, today);
  const streak = computeStreak(days, today);
  const plan: DailyPlan = { inactiveDays, due, streak };

  if (on('morning') && user.isVip && user.vipUntil && user.vipUntil !== LIFETIME) {
    const left = daysLeft(user.vipUntil, now);
    const stage = left <= 0 ? 'expired' : left <= 1 ? 'today' : left <= 3 ? 'soon' : null;
    if (stage && user.vipNotified !== `${stage}:${user.vipUntil}`) plan.vip = stage;
  }
  if (!user.email || user.emailOptOut) return plan;
  const studiedToday = last === today;
  if (last && on('morning')) {
    const lostStreak = computeStreak(days, last); // chuỗi tính đến ngày học cuối
    if (inactiveDays >= 7) { if (log.winback !== last) plan.learning = 'winback'; }
    else if (inactiveDays >= 3) { if (log.absent !== last) plan.learning = 'absent'; }
    else if (inactiveDays === 2 && lostStreak >= 2 && log.lost !== last) { plan.learning = 'streak_lost'; plan.lostStreak = lostStreak; }
  }
  // 6h sáng: cả ngày hôm qua không học (hôm kia có học, tức inactiveDays === 2) → mail gắt. Chuỗi ≥ 2 ngày vừa đứt thì
  // 9h đã có mail mất chuỗi, không gửi thêm mail này. Chỉ mở app mà không có EXP vẫn tính là không học.
  if (last && slot === 'dawn' && !plan.learning && inactiveDays === 2 && computeStreak(days, last) < 2 && log.skipped !== last) plan.learning = 'skipped';
  // Tối: chỉ nhắc người mới nghỉ ≤ 2 ngày; vắng lâu hơn đã có mail buổi sáng.
  if (last && on('evening') && !plan.learning && log.daily !== today && !studiedToday && inactiveDays <= 2) {
    if (streak >= 2) plan.learning = 'streak';
    else if (due.length) plan.learning = 'review';
  }
  // Tổng kết tuần gửi cho mọi học viên có email (kể cả tuần này 0/7 ngày: mail vẫn có nghĩa, nhắc quay lại học).
  if ((slot === 'weekly' || (!slot && new Date(`${today}T12:00:00+07:00`).getUTCDay() === 0)) && log.weekly !== today) plan.weekly = true;
  return plan;
}

/** Lúc 22h: đã nhận mail nhắc 20h hôm nay (ôn bài / giữ chuỗi) mà vẫn chưa học → gửi mail nhắc lần 2. */
export function needsNag(user: any, now = new Date()) {
  const today = vnDate(now), log = user.mailLog || {};
  const days: string[] = (parse(user.studyDays, []) as any[]).filter(d => typeof d === 'string');
  return !!user.email && !user.emailOptOut && log.daily === today && (log.kind === 'review' || log.kind === 'streak') && !days.includes(today) && log.nag !== today;
}

// ---- Nhắc học qua Zalo (ZNS): cùng giờ và cùng luật với mail, nhưng có công tắc riêng (zaloOn + zaloPhone) ----
export type ZaloPlan = { kind: 'review' | 'streak' | 'nag' | 'skipped'; streak: number; due: number; last?: string };
/**
 * 20h: chưa học hôm nay, nghỉ ≤ 2 ngày, có chuỗi ≥ 2 hoặc có thẻ đến hạn. 22h: đã nhận tin 20h mà vẫn chưa học.
 * 6h: cả ngày hôm qua không học (hôm kia có học). "Đã học" = có EXP trong ngày (studyDays), như mail.
 */
export function zaloPlan(user: any, job: ZaloJob, now = new Date()): ZaloPlan | null {
  if (!user?.zaloOn || !user.zaloPhone || user.disabled) return null;
  const today = vnDate(now), log = user.zaloLog || {};
  const days: string[] = (parse(user.studyDays, []) as any[]).filter(d => typeof d === 'string').sort();
  const last = days[days.length - 1];
  if (!last || last === today) return null;
  const inactiveDays = Math.round((Date.parse(today) - Date.parse(last)) / 86_400_000);
  const streak = computeStreak(days, today);
  if (job === 'evening') {
    if (log.daily === today || inactiveDays > 2) return null;
    const due = dueCards(user, today).length;
    return streak >= 2 ? { kind: 'streak', streak, due } : due ? { kind: 'review', streak, due } : null;
  }
  if (job === 'nag') return log.daily === today && log.nag !== today ? { kind: 'nag', streak: computeStreak(days, last), due: dueCards(user, today).length } : null;
  return inactiveDays === 2 && log.skipped !== last ? { kind: 'skipped', streak: computeStreak(days, last), due: dueCards(user, today).length, last } : null;
}

/** Biến gửi vào mẫu ZNS (mẫu trên Zalo dùng đúng các tên này; mẫu khai báo ít biến hơn thì app chỉ gửi biến mẫu cần). */
export function zaloTemplateData(user: any, plan: ZaloPlan, now = new Date()): Record<string, string> {
  const [y, m, d] = vnDate(now).split('-');
  return {
    customer_name: String(user.name || user.username || 'bạn').slice(0, 30),
    streak: String(plan.streak), due_count: String(plan.due), date: `${d}/${m}/${y}`,
  };
}

/** Bản 1–7 cho hôm nay: mỗi người một thứ tự xáo riêng mỗi tuần (thứ Hai → Chủ nhật), không lặp bản trong tuần. */
export function weeklyVariant(uid: string, today: string): number {
  const dow = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7; // 0 = thứ Hai
  const seed = crypto.createHash('sha256').update(`${uid}:${addDays(today, -dow)}`).digest();
  const order = [1, 2, 3, 4, 5, 6, 7];
  for (let i = order.length - 1; i > 0; i--) { const j = seed[i] % (i + 1); [order[i], order[j]] = [order[j], order[i]]; }
  return order[dow];
}

/** Vercel Cron (gói Hobby) chạy trong khoảng giờ đã hẹn, có thể trễ tới ~59 phút. */
export function cronFallbackAllowed(userAgent: string, hourUtc: number, now = new Date()) {
  return /^vercel-cron\//i.test(userAgent) && now.getUTCHours() === hourUtc;
}
/** Giữ chỗ lượt chạy hôm nay; trả false nếu lượt này đã chạy. */
async function claimCronRun(job: string, day: string) {
  const ref = firebaseDb().collection('server_settings').doc('cron-runs');
  return firebaseDb().runTransaction(async tx => {
    const runs = (await tx.get(ref)).data() || {};
    if (runs[job] === day) return false;
    tx.set(ref, { [job]: day }, { merge: true });
    return true;
  });
}

/** Chạy song song tối đa `limit` việc; quá hạn `deadline` thì không bắt đầu việc mới. Trả số việc chưa kịp làm. */
export async function runPool<T>(items: T[], limit: number, deadline: number, fn: (item: T) => Promise<void>, now = () => Date.now()) {
  let next = 0, unfinished = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++];
      if (now() > deadline) { unfinished++; continue; }
      await fn(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return unfinished;
}

/**
 * Giữ chỗ một đợt mail hôm nay. 'fresh' = lần đầu trong ngày; 'resume' = lần trước hết giờ, chạy tiếp phần còn lại.
 * lease chống hai lượt cron (gọi mỗi phút) cùng chạy một đợt; mailLog của từng học viên chống gửi trùng khi chạy tiếp.
 */
async function claimJob(job: MailJob, day: string): Promise<'fresh' | 'resume' | null> {
  const ref = firebaseDb().collection('server_settings').doc('cron-runs');
  return firebaseDb().runTransaction(async tx => {
    const runs = (await tx.get(ref)).data() || {};
    if (Date.now() - (Number(runs[`lease-${job}`]) || 0) < 70_000) return null;
    const mode = runs[`job-${job}`] !== day ? 'fresh' : runs[`pending-${job}`] === day ? 'resume' : null;
    if (mode) tx.set(ref, { [`job-${job}`]: day, [`pending-${job}`]: day, [`lease-${job}`]: Date.now() }, { merge: true });
    return mode;
  });
}
async function finishJob(job: MailJob, day: string, done: boolean) {
  await firebaseDb().collection('server_settings').doc('cron-runs').set({ [`pending-${job}`]: done ? '' : day, [`lease-${job}`]: 0 }, { merge: true });
}
async function pendingJobs(day: string): Promise<MailJob[]> {
  const runs = (await firebaseDb().collection('server_settings').doc('cron-runs').get()).data() || {};
  return JOBS.filter(j => runs[`pending-${j}`] === day);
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

const MAIL_CONCURRENCY = 5; // SMTP pool mở 3 kết nối; 5 việc song song đủ giữ kết nối luôn bận
const JOB_LABEL: Record<MailJob, string> = { dawn: 'Bỏ học hôm qua (sáng sớm)', morning: 'Buổi sáng (mất chuỗi, vắng, VIP)', evening: 'Nhắc học buổi tối', nag: 'Nhắc lần 2', weekly: 'Tổng kết tuần' };
let labelOf: (id: string) => string | undefined = () => undefined;
const fmtResult = (ok: boolean, u: any) => ok ? 'đã gửi' : !u?.email ? 'không gửi (không có email)' : u.emailOptOut ? 'không gửi (học viên đã huỷ nhận mail)' : 'không gửi (mẫu đang tắt hoặc SMTP lỗi)';

/** Đánh dấu mailLog[field] = hôm nay trong transaction; trả user nếu là lần đầu trong ngày (chống gửi trùng khi mở nhiều tab). */
async function claimToday(uid: string, field: string): Promise<Record<string, any> | null> {
  const ref = users().doc(uid), today = vnDate();
  return firebaseDb().runTransaction(async tx => {
    const u = (await tx.get(ref)).data();
    if (!u || u.mailLog?.[field] === today) return null;
    tx.update(ref, { [`mailLog.${field}`]: today });
    return { ...u, uid };
  });
}

/** Lần mở app đầu tiên trong ngày (giờ VN): mail chào cho học viên + báo admin. Không ném lỗi. */
export async function onDailyVisit(uid: string, req: any) {
  try {
    const u = await claimToday(uid, 'hello');
    if (!u) return;
    const today = vnDate(), due = dueCards(u, today);
    const days = (parse(u.studyDays, []) as any[]).filter(d => typeof d === 'string').sort();
    const streak = computeStreak(days, today);
    const mailed = await sendTemplate('daily_hello', u, { streak, due: due.length, words: due.map(labelOf).filter(Boolean).slice(0, 4).join(' · ') || '—' });
    await notifyAdmin('👋 Học viên vào app lần đầu hôm nay', userLines({ ...u, streak }), {
      'Lần học gần nhất': days[days.length - 1] || 'chưa học', 'Thẻ cần ôn hôm nay': due.length,
      'Thiết bị': deviceLabel(String(req.headers?.['user-agent'] || '')), IP: String(req.ip || ''), 'Mail chào ngày mới': fmtResult(mailed, u),
    });
  } catch (e: any) { console.warn('[daily visit]', String(e?.message || e).slice(0, 120)); }
}

const MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365, 500, 1000];
/** Học viên vừa có ngày học đầu tiên hôm nay (chuỗi +1): mail chúc mừng + báo admin. Không ném lỗi. */
export async function onStudyDay(uid: string, studyDays: string[], xp?: number) {
  try {
    const u = await claimToday(uid, 'streakUp');
    if (!u) return;
    const today = vnDate(), streak = computeStreak(studyDays, today);
    const mailed = await sendTemplate('streak_up', u, { streak, due_tomorrow: dueCards(u, addDays(today, 1)).length });
    await notifyAdmin(MILESTONES.includes(streak) ? `🏆 Học viên đạt mốc chuỗi ${streak} ngày!` : `🔥 Học viên hoàn thành ngày học, chuỗi ${streak} ngày`, userLines({ ...u, streak, studyDays, ...(xp !== undefined && { xp }) }), {
      'Chuỗi trước đó': `${computeStreak(studyDays.filter(d => d !== today), addDays(today, -1))} ngày`, 'Mốc chuỗi': MILESTONES.includes(streak) ? 'có' : undefined,
      'Mail chúc mừng chuỗi': fmtResult(mailed, u),
    });
  } catch (e: any) { console.warn('[study day]', String(e?.message || e).slice(0, 120)); }
}

export function registerMailEvents(app: Express, wordLabel: (id: string) => string | undefined) {
  labelOf = wordLabel;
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
        const patch: any = { lastLoginAt: new Date().toISOString(), lastLoginDevice: label };
        let welcome = false, alert = false;
        if (!u.welcomeSent) { patch.welcomeSent = true; welcome = Date.now() - Date.parse(u.createdAt || 0) < 2 * 86_400_000; }
        const newDevice = !known.includes(key);
        if (newDevice) { patch.knownDevices = [...known, key].slice(-10); alert = known.length > 0; }
        tx.update(ref, patch);
        return { u: { ...u, uid: req.dbUser.uid }, welcome, alert, newDevice };
      });
      const ip = String(req.ip || '');
      const [welcomed, alerted] = await Promise.all([
        action?.welcome ? sendTemplate('welcome', action.u, {}) : false,
        action?.alert ? sendTemplate('login', action.u, { time: vnTime(), device: label, ip }) : false,
      ]);
      if (action) await notifyAdmin(action.welcome ? '🆕 Học viên mới đăng ký' : '🔑 Học viên đăng nhập', userLines(action.u), {
        'Thiết bị': label, 'Thiết bị mới': action.newDevice ? 'có' : 'không', IP: ip,
        'Mail cho học viên': action.welcome ? (welcomed ? 'đã gửi mail chào mừng' : 'mail chào mừng không gửi được') : action.alert ? (alerted ? 'đã gửi cảnh báo đăng nhập' : 'cảnh báo đăng nhập không gửi được') : 'không cần',
      });
      res.json({ success: true });
    } catch { res.json({ success: false }); }
  });

  // Client gọi sau khi đổi mật khẩu thành công (Firebase): token phải mới cấp (đăng nhập lại để đổi) mới gửi.
  app.post('/api/user/password-changed', requireAuth, async (req: any, res) => {
    const fresh = Date.now() / 1000 - Number(req.user?.auth_time || 0) < 600;
    if (fresh) {
      const mailed = await sendTemplate('password', req.dbUser, { time: vnTime() });
      await notifyAdmin('🔒 Học viên đổi mật khẩu', userLines(req.dbUser), { IP: String(req.ip || ''), 'Thiết bị': deviceLabel(String(req.headers['user-agent'] || '')), 'Mail cho học viên': mailed ? 'đã gửi' : 'không gửi được' });
    }
    res.json({ success: true });
  });

  // Cron Vercel (vercel.json, 13:00 UTC = 20:00 giờ VN): nhắc ôn (7 bản xoay vòng), giữ chuỗi, mất chuỗi, vắng 3 ngày, gọi quay lại (7 ngày), tổng kết tuần (Chủ nhật), hạn VIP.
  // Có CRON_SECRET (đặt trên Vercel): chỉ nhận header đúng. Chưa đặt: chỉ nhận lời gọi mang User-Agent của Vercel Cron,
  // trong đúng giờ đã hẹn (UTC), và mỗi ngày một lần (khoá trong Firestore) — gọi giả cũng chỉ chạy đúng lượt vốn sẽ chạy.
  const cronOk = async (req: any, job: string, hourUtc: number) => {
    const secret = process.env.CRON_SECRET;
    if (secret) return req.headers.authorization === `Bearer ${secret}`;
    return cronFallbackAllowed(String(req.headers['user-agent'] || ''), hourUtc) && claimCronRun(job, vnDate());
  };

  // Nhắc lần 2: ai đã nhận mail nhắc tối mà vẫn chưa học thì nhận bản gắt (7 bản xoay vòng).
  const label = (key: MailKey) => MAIL_DEFS[key]?.label || key;
  const runNag = async (batch = new MailBatch(), deadline = Date.now() + 50_000) => {
    const today = vnDate();
    let sent = 0;
    const snap = await users().where('mailLog.daily', '==', today).get();
    const todo = snap.docs.filter(d => needsNag(d.data()));
    const skipped = await runPool(todo, MAIL_CONCURRENCY, deadline, async doc => {
      const u = doc.data();
      const key = `nag_${weeklyVariant(doc.id, today)}` as MailKey;
      try {
        if (batch.add(u, label(key), await sendTemplateResult(key, { ...u, uid: doc.id }, {}))) {
          sent++;
          await doc.ref.update({ 'mailLog.nag': today });
        }
      } catch (e: any) { batch.add(u, label(key), { ok: false, reason: `lỗi máy chủ: ${String(e?.message || e).slice(0, 60)}` }); console.error('[cron nag]', doc.id, String(e?.message || e).slice(0, 120)); }
    });
    batch.unfinished += skipped;
    return { candidates: todo.length, sent, skipped };
  };

  // Tin Zalo cho học viên đã bật nhắc Zalo (thường ít người): chạy trước mail của cùng đợt để không bị hết 50 giây.
  const runZalo = async (job: ZaloJob, batch: MailBatch, deadline: number) => {
    const templateId = zaloTemplateId(job);
    if (!templateId) return null;
    const today = vnDate();
    let sent = 0;
    const snap = await users().where('zaloOn', '==', true).get();
    const todo = snap.docs.map(d => ({ doc: d, plan: zaloPlan(d.data(), job) })).filter(x => x.plan);
    const skipped = await runPool(todo, MAIL_CONCURRENCY, deadline, async ({ doc, plan }) => {
      const u = doc.data();
      try {
        const r = await sendZns(u.zaloPhone, templateId, zaloTemplateData(u, plan!), `${job}-${today}-${doc.id}`);
        if (batch.add(u, ZALO_JOB_LABEL[job], r)) {
          sent++;
          const log = { ...(u.zaloLog || {}), ...(job === 'evening' && { daily: today, kind: plan!.kind }), ...(job === 'nag' && { nag: today }), ...(job === 'dawn' && { skipped: plan!.last }) };
          await doc.ref.update({ zaloLog: log });
        }
      } catch (e: any) { batch.add(u, ZALO_JOB_LABEL[job], { ok: false, reason: `lỗi máy chủ: ${String(e?.message || e).slice(0, 60)}` }); console.error('[cron zalo]', doc.id, String(e?.message || e).slice(0, 120)); }
    });
    batch.unfinished += skipped;
    return { candidates: todo.length, sent, skipped };
  };

  const runSlot = async (slot: MailSlot, batch = new MailBatch(), deadline = Date.now() + 50_000) => {
    const today = vnDate();
    const { rate } = await jpyToVnd();
    const counts: Record<string, number> = {};
    const add = (k: string) => { counts[k] = (counts[k] || 0) + 1; };
    const snap = await users().get();
    // Gửi song song vài mail một lúc; hết giờ thì phần còn lại được chạy tiếp ở lượt cron sau (claimJob 'resume').
    const unfinished = await runPool(snap.docs, MAIL_CONCURRENCY, deadline, async doc => {
      const u = doc.data();
      const plan = planDaily(u, new Date(), slot);
      const patch: any = {};
      const balance = balanceText(u.coins, rate);
      let current = '', recorded = false;
      const record = (r: { ok: boolean; reason?: string }) => { recorded = true; return batch.add(u, current, r); };
      try {
        if (plan.vip) {
          if (plan.vip === 'expired') patch.isVip = false;
          patch.vipNotified = `${plan.vip}:${u.vipUntil}`;
          const vipKey = `vip_${plan.vip}` as MailKey;
          current = label(vipKey); recorded = false;
          if (record(await sendTemplateResult(vipKey, u, { until: untilText(u.vipUntil), days_left: daysLeft(u.vipUntil), balance }))) add(vipKey);
        }
        if (plan.learning) {
          const kind = plan.learning;
          const vars = kind === 'winback' || kind === 'absent' ? { days: plan.inactiveDays }
            : kind === 'streak_lost' ? { streak: plan.lostStreak }
            : kind === 'streak' || kind === 'skipped' ? { streak: plan.streak, due: plan.due.length }
            : { due: plan.due.length, words: plan.due.map(wordLabel).filter(Boolean).slice(0, 4).join(' · ') || '—' };
          const key = kind === 'review' ? `remind_${weeklyVariant(doc.id, today)}` as MailKey : kind;
          current = label(key); recorded = false;
          if (record(await sendTemplateResult(key, { ...u, uid: doc.id }, vars))) {
            add(key);
            const last = (parse(u.studyDays, []) as string[]).sort().pop();
            patch.mailLog = { ...(u.mailLog || {}), ...patch.mailLog, ...((kind === 'review' || kind === 'streak') && { daily: today, kind }),
              ...(kind === 'winback' && { winback: last }), ...(kind === 'skipped' && { skipped: last }), ...(kind === 'absent' && { absent: last }), ...(kind === 'streak_lost' && { lost: last }) };
          }
        }
        if (plan.weekly) {
          const days = (parse(u.studyDays, []) as string[]).filter(d => d > addDays(today, -7)).length;
          const learned = Object.keys(parse(u.vocabStatus, {}) || {}).length;
          current = label('weekly'); recorded = false;
          if (record(await sendTemplateResult('weekly', { ...u, uid: doc.id }, { days, streak: plan.streak, learned, due_tomorrow: dueCards(u, addDays(today, 1)).length, balance }))) { add('weekly'); patch.mailLog = { ...(u.mailLog || {}), ...patch.mailLog, weekly: today }; }
        }
        if (Object.keys(patch).length) await doc.ref.update(patch);
      } catch (e: any) {
        add('errors');
        // Lỗi trước khi mail kịp ghi kết quả (vd Firestore) → tính là thất bại của mail đang xử lý.
        if (current && !recorded) record({ ok: false, reason: `lỗi máy chủ: ${String(e?.message || e).slice(0, 60)}` });
        console.error('[cron mail]', doc.id, String(e?.message || e).slice(0, 120)); }
    });
    if (unfinished) { counts.skipped_timeout = unfinished; batch.unfinished += unfinished; }
    return { users: snap.size, ...counts };
  };
  // Admin bấm "Gửi ngay": gửi bản mẫu đã lưu tới tất cả (uids rỗng) hoặc các học viên được chọn.
  app.post('/api/admin/mail-templates/:key/send', requireAuth, requireAdmin, async (req: any, res) => {
    const key = req.params.key as MailKey;
    if (!SEND_NOW_KEYS.includes(key)) return res.status(400).json({ success: false, error: 'Mẫu này không gửi tay được.' });
    const uids: string[] = Array.isArray(req.body?.uids) ? req.body.uids.filter((u: any) => typeof u === 'string').slice(0, 500) : [];
    const started = Date.now();
    const sale = key === 'vip_sale' ? saleMailVars(await getVipSale()) : {};
    if (key === 'vip_sale' && !sale.percent) return res.status(400).json({ success: false, error: 'Chưa bật giảm giá VIP (Gửi khuyến mãi → Giảm giá VIP), mail sẽ hứa sai.' });
    const { rate } = await jpyToVnd();
    const docs = uids.length ? (await Promise.all(uids.map(id => users().doc(id).get()))).filter(d => d.exists) : (await users().get()).docs;
    let sent = 0, skipped = 0;
    const batch = new MailBatch();
    // shortcut: dừng sau ~50 giây (giới hạn hàm Vercel); số "chưa kịp gửi" báo lại để admin bấm gửi tiếp cho người còn lại.
    const unfinished = await runPool(docs, MAIL_CONCURRENCY, started + 50_000, async doc => {
      const u = doc.data()!;
      try { batch.add(u, label(key), await sendTemplateResult(key, { ...u, uid: doc.id }, { ...userMailVars(key, u, rate, wordLabel), ...sale }, MAIL_DEFS[key].path)) ? sent++ : skipped++; }
      catch (e: any) { skipped++; batch.add(u, label(key), { ok: false, reason: `lỗi máy chủ: ${String(e?.message || e).slice(0, 60)}` }); console.error('[send now]', doc.id, String(e?.message || e).slice(0, 120)); }
    });
    batch.unfinished = unfinished;
    await notifyMailBatch('📨 Admin bấm "Gửi ngay" mail', { Admin: req.dbUser.email, 'Mẫu': MAIL_DEFS[key].label, 'Người nhận': uids.length ? `${uids.length} học viên đã chọn` : 'tất cả học viên' }, batch);
    res.json({ success: true, total: docs.length, sent, skipped, unfinished });
  });

  // Vercel Hobby chỉ cho mỗi cron chạy 1 lần/ngày, nên vercel.json có 24 cron (mỗi giờ một cái) gọi /api/cron/tick?h=<giờ UTC>.
  // Mỗi lượt đọc giờ admin đã hẹn (Quản trị → Mail) và chạy các đợt trùng giờ Việt Nam hiện tại.
  // Dịch vụ ngoài (cron-job.org) có thể gọi mỗi phút, không kèm h: bắt buộc có CRON_SECRET (cronOk kiểm tra).
  app.get('/api/cron/tick', async (req: any, res) => {
    const h = req.query.h === undefined ? new Date().getUTCHours() : Number(req.query.h);
    if (!Number.isInteger(h) || h < 0 || h > 23 || !(await cronOk(req, `tick-${h}`, h))) return res.status(401).json({ error: 'Unauthorized' });
    const day = vnDate(), deadline = Date.now() + 50_000;
    // Đợt đến giờ + đợt hôm nay chưa gửi xong (lượt trước hết 50 giây) → chạy tiếp cho đủ học viên.
    const jobs = [...new Set([...dueJobs(await getMailSchedule(), new Date()), ...(await pendingJobs(day))])];
    const out: Record<string, unknown> = {};
    // Phát thưởng top tuần/tháng vừa kết thúc (chỉ chạy thật một lần mỗi kỳ).
    try { const settled = await settleLeaderboardRewards(); if (settled.length) { out.leaderboard = settled.map(p => p.id); await notifyAdmin('🏆 Đã phát thưởng bảng xếp hạng', settledLines(settled)); await postHonorAfterSettle(settled).catch(e => console.error('[auto honor]', e?.message || e)); } }
    catch (e: any) { out.leaderboard = { error: String(e?.message || e).slice(0, 120) }; }
    // Thông báo định kỳ (vinh danh top, khuyến mãi hàng tháng…): sau khi chốt thưởng để điền đúng top kỳ vừa xong, trước mail khuyến mãi.
    try { const a = await runAnnouncementSchedules(); if (Object.keys(a).length) out.announcements = a; }
    catch (e: any) { out.announcements = { error: String(e?.message || e).slice(0, 120) }; }
    const batch = new MailBatch(), ran: string[] = [], crashed: Record<string, string> = {};
    let left = false;
    for (const job of jobs) {
      // Mỗi đợt chỉ chạy 1 lần/ngày dù được gọi mỗi phút (trừ khi chạy tiếp phần còn lại).
      const mode = await claimJob(job, day);
      if (!mode) { out[job] = 'đã chạy hôm nay hoặc đang chạy'; continue; }
      ran.push(mode === 'resume' ? `${JOB_LABEL[job]} (chạy tiếp)` : JOB_LABEL[job]);
      const before = batch.unfinished;
      let done = true;
      try {
        if (job === 'evening' || job === 'nag' || job === 'dawn') {
          const z = await runZalo(job, batch, deadline).catch((e: any) => ({ error: String(e?.message || e).slice(0, 120) }));
          if (z) out[`zalo_${job}`] = z;
        }
        out[job] = job === 'nag' ? await runNag(batch, deadline) : await runSlot(job, batch, deadline);
        done = batch.unfinished === before;
      }
      catch (e: any) { done = false; out[job] = { error: String(e?.message || e).slice(0, 120) }; crashed[`Lỗi đợt ${JOB_LABEL[job]}`] = String(e?.message || e).slice(0, 120); }
      if (!done) left = true;
      await finishJob(job, day, done).catch(e => console.error('[cron finish]', job, e?.message || e));
    }
    // Đợt tặng quà cho mọi học viên chưa xong (admin đóng trang giữa chừng): chạy tiếp bằng thời gian còn lại.
    try { const g = await resumeGiftJobs(deadline); if (g.length) out.gifts = g.map(r => `${r.id}: ${r.status}`); }
    catch (e: any) { out.gifts = { error: String(e?.message || e).slice(0, 120) }; }
    // Mail khuyến mãi tự động (mở đợt giảm giá, đếm ngược, coupon sắp hết suất): tự báo Telegram riêng từng đợt.
    try { const p = await runPromoMail(deadline); if (Object.keys(p).length) out.promo = p; }
    catch (e: any) { out.promo = { error: String(e?.message || e).slice(0, 120) }; }
    // Việc tự động của thông báo: bài tới giờ kết thúc (hết đợt giảm giá, hết sự kiện) tự bỏ ghim; mail "Thông báo mới" còn dở thì gửi tiếp.
    try { const a = await runAnnouncementAuto(deadline); if (Object.keys(a).length) out.announcementAuto = a; }
    catch (e: any) { out.announcementAuto = { error: String(e?.message || e).slice(0, 120) }; }
    // Bảo trì hết giờ (app đã tự mở lại theo giờ) và thử thách vừa hết: chốt một lần, báo Telegram.
    try { const m = await runMaintenanceAuto(); if (m) out.maintenance = m; }
    catch (e: any) { out.maintenance = { error: String(e?.message || e).slice(0, 120) }; }
    try { const c = await runChallengeAuto(); if (Object.keys(c).length) out.challenges = c; }
    catch (e: any) { out.challenges = { error: String(e?.message || e).slice(0, 120) }; }
    // Một tin Telegram cho cả khung giờ, chỉ khi có đợt thật sự chạy (cron gọi mỗi phút không báo lặp).
    if (ran.length) await notifyMailBatch(`📬 Mail tự động khung ${(h + 7) % 24}h (giờ VN)`, { 'Đợt': ran.join(', '), ...crashed, ...(left && { 'Còn lại': 'sẽ gửi tiếp ở lượt cron kế tiếp' }) }, batch);
    res.json({ success: true, jobs, ...out });
  });
  app.get('/api/admin/mail-schedule', requireAuth, requireAdmin, async (_req, res) => res.json({ success: true, schedule: await getMailSchedule() }));
  app.post('/api/admin/mail-schedule', requireAuth, requireAdmin, async (req: any, res) => {
    try {
      const schedule = cleanSchedule(req.body);
      await firebaseDb().collection('server_settings').doc('mail-schedule').set(schedule);
      scheduleCache = null;
      res.json({ success: true, schedule });
    } catch (e: any) { res.status(503).json({ success: false, error: `Không lưu được giờ gửi: ${e?.message || e}` }); }
  });
}

// ---- Giờ gửi mail tự động (admin chỉnh, lưu Firestore server_settings/mail-schedule) ----
export type MailJob = 'dawn' | 'morning' | 'evening' | 'nag' | 'weekly';
export type MailSchedule = Record<MailJob, { hour: number; on: boolean; day?: number }>; // giờ VN 0–23; day: 0 = Chủ nhật (chỉ weekly)
export const DEFAULT_SCHEDULE: MailSchedule = {
  dawn: { hour: 6, on: true }, morning: { hour: 9, on: true }, evening: { hour: 20, on: true }, nag: { hour: 22, on: true }, weekly: { hour: 19, on: true, day: 0 },
};
const JOBS = Object.keys(DEFAULT_SCHEDULE) as MailJob[];
export function cleanSchedule(raw: any): MailSchedule {
  const int = (v: any, min: number, max: number, d: number) => Number.isInteger(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : d;
  return Object.fromEntries(JOBS.map(j => {
    const d = DEFAULT_SCHEDULE[j], r = raw?.[j] || {};
    return [j, { hour: int(r.hour, 0, 23, d.hour), on: r.on !== false, ...(j === 'weekly' && { day: int(r.day, 0, 6, d.day!) }) }];
  })) as MailSchedule;
}
let scheduleCache: { at: number; value: MailSchedule } | null = null;
export async function getMailSchedule(): Promise<MailSchedule> {
  if (scheduleCache && Date.now() - scheduleCache.at < 60_000) return scheduleCache.value;
  try { scheduleCache = { at: Date.now(), value: cleanSchedule((await firebaseDb().collection('server_settings').doc('mail-schedule').get()).data()) }; }
  catch { return DEFAULT_SCHEDULE; }
  return scheduleCache.value;
}
/** Các đợt cần chạy ở giờ hiện tại (giờ VN). Nhắc lần 2 luôn sau đợt tối trong cùng ngày. */
export function dueJobs(schedule: MailSchedule, now: Date): MailJob[] {
  const vn = new Date(now.getTime() + 7 * 3600_000);
  const hour = vn.getUTCHours(), day = vn.getUTCDay();
  return JOBS.filter(j => {
    const s = schedule[j];
    if (!s.on || s.hour !== hour) return false;
    if (j === 'weekly') return s.day === day;
    if (j === 'nag') return schedule.evening.on && schedule.evening.hour < s.hour;
    return true;
  });
}
