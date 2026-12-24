import type { Express } from 'express';
import { FieldPath, FieldValue } from 'firebase-admin/firestore';
import { firebaseDb } from './firebaseStore';
import { requireAuth, requireAdmin, verifiedToken } from '../middleware/auth';
import { vnDate, addDays } from '../utils/streak';
import { weekKey, monthKey, previousWeekKey, previousMonthKey } from './progressGuard';
import { SHOP_ITEMS } from '../data/shop';
import { maskName, type OvertakeAlert } from '../data/activity';
import { recordActivity, getSettings } from './activityFeed';
import {
  BOARD_TABS, RANK_REWARD_FRAMES, RANK_TITLE, publicName, periodLabel, type BoardTab, type BoardEntry, type RewardKind,
} from '../data/leaderboard';

const users = () => firebaseDb().collection('app_users');
/** Kỳ đầu tiên có dữ liệu EXP tuần/tháng (bảng xếp hạng ra mắt 13/12/2026). */
export const FIRST_WEEK = '2026-W50', FIRST_MONTH = '2026-12';
const frameName = (id: string) => SHOP_ITEMS.find(i => i.id === id)?.name || id;
/** Phần thưởng của một hạng: khung avatar riêng + huy hiệu (không có EXP hay ngày VIP). */
export const rewardText = (kind: RewardKind, rank: number, period?: string) =>
  `khung "${frameName(RANK_REWARD_FRAMES[kind][rank - 1])}" + huy hiệu ${RANK_TITLE[rank - 1]}${period ? ` ${periodLabel(kind, period)}` : ` ${kind === 'week' ? 'tuần' : 'tháng'}`}`;
/** Nội dung tin Telegram: từng kỳ, từng người nhận, hạng, điểm và phần thưởng. */
export function settledLines(settled: SettledPeriod[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of settled) {
    const title = `${p.kind === 'week' ? 'Tuần' : 'Tháng'} ${p.period}`;
    out[title] = p.winners.length
      ? '\n' + p.winners.map(w => `#${w.rank} ${w.name}${w.email ? ` (${w.email})` : ''}: ${w.score.toLocaleString('vi-VN')} EXP → ${w.reward}`).join('\n')
      : 'không có ai có điểm, không phát thưởng';
  }
  return out;
}
const TOP = 50;
const FIELDS = ['uid', 'email', 'name', 'avatar', 'targetLevel', 'xp', 'streak', 'isVip', 'wxp', 'mxp', 'lastStudyDay', 'lastSeenAt', 'hideFromLeaderboard', 'equipped', 'rankBadges'];

/** Trường Firestore dùng để xếp hạng mỗi tab, cho kỳ chứa ngày `day` (giờ Việt Nam). */
export function boardField(tab: BoardTab, day = vnDate()): string | FieldPath {
  if (tab === 'week') return new FieldPath('wxp', weekKey(day));
  if (tab === 'month') return new FieldPath('mxp', monthKey(day));
  return tab === 'streak' ? 'streak' : 'xp';
}
export function scoreOf(u: any, tab: BoardTab, day = vnDate()): number {
  if (tab === 'week') return Number(u.wxp?.[weekKey(day)]) || 0;
  if (tab === 'month') return Number(u.mxp?.[monthKey(day)]) || 0;
  if (tab === 'streak') return liveStreak(u, day);
  return Number(u.xp) || 0;
}
/** Chuỗi đã đứt (không học hôm nay hoặc hôm qua) tính là 0 dù hồ sơ chưa được cập nhật lại. */
export const liveStreak = (u: any, day = vnDate()) => (u.lastStudyDay && u.lastStudyDay >= addDays(day, -1) ? Number(u.streak) || 0 : 0);

/** Top của một kỳ: người ẩn mình và người chưa có điểm bị bỏ qua. Đọc dư một chút để bù người bị lọc. */
async function topOf(tab: BoardTab, day: string, limit = TOP) {
  // Chuỗi: hồ sơ của người đã nghỉ vẫn giữ số chuỗi cũ, xếp theo số đó thì họ chiếm hết chỗ của người đang học.
  // shortcut: đọc mọi người học từ hôm qua, đổi sang trường chuỗi do cron cập nhật khi có vài nghìn người mỗi ngày.
  const query = tab === 'streak' ? users().where('lastStudyDay', '>=', addDays(day, -1)) : users().orderBy(boardField(tab, day), 'desc').limit(limit + 30);
  const snap = await query.select(...FIELDS).get();
  return snap.docs.map(d => ({ ...d.data(), uid: d.data().uid || d.id }))
    .filter((u: any) => !u.hideFromLeaderboard && scoreOf(u, tab, day) > 0)
    .sort((a, b) => scoreOf(b, tab, day) - scoreOf(a, tab, day))
    .slice(0, limit);
}

