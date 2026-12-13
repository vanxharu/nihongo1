// Dùng chung cho máy chủ và trang /xep-hang.
export const BOARD_TABS = ['week', 'month', 'total', 'streak'] as const;
export type BoardTab = typeof BOARD_TABS[number];
export const BOARD_TAB_LABEL: Record<BoardTab, string> = { week: 'Tuần', month: 'Tháng', total: 'Tổng EXP', streak: 'Streak' };
export type RewardKind = 'week' | 'month';
/**
 * Thưởng top 1/2/3 cuối kỳ: chỉ đồ trang trí, không cộng EXP hay ngày VIP.
 * Mỗi hạng nhận một khung avatar riêng (không bán ở cửa hàng, giữ mãi) và một huy hiệu ghi hạng + kỳ.
 */
export const RANK_REWARD_FRAMES: Record<RewardKind, string[]> = {
  week: ['frame_week_1', 'frame_week_2', 'frame_week_3'],
  month: ['frame_month_1', 'frame_month_2', 'frame_month_3'],
};
export const RANK_TITLE = ['Quán quân', 'Á quân', 'Hạng 3'];
/** Huy hiệu xếp hạng, lưu vĩnh viễn trong app_users.rankBadges. */
export type RankBadge = { kind: RewardKind; period: string; rank: number };
/** "2026-W50" → "tuần 50/2026", "2026-12" → "tháng 12/2026". */
export function periodLabel(kind: RewardKind, period: string) {
  const [y, rest = ''] = period.split('-');
  return kind === 'week' ? `tuần ${Number(rest.replace('W', ''))}/${y}` : `tháng ${Number(rest)}/${y}`;
}
export const badgeIcon = (rank: number) => ['🥇', '🥈', '🥉'][rank - 1] || '🏅';
export const badgeLabel = (b: RankBadge) => `${RANK_TITLE[b.rank - 1] || `Hạng ${b.rank}`} ${periodLabel(b.kind, b.period)}`;
/** Huy hiệu hợp lệ, mới nhất trước (máy chủ thêm vào cuối danh sách khi phát thưởng). */
export function sortBadges(list: unknown): RankBadge[] {
  if (!Array.isArray(list)) return [];
  return list.filter((b: any) => b && (b.kind === 'week' || b.kind === 'month') && typeof b.period === 'string' && [1, 2, 3].includes(Number(b.rank)))
    .map((b: any) => ({ kind: b.kind, period: b.period, rank: Number(b.rank) }))
    .reverse();
}

export interface BoardEntry {
  id: string; rank: number; name: string; avatar: string; level: string;
  score: number; xp: number; streak: number; isVip: boolean; lastSeenAt: string | null; badge?: string;
  /** Khung avatar đang dùng (id trong SHOP_ITEMS), để người khác cũng thấy. */
  frame?: string;
  /** Số huy hiệu xếp hạng đã có. */
  badges?: number;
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
