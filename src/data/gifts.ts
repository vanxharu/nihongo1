// Admin tặng quà cho học viên: dùng chung cho client (form, xem trước) và server (cộng vào tài khoản).
import { SHOP_ITEMS, MAX_HINTS, type ShopItem } from './shop';
import { LIFETIME, extendVip } from './vip';

/** Một gói quà: mỗi trường là số lượng cộng thêm; items = id đồ trang trí trong cửa hàng. */
export type Gift = { yen?: number; exp?: number; vipDays?: number; vipLifetime?: boolean; hints?: number; freezes?: number; items?: string[] };
export type GiftTarget = 'one' | 'all';

export const GIFT_LIMITS = { yen: 100_000, exp: 1_000_000, vipDays: 3650, hints: MAX_HINTS, freezes: 10 } as const;
/** Tặng quà được giữ quá giới hạn mua trong cửa hàng (2 lượt), nhưng không quá số này. */
export const MAX_GIFT_FREEZES = 10;
export const MAX_GIFT_MESSAGE = 500;
export const GIFTABLE_ITEMS: ShopItem[] = SHOP_ITEMS.filter(i => !i.reward && (i.kind === 'frame' || i.kind === 'accent' || i.kind === 'shiba'));

const count = (v: unknown, max: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 ? Math.min(n, max) : 0; };

/** Đọc gói quà admin gửi lên: bỏ trường rỗng / sai, kẹp giới hạn. Không có gì để tặng → lỗi. */
export function cleanGift(raw: any): { gift: Gift } | { error: string } {
  const gift: Gift = {};
  for (const k of ['yen', 'exp', 'vipDays', 'hints', 'freezes'] as const) { const n = count(raw?.[k], GIFT_LIMITS[k]); if (n) gift[k] = n; }
  if (raw?.vipLifetime === true) { gift.vipLifetime = true; delete gift.vipDays; }
  const items = Array.isArray(raw?.items) ? [...new Set(raw.items.filter((id: unknown) => GIFTABLE_ITEMS.some(i => i.id === id)) as string[])] : [];
  if (items.length) gift.items = items;
  if (!Object.keys(gift).length) return { error: 'Chọn ít nhất một món quà.' };
  return { gift };
}

/** Danh sách món quà, mỗi món một dòng (dùng cho mail, bảng tin, Telegram). */
export function giftLines(g: Gift): string[] {
  const n = (x: number) => x.toLocaleString('vi-VN');
  return [
    g.yen && `¥${n(g.yen)} vào ví`,
    g.exp && `${n(g.exp)} EXP`,
    g.vipLifetime ? 'VIP trọn đời' : g.vipDays && `${n(g.vipDays)} ngày VIP`,
    g.hints && `${n(g.hints)} lượt Gợi ý`,
    g.freezes && `${n(g.freezes)} lượt Đóng băng chuỗi`,
    ...(g.items || []).map(id => { const it = SHOP_ITEMS.find(i => i.id === id); return it ? `${it.icon} ${it.name}` : ''; }),
  ].filter(Boolean) as string[];
}
export const giftText = (g: Gift) => giftLines(g).join(' · ');

type GiftUser = { coins?: number; xp?: number; isVip?: boolean | null; vipUntil?: string | null; hints?: number; streakFreezes?: number; ownedItems?: string[] };
export type GiftPatch = { coins?: number; xp?: number; isVip?: boolean; vipUntil?: string; vipNotified?: null; hints?: number; streakFreezes?: number; ownedItems?: string[] };

/**
 * Cộng quà vào hồ sơ (hàm thuần): trả patch Firestore và các món thật sự nhận được
 * (đồ đã có, Gợi ý / Đóng băng đã đầy thì bỏ qua phần thừa; VIP trọn đời thì không cộng ngày).
 */
export function applyGift(u: GiftUser, g: Gift, now = new Date()): { patch: GiftPatch; received: Gift } {
  const patch: GiftPatch = {}, received: Gift = {};
  if (g.yen) { patch.coins = (Number(u.coins) || 0) + g.yen; received.yen = g.yen; }
  // Một số EXP duy nhất (xp): tính level, bảng xếp hạng tổng, mua Gợi ý lẻ. Không tính vào EXP tuần/tháng.
  if (g.exp) { patch.xp = Math.min(10_000_000, (Number(u.xp) || 0) + g.exp); received.exp = g.exp; }
  const lifetimeAlready = !!u.isVip && u.vipUntil === LIFETIME;
  if ((g.vipLifetime || g.vipDays) && !lifetimeAlready) {
    patch.vipUntil = extendVip(u, g.vipLifetime ? 'lifetime' : g.vipDays!, now);
    patch.isVip = true; patch.vipNotified = null;
    if (g.vipLifetime) received.vipLifetime = true; else received.vipDays = g.vipDays;
  }
  if (g.hints) {
    const have = Math.max(0, Number(u.hints) || 0), add = Math.max(0, Math.min(g.hints, MAX_HINTS - have));
    if (add) { patch.hints = have + add; received.hints = add; }
  }
  if (g.freezes) {
    const have = Math.max(0, Number(u.streakFreezes) || 0), add = Math.max(0, Math.min(g.freezes, MAX_GIFT_FREEZES - have));
    if (add) { patch.streakFreezes = have + add; received.freezes = add; }
  }
  if (g.items?.length) {
    const owned = Array.isArray(u.ownedItems) ? u.ownedItems : [];
    const fresh = g.items.filter(id => !owned.includes(id));
    if (fresh.length) { patch.ownedItems = [...owned, ...fresh]; received.items = fresh; }
  }
  return { patch, received };
}

/** Quà đang chờ học viên mở (hiện cửa sổ khi vào app). */
export type GiftInboxEntry = { id: string; text: string; lines: string[]; message?: string; at: string };
export const MAX_INBOX = 10;

/** Bài bảng tin khi tặng quà cho mọi học viên. */
export function giftAnnouncement(g: Gift, message: string) {
  const list = giftLines(g).map(l => `- ${l}`).join('\n');
  return {
    title: '🎁 Poko tặng quà cho cả lớp!',
    body: `Mọi học viên đều nhận được:\n\n${list}${message ? `\n\n${message}` : ''}\n\nQuà đã vào tài khoản của bạn, mở Cửa hàng hoặc ví để xem nhé.`,
    emoji: '🎁', pose: 'yatta', kicker: 'QUÀ TẶNG', tone: 'yellow', popup: true, pinned: false,
  };
}
