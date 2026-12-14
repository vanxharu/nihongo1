// Cửa hàng: dùng chung cho client (hiển thị) và server (tính giá, trừ tiền).
// Đồ trang trí, đóng băng chuỗi, gói gợi ý mua bằng Yên nạp; gợi ý lẻ trả bằng EXP (trừ thẳng vào EXP, có thể tụt level). Giá Yên đặt bằng ₫ rồi quy ra Yên theo tỉ giá thật
// (giống gói VIP), nên số ₫ người học trả cố định. Mọi món đều rẻ hơn VIP 1 tháng (49.000₫).
import { yenFromVnd } from './vip';

export type CosmeticSlot = 'frame' | 'accent' | 'shiba';
export type PayWith = 'xp' | 'yen';
/** xp: giá EXP (null = chỉ bán bằng Yên); vnd: giá Yên tính bằng ₫ (null = không bán bằng Yên). */
export type ShopItem = { id: string; name: string; xp: number | null; vnd: number | null; kind: 'freeze' | 'hint' | 'hint_pack' | CosmeticSlot; icon: string;
  /** Không bán: chỉ có khi đạt top bảng xếp hạng hoặc hoàn thành thử thách (chữ hiện trên ô khóa). */
  reward?: string };
export type Equipped = Partial<Record<CosmeticSlot, string>>;

export const MAX_STREAK_FREEZES = 2;
export const HINT_XP = 50, HINT_PACK_SIZE = 5, MAX_HINTS = 99;
export const SHOP_ITEMS: ShopItem[] = [
  { id: 'streak_freeze', name: 'Đóng băng chuỗi', xp: null, vnd: 5000, kind: 'freeze', icon: '🧊' },
  { id: 'hint', name: 'Gợi ý', xp: HINT_XP, vnd: null, kind: 'hint', icon: '💡' },
  { id: 'hint_pack', name: `Gói ${HINT_PACK_SIZE} Gợi ý`, xp: null, vnd: 2000, kind: 'hint_pack', icon: '💡' },
  // Khung avatar (vẽ bằng CSS trong brandTheme.css, theo id)
  { id: 'frame_sakura', name: 'Khung Sakura', xp: null, vnd: 8000, kind: 'frame', icon: '🌸' },
  { id: 'frame_matcha', name: 'Khung Matcha', xp: null, vnd: 8000, kind: 'frame', icon: '🍵' },
  { id: 'frame_night', name: 'Khung Đêm sao', xp: null, vnd: 10000, kind: 'frame', icon: '🌙' },
  { id: 'frame_fire', name: 'Khung Lửa chuỗi', xp: null, vnd: 10000, kind: 'frame', icon: '🔥' },
  { id: 'frame_gold', name: 'Khung Vàng', xp: null, vnd: 15000, kind: 'frame', icon: '👑' },
  // Khung thưởng bảng xếp hạng (không bán, xem RANK_REWARD_FRAMES)
  { id: 'frame_week_1', name: 'Quán quân tuần', xp: null, vnd: null, kind: 'frame', icon: '🥇', reward: 'Top 1 tuần' },
  { id: 'frame_week_2', name: 'Á quân tuần', xp: null, vnd: null, kind: 'frame', icon: '🥈', reward: 'Top 2 tuần' },
  { id: 'frame_week_3', name: 'Hạng 3 tuần', xp: null, vnd: null, kind: 'frame', icon: '🥉', reward: 'Top 3 tuần' },
  { id: 'frame_month_1', name: 'Quán quân tháng', xp: null, vnd: null, kind: 'frame', icon: '🏆', reward: 'Top 1 tháng' },
  { id: 'frame_month_2', name: 'Á quân tháng', xp: null, vnd: null, kind: 'frame', icon: '🏆', reward: 'Top 2 tháng' },
  { id: 'frame_month_3', name: 'Hạng 3 tháng', xp: null, vnd: null, kind: 'frame', icon: '🏆', reward: 'Top 3 tháng' },
  // Khung thưởng thử thách (không bán, xem CHALLENGE_FRAMES)
  { id: 'frame_event_sakura', name: 'Hoa thử thách', xp: null, vnd: null, kind: 'frame', icon: '🌸', reward: 'Hoàn thành thử thách' },
  { id: 'frame_event_star', name: 'Sao thử thách', xp: null, vnd: null, kind: 'frame', icon: '⭐', reward: 'Hoàn thành thử thách' },
  { id: 'frame_event_fire', name: 'Lửa thử thách', xp: null, vnd: null, kind: 'frame', icon: '🔥', reward: 'Hoàn thành thử thách' },
  // Màu nhấn toàn app
  { id: 'accent_matcha', name: 'Màu Matcha', xp: null, vnd: 10000, kind: 'accent', icon: '🟩' },
  { id: 'accent_ocean', name: 'Màu Biển', xp: null, vnd: 10000, kind: 'accent', icon: '🟦' },
  { id: 'accent_fuji', name: 'Màu Hoa Fuji', xp: null, vnd: 10000, kind: 'accent', icon: '🟪' },
  { id: 'accent_mikan', name: 'Màu Quýt', xp: null, vnd: 10000, kind: 'accent', icon: '🟧' },
  // Phụ kiện cho Poko
  { id: 'shiba_ribbon', name: 'Nơ', xp: null, vnd: 5000, kind: 'shiba', icon: '🎀' },
  { id: 'shiba_sakura', name: 'Hoa anh đào', xp: null, vnd: 5000, kind: 'shiba', icon: '🌸' },
  { id: 'shiba_glasses', name: 'Kính râm', xp: null, vnd: 6500, kind: 'shiba', icon: '🕶️' },
  { id: 'shiba_hat', name: 'Mũ phớt', xp: null, vnd: 6500, kind: 'shiba', icon: '🎩' },
  { id: 'shiba_crown', name: 'Vương miện', xp: null, vnd: 8000, kind: 'shiba', icon: '👑' },
];
export const COSMETIC_SLOTS: { slot: CosmeticSlot; label: string }[] = [
  { slot: 'frame', label: 'Khung avatar' }, { slot: 'accent', label: 'Màu giao diện' }, { slot: 'shiba', label: 'Phụ kiện Poko' },
];

