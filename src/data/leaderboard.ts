// Dùng chung cho máy chủ và trang /xep-hang.
export const BOARD_TABS = ['week', 'month', 'total', 'streak'] as const;
export type BoardTab = typeof BOARD_TABS[number];
export const BOARD_TAB_LABEL: Record<BoardTab, string> = { week: 'Tuần', month: 'Tháng', total: 'Tổng EXP', streak: 'Streak' };
/** Thưởng cuối tuần cho top 1/2/3: EXP khả dụng (tiêu ở cửa hàng). */
export const WEEK_REWARD_POINTS = [500, 300, 200];
/** Thưởng cuối tháng cho top 1/2/3: số ngày VIP được cộng thêm. */
export const MONTH_REWARD_VIP_DAYS = [7, 5, 3];

export interface BoardEntry {
  id: string; rank: number; name: string; avatar: string; level: string;
  score: number; xp: number; streak: number; isVip: boolean; lastSeenAt: string | null; badge?: string;
}

/** Tên công khai: tài khoản chưa đặt tên (tên = phần trước @ của email) được che, không bao giờ lộ email. */
export function publicName(u: { name?: unknown; email?: unknown }) {
  const name = typeof u.name === 'string' ? u.name.trim() : '';
  const local = typeof u.email === 'string' ? u.email.split('@')[0] : '';
  if (!name || (local && name.toLowerCase() === local.toLowerCase())) return local ? `Học viên ${local.slice(0, 2)}***` : 'Học viên JLPT';
  return name.slice(0, 40);
}

/** "Đang online", "5 phút trước", "3 giờ trước", "hôm qua", "4 ngày trước", hoặc ngày. */
export function lastSeenText(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return 'chưa rõ';
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return 'chưa rõ';
  const min = Math.max(0, Math.floor((now - t) / 60_000));
  if (min < 5) return 'Đang online';
  if (min < 60) return `${min} phút trước`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} giờ trước`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'hôm qua';
  if (d < 30) return `${d} ngày trước`;
  return new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}