/** Top 3 hiện tại của bảng tuần/tháng (tên công khai + điểm), để tự điền thông báo vinh danh. */
export const liveTop3 = async (kind: 'week' | 'month', day = vnDate()) =>
  (await topOf(kind, day, 3)).map((u: any) => ({ name: publicName(u), score: scoreOf(u, kind, day) }));

const toEntry = (u: any, tab: BoardTab, day: string, rank: number, champions: Record<string, string>): BoardEntry => ({
  id: u.uid, rank, name: publicName(u), avatar: listAvatar(u), level: u.targetLevel || 'N5',
  score: scoreOf(u, tab, day), xp: Number(u.xp) || 0, streak: liveStreak(u, day), isVip: !!u.isVip,
  lastSeenAt: u.lastSeenAt || null, ...(champions[u.uid] && { badge: champions[u.uid] }),
  ...(typeof u.equipped?.frame === 'string' && { frame: u.equipped.frame }),
  ...(Array.isArray(u.rankBadges) && u.rankBadges.length && { badges: u.rankBadges.length }),
});

/** Ảnh tải lên (data URL, tới vài trăm KB) không nhúng vào danh sách: trỏ tới /api/leaderboard/avatar/:uid. */
const listAvatar = (u: any) => (typeof u.avatar === 'string' && u.avatar.startsWith('data:image/') ? `/api/leaderboard/avatar/${encodeURIComponent(u.uid)}` : u.avatar || '🎓');

/** Huy hiệu cho người vừa thắng kỳ trước (tuần và tháng), đọc từ sổ phát thưởng. */
async function lastChampions(day: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const docs = await firebaseDb().getAll(
    firebaseDb().collection('leaderboard_rewards').doc(`month-${previousMonthKey(day)}`),
    firebaseDb().collection('leaderboard_rewards').doc(`week-${previousWeekKey(day)}`),
  ).catch(() => []);
  for (const doc of docs) for (const w of (doc.data()?.winners || []) as any[]) out[w.uid] = `${RANK_TITLE[w.rank - 1]} ${doc.id.startsWith('week') ? 'tuần trước' : 'tháng trước'}`;
  return out;
}

const cache = new Map<string, { at: number; value: any }>();
const TTL = 60_000;
async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;
  const value = await load();
  cache.set(key, { at: Date.now(), value });
  return value;
}
export const clearLeaderboardCache = () => cache.clear();

/**
 * Phát thưởng kỳ vừa kết thúc, đúng một lần (sổ leaderboard_rewards/{kỳ} được tạo trong transaction).
 * Top 1-3 mỗi kỳ (tuần, tháng) nhận khung avatar riêng theo hạng (giữ mãi, tự đeo nếu chưa đeo khung nào)
 * và huy hiệu ghi hạng + kỳ. Không cộng EXP hay ngày VIP.
 */