/** Số Yên trừ khi mua bằng Yên (ít nhất ¥1). */
export const itemYen = (item: ShopItem, rate: number) => item.vnd === null ? null : Math.max(1, yenFromVnd(item.vnd, rate));

type Wallet = { coins?: number; xp?: number; hints?: number; streakFreezes?: number; ownedItems?: string[]; equipped?: Equipped };
type Patch = { coins?: number; xp?: number; hints?: number; streakFreezes?: number; ownedItems?: string[]; equipped?: Equipped };

export type HintCost = { pay: 'credit'; label: string } | { pay: 'xp'; amount: number; label: string } | { pay: null; label: string };
/**
 * Bấm nút Gợi ý thì trả bằng gì: lượt còn trong gói, hết lượt thì trừ EXP (Gợi ý không bao giờ trừ Yên).
 * Máy chủ dùng đúng hàm này khi trừ ('hint_auto'), nên số trên nút khớp với số bị trừ.
 */
export function hintCost(user: Wallet): HintCost {
  const hints = Math.max(0, Number(user.hints) || 0), points = Number(user.xp) || 0;
  if (hints > 0) return { pay: 'credit', label: `còn ${hints} lượt` };
  if (points >= HINT_XP) return { pay: 'xp', amount: HINT_XP, label: `${HINT_XP} EXP` };
  return { pay: null, label: `${HINT_XP} EXP` };
}

