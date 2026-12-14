// Thử thách / sự kiện (dùng chung client + server).
// Admin tạo thử thách có mục tiêu trong một khoảng thời gian; học viên xem tiến độ ở trang chủ.
// Hoàn thành thì nhận khung avatar riêng (không bán ở cửa hàng, giữ mãi) + huy hiệu thử thách. Không cộng EXP.
import type { FillVars } from './announcementFill';
import { dm, dmy, vnClock, ymd } from './announcementFill';
import { SHOP_ITEMS } from './shop';
import { addDays } from '../utils/streak';

export type ChallengeMetric = 'xp' | 'days' | 'streak' | 'exams';
export const CHALLENGE_METRICS: Record<ChallengeMetric, { label: string; unit: string; def: number; max: number; goal: (n: number) => string }> = {
  xp: { label: 'Đạt số EXP', unit: 'EXP', def: 1000, max: 100_000, goal: n => `đạt ${n.toLocaleString('vi-VN')} EXP` },
  days: { label: 'Số ngày có học', unit: 'ngày', def: 5, max: 62, goal: n => `học đủ ${n} ngày` },
  streak: { label: 'Học liên tiếp', unit: 'ngày liên tiếp', def: 7, max: 62, goal: n => `học ${n} ngày liên tiếp` },
  exams: { label: 'Số đề thi làm', unit: 'đề', def: 5, max: 500, goal: n => `làm ${n} đề thi` },
};
export const isMetric = (v: unknown): v is ChallengeMetric => typeof v === 'string' && v in CHALLENGE_METRICS;

/** Khung thưởng thử thách (xem SHOP_ITEMS, vẽ bằng CSS trong brandTheme.css). */
export const CHALLENGE_FRAMES = ['frame_event_sakura', 'frame_event_star', 'frame_event_fire'] as const;
export const frameName = (id: string) => SHOP_ITEMS.find(i => i.id === id)?.name || id;
export const rewardLine = (frame: string) => `khung avatar "${frameName(frame)}" + huy hiệu thử thách`;

export type Challenge = {
  id: string; title: string; emoji: string; metric: ChallengeMetric; goal: number;
  startsAt: string; endsAt: string; frame: string;
  announcementId?: string; createdAt?: string; by?: string;
  /** Số học viên đã hoàn thành. */
  done?: number;
  /** Cron đã chốt (báo Telegram) sau khi hết hạn. */
  closed?: boolean;
};
export type ChallengeState = 'upcoming' | 'active' | 'ended';
/** Thử thách kèm tiến độ của một học viên. */
export type MyChallenge = Challenge & { state: ChallengeState; progress: number; doneAt?: string };
/** Huy hiệu thử thách, lưu vĩnh viễn trong app_users.challengeBadges. */
export type ChallengeBadge = { id: string; title: string; icon: string; at: string };

export const MAX_CHALLENGE_DAYS = 62;
const DAY = 86_400_000;
export const vnDayOf = (iso: string) => ymd(vnClock(new Date(iso)));
/** Số ngày (giờ VN) thử thách phủ, tính cả ngày đầu và ngày cuối. */
export const windowDays = (startsAt: string, endsAt: string) =>
  Math.round((Date.parse(vnDayOf(new Date(Date.parse(endsAt) - 1).toISOString())) - Date.parse(vnDayOf(startsAt))) / DAY) + 1;

export const goalText = (c: Pick<Challenge, 'metric' | 'goal'>) => CHALLENGE_METRICS[c.metric].goal(c.goal);
/** Tên mặc định: "Học 7 ngày liên tiếp". */
export const defaultTitle = (c: Pick<Challenge, 'metric' | 'goal'>) => { const g = goalText(c); return g[0].toUpperCase() + g.slice(1); };

export function challengeState(c: Pick<Challenge, 'startsAt' | 'endsAt'>, now = new Date()): ChallengeState {
  const t = now.getTime();
  if (t < Date.parse(c.startsAt)) return 'upcoming';
  return t < Date.parse(c.endsAt) ? 'active' : 'ended';
}