export type SettledPeriod = { id: string; kind: 'week' | 'month'; period: string; winners: { uid: string; rank: number; score: number; name: string; email?: string; reward: string }[] };
export async function settleLeaderboardRewards(today = vnDate()): Promise<SettledPeriod[]> {
  const done: SettledPeriod[] = [];
  for (const kind of ['week', 'month'] as const) {
    const period = kind === 'week' ? previousWeekKey(today) : previousMonthKey(today);
    // Kỳ kết thúc trước khi có bảng xếp hạng (chưa ai có điểm kỳ đó): không chốt, không báo.
    if (period < (kind === 'week' ? FIRST_WEEK : FIRST_MONTH)) continue;
    const ref = firebaseDb().collection('leaderboard_rewards').doc(`${kind}-${period}`);
    if ((await ref.get()).exists) continue;
    // Đọc điểm của kỳ trước: lấy một ngày nằm trong kỳ đó.
    const dayInPeriod = kind === 'week' ? addDays(today, -7) : addDays(`${monthKey(today)}-01`, -1);
    const winners = (await topOf(kind, dayInPeriod, 3)).map((u: any, i) => ({ uid: u.uid, rank: i + 1, score: scoreOf(u, kind, dayInPeriod), name: publicName(u), email: u.email || '', reward: rewardText(kind, i + 1, period) }));
    const claimed = await firebaseDb().runTransaction(async tx => {
      if ((await tx.get(ref)).exists) return false;
      const snaps = await Promise.all(winners.map(w => tx.get(users().doc(w.uid))));
      tx.create(ref, { kind, period, winners: winners.map(({ email, ...w }) => w), at: new Date().toISOString() });
      snaps.forEach((s, i) => {
        const u = s.data(); if (!u) return;
        const w = winners[i];
        const frame = RANK_REWARD_FRAMES[kind][w.rank - 1];
        const patch: any = {
          rankReward: { kind, period, rank: w.rank, frame, at: new Date().toISOString(), seen: false },
          ownedItems: FieldValue.arrayUnion(frame),
          rankBadges: FieldValue.arrayUnion({ kind, period, rank: w.rank }),
        };
        if (!u.equipped?.frame) patch['equipped.frame'] = frame;
        tx.update(s.ref, patch);
      });
      return true;
    });
    if (claimed) done.push({ id: `${kind}-${period}`, kind, period, winners });
  }
  if (done.length) clearLeaderboardCache();
  return done;
}

// Streak không sửa ở đây: nó luôn được tính lại từ ngày học khi học viên mở app.
const BULK_FIELDS = ['weekXp', 'monthXp', 'xp', 'lastSeenAt', 'hideFromLeaderboard'] as const;
/** Kiểm tra phần admin muốn sửa hàng loạt; trả về null nếu không có gì hợp lệ. */
export function bulkPatch(set: any, now = new Date()): Record<string, any> | null {
  const day = vnDate(now);
  const out: Record<string, any> = {};
  const num = (v: any) => (v === '' || v === null || v === undefined ? undefined : Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 10_000_000 ? Math.round(Number(v)) : NaN);
  for (const key of BULK_FIELDS) {
    const v = set?.[key];
    if (v === undefined || v === '' || v === null) continue;
    if (key === 'hideFromLeaderboard') { if (typeof v === 'boolean') out.hideFromLeaderboard = v; else return null; continue; }
    if (key === 'lastSeenAt') { const t = new Date(v); if (Number.isNaN(t.getTime()) || t.getTime() > now.getTime() + 60_000) return null; out.lastSeenAt = t.toISOString(); continue; }
    const n = num(v); if (Number.isNaN(n)) return null;
    if (key === 'weekXp') out[`wxp.${weekKey(day)}`] = n;
    else if (key === 'monthXp') out[`mxp.${monthKey(day)}`] = n;
    else out.xp = n;
  }
  return Object.keys(out).length ? out : null;
}

