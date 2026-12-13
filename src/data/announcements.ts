// Dùng chung client + server: thông báo của admin (cửa sổ khi mở web + bảng tin trang chủ có cảm xúc, bình luận).

export const REACTIONS = [
  { id: 'like', emoji: '👍', label: 'Thích' },
  { id: 'love', emoji: '❤️', label: 'Yêu thích' },
  { id: 'haha', emoji: '😆', label: 'Haha' },
  { id: 'wow', emoji: '😮', label: 'Wow' },
  { id: 'sad', emoji: '😢', label: 'Buồn' },
  { id: 'angry', emoji: '😡', label: 'Phẫn nộ' },
] as const;
export type ReactionId = typeof REACTIONS[number]['id'];
export const isReaction = (v: unknown): v is ReactionId => REACTIONS.some(r => r.id === v);
export const reactionOf = (id: ReactionId) => REACTIONS.find(r => r.id === id)!;

export const MAX_TITLE = 120, MAX_BODY = 3000, MAX_COMMENT = 500;
/** Cửa sổ thông báo chỉ hiện cho thông báo đăng trong khoảng này (học viên mới không bị dội thông báo cũ). */
export const POPUP_MAX_AGE_MS = 14 * 24 * 3600_000;

export type Announcement = {
  id: string;
  title: string;
  body: string;
  emoji?: string;
  imageUrl?: string;
  linkUrl?: string;
  linkLabel?: string;
  pinned: boolean;
  /** Hiện thành cửa sổ khi học viên mở web (mỗi người một lần). */
  popup: boolean;
  createdAt: number;
  /** Mốc hiện cửa sổ (mặc định = createdAt). Admin bấm "Hiện lại cửa sổ" thì đổi mốc này để ai đã xem cũng thấy lại. */
  popupAt: number;
  updatedAt?: number;
  reactions: Partial<Record<ReactionId, number>>;
  commentCount: number;
  /** Chỉ có khi người hỏi đã đăng nhập. */
  myReaction?: ReactionId | null;
};

export type AnnouncementComment = {
  id: string;
  uid?: string;
  name: string;
  avatar?: string;
  text: string;
  at: number;
  isAdmin?: boolean;
  mine?: boolean;
};

export type AnnouncementSettings = { notifyComments: boolean; commentsEnabled: boolean };
export const DEFAULT_ANNOUNCEMENT_SETTINGS: AnnouncementSettings = { notifyComments: true, commentsEnabled: true };

/** Làm sạch chữ nhập: bỏ ký tự điều khiển, gộp dòng trống, cắt độ dài. */
export function cleanText(v: unknown, max: number): string {
  if (typeof v !== 'string') return '';
  return v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, max);
}

/** Link cho nút / ảnh: đường dẫn trong web ("/nang-cap") hoặc https. Sai → ''. */
export function cleanUrl(v: unknown, allowPath = true): string {
  const s = typeof v === 'string' ? v.trim() : '';
  if (!s || s.length > 1000) return '';
  if (allowPath && /^\/(?!\/)[^\s]*$/.test(s)) return s;
  try { const u = new URL(s); return u.protocol === 'https:' ? u.toString() : ''; } catch { return ''; }
}

/** Đổi lượt cảm xúc của một người: trả bảng đếm mới (không âm). */
export function applyReaction(counts: Partial<Record<ReactionId, number>>, before: ReactionId | null | undefined, after: ReactionId | null | undefined) {
  const next: Partial<Record<ReactionId, number>> = { ...counts };
  if (before && before !== after) next[before] = Math.max(0, (Number(next[before]) || 0) - 1);
  if (after && before !== after) next[after] = (Number(next[after]) || 0) + 1;
  for (const k of Object.keys(next) as ReactionId[]) if (!next[k]) delete next[k];
  return next;
}

export const reactionTotal = (counts: Partial<Record<ReactionId, number>>) => Object.values(counts).reduce((s, n) => s + (Number(n) || 0), 0);
/** Các cảm xúc nhiều nhất trước (để hiện cụm emoji như Facebook). */
export const topReactions = (counts: Partial<Record<ReactionId, number>>, n = 3) =>
  REACTIONS.filter(r => (counts[r.id] || 0) > 0).sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0)).slice(0, n);

/** Ghim lên đầu, còn lại mới nhất trước. */
export const sortAnnouncements = <T extends { pinned: boolean; createdAt: number }>(list: T[]) =>
  [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt);

/** Thông báo sẽ hiện thành cửa sổ: mới nhất, bật popup, còn trong hạn và người này chưa xem. */
export const popupKey = (a: Pick<Announcement, 'id' | 'popupAt'>) => `${a.id}@${a.popupAt}`;
export function pickPopup<T extends Pick<Announcement, 'id' | 'popup' | 'popupAt'>>(list: T[], seen: Set<string>, now = Date.now()): T | null {
  return [...list].filter(a => a.popup && !seen.has(popupKey(a)) && now - a.popupAt < POPUP_MAX_AGE_MS).sort((a, b) => b.popupAt - a.popupAt)[0] || null;
}

export function timeAgo(at: number, now = Date.now()) {
  const m = Math.max(0, Math.round((now - at) / 60_000));
  if (m < 1) return 'Vừa xong';
  if (m < 60) return `${m} phút`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} giờ`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} ngày`;
  return new Date(at).toLocaleDateString('vi-VN', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
}
