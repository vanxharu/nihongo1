import type { Express } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { firebaseDb } from './firebaseStore';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { notifyAdmin } from './telegram';
import { endAnnouncement, postModeAnnouncement } from './announcementAuto';
import { vnWhen } from '../data/maintenance';
import {
  type Challenge, type ChallengeInput, type MyChallenge, challengeFillVars, challengeProgress, challengeState, cleanChallenge, goalText, rewardLine,
} from '../data/challenges';

// Thử thách, lưu ở challenges/{id}. Liên kết hai chiều với mẫu thông báo "Sự kiện / thử thách":
// - Đăng mẫu có tick "Tạo thử thách thật" → createChallenge (announcementAuto.applyAuto), bài tự kết thúc khi hết thử thách.
// - Tạo ở trang Quản trị → Bảo trì & thử thách (có tick "Đăng thông báo") → tự đăng bài từ mẫu + mail.
// - Kết thúc sớm → bài đi kèm tự kết thúc. Hết hạn → cron chốt, báo Telegram số người hoàn thành.
// Học viên: app_users.cxp.<id> = EXP học được trong lúc thử thách chạy (cộng khi lưu tiến độ);
// hoàn thành → challengeDone.<id>, khung trong ownedItems (tự đeo nếu chưa đeo khung nào), huy hiệu trong challengeBadges.
const col = () => firebaseDb().collection('challenges');
const users = () => firebaseDb().collection('app_users');
const fail = (res: any, status: number, error: string) => res.status(status).json({ success: false, error });
/** Học viên còn thấy thử thách (và nhận thưởng nếu đã đủ) đến 3 ngày sau khi hết; thấy trước 7 ngày khi sắp bắt đầu. */
const SHOW_AFTER = 3 * 86_400_000, SHOW_BEFORE = 7 * 86_400_000;

const toChallenge = (d: any): Challenge => {
  const v = d.data();
  return {
    id: d.id, title: String(v.title || ''), emoji: String(v.emoji || '🏆'), metric: v.metric, goal: Number(v.goal) || 1,
    startsAt: String(v.startsAt), endsAt: String(v.endsAt), frame: String(v.frame || ''),
    ...(v.announcementId && { announcementId: String(v.announcementId) }), ...(v.createdAt && { createdAt: String(v.createdAt) }),
    ...(v.by && { by: String(v.by) }), done: Number(v.done) || 0, ...(v.closed && { closed: true }),
  };
};

let cache: { at: number; value: Challenge[] } | null = null;
/** Thử thách chưa hết hoặc mới hết trong 30 ngày (cache 30 giây). */
export async function recentChallenges(): Promise<Challenge[]> {
  if (!cache || Date.now() - cache.at > 30_000) {
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
    cache = { at: Date.now(), value: (await col().where('endsAt', '>=', since).get()).docs.map(toChallenge).sort((a, b) => a.startsAt.localeCompare(b.startsAt)) };
  }
  return cache.value;
}
const dropCache = () => { cache = null; };

/** Id thử thách đang chạy và id còn hiện cho học viên (cho cxp khi lưu tiến độ). */
export async function challengeIdsForXp(now = new Date()): Promise<{ active: string[]; keep: string[] }> {
  const list = await recentChallenges();
  const shown = list.filter(c => Date.parse(c.endsAt) + SHOW_AFTER > now.getTime());
  return { active: shown.filter(c => c.metric === 'xp' && challengeState(c, now) === 'active').map(c => c.id), keep: shown.map(c => c.id) };
}

export async function createChallenge(input: ChallengeInput, by: string, announcementId?: string): Promise<Challenge> {
  const ref = col().doc();
  const row = { ...input, by, createdAt: new Date().toISOString(), done: 0, ...(announcementId && { announcementId }) };
  await ref.set(row);
  dropCache();
  await notifyAdmin('🏆 Đã tạo thử thách', { Admin: by, 'Thử thách': `${input.emoji} ${input.title}`, 'Mục tiêu': goalText(input), 'Từ': vnWhen(input.startsAt), 'Đến': vnWhen(input.endsAt), 'Thưởng': rewardLine(input.frame) }).catch(() => {});
  return { id: ref.id, ...row };
}

/** Kết thúc sớm (đã chạy) hoặc xoá (chưa bắt đầu). Bài đi kèm tự kết thúc. */
export async function endChallenge(id: string, by: string): Promise<'ended' | 'deleted' | null> {
  const ref = col().doc(id), snap = await ref.get();
  if (!snap.exists) return null;
  const c = toChallenge(snap), now = new Date();
  let out: 'ended' | 'deleted';
  if (challengeState(c, now) === 'upcoming') { await ref.delete(); out = 'deleted'; }
  else if (challengeState(c, now) === 'active') { await ref.update({ endsAt: now.toISOString() }); out = 'ended'; }
  else return null;
  dropCache();
  if (c.announcementId) await endAnnouncement(c.announcementId, out === 'deleted' ? 'admin huỷ thử thách' : 'admin kết thúc thử thách sớm').catch(() => {});
  await notifyAdmin(out === 'deleted' ? '🗑️ Huỷ thử thách' : '⏹️ Kết thúc thử thách sớm', { Admin: by, 'Thử thách': c.title, 'Đã hoàn thành': `${c.done || 0} học viên` }).catch(() => {});
  return out;
}

/** Admin xoá bài của thử thách: thử thách vẫn chạy, chỉ bỏ liên kết. Trả true nếu có thử thách đang chạy / sắp chạy. */
export async function unlinkChallengeAnnouncement(id: string): Promise<boolean> {
  const snap = await col().where('announcementId', '==', id).get();
  if (snap.empty) return false;
  await Promise.all(snap.docs.map(d => d.ref.update({ announcementId: FieldValue.delete() })));
  dropCache();
  return snap.docs.some(d => challengeState(toChallenge(d)) !== 'ended');
}