export type ChallengeInput = Pick<Challenge, 'title' | 'emoji' | 'metric' | 'goal' | 'startsAt' | 'endsAt' | 'frame'>;
/** Kiểm tra thử thách admin nhập. Bắt đầu bỏ trống hoặc đã qua = bắt đầu ngay. */
export function cleanChallenge(raw: any, now = new Date()): { error: string } | { value: ChallengeInput } {
  if (!isMetric(raw?.metric)) return { error: 'Chọn loại mục tiêu.' };
  const metric = raw.metric as ChallengeMetric, M = CHALLENGE_METRICS[metric];
  const goal = Math.round(Number(raw?.goal));
  if (!(goal >= 1 && goal <= M.max)) return { error: `Mục tiêu từ 1 đến ${M.max.toLocaleString('vi-VN')} ${M.unit}.` };
  const t = now.getTime();
  const s0 = raw?.startsAt ? Date.parse(String(raw.startsAt)) : t;
  if (!Number.isFinite(s0)) return { error: 'Giờ bắt đầu không hợp lệ.' };
  const s = Math.max(s0, t);
  if (s > t + MAX_CHALLENGE_DAYS * DAY) return { error: `Chỉ hẹn trước tối đa ${MAX_CHALLENGE_DAYS} ngày.` };
  const e = Date.parse(String(raw?.endsAt || ''));
  if (!Number.isFinite(e)) return { error: 'Chọn giờ kết thúc thử thách.' };
  if (e < s + 3_600_000) return { error: 'Thử thách phải dài ít nhất 1 giờ.' };
  if (e > s + MAX_CHALLENGE_DAYS * DAY) return { error: `Thử thách dài tối đa ${MAX_CHALLENGE_DAYS} ngày.` };
  const startsAt = new Date(s).toISOString(), endsAt = new Date(e).toISOString();
  const days = windowDays(startsAt, endsAt);
  if ((metric === 'days' || metric === 'streak') && goal > days) return { error: `Thử thách chỉ có ${days} ngày, không thể ${M.goal(goal)}.` };
  const frame = CHALLENGE_FRAMES.includes(raw?.frame) ? String(raw.frame) : CHALLENGE_FRAMES[0];
  const title = (typeof raw?.title === 'string' ? raw.title.trim().slice(0, 60) : '') || defaultTitle({ metric, goal });
  const emoji = typeof raw?.emoji === 'string' && raw.emoji.trim() ? [...raw.emoji.trim()].slice(0, 2).join('') : '🏆';
  return { value: { title, emoji, metric, goal, startsAt, endsAt, frame } };
}

const parseList = (v: unknown): any[] => { try { const a = typeof v === 'string' ? JSON.parse(v) : v; return Array.isArray(a) ? a : []; } catch { return []; } };

/**
 * Tiến độ của học viên trong khoảng thời gian thử thách (theo ngày giờ VN):
 * xp = EXP học được trong lúc thử thách chạy (máy chủ cộng vào cxp.<id> mỗi lần lưu tiến độ);
 * days = số ngày có học; streak = chuỗi ngày học liên tiếp dài nhất; exams = số lượt làm đề.
 */
export function challengeProgress(c: Pick<Challenge, 'id' | 'metric' | 'startsAt' | 'endsAt'>, user: any, now = new Date()): number {
  if (c.metric === 'xp') return Math.max(0, Number(user?.cxp?.[c.id]) || 0);
  if (now.getTime() < Date.parse(c.startsAt)) return 0;
  const from = vnDayOf(c.startsAt);
  const to = vnDayOf(new Date(Math.min(now.getTime(), Date.parse(c.endsAt) - 1)).toISOString());
  const inWindow = (d: unknown): d is string => typeof d === 'string' && d >= from && d <= to;
  if (c.metric === 'exams') {
    return parseList(user?.dailyTestResults).filter(r => inWindow(r?.date) && Number(r.total) > 0 && Number(r.score) >= 0 && Number(r.score) <= Number(r.total)).length;
  }
  const days = [...new Set(parseList(user?.studyDays).filter(inWindow))].sort();
  if (c.metric === 'days') return days.length;
  let best = 0, run = 0, prev = '';
  for (const d of days) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; }
  return best;
}

/** EXP vừa học cộng vào các thử thách EXP đang chạy. Chỉ giữ khoá của thử thách còn hiện (map không phình mãi). */
export function addChallengeXp(cxp: unknown, gain: number, activeIds: string[], keepIds: string[]): Record<string, number> | undefined {
  if (!(gain > 0) || !activeIds.length) return undefined;
  const old = cxp && typeof cxp === 'object' ? cxp as Record<string, unknown> : {};
  const out: Record<string, number> = {};
  for (const id of keepIds) if (Number(old[id]) > 0) out[id] = Number(old[id]);
  for (const id of activeIds) out[id] = (out[id] || 0) + Math.round(gain);
  return out;
}

/** Số liệu điền mẫu thông báo Sự kiện / thử thách. */
export function challengeFillVars(c: Pick<Challenge, 'metric' | 'goal' | 'startsAt' | 'endsAt' | 'frame'> | null | undefined): FillVars {
  if (!c) return {};
  const end = vnDayOf(new Date(Date.parse(c.endsAt) - 1).toISOString());
  return { event_start: dm(vnDayOf(c.startsAt)), event_end: dmy(end), challenge_goal: goalText(c), challenge_reward: rewardLine(c.frame) };
}

/** Huy hiệu hợp lệ, mới nhất trước. */
export function sortChallengeBadges(list: unknown): ChallengeBadge[] {
  if (!Array.isArray(list)) return [];
  return list.filter((b: any) => b && typeof b.id === 'string' && typeof b.title === 'string')
    .map((b: any) => ({ id: b.id, title: String(b.title).slice(0, 60), icon: typeof b.icon === 'string' ? b.icon : '🏆', at: String(b.at || '') }))
    .sort((a, b) => b.at.localeCompare(a.at));
}
