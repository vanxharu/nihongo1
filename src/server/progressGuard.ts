import { addDays, computeStreak } from '../utils/streak';
import { getPlayerLevelInfo, pointReward, roadmapReward } from '../utils/xpSystem';

// The client reports XP, coins and study days; the server only accepts believable changes so the
// leaderboard and streak cannot be set by editing requests. Decreases (e.g. a progress reset) pass.
// A full 98-question exam gives up to ~3000 XP (×streak bonus), so one save may carry several thousand.
export const MAX_XP_PER_SAVE = 6000, MAX_XP_PER_DAY = 15000;
const parseDays = (v: unknown): string[] => { try { const a = typeof v === 'string' ? JSON.parse(v) : v; return Array.isArray(a) ? a.filter(d => typeof d === 'string') : []; } catch { return []; } };

/**
 * Mỗi lần lưu mang một mã; máy khách gửi lại khi không nhận được trả lời. Mã đã thấy thì bỏ EXP của lần đó, không cộng hai lần.
 */
export function freshSaves(stored: unknown, saves: unknown, xpGain?: number): { xpGain?: number; recentSaves?: string[] } {
  if (!Array.isArray(saves) || !saves.length) return { xpGain };
  const known: string[] = Array.isArray(stored) ? stored : [];
  const fresh = new Map<string, number>();
  for (const s of saves.slice(0, 500)) {
    const id = s?.id, gain = Number(s?.xpGain) || 0;
    if (typeof id === 'string' && /^[\w-]{6,40}$/.test(id) && !known.includes(id)) fresh.set(id, Math.max(0, gain));
  }
  const total = [...fresh.values()].reduce((a, b) => a + b, 0);
  return { ...(xpGain !== undefined && { xpGain: total }), ...(fresh.size && { recentSaves: [...known, ...fresh.keys()].slice(-60) }) };
}

export function guardProgress(
  stored: { xp?: number; coins?: number; studyDays?: unknown; xpToday?: { d?: string; n?: number } },
  incoming: { xp?: number; xpGain?: number; studyDays?: unknown },
  today: string,
) {
  const out: { xp?: number; studyDays?: string[]; xpToday?: { d: string; n: number } } = {};
  const baseXp = Number(stored.xp) || 0;
  // Client gửi số EXP vừa học (xpGain) thì cộng vào số trên máy chủ, nên lần mua gợi ý hay thưởng máy chủ vừa cộng
  // không bị một lần lưu với số cũ ghi đè. Chỉ gửi xp (không có xpGain) = đặt hẳn số đó (ví dụ đặt lại tiến độ).
  if (typeof incoming.xpGain === 'number' && Number.isFinite(incoming.xpGain)) incoming = { ...incoming, xp: baseXp + Math.max(0, incoming.xpGain) };
  const usedToday = stored.xpToday?.d === today ? Number(stored.xpToday.n) || 0 : 0;
  if (typeof incoming.xp === 'number') {
    const gain = Math.min(Math.max(0, incoming.xp - baseXp), MAX_XP_PER_SAVE, Math.max(0, MAX_XP_PER_DAY - usedToday));
    out.xp = incoming.xp < baseXp ? incoming.xp : baseXp + gain;
    if (gain) out.xpToday = { d: today, n: usedToday + gain };
  }
  if (incoming.studyDays !== undefined) {
    // Only today or yesterday (streak freeze) can be added; past days already stored are kept.
    const known = new Set(parseDays(stored.studyDays));
    for (const d of parseDays(incoming.studyDays)) if (d === today || d === addDays(today, -1)) known.add(d);
    out.studyDays = [...known].sort();
  }
  return out;
}

/**
 * EXP là một số duy nhất (xp): học được bao nhiêu cộng bấy nhiêu (guardProgress), máy chủ cộng thêm thưởng mốc
 * (đủ 50 EXP/ngày, cấp mới — mỗi cấp chỉ một lần kể cả sau khi tụt cấp hay đặt lại tiến độ, chuỗi tròn 7/30 ngày,
 * một ngày lộ trình mới hoàn thành, tối đa một lần mỗi ngày). Mua gợi ý trừ thẳng vào xp nên level có thể giảm.
 * Học bài không thưởng Yên: Yên (coins) chỉ có khi nạp tiền.
 */
export function earnedPoints(
  stored: { xp?: number; studyDays?: unknown; xpToday?: { d?: string; n?: number }; yenLevel?: number; yenRoadmapDay?: string },
  accepted: { xp?: number; studyDays?: string[]; xpToday?: { d: string; n: number } },
  today: string,
  roadmap?: { checkpoint: boolean } | null,
) {
  const out: { xp?: number; yenLevel?: number; yenRoadmapDay?: string } = {};
  const storedXp = Number(stored.xp) || 0;
  const before = stored.xpToday?.d === today ? Number(stored.xpToday.n) || 0 : 0;
  const goal = before < 50 && (accepted.xpToday?.n ?? before) >= 50;
  const rewardedLevel = Math.max(Number(stored.yenLevel) || 0, getPlayerLevelInfo(storedXp).level);
  const level = getPlayerLevelInfo(accepted.xp ?? storedXp).level;
  if (rewardedLevel !== stored.yenLevel || level > rewardedLevel) out.yenLevel = Math.max(level, rewardedLevel);
  const oldStreak = computeStreak(parseDays(stored.studyDays), today);
  const newStreak = accepted.studyDays ? computeStreak(accepted.studyDays, today) : oldStreak;
  let bonus = pointReward({ goal, levelFrom: rewardedLevel, levelTo: level, streak: newStreak > oldStreak ? newStreak : 0 });
  if (roadmap && stored.yenRoadmapDay !== today) { bonus += roadmapReward(roadmap.checkpoint); out.yenRoadmapDay = today; }
  if (bonus) out.xp = Math.min(10_000_000, (accepted.xp ?? storedXp) + bonus);
  return out;
}

