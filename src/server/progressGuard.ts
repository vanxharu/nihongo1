import { addDays, computeStreak } from '../utils/streak';
import { getPlayerLevelInfo, coinReward, roadmapReward } from '../utils/xpSystem';

// The client reports XP, coins and study days; the server only accepts believable changes so the
// leaderboard and streak cannot be set by editing requests. Decreases (e.g. a progress reset) pass.
// A full 98-question exam gives up to ~3000 XP (×streak bonus), so one save may carry several thousand.
export const MAX_XP_PER_SAVE = 6000, MAX_XP_PER_DAY = 15000;
const parseDays = (v: unknown): string[] => { try { const a = typeof v === 'string' ? JSON.parse(v) : v; return Array.isArray(a) ? a.filter(d => typeof d === 'string') : []; } catch { return []; } };

export function guardProgress(
  stored: { xp?: number; coins?: number; studyDays?: unknown; xpToday?: { d?: string; n?: number } },
  incoming: { xp?: number; studyDays?: unknown },
  today: string,
) {
  const out: { xp?: number; studyDays?: string[]; xpToday?: { d: string; n: number } } = {};
  const baseXp = Number(stored.xp) || 0;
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
 * Yên (ví, có thể nạp bằng tiền thật) chỉ do máy chủ cộng: client không được gửi số dư.
 * Thưởng theo mốc, tính từ hồ sơ đã lưu và phần tiến độ vừa được guardProgress chấp nhận:
 * đủ 50 XP/ngày, lên cấp (mỗi cấp chỉ một lần, kể cả sau khi đặt lại tiến độ), chuỗi tròn 7/30 ngày,
 * và một ngày lộ trình mới hoàn thành (tối đa một lần mỗi ngày).
 */
export function earnedYen(
  stored: { xp?: number; coins?: number; studyDays?: unknown; xpToday?: { d?: string; n?: number }; yenLevel?: number; yenRoadmapDay?: string },
  accepted: { xp?: number; studyDays?: string[]; xpToday?: { d: string; n: number } },
  today: string,
  roadmap?: { checkpoint: boolean } | null,
) {
  const out: { coins?: number; yenLevel?: number; yenRoadmapDay?: string } = {};
  const before = stored.xpToday?.d === today ? Number(stored.xpToday.n) || 0 : 0;
  const goal = before < 50 && (accepted.xpToday?.n ?? before) >= 50;
  const rewardedLevel = Math.max(Number(stored.yenLevel) || 0, getPlayerLevelInfo(Number(stored.xp) || 0).level);
  const level = getPlayerLevelInfo(accepted.xp ?? (Number(stored.xp) || 0)).level;
  if (rewardedLevel !== stored.yenLevel || level > rewardedLevel) out.yenLevel = Math.max(level, rewardedLevel);
  const oldStreak = computeStreak(parseDays(stored.studyDays), today);
  const newStreak = accepted.studyDays ? computeStreak(accepted.studyDays, today) : oldStreak;
  let gain = coinReward({ goal, levelUp: level > rewardedLevel, streak: newStreak > oldStreak ? newStreak : 0 });
  if (roadmap && stored.yenRoadmapDay !== today) { gain += roadmapReward(roadmap.checkpoint); out.yenRoadmapDay = today; }
  if (gain) out.coins = (Number(stored.coins) || 0) + gain;
  return out;
}

/** Ngày lộ trình vừa hoàn thành lần đầu (so với bản đã lưu); checkpoint = ngày cuối một trong 6 chặng. */
export function newRoadmapDay(before: { completedDays?: number[] } | undefined, after: { completedDays: number[]; durationDays: number }) {
  const done = new Set(before?.completedDays || []);
  const fresh = after.completedDays.filter(d => !done.has(d));
  if (!fresh.length) return null;
  const ends = new Set([0, 1, 2, 3, 4, 5].map(i => Math.floor(((i + 1) * after.durationDays) / 6)));
  return { checkpoint: fresh.some(d => ends.has(d)) };
}
