import { auth } from '../../lib/firebase';
import type { Announcement, AnnouncementComment, ReactionId } from '../../data/announcements';
import type { UserNotification } from '../../data/userNotifications';

// Gọi API thông báo. Đã đăng nhập thì gửi kèm token (để biết cảm xúc của mình, bình luận nào của mình).
async function call(path: string, body?: unknown): Promise<any> {
  try {
    const token = auth.currentUser ? await auth.currentUser.getIdToken().catch(() => '') : '';
    const r = await fetch(path, {
      method: body === undefined ? 'GET' : 'POST', cache: 'no-store',
      headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    const d = await r.json().catch(() => ({}));
    return r.ok && d?.success ? d : { success: false, error: d?.error || (r.status === 401 ? 'Hãy đăng nhập trước.' : 'Không kết nối được máy chủ.') };
  } catch { return { success: false, error: 'Không kết nối được máy chủ.' }; }
}

export const fetchAnnouncements = (): Promise<{ success: boolean; announcements?: Announcement[]; commentsEnabled?: boolean; error?: string }> => call('/api/announcements');
export const react = (id: string, type: ReactionId | null) => call(`/api/announcements/${encodeURIComponent(id)}/react`, { type });
export const fetchComments = (id: string): Promise<{ success: boolean; comments?: AnnouncementComment[]; error?: string }> => call(`/api/announcements/${encodeURIComponent(id)}/comments`);
export const postComment = (id: string, text: string, replyTo?: string): Promise<{ success: boolean; comment?: AnnouncementComment; error?: string }> => call(`/api/announcements/${encodeURIComponent(id)}/comments`, { text, ...(replyTo && { replyTo }) });
export const deleteComment = (id: string, cid: string) => call(`/api/announcements/${encodeURIComponent(id)}/comments/${encodeURIComponent(cid)}/delete`, {});

/** Cửa sổ và bảng tin dùng chung số đếm: đổi ở chỗ này thì chỗ kia cập nhật theo. */
export const ANN_EVENT = 'announcement-updated';
export const announceUpdate = (id: string, patch: Partial<Announcement>) => window.dispatchEvent(new CustomEvent(ANN_EVENT, { detail: { id, patch } }));

const SEEN_KEY = 'announcements_seen';
export const readSeen = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) || '[]')); } catch { return new Set(); } };
export const markSeen = (key: string) => { try { const s = readSeen(); s.add(key); localStorage.setItem(SEEN_KEY, JSON.stringify([...s].slice(-200))); } catch { /* ignore */ } };

// Chuông thông báo (trả lời bình luận…).
export const fetchNotifications = (): Promise<{ success: boolean; notifications?: UserNotification[]; unread?: number; error?: string }> => call('/api/notifications');
export const markNotificationsRead = (id?: string) => call('/api/notifications/read', id ? { id } : {});