/** Ví cũ: Yên thưởng (không đến từ nạp tiền) đổi sang EXP theo tỉ lệ này khi chuyển sang ví mới. */
export const LEGACY_YEN_TO_POINTS = 5;
/**
 * Chuyển ví một lần: paidYen = tổng các giao dịch trong sổ ví (nạp +, mua VIP −, admin ±), kẹp trong [0, coins].
 * Phần còn lại là Yên thưởng cũ, đổi sang EXP (cộng vào xp). Không có sổ thì coi toàn bộ là Yên thưởng.
 */
export function migrateWallet(stored: { coins?: number; xp?: number }, ledgerSumYen: number) {
  const coins = Math.max(0, Number(stored.coins) || 0);
  const paid = Math.min(coins, Math.max(0, Math.round(ledgerSumYen) || 0));
  return { coins: paid, xp: Math.min(10_000_000, (Number(stored.xp) || 0) + (coins - paid) * LEGACY_YEN_TO_POINTS), walletV2: true };
}

/**
 * Gộp XP và EXP (một lần): EXP khả dụng cũ (xpPoints) cộng vào xp, từ nay chỉ còn một số EXP.
 * Đánh dấu các cấp vừa đạt nhờ gộp là đã thưởng, để không nhận thưởng lên cấp cho phần cộng dồn này.
 */
export function mergeExp(stored: { xp?: number; xpPoints?: number; yenLevel?: number }) {
  const xp = Math.min(10_000_000, Math.max(0, Number(stored.xp) || 0) + Math.max(0, Number(stored.xpPoints) || 0));
  return { xp, xpPoints: 0, yenLevel: Math.max(Number(stored.yenLevel) || 0, getPlayerLevelInfo(xp).level), expMerged: true };
}

/** Ngày lộ trình vừa hoàn thành lần đầu (so với bản đã lưu); checkpoint = ngày cuối một trong 6 chặng. */
export function newRoadmapDay(before: { completedDays?: number[] } | undefined, after: { completedDays: number[]; durationDays: number }) {
  const done = new Set(before?.completedDays || []);
  const fresh = after.completedDays.filter(d => !done.has(d));
  if (!fresh.length) return null;
  const ends = new Set([0, 1, 2, 3, 4, 5].map(i => Math.floor(((i + 1) * after.durationDays) / 6)));
  return { checkpoint: fresh.some(d => ends.has(d)) };
}

/** Kỳ xếp hạng theo giờ Việt Nam: tuần ISO bắt đầu thứ Hai ("2026-W50"), tháng "2026-12". */
export function weekKey(day: string) {
  const t = new Date(`${day}T00:00:00Z`);
  const dow = (t.getUTCDay() + 6) % 7; // 0 = thứ Hai
  t.setUTCDate(t.getUTCDate() - dow + 3); // thứ Năm cùng tuần quyết định năm ISO
  const year = t.getUTCFullYear();
  const week = 1 + Math.floor((t.getTime() - Date.UTC(year, 0, 1)) / (7 * 86_400_000));
  return `${year}-W${String(week).padStart(2, '0')}`;
}
export const monthKey = (day: string) => day.slice(0, 7);
export const previousWeekKey = (day: string) => weekKey(addDays(day, -7));
export const previousMonthKey = (day: string) => monthKey(addDays(`${monthKey(day)}-01`, -1));

/**
 * EXP tuần/tháng cho bảng xếp hạng: mỗi map chỉ giữ một khoá là kỳ hiện tại, nên Firestore sắp xếp được
 * theo `wxp.<tuần>` bằng chỉ mục một trường tự có. Chỉ cộng phần XP mà guardProgress vừa chấp nhận.
 */
export function periodXp(
  stored: { xp?: number; wxp?: Record<string, number>; mxp?: Record<string, number> },
  accepted: { xp?: number; studyDays?: string[] },
  today: string,
) {
  const gain = Math.max(0, (accepted.xp ?? (Number(stored.xp) || 0)) - (Number(stored.xp) || 0));
  const out: { wxp?: Record<string, number>; mxp?: Record<string, number>; lastStudyDay?: string } = {};
  if (gain) {
    // Giữ thêm kỳ trước để cron phát thưởng vẫn đọc được điểm tuần/tháng vừa kết thúc.
    const w = weekKey(today), pw = previousWeekKey(today), m = monthKey(today), pm = previousMonthKey(today);
    const keep = (map: Record<string, number> | undefined, cur: string, prev: string) =>
      ({ ...(Number(map?.[prev]) && { [prev]: Number(map![prev]) }), [cur]: (Number(map?.[cur]) || 0) + gain });
    out.wxp = keep(stored.wxp, w, pw);
    out.mxp = keep(stored.mxp, m, pm);
  }
  if (accepted.studyDays?.length) out.lastStudyDay = accepted.studyDays[accepted.studyDays.length - 1];
  return out;
}