/**
 * Tính thay đổi khi mua; trả về lỗi tiếng Việt nếu không mua được. Mua đồ trang trí thì mặc luôn.
 * 'hint' = trả 50 EXP và dùng ngay; 'hint_use' = dùng 1 lượt Gợi ý đã mua trong gói;
 * 'hint_auto' = nút Gợi ý khi làm bài: còn lượt trong gói thì dùng lượt, hết thì trừ 50 EXP (theo hintCost).
 */
export function applyPurchase(user: Wallet, itemId: string, pay: PayWith = 'xp', rate = 170): { patch: Patch } | { error: string } {
  const hints = Math.max(0, Number(user.hints) || 0);
  if (itemId === 'hint_auto') {
    const cost = hintCost(user);
    if (cost.pay === null) return { error: `Cần ${HINT_XP} EXP để dùng Gợi ý (bạn đang có ${Number(user.xp) || 0} EXP). Làm thêm bài để kiếm EXP nhé.` };
    return applyPurchase(user, cost.pay === 'credit' ? 'hint_use' : 'hint', 'xp', rate);
  }
  if (itemId === 'hint_use') return hints > 0 ? { patch: { hints: hints - 1 } } : { error: 'Bạn đã hết lượt Gợi ý.' };
  const item = SHOP_ITEMS.find(i => i.id === itemId);
  if (!item) return { error: 'Món này không có trong cửa hàng.' };
  const owned = Array.isArray(user.ownedItems) ? user.ownedItems : [];
  if (['frame', 'accent', 'shiba'].includes(item.kind) && owned.includes(item.id)) return { error: 'Bạn đã có món này.' };
  if (item.reward) return { error: `Khung này không bán, chỉ dành cho ${item.reward} trên bảng xếp hạng.` };

  let pricePatch: Patch;
  if (pay === 'yen') {
    const price = itemYen(item, rate), coins = Number(user.coins) || 0;
    if (price === null) return { error: 'Món này chỉ mua bằng EXP.' };
    if (coins < price) return { error: `Cần ¥${price}, ví đang có ¥${coins}. Hãy nạp thêm.` };
    pricePatch = { coins: coins - price };
  } else {
    const points = Number(user.xp) || 0;
    if (item.xp === null) return { error: 'Món này chỉ mua bằng Yên.' };
    if (points < item.xp) return { error: `Cần ${item.xp} EXP, bạn đang có ${points} EXP.` };
    pricePatch = { xp: points - item.xp };
  }

  if (item.kind === 'freeze') {
    const freezes = Number(user.streakFreezes) || 0;
    if (freezes >= MAX_STREAK_FREEZES) return { error: `Bạn đã giữ tối đa ${MAX_STREAK_FREEZES} lượt đóng băng.` };
    return { patch: { ...pricePatch, streakFreezes: freezes + 1 } };
  }
  if (item.kind === 'hint') return { patch: pricePatch };
  if (item.kind === 'hint_pack') {
    if (hints + HINT_PACK_SIZE > MAX_HINTS) return { error: `Bạn đang giữ ${hints} lượt Gợi ý, dùng bớt rồi mua thêm nhé.` };
    return { patch: { ...pricePatch, hints: hints + HINT_PACK_SIZE } };
  }
  return { patch: { ...pricePatch, ownedItems: [...owned, item.id], equipped: { ...user.equipped, [item.kind]: item.id } } };
}

/** Mặc / tháo đồ đã mua (itemId rỗng = tháo ô đó). */
export function applyEquip(user: Wallet, slot: string, itemId: string): { patch: Patch } | { error: string } {
  if (!COSMETIC_SLOTS.some(s => s.slot === slot)) return { error: 'Ô trang trí không hợp lệ.' };
  const equipped: Equipped = { ...user.equipped };
  if (!itemId) { delete equipped[slot as CosmeticSlot]; return { patch: { equipped } }; }
  const item = SHOP_ITEMS.find(i => i.id === itemId && i.kind === slot);
  if (!item || !(user.ownedItems || []).includes(itemId)) return { error: 'Bạn chưa có món này.' };
  return { patch: { equipped: { ...equipped, [slot]: itemId } } };
}
