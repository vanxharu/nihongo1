import type { Express, Response } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { firebaseDb } from './firebaseStore';
import { requireAuth, requireAdmin, verifiedToken } from '../middleware/auth';
import { tooFast } from './rateLimit';
import { notifyAdmin } from './telegram';
import { applyAuto, onAnnouncementDeleted } from './announcementAuto';
import { onMaintenanceAnnouncementDeleted } from './maintenance';
import { unlinkChallengeAnnouncement } from './challenges';
import { pushNotification } from './userNotifications';
import { cleanAuto, hasAuto } from '../data/announcementAuto';
import {
  type Announcement, type AnnouncementComment, type AnnouncementSettings, type ReactionId,
  DEFAULT_ANNOUNCEMENT_SETTINGS, MAX_BODY, isPose, isTone, addCounts, splitBoost, MAX_COMMENT, MAX_TITLE, applyReaction, cleanText, cleanUrl, isReaction, sortAnnouncements,
} from '../data/announcements';

// Thông báo của admin: hiện thành cửa sổ khi học viên mở web và xếp thành bảng tin ở trang chủ (cảm xúc + bình luận).
// Firestore: announcements/{id} (nội dung + số đếm cảm xúc, bình luận), announcements/{id}/comments/{cid},
// announcement_reactions/{uid} = { [id thông báo]: cảm xúc } (một lần đọc là biết người này đã thả gì ở mọi bài).
const anns = () => firebaseDb().collection('announcements');
const myReactionsDoc = (uid: string) => firebaseDb().collection('announcement_reactions').doc(uid);
const settingsDoc = () => firebaseDb().collection('server_settings').doc('announcements');
const fail = (res: Response, status: number, error: string) => res.status(status).json({ success: false, error });
const LIST_LIMIT = 50, COMMENT_LIMIT = 200;

const toAnn = (d: any): Announcement => {
  const v = d.data() || {};
  return {
    id: d.id, title: String(v.title || ''), body: String(v.body || ''),
    ...(v.emoji && { emoji: String(v.emoji) }), ...(isPose(v.pose) && { pose: v.pose }), ...(v.kicker && { kicker: String(v.kicker) }), ...(isTone(v.tone) && { tone: v.tone }), ...(v.imageUrl && { imageUrl: String(v.imageUrl) }),
    ...(v.linkUrl && { linkUrl: String(v.linkUrl), linkLabel: String(v.linkLabel || 'Xem ngay') }),
    pinned: v.pinned === true, popup: v.popup === true,
    createdAt: Number(v.createdAt) || 0, popupAt: Number(v.popupAt) || Number(v.createdAt) || 0, ...(v.updatedAt && { updatedAt: Number(v.updatedAt) }),
    reactions: v.reactions && typeof v.reactions === 'object' ? v.reactions : {}, ...(v.boost && typeof v.boost === 'object' && { boost: v.boost }), commentCount: Math.max(0, Number(v.commentCount) || 0),
    ...(v.auto && typeof v.auto === 'object' && { auto: {
      ...(v.auto.templateId && { templateId: String(v.auto.templateId) }), ...(v.auto.sale && { sale: { percent: Number(v.auto.sale.percent) || 0, until: String(v.auto.sale.until || '') } }),
      ...(v.auto.endsAt && { endsAt: String(v.auto.endsAt) }), ...(v.auto.ended && { ended: true }),
      ...(['running', 'done', 'sale'].includes(v.auto.mail) && { mail: v.auto.mail }), ...(v.auto.mailSent && { mailSent: Number(v.auto.mailSent) || 0 }),
    } }),
    ...(v.daily && typeof v.daily === 'object' && { daily: { topic: String(v.daily.topic || ''), day: String(v.daily.day || ''), ...(v.daily.by && { by: String(v.daily.by) }) } }),
  };
};
const toComment = (d: any, me?: string): AnnouncementComment => {
  const v = d.data() || {};
  return { id: d.id, name: String(v.name || 'Học viên'), ...(v.avatar && { avatar: String(v.avatar) }), text: String(v.text || ''), at: Number(v.at) || 0, ...(v.isAdmin && { isAdmin: true }),
    ...(v.parentId && { parentId: String(v.parentId) }), ...(v.replyToId && { replyToId: String(v.replyToId), replyToName: String(v.replyToName || '') }), ...(me && v.uid === me && { mine: true }) };
};