export function registerLeaderboard(app: Express) {
  // Công khai: chỉ top và các trường hiển thị. Đăng nhập thì kèm hạng của chính mình.
  app.get('/api/leaderboard', async (req: any, res) => {
    const tab: BoardTab = BOARD_TABS.includes(req.query.tab) ? req.query.tab : 'week';
    const day = vnDate();
    try {
      const board = await cached(`${tab}:${day}`, async () => {
        const [top, champions] = await Promise.all([topOf(tab, day), lastChampions(day)]);
        return top.map((u, i) => toEntry(u, tab, day, i + 1, champions));
      });
      let me: any = null;
      const token = await verifiedToken(req).catch(() => null);
      if (token?.uid) {
        const u = (await users().doc(token.uid).get()).data();
        if (u) {
          const score = scoreOf(u, tab, day);
          const inTop = board.find((e: BoardEntry) => e.id === token.uid);
          const ahead = inTop || !score || tab === 'streak' ? null : (await users().where(boardField(tab, day), '>', score).count().get()).data().count;
          me = { score, rank: inTop?.rank ?? (ahead === null ? null : ahead + 1), hidden: !!u.hideFromLeaderboard, reward: u.rankReward || null };
        }
      }
      const period = tab === 'week' ? weekKey(day) : tab === 'month' ? monthKey(day) : null;
      res.setHeader('Cache-Control', 'no-store');
      res.json({ success: true, tab, period, endsAt: periodEnd(tab, day), rewards: { week: RANK_REWARD_FRAMES.week.map(frameName), month: RANK_REWARD_FRAMES.month.map(frameName) }, leaderboard: board, me });
    } catch (e: any) {
      console.error('[leaderboard]', String(e?.message || e).slice(0, 200));
      res.status(503).json({ success: false, error: 'Chưa tải được bảng xếp hạng, hãy thử lại.' });
    }
  });

  // Ảnh đại diện tải lên của người trên bảng (người ẩn mình thì không trả về).
  app.get('/api/leaderboard/avatar/:uid', async (req, res) => {
    const u = (await users().doc(String(req.params.uid).slice(0, 128)).get().catch(() => null))?.data();
    const m = typeof u?.avatar === 'string' && !u.hideFromLeaderboard ? /^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/.exec(u.avatar) : null;
    if (!m) return res.status(404).end();
    res.setHeader('Content-Type', m[1]);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(Buffer.from(m[2], 'base64'));
  });

  // Học viên tự ẩn/hiện mình trên bảng (khi ẩn thì không nhận thưởng top).
  app.post('/api/leaderboard/visibility', requireAuth, async (req: any, res) => {
    if (typeof req.body?.hidden !== 'boolean') return res.status(400).json({ success: false });
    await users().doc(req.dbUser.uid).update({ hideFromLeaderboard: req.body.hidden });
    clearLeaderboardCache();
    res.json({ success: true, hidden: req.body.hidden });
  });

  // Thông báo riêng "X đã vượt mặt bạn" (trình duyệt hỏi cùng nhịp với bảng tin).
  app.get('/api/user/alerts', requireAuth, async (req: any, res) => {
    try { res.set('Cache-Control', 'no-store'); res.json({ success: true, overtaken: await takeOvertakeAlert(req.dbUser.uid) }); }
    catch { res.json({ success: true, overtaken: null }); }
  });

  // Học viên đã xem thông báo thưởng top.
  app.post('/api/leaderboard/reward-seen', requireAuth, async (req: any, res) => {
    await users().doc(req.dbUser.uid).update({ 'rankReward.seen': true }).catch(() => {});
    res.json({ success: true });
  });

  // Admin: danh sách đầy đủ (kể cả người ẩn) để chọn và sửa hàng loạt.
  app.get('/api/admin/leaderboard', requireAuth, requireAdmin, async (_req, res) => {
    const day = vnDate();
    const snap = await users().select(...FIELDS).get();
    res.json({ success: true, week: weekKey(day), month: monthKey(day), users: snap.docs.map(d => {
      const u: any = { ...d.data(), uid: d.data().uid || d.id };
      return { uid: u.uid, name: publicName(u), email: u.email || '', avatar: u.avatar || '', xp: Number(u.xp) || 0, weekXp: scoreOf(u, 'week', day), monthXp: scoreOf(u, 'month', day), streak: liveStreak(u, day), lastSeenAt: u.lastSeenAt || null, hidden: !!u.hideFromLeaderboard };
    }) });
  });
  app.post('/api/admin/leaderboard/bulk', requireAuth, requireAdmin, async (req: any, res) => {
    const uids: string[] = Array.isArray(req.body?.uids) ? [...new Set<string>(req.body.uids.filter((x: any) => typeof x === 'string' && x.length <= 128))] : [];
    if (!uids.length || uids.length > 500) return res.status(400).json({ success: false, error: 'Chọn từ 1 đến 500 học viên.' });
    const patch = bulkPatch(req.body?.set);
    if (!patch) return res.status(400).json({ success: false, error: 'Giá trị không hợp lệ hoặc chưa nhập gì để sửa.' });
    const batch = firebaseDb().batch();
    const refs = await firebaseDb().getAll(...uids.map(uid => users().doc(uid)));
    let updated = 0;
    for (const ref of refs) if (ref.exists) { batch.update(ref.ref, patch); updated++; }
    await batch.commit();
    clearLeaderboardCache();
    res.json({ success: true, updated });
  });
}

