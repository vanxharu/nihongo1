import type { Express } from 'express';
import { firebaseDb } from './firebaseStore';
import { requireAuth } from '../middleware/auth';
import { tooFast } from './rateLimit';
import type { UserNotification } from '../data/userNotifications';

// Firestore: user_notifications/{uid}/items/{id}. Mỗi người đọc tối đa 30 thông báo mới nhất.
const items = (uid: string) => firebaseDb().collection('user_notifications').doc(uid).collection('items');
const LIST_LIMIT = 30;

const toItem = (d: any): UserNotification => {
  const v = d.data() || {};
  return {
    id: d.id, type: 'comment_reply', annId: String(v.annId || ''), annTitle: String(v.annTitle || ''), commentId: String(v.commentId || ''),
    fromName: String(v.fromName || 'Học viên'), ...(v.fromAvatar && { fromAvatar: String(v.fromAvatar) }), ...(v.fromAdmin && { fromAdmin: true }),
    text: String(v.text || ''), at: Number(v.at) || 0, read: v.read === true,
  };
};

/** Gửi một thông báo cho người dùng. Lỗi thì bỏ qua (không làm hỏng việc chính). */
export async function pushNotification(uid: string, n: Omit<UserNotification, 'id' | 'read'>) {
  if (!uid) return;
  try { await items(uid).add({ ...n, read: false }); } catch (e) { console.error('[notifications push]', e); }
}

export function registerUserNotifications(app: Express) {
  app.get('/api/notifications', requireAuth, async (req: any, res) => {
    try {
      const snap = await items(req.dbUser.uid).orderBy('at', 'desc').limit(LIST_LIMIT).get();
      const list = snap.docs.map(toItem);
      res.set('Cache-Control', 'no-store');
      res.json({ success: true, notifications: list, unread: list.filter(n => !n.read).length });
    } catch (e) { console.error('[notifications list]', e); res.status(503).json({ success: false, error: 'Không tải được thông báo.' }); }
  });

  // { id } đánh dấu một thông báo, không có id thì đánh dấu tất cả đã đọc.
  app.post('/api/notifications/read', requireAuth, async (req: any, res) => {
    const uid = req.dbUser.uid, id = typeof req.body?.id === 'string' ? req.body.id.slice(0, 128) : '';
    if (tooFast(`notif-read:${uid}`, 30)) return res.status(429).json({ success: false, error: 'Bạn thao tác quá nhanh.' });
    try {
      if (id) await items(uid).doc(id).set({ read: true }, { merge: true });
      else {
        const snap = await items(uid).where('read', '==', false).limit(100).get();
        const batch = firebaseDb().batch();
        snap.docs.forEach(d => batch.update(d.ref, { read: true }));
        if (snap.size) await batch.commit();
      }
      res.json({ success: true });
    } catch (e) { console.error('[notifications read]', e); res.status(503).json({ success: false, error: 'Không lưu được.' }); }
  });
}