/** Thử thách học viên đang thấy kèm tiến độ; ai đủ mục tiêu thì phát thưởng (một lần, trong transaction). */
export async function myChallenges(uid: string, now = new Date()): Promise<{ list: MyChallenge[]; earned: MyChallenge[] }> {
  const shown = (await recentChallenges()).filter(c => Date.parse(c.startsAt) - SHOW_BEFORE <= now.getTime() && Date.parse(c.endsAt) + SHOW_AFTER > now.getTime());
  if (!shown.length) return { list: [], earned: [] };
  const userRef = users().doc(uid);
  let u: any = (await userRef.get()).data() || {};
  const fresh = new Set<string>();
  for (const c of shown) {
    if (u.challengeDone?.[c.id] || challengeState(c, now) === 'upcoming' || challengeProgress(c, u, now) < c.goal) continue;
    const at = now.toISOString();
    const won = await firebaseDb().runTransaction(async tx => {
      const s = await tx.get(userRef), v = s.data();
      if (!v || v.challengeDone?.[c.id] || challengeProgress(c, v, now) < c.goal) return false;
      tx.update(userRef, {
        [`challengeDone.${c.id}`]: at,
        ownedItems: FieldValue.arrayUnion(c.frame),
        challengeBadges: FieldValue.arrayUnion({ id: c.id, title: c.title, icon: c.emoji, at }),
        ...(!v.equipped?.frame && { 'equipped.frame': c.frame }),
      });
      tx.update(col().doc(c.id), { done: FieldValue.increment(1) });
      return true;
    });
    if (won) { u = { ...u, challengeDone: { ...(u.challengeDone || {}), [c.id]: at } }; fresh.add(c.id); dropCache(); }
  }
  const list = shown.map(c => {
    const doneAt = u.challengeDone?.[c.id];
    return { ...c, by: undefined, announcementId: undefined, state: challengeState(c, now), progress: challengeProgress(c, u, now), ...(doneAt && { doneAt: String(doneAt) }) } as MyChallenge;
  });
  return { list, earned: list.filter(c => fresh.has(c.id)) };
}

/** Cron: thử thách vừa hết → chốt một lần, báo Telegram số người hoàn thành. */
export async function runChallengeAuto(now = new Date()): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const c of await recentChallenges()) {
    if (c.closed || Date.parse(c.endsAt) > now.getTime()) continue;
    try {
      await col().doc(c.id).update({ closed: true });
      out[c.id] = `đã chốt: ${c.done || 0} người hoàn thành`;
      await notifyAdmin('🏁 Thử thách đã kết thúc', { 'Thử thách': `${c.emoji} ${c.title}`, 'Mục tiêu': goalText(c), 'Hoàn thành': `${c.done || 0} học viên` }).catch(() => {});
    } catch (e: any) { out[c.id] = `lỗi: ${String(e?.message || e).slice(0, 80)}`; }
  }
  if (Object.keys(out).length) dropCache();
  return out;
}

export function registerChallenges(app: Express) {
  app.get('/api/challenges', requireAuth, async (req: any, res) => {
    res.set('Cache-Control', 'no-store');
    try { const r = await myChallenges(req.dbUser.uid); res.json({ success: true, challenges: r.list, earned: r.earned.map(c => c.id) }); }
    catch (e) { console.error('[challenges]', e); fail(res, 503, 'Không tải được thử thách.'); }
  });

  app.get('/api/admin/challenges', requireAuth, requireAdmin, async (_req, res) => {
    dropCache();
    try { res.json({ success: true, challenges: (await recentChallenges()).map(c => ({ ...c, state: challengeState(c) })) }); }
    catch (e) { console.error('[admin challenges]', e); fail(res, 503, 'Không tải được thử thách.'); }
  });

  // Tạo thử thách; announce: tự đăng bài từ mẫu "Sự kiện / thử thách" (mail tuỳ chọn), bài tự kết thúc khi hết thử thách.
  app.post('/api/admin/challenges', requireAuth, requireAdmin, async (req: any, res) => {
    const by = req.dbUser.email || req.dbUser.uid;
    try {
      const parsed = cleanChallenge(req.body);
      if ('error' in parsed) return fail(res, 400, parsed.error);
      let announcementId: string | undefined, warn: string | undefined;
      if (req.body?.announce === true) {
        const r = await postModeAnnouncement('event', challengeFillVars(parsed.value), { mail: req.body?.mail === true, endsAt: parsed.value.endsAt }, by);
        if ('error' in r) warn = r.error; else announcementId = r.id;
      }
      const c = await createChallenge(parsed.value, by, announcementId);
      res.json({ success: true, challenge: { ...c, state: challengeState(c) }, ...(warn && { warn }) });
    } catch (e: any) { console.error('[admin challenges create]', e); fail(res, 503, `Không tạo được thử thách: ${String(e?.message || e).slice(0, 120)}`); }
  });

  app.post('/api/admin/challenges/:id/end', requireAuth, requireAdmin, async (req: any, res) => {
    try {
      const r = await endChallenge(String(req.params.id), req.dbUser.email || req.dbUser.uid);
      if (!r) return fail(res, 404, 'Thử thách đã kết thúc hoặc không còn.');
      res.json({ success: true, result: r });
    } catch (e: any) { console.error('[admin challenges end]', e); fail(res, 503, 'Không kết thúc được thử thách.'); }
  });
}