/** Thời điểm kỳ hiện tại kết thúc (00:00 giờ Việt Nam của ngày đầu kỳ sau), để hiện đếm ngược. */
export function periodEnd(tab: BoardTab, day = vnDate()): string | null {
  let next: string;
  if (tab === 'week') { const dow = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7; next = addDays(day, 7 - dow); }
  else if (tab === 'month') { const [y, m] = day.split('-').map(Number); next = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`; }
  else return null;
  return new Date(`${next}T00:00:00+07:00`).toISOString();
}

const alerts = () => firebaseDb().collection('user_alerts');
/** Không báo lại cùng một hạng top (hoặc thấp hơn) cho cùng một người trong khoảng này, để lên xuống liên tục không thành spam. */
export const RANK_TOAST_COOLDOWN_MS = 6 * 3600_000;
/** Mỗi lần lưu chỉ báo tối đa chừng này người bị vượt. */
const MAX_OVERTAKEN = 20;

/** Có nên đăng "X vừa lên top N" không: mới vào top 3 hoặc lên hạng cao hơn, và chưa báo hạng đó gần đây. */
export function shouldToastRank(oldRank: number, newRank: number, last: { rank?: number; at?: string } | undefined, now = Date.now()) {
  if (newRank > 3 || newRank >= oldRank) return false;
  const recent = last?.at && now - new Date(last.at).getTime() < RANK_TOAST_COOLDOWN_MS;
  return !(recent && Number(last!.rank) <= newRank);
}

/**
 * Sau khi một học viên được cộng EXP tuần (before → after): báo công khai nếu họ vừa lên top 1-3,
 * và báo riêng cho từng người vừa bị họ vượt. Người ẩn khỏi bảng không gây ra và không nhận thông báo.
 * Không bao giờ làm hỏng việc lưu tiến độ.
 */
export async function onWeekGain(user: any, before: number, after: number, day = vnDate()) {
  try {
    if (!(after > before) || user?.hideFromLeaderboard) return;
    const field = boardField('week', day);
    const settings = await getSettings();
    const [aboveOld, aboveNew] = await Promise.all([
      users().where(field, '>', before).count().get(),
      users().where(field, '>', after).count().get(),
    ]);
    // aboveOld đã gồm chính người này (điểm mới > điểm cũ).
    const oldRank = before > 0 ? aboveOld.data().count : Infinity;
    const newRank = aboveNew.data().count + 1;
    if (shouldToastRank(oldRank, newRank, user.lastRankToast)) {
      await recordActivity(user, { kind: 'rank', rank: newRank });
      await users().doc(user.uid).update({ lastRankToast: { rank: newRank, at: new Date().toISOString() } });
    }
    if (!settings.overtakeAlerts || before <= 0) return;
    // Người vừa bị vượt: điểm nằm giữa điểm cũ và điểm mới.
    const passed = (await users().where(field, '>=', before).where(field, '<', after).limit(MAX_OVERTAKEN + 10).select('uid', 'hideFromLeaderboard').get())
      .docs.filter(d => d.id !== user.uid && !d.data().hideFromLeaderboard).slice(0, MAX_OVERTAKEN);
    if (!passed.length) return;
    const by = user.hideActivity ? '' : maskName(user.name || String(user.email || '').split('@')[0]);
    const at = new Date().toISOString();
    await firebaseDb().runTransaction(async tx => {
      const refs = passed.map(d => alerts().doc(d.id));
      const snaps = await tx.getAll(...refs);
      snaps.forEach((snap, i) => {
        const prev = snap.data() as (OvertakeAlert & { seen?: boolean }) | undefined;
        // Chưa xem thì gộp: "X và 2 người khác vừa vượt mặt bạn" (hạng hiện tại tính lúc học viên đọc).
        const count = prev && !prev.seen ? (Number(prev.count) || 1) + 1 : 1;
        tx.set(refs[i], { uid: passed[i].id, at, by, count, rank: null, seen: false });
      });
    });
  } catch (e) { console.error('[leaderboard alerts]', e); }
}

/** Thông báo "bị vượt mặt" chưa xem của học viên (đọc xong thì đánh dấu đã xem), kèm hạng hiện tại trên bảng tuần. */
export async function takeOvertakeAlert(uid: string, day = vnDate()): Promise<OvertakeAlert | null> {
  const ref = alerts().doc(uid);
  const a = (await ref.get()).data();
  if (!a || a.seen) return null;
  await ref.update({ seen: true });
  const me = (await users().doc(uid).get()).data();
  const score = me ? scoreOf(me, 'week', day) : 0;
  const rank = score > 0 ? (await users().where(boardField('week', day), '>', score).count().get()).data().count + 1 : null;
  return { at: a.at, by: a.by || '', count: Number(a.count) || 1, rank };
}
