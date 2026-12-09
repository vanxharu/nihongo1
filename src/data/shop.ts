// Cửa hàng Yên (¥): dùng chung cho client (hiển thị) và server (tính giá, trừ tiền).
export type CosmeticSlot = 'frame' | 'accent' | 'shiba';
export type ShopItem = { id: string; name: string; price: number; kind: 'freeze' | 'hint' | CosmeticSlot; icon: string };
export type Equipped = Partial<Record<CosmeticSlot, string>>;

export const MAX_STREAK_FREEZES = 2;
export const HINT_PRICE = 50;
export const SHOP_ITEMS: ShopItem[] = [
  { id: 'streak_freeze', name: 'Đóng băng chuỗi', price: 500, kind: 'freeze', icon: '🧊' },
  { id: 'hint', name: 'Gợi ý', price: HINT_PRICE, kind: 'hint', icon: '💡' },
  // Khung avatar (vẽ bằng CSS trong brandTheme.css, theo id)
  { id: 'frame_sakura', name: 'Khung Sakura', price: 1500, kind: 'frame', icon: '🌸' },
  { id: 'frame_matcha', name: 'Khung Matcha', price: 1500, kind: 'frame', icon: '🍵' },
  { id: 'frame_night', name: 'Khung Đêm sao', price: 2000, kind: 'frame', icon: '🌙' },
  { id: 'frame_fire', name: 'Khung Lửa chuỗi', price: 2000, kind: 'frame', icon: '🔥' },
  { id: 'frame_gold', name: 'Khung Vàng', price: 3000, kind: 'frame', icon: '👑' },
  // Màu nhấn toàn app
  { id: 'accent_matcha', name: 'Màu Matcha', price: 2000, kind: 'accent', icon: '🟩' },
  { id: 'accent_ocean', name: 'Màu Biển', price: 2000, kind: 'accent', icon: '🟦' },
  { id: 'accent_fuji', name: 'Màu Hoa Fuji', price: 2000, kind: 'accent', icon: '🟪' },
  { id: 'accent_mikan', name: 'Màu Quýt', price: 2000, kind: 'accent', icon: '🟧' },
  // Phụ kiện cho Shiba
  { id: 'shiba_ribbon', name: 'Nơ', price: 1000, kind: 'shiba', icon: '🎀' },
  { id: 'shiba_sakura', name: 'Hoa anh đào', price: 1000, kind: 'shiba', icon: '🌸' },
  { id: 'shiba_glasses', name: 'Kính râm', price: 1500, kind: 'shiba', icon: '🕶️' },
  { id: 'shiba_hat', name: 'Mũ phớt', price: 1500, kind: 'shiba', icon: '🎩' },
  { id: 'shiba_crown', name: 'Vương miện', price: 3000, kind: 'shiba', icon: '👑' },
];
export const COSMETIC_SLOTS: { slot: CosmeticSlot; label: string }[] = [
  { slot: 'frame', label: 'Khung avatar' }, { slot: 'accent', label: 'Màu giao diện' }, { slot: 'shiba', label: 'Phụ kiện Shiba' },
];

type Wallet = { coins?: number; streakFreezes?: number; ownedItems?: string[]; equipped?: Equipped };
type Patch = { coins?: number; streakFreezes?: number; ownedItems?: string[]; equipped?: Equipped };

/** Tính thay đổi khi mua; trả về lỗi tiếng Việt nếu không mua được. Mua đồ trang trí thì mặc luôn. */
export function applyPurchase(user: Wallet, itemId: string): { patch: Patch } | { error: string } {
  const item = SHOP_ITEMS.find(i => i.id === itemId);
  if (!item) return { error: 'Món này không có trong cửa hàng.' };
  const coins = Number(user.coins) || 0;
  const owned = Array.isArray(user.ownedItems) ? user.ownedItems : [];
  if (item.kind !== 'freeze' && item.kind !== 'hint' && owned.includes(item.id)) return { error: 'Bạn đã có món này.' };
  if (coins < item.price) return { error: `Cần ¥${item.price}, bạn đang có ¥${coins}.` };
  if (item.kind === 'freeze') {
    const freezes = Number(user.streakFreezes) || 0;
    if (freezes >= MAX_STREAK_FREEZES) return { error: `Bạn đã giữ tối đa ${MAX_STREAK_FREEZES} lượt đóng băng.` };
    return { patch: { coins: coins - item.price, streakFreezes: freezes + 1 } };
  }
  if (item.kind === 'hint') return { patch: { coins: coins - item.price } };
  return { patch: { coins: coins - item.price, ownedItems: [...owned, item.id], equipped: { ...user.equipped, [item.kind]: item.id } } };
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