/** Học viên thấy số cảm xúc đã cộng phần admin thêm, không thấy riêng phần thêm. */
const forPublic = ({ boost, auto: _auto, ...a }: Announcement): Announcement => ({ ...a, reactions: addCounts(a.reactions, boost) });

let settingsCache: { at: number; value: AnnouncementSettings } | null = null;
export async function getSettings(): Promise<AnnouncementSettings> {
  if (!settingsCache || Date.now() - settingsCache.at > 30_000) {
    settingsCache = { at: Date.now(), value: { ...DEFAULT_ANNOUNCEMENT_SETTINGS, ...((await settingsDoc().get()).data() || {}) } as AnnouncementSettings };
  }
  return settingsCache.value;
}

let listCache: { at: number; value: Announcement[] } | null = null;
async function listAnnouncements() {
  if (!listCache || Date.now() - listCache.at > 15_000) {
    // Bài ghim lấy riêng: bài mới (kể cả bài tự đăng mỗi ngày) nhiều đến đâu cũng không đẩy bài ghim / khuyến mãi ra khỏi danh sách.
    const [snap, pinned] = await Promise.all([anns().orderBy('createdAt', 'desc').limit(LIST_LIMIT).get(), anns().where('pinned', '==', true).limit(20).get()]);
    const seen = new Set(snap.docs.map(d => d.id));
    listCache = { at: Date.now(), value: sortAnnouncements([...snap.docs, ...pinned.docs.filter(d => !seen.has(d.id))].map(toAnn)) };
  }
  return listCache.value;
}
const dropCache = () => { listCache = null; };
export const dropAnnouncementCache = dropCache;

/** Chỉ giữ ảnh đại diện dạng link ngắn; ảnh base64 trong hồ sơ rất nặng, không chép vào từng bình luận. */
const shortAvatar = (a: unknown) => { const s = String(a || ''); return s.length <= 500 && /^(https:\/\/|\/avatars\/)/.test(s) ? s : ''; };
/** Ảnh đại diện lưu kèm bình luận: link ngắn hoặc emoji; ảnh tải lên (data URL) của admin trỏ tới /api/announcements/avatar/:uid. */
const commentAvatar = (u: any) => {
  const a = String(u?.avatar || '').trim();
  if (u?.role === 'admin' && a.startsWith('data:image/')) return `/api/announcements/avatar/${encodeURIComponent(u.uid)}`;
  return shortAvatar(a) || (a.length <= 6 ? a : '');
};
const users = () => firebaseDb().collection('app_users');
const profileCache = new Map<string, { at: number; value: { name: string; avatar: string; frame: string } | null }>();
/** Tên + ảnh + khung avatar đang đeo hiện tại của admin (nhớ 5 phút). Không phải admin nữa thì null (giữ tên đã lưu). */
export async function adminProfile(uid: string) {
  const hit = profileCache.get(uid);
  if (hit && Date.now() - hit.at < 300_000) return hit.value;
  const u = (await users().doc(uid).get().catch(() => null))?.data();
  const value = u && u.role === 'admin' ? { name: displayName(u), avatar: commentAvatar({ ...u, uid }), frame: String(u.equipped?.frame || '') } : null;
  profileCache.set(uid, { at: Date.now(), value });
  return value;
}
const displayName = (u: any) => cleanText(u?.name || String(u?.email || '').split('@')[0] || 'Học viên', 60) || 'Học viên';

/** Đọc nội dung thông báo admin gửi lên. Lỗi → chuỗi báo lỗi. */
export function parseAnnouncementInput(b: any): { error: string } | { value: Record<string, unknown> } {
  const title = cleanText(b?.title, MAX_TITLE), body = cleanText(b?.body, MAX_BODY);
  if (!title) return { error: 'Thiếu tiêu đề.' };
  if (!body) return { error: 'Thiếu nội dung.' };
  const imageUrl = cleanUrl(b?.imageUrl), linkUrl = cleanUrl(b?.linkUrl);
  if (b?.imageUrl && !imageUrl) return { error: 'Link ảnh phải là https://… hoặc /đường-dẫn.' };
  if (b?.linkUrl && !linkUrl) return { error: 'Link nút phải là https://… hoặc /đường-dẫn trong web.' };
  return { value: {
    title, body, emoji: [...cleanText(b?.emoji, 16)].slice(0, 4).join(''), imageUrl, linkUrl,
    boost: splitBoost(b?.boostTotal),
    pose: isPose(b?.pose) ? b.pose : 'hero', kicker: cleanText(b?.kicker, 24).toUpperCase(), tone: isTone(b?.tone) ? b.tone : 'red',
    linkLabel: linkUrl ? cleanText(b?.linkLabel, 40) || 'Xem ngay' : '', pinned: b?.pinned === true, popup: b?.popup !== false,
  } };
}

