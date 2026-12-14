// Dùng chung client + server: thông báo của admin (cửa sổ khi mở web + bảng tin trang chủ có cảm xúc, bình luận).

export const REACTIONS = [
  { id: 'like', emoji: '👍', label: 'Thích', color: '#0866FF' },
  { id: 'love', emoji: '❤️', label: 'Yêu thích', color: '#F33E58' },
  { id: 'care', emoji: '🥰', label: 'Thương thương', color: '#F7B125' },
  { id: 'haha', emoji: '😆', label: 'Haha', color: '#F7B125' },
  { id: 'wow', emoji: '😮', label: 'Wow', color: '#F7B125' },
  { id: 'sad', emoji: '😢', label: 'Buồn', color: '#F7B125' },
  { id: 'angry', emoji: '😡', label: 'Phẫn nộ', color: '#E9710F' },
] as const;
export type ReactionId = typeof REACTIONS[number]['id'];
export const isReaction = (v: unknown): v is ReactionId => REACTIONS.some(r => r.id === v);
export const reactionOf = (id: ReactionId) => REACTIONS.find(r => r.id === id)!;

export const MAX_TITLE = 120, MAX_BODY = 3000, MAX_COMMENT = 500;
/** Cửa sổ thông báo chỉ hiện cho thông báo đăng trong khoảng này (học viên mới không bị dội thông báo cũ). */
export const POPUP_MAX_AGE_MS = 14 * 24 * 3600_000;

/** Sticker Poko dùng chung với mail (public/mail/poko/<pose>.png). */
export const POSES = ['hero', 'yatta', 'music', 'ganbaru', 'ikuzo', 'eh', 'muri', 'flat', 'question', 'back', 'reading', 'fish'] as const;
export type Pose = typeof POSES[number];
export const isPose = (v: unknown): v is Pose => POSES.includes(v as Pose);
export const poseUrl = (p?: string) => `/mail/poko/${isPose(p) ? p : 'hero'}.png`;
/** Màu nhãn nhỏ phía trên tiêu đề, giống mail. */
export const TONES = { red: { bg: '#e5383b', fg: '#ffffff' }, ink: { bg: '#262a4f', fg: '#ffffff' }, yellow: { bg: '#ffc83d', fg: '#262a4f' }, soft: { bg: '#eef0fa', fg: '#262a4f' } } as const;
export type Tone = keyof typeof TONES;
export const isTone = (v: unknown): v is Tone => typeof v === 'string' && v in TONES;

export type Announcement = {
  id: string;
  title: string;
  body: string;
  emoji?: string;
  pose?: Pose;
  /** Nhãn nhỏ phía trên tiêu đề ("TÍNH NĂNG MỚI", "ƯU ĐÃI"…). */
  kicker?: string;
  tone?: Tone;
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
  /** Cảm xúc cộng thêm do admin đặt (chỉ admin thấy riêng; học viên thấy đã cộng vào reactions). */
  boost?: Partial<Record<ReactionId, number>>;
  commentCount: number;
  /** Chỉ có khi người hỏi đã đăng nhập. */
  myReaction?: ReactionId | null;
  /** Việc tự động khi đăng (chỉ admin thấy): đợt giảm giá VIP đã bật, hạn tự kết thúc, mail gửi học viên. */
  auto?: AnnouncementAutoInfo;
  /** Bài tự đăng mỗi ngày: chủ đề, ngày đăng (giờ VN), AI hay bản soạn sẵn. */
  daily?: { topic: string; day: string; by?: string };
};
export type AnnouncementAutoInfo = {
  templateId?: string;
  sale?: { percent: number; until: string };
  /** Tới lúc này thì tự bỏ ghim, tắt cửa sổ, thêm "(Đã kết thúc)". */
  endsAt?: string;
  ended?: boolean;
  /** Mail gửi học viên: running = còn người chưa gửi (cron chạy tiếp), done = xong; sale = mail mở bán / đếm ngược của đợt giảm giá. */
  mail?: 'running' | 'done' | 'sale';
  mailSent?: number;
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
  /** Trả lời: id bình luận gốc (một tầng), bình luận được trả lời và tên người viết nó. */
  parentId?: string;
  replyToId?: string;
  replyToName?: string;
};

/** autoHonor: chốt top tuần/tháng xong thì tự đăng bài Vinh danh (bỏ qua nếu đã có lịch Vinh danh cho bảng đó). */
export type AnnouncementSettings = { notifyComments: boolean; commentsEnabled: boolean; autoHonor: boolean };
export const DEFAULT_ANNOUNCEMENT_SETTINGS: AnnouncementSettings = { notifyComments: true, commentsEnabled: true, autoHonor: true };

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

/** Bài khuyến mãi đang chạy (ghim, chưa kết thúc): luôn đứng trên cùng, kể cả trên các bài ghim khác. */
export const isLivePromo = (a: { pinned: boolean; kicker?: string; auto?: Pick<AnnouncementAutoInfo, 'templateId' | 'sale' | 'ended'> }) =>
  a.pinned && !a.auto?.ended && (a.auto?.templateId === 'sale' || !!a.auto?.sale || a.kicker === 'ƯU ĐÃI');
const rank = (a: Parameters<typeof isLivePromo>[0]) => isLivePromo(a) ? 2 : a.pinned ? 1 : 0;
/** Khuyến mãi đang chạy lên đầu, rồi bài ghim, còn lại mới nhất trước (bài tự đăng mỗi ngày không ghim nên không đẩy được bài ghim). */
export const sortAnnouncements = <T extends Parameters<typeof isLivePromo>[0] & { createdAt: number }>(list: T[]) =>
  [...list].sort((a, b) => rank(b) - rank(a) || b.createdAt - a.createdAt);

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

/** Chia số cảm xúc cộng thêm ra các loại cho tự nhiên (nhiều Thích, ít Buồn). */
const BOOST_SHARE: [ReactionId, number][] = [['love', 0.25], ['haha', 0.08], ['care', 0.06], ['wow', 0.04], ['sad', 0.02]];
export const MAX_BOOST = 100_000;
export function splitBoost(total: unknown): Partial<Record<ReactionId, number>> {
  const n = Math.max(0, Math.min(MAX_BOOST, Math.round(Number(total) || 0)));
  if (!n) return {};
  const out: Partial<Record<ReactionId, number>> = {};
  let used = 0;
  for (const [id, share] of BOOST_SHARE) { const k = Math.floor(n * share); if (k) { out[id] = k; used += k; } }
  out.like = n - used;
  return out;
}
export const addCounts = (a: Partial<Record<ReactionId, number>>, b?: Partial<Record<ReactionId, number>>) => {
  const out: Partial<Record<ReactionId, number>> = { ...a };
  for (const [k, v] of Object.entries(b || {}) as [ReactionId, number][]) out[k] = (Number(out[k]) || 0) + (Number(v) || 0);
  return out;
};

/** Bản rút gọn: đóng **đậm** nếu bị cắt giữa chừng, để không lộ dấu **. */
export function excerpt(text: string, max: number) {
  let cut = text.slice(0, max).trimEnd();
  if ((cut.match(/\*\*/g) || []).length % 2) {
    cut = cut.replace(/\*+$/, '').trimEnd();
    if ((cut.match(/\*\*/g) || []).length % 2) cut += '**';
  }
  return `${cut}…`;
}