/** Đăng thông báo mới (admin bấm đăng, hoặc tự đăng khi gửi mail khuyến mãi). Trả id. */
export async function createAnnouncement(input: unknown, author: string): Promise<{ id: string } | { error: string }> {
  const parsed = parseAnnouncementInput(input);
  if ('error' in parsed) return parsed;
  const now = Date.now();
  const ref = await anns().add({ ...parsed.value, createdAt: now, popupAt: now, reactions: {}, commentCount: 0, author });
  dropCache();
  return { id: ref.id };
}

/** Đăng thông báo từ máy chủ (vd tặng quà cho mọi học viên). Trả id bài mới. */
export async function postAnnouncement(input: Record<string, unknown>, author: string): Promise<string> {
  const r = await createAnnouncement(input, author);
  if ('error' in r) throw new Error(r.error);
  return r.id;
}

export function registerAnnouncements(app: Express) {
  // Công khai: danh sách thông báo. Có token thì kèm cảm xúc của chính người hỏi.
  app.get('/api/announcements', async (req, res) => {
    try {
      const [list, s, token] = await Promise.all([listAnnouncements(), getSettings(), verifiedToken(req)]);
      const mine = token ? (await myReactionsDoc(token.uid).get()).data() || {} : null;
      res.set('Cache-Control', 'no-store');
      res.json({ success: true, commentsEnabled: s.commentsEnabled, announcements: list.map(a => ({ ...forPublic(a), ...(mine && { myReaction: isReaction(mine[a.id]) ? mine[a.id] : null }) })) });
    } catch (e) { console.error('[announcements]', e); fail(res, 503, 'Không tải được thông báo.'); }
  });

  app.post('/api/announcements/:id/react', requireAuth, async (req: any, res) => {
    const uid = req.dbUser.uid, id = String(req.params.id);
    const type: ReactionId | null = isReaction(req.body?.type) ? req.body.type : null;
    if (tooFast(`ann-react:${uid}`, 40)) return fail(res, 429, 'Bạn thao tác quá nhanh.');
    try {
      const out = await firebaseDb().runTransaction(async tx => {
        const ref = anns().doc(id), mineRef = myReactionsDoc(uid);
        const [doc, mineDoc] = await Promise.all([tx.get(ref), tx.get(mineRef)]);
        if (!doc.exists) return null;
        const before = isReaction(mineDoc.data()?.[id]) ? mineDoc.data()![id] as ReactionId : null;
        const reactions = applyReaction(toAnn(doc).reactions, before, type);
        tx.update(ref, { reactions });
        tx.set(mineRef, { [id]: type ?? FieldValue.delete() }, { merge: true });
        return { reactions: addCounts(reactions, toAnn(doc).boost), myReaction: type };
      });
      if (!out) return fail(res, 404, 'Thông báo không còn nữa.');
      dropCache();
      res.json({ success: true, ...out });
    } catch (e) { console.error('[announcements react]', e); fail(res, 503, 'Không lưu được cảm xúc.'); }
  });

  app.get('/api/announcements/:id/comments', async (req, res) => {
    try {
      const token = await verifiedToken(req);
      const snap = await anns().doc(String(req.params.id)).collection('comments').orderBy('at', 'desc').limit(COMMENT_LIMIT).get();
      res.set('Cache-Control', 'no-store');
      const comments = snap.docs.map(d => toComment(d, token?.uid)).reverse();
      // Bình luận của admin luôn hiện tên + ảnh hiện tại (cả bình luận cũ từng lưu tên "Poko (Admin)").
      const adminUids = [...new Set(snap.docs.filter(d => d.data()?.isAdmin && d.data()?.uid).map(d => String(d.data().uid)))];
      if (adminUids.length) {
        const live = new Map((await Promise.all(adminUids.map(adminProfile))).map((p, i) => [adminUids[i], p]));
        snap.docs.forEach(d => {
          const p = live.get(String(d.data()?.uid || '')), c = comments.find(x => x.id === d.id);
          if (p && c) { c.name = p.name; if (p.avatar) c.avatar = p.avatar; else delete c.avatar; }
        });
      }
      res.json({ success: true, comments });
    } catch (e) { console.error('[announcements comments]', e); fail(res, 503, 'Không tải được bình luận.'); }
  });

  app.post('/api/announcements/:id/comments', requireAuth, async (req: any, res) => {
    const u = req.dbUser, id = String(req.params.id);
    const text = cleanText(req.body?.text, MAX_COMMENT);
    if (!text) return fail(res, 400, 'Bình luận đang trống.');
    if (tooFast(`ann-comment:${u.uid}`, 6)) return fail(res, 429, 'Bạn bình luận nhanh quá, đợi một chút nhé.');
    try {
      const s = await getSettings();
      const isAdmin = u.role === 'admin';
      if (!s.commentsEnabled && !isAdmin) return fail(res, 403, 'Bình luận đang tạm tắt.');
      const ref = anns().doc(id);
      const doc = await ref.get();
      if (!doc.exists) return fail(res, 404, 'Thông báo không còn nữa.');
      // Trả lời: gắn vào bình luận gốc (một tầng như Facebook), nhớ người được trả lời để báo cho họ.
      const replyId = typeof req.body?.replyTo === 'string' ? req.body.replyTo.slice(0, 128) : '';
      const parent = replyId ? await ref.collection('comments').doc(replyId).get() : null;
      if (replyId && !parent?.exists) return fail(res, 404, 'Bình luận bạn trả lời không còn nữa.');
      const pv = parent?.data() || {};
      const reply = parent ? { parentId: String(pv.parentId || parent.id), replyToId: parent.id, replyToUid: String(pv.uid || ''), replyToName: String(pv.name || 'Học viên') } : {};
      const row = { uid: u.uid, name: displayName(u), avatar: commentAvatar(u), text, at: Date.now(), isAdmin, ...reply };
      const cRef = ref.collection('comments').doc();
      const batch = firebaseDb().batch();
      batch.set(cRef, row);
      batch.update(ref, { commentCount: FieldValue.increment(1) });
      await batch.commit();
      dropCache();
      // Chờ gửi xong mới trả lời (Vercel có thể dừng việc còn dở), nhưng gửi song song để người bình luận không đợi lâu.
      const sending: Promise<unknown>[] = [];
      if (s.notifyComments && !isAdmin) {
        sending.push(notifyAdmin('💬 Bình luận mới ở thông báo', { 'Thông báo': toAnn(doc).title, 'Học viên': row.name, Email: u.email || '', 'Nội dung': text.slice(0, 500) }, { 'Xoá / trả lời': 'Quản trị → Thông báo' }).catch(() => {}));
      }
      if ('replyToUid' in reply && reply.replyToUid && reply.replyToUid !== u.uid) {
        sending.push(pushNotification(reply.replyToUid, {
          type: 'comment_reply', annId: id, annTitle: toAnn(doc).title, commentId: cRef.id,
          fromName: row.name, ...(row.avatar && { fromAvatar: row.avatar }), ...(isAdmin && { fromAdmin: true }), text: text.slice(0, 200), at: row.at,
        }));
      }
      await Promise.all(sending);
      res.json({ success: true, comment: toComment({ id: cRef.id, data: () => row }, u.uid) });
    } catch (e) { console.error('[announcements comment]', e); fail(res, 503, 'Không gửi được bình luận.'); }
  });

  // Ảnh tải lên của admin trong bình luận (chỉ trả về ảnh của tài khoản admin).
  app.get('/api/announcements/avatar/:uid', async (req, res) => {
    const u = (await users().doc(String(req.params.uid).slice(0, 128)).get().catch(() => null))?.data();
    const m = u?.role === 'admin' && typeof u.avatar === 'string' ? /^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/.exec(u.avatar) : null;
    if (!m) return res.status(404).end();
    res.setHeader('Content-Type', m[1]);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.end(Buffer.from(m[2], 'base64'));
  });

  // Người viết hoặc admin xoá bình luận.
  app.post('/api/announcements/:id/comments/:cid/delete', requireAuth, async (req: any, res) => {
    const u = req.dbUser;
    try {
      const ref = anns().doc(String(req.params.id)), cRef = ref.collection('comments').doc(String(req.params.cid));
      const c = await cRef.get();
      if (!c.exists) return res.json({ success: true });
      if (c.data()?.uid !== u.uid && u.role !== 'admin') return fail(res, 403, 'Bạn chỉ xoá được bình luận của mình.');
      const batch = firebaseDb().batch();
      batch.delete(cRef);
      batch.update(ref, { commentCount: FieldValue.increment(-1) });
      await batch.commit();
      dropCache();
      res.json({ success: true });
    } catch (e) { console.error('[announcements delete comment]', e); fail(res, 503, 'Không xoá được bình luận.'); }
  });

  // ---- Admin ----
  app.get('/api/admin/announcements', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const [snap, settings] = await Promise.all([anns().orderBy('createdAt', 'desc').limit(200).get(), getSettings()]);
      res.json({ success: true, settings, announcements: sortAnnouncements(snap.docs.map(toAnn)) });
    } catch (e) { console.error('[admin announcements]', e); fail(res, 503, 'Không tải được thông báo.'); }
  });

  // Tạo mới (không có id) hoặc sửa.
  app.post('/api/admin/announcements', requireAuth, requireAdmin, async (req: any, res) => {
    const parsed = parseAnnouncementInput(req.body);
    if ('error' in parsed) return fail(res, 400, parsed.error);
    try {
      const id = typeof req.body?.id === 'string' && req.body.id ? req.body.id : '';
      const now = Date.now();
      if (id) {
        const ref = anns().doc(id);
        if (!(await ref.get()).exists) return fail(res, 404, 'Không tìm thấy thông báo.');
        // "Hiện lại cửa sổ": đổi mốc hiện để học viên đã xem cũng thấy lại.
        await ref.update({ ...parsed.value, updatedAt: now, ...(req.body?.repopup === true && { popupAt: now }) });
        dropCache();
        return res.json({ success: true });
      }
      // Bài mới: việc tự động admin đã tick (bật giảm giá VIP, gửi mail, tự kết thúc).
      const by = req.dbUser.email || req.dbUser.uid;
      const auto = cleanAuto(req.body?.auto);
      if ('error' in auto) return fail(res, 400, auto.error);
      const created = await createAnnouncement(req.body, by);
      if ('error' in created) return fail(res, 400, created.error);
      dropCache();
      if (!hasAuto(auto.value)) return res.json({ success: true, id: created.id });
      try {
        const r = await applyAuto(created.id, String(req.body?.templateId || '').slice(0, 40), auto.value, by, true);
        dropCache();
        res.json({ success: true, id: created.id, auto: r });
      } catch (e: any) {
        console.error('[admin announcements auto]', e);
        res.json({ success: true, id: created.id, autoError: `Đã đăng bài nhưng việc tự động lỗi: ${String(e?.message || e).slice(0, 120)}` });
      }
    } catch (e) { console.error('[admin announcements save]', e); fail(res, 503, 'Không lưu được thông báo.'); }
  });

  app.post('/api/admin/announcements/:id/delete', requireAuth, requireAdmin, async (req: any, res) => {
    try {
      const id = String(req.params.id);
      await firebaseDb().recursiveDelete(anns().doc(id));
      dropCache();
      // Bài đang giữ đợt giảm giá VIP: xoá bài thì tắt luôn đợt.
      const by = req.dbUser?.email || req.dbUser?.uid || 'admin';
      const saleOff = await onAnnouncementDeleted(id, by).catch(() => false);
      // Bài đang giữ lịch bảo trì: xoá bài thì huỷ bảo trì. Thử thách thì vẫn chạy (chỉ bỏ liên kết), kết thúc ở trang Bảo trì & thử thách.
      const maintenanceOff = await onMaintenanceAnnouncementDeleted(id, by).catch(() => false);
      const challengeKept = await unlinkChallengeAnnouncement(id).catch(() => false);
      res.json({ success: true, saleOff, maintenanceOff, challengeKept });
    } catch (e) { console.error('[admin announcements delete]', e); fail(res, 503, 'Không xoá được thông báo.'); }
  });

  app.post('/api/admin/announcements-settings', requireAuth, requireAdmin, async (req: any, res) => {
    try {
      const settings: AnnouncementSettings = { notifyComments: req.body?.notifyComments !== false, commentsEnabled: req.body?.commentsEnabled !== false, autoHonor: req.body?.autoHonor !== false };
      await settingsDoc().set(settings);
      settingsCache = null;
      res.json({ success: true, settings });
    } catch { fail(res, 503, 'Không lưu được cài đặt.'); }
  });
}
