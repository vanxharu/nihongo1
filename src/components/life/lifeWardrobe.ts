// The player's body, hair and wardrobe in "Sống ở Nhật" (pure data + rules, unit-tested):
// what can be worn in which slot, where it is sold, how warm / smart it is, what size fits,
// how the weather and the occasion react to an outfit, and what people say about it.
import type { LifeLine, LifePlace } from '../../data/lifeStory';
import type { Season } from './lifeSystems';
import type { Look } from './rig';

export type HairStyle = 'short' | 'long' | 'bun' | 'pony' | 'thin' | 'bob' | 'buzz' | 'spiky';
export interface Avatar { female: boolean; cm: number; kg: number; skin: string; style: HairStyle; hair: string }
export const AVATAR: Record<'m' | 'f', Avatar> = {
  m: { female: false, cm: 168, kg: 62, skin: '#e3b48f', style: 'short', hair: '#1c1a19' },
  f: { female: true, cm: 156, kg: 50, skin: '#e3b48f', style: 'long', hair: '#1c1a19' },
};
export const BODY = { cm: [145, 190], kg: [40, 110] } as const;
export const SKINS = [
  { hex: '#f6d9c2', vi: 'Trắng sáng' }, { hex: '#edc6a6', vi: 'Sáng' }, { hex: '#e3b48f', vi: 'Tự nhiên' },
  { hex: '#cd9c73', vi: 'Bánh mật' }, { hex: '#a97a52', vi: 'Nâu' }, { hex: '#7b5338', vi: 'Nâu sậm' },
];
/** order: what to tell the stylist (美容師) to get this cut. */
export const HAIR_STYLES: { id: HairStyle; vi: string; ja: string; order: string; orderVi: string }[] = [
  { id: 'short', vi: 'Ngắn gọn', ja: 'ショート', order: '{短|みじか}く{切|き}ってください。', orderVi: 'Cắt ngắn giúp tôi.' },
  { id: 'buzz', vi: 'Đầu đinh', ja: '{坊主|ぼうず}', order: '{坊主|ぼうず}にしてください。', orderVi: 'Cạo đầu đinh giúp tôi.' },
  { id: 'spiky', vi: 'Vuốt dựng', ja: 'ツーブロック', order: '{横|よこ}を{刈|か}り{上|あ}げて、{上|うえ}は{立|た}たせてください。', orderVi: 'Cạo cao hai bên, phía trên vuốt dựng.' },
  { id: 'bob', vi: 'Tóc bob', ja: 'ボブ', order: '{肩|かた}の{上|うえ}でそろえて、ボブにしてください。', orderVi: 'Cắt bằng trên vai, kiểu bob.' },
  { id: 'long', vi: 'Dài xoã', ja: 'ロング', order: '{長|なが}さは{変|か}えないで、{毛先|けさき}だけそろえてください。', orderVi: 'Giữ độ dài, chỉ tỉa đuôi tóc.' },
  { id: 'pony', vi: 'Buộc đuôi ngựa', ja: 'ポニーテール', order: '{後|うし}ろで{結|むす}べる{長|なが}さにしてください。', orderVi: 'Để độ dài buộc được phía sau.' },
  { id: 'bun', vi: 'Búi cao', ja: 'お{団子|だんご}', order: 'お{団子|だんご}にまとめてください。', orderVi: 'Búi gọn lên giúp tôi.' },
];
export const HAIR_COLORS: { hex: string; vi: string; ja: string }[] = [
  { hex: '#1c1a19', vi: 'Đen', ja: '{黒|くろ}' }, { hex: '#3b2a20', vi: 'Nâu đen', ja: 'ダークブラウン' }, { hex: '#6b4a32', vi: 'Nâu', ja: '{茶色|ちゃいろ}' },
  { hex: '#a9793f', vi: 'Nâu sáng', ja: '{明|あか}るい{茶色|ちゃいろ}' }, { hex: '#d8b45a', vi: 'Vàng', ja: '{金髪|きんぱつ}' }, { hex: '#7a2e2e', vi: 'Đỏ rượu', ja: 'ワインレッド' },
  { hex: '#9aa0a6', vi: 'Xám khói', ja: 'グレー' },
];
export const SALON = { cut: 3200, color: 4800 };

export type Slot = 'top' | 'bottom' | 'outer' | 'set' | 'shoes' | 'head' | 'face' | 'neck' | 'bag';
export const SLOTS: { id: Slot; vi: string; ja: string }[] = [
  { id: 'top', vi: 'Áo', ja: 'トップス' }, { id: 'bottom', vi: 'Quần / váy', ja: 'ボトムス' }, { id: 'outer', vi: 'Áo khoác', ja: 'アウター' },
  { id: 'set', vi: 'Đồ bộ', ja: 'セット' }, { id: 'shoes', vi: 'Giày', ja: '{靴|くつ}' }, { id: 'head', vi: 'Mũ', ja: '{帽子|ぼうし}' },
  { id: 'face', vi: 'Kính / khẩu trang', ja: '{顔|かお}まわり' }, { id: 'neck', vi: 'Khăn', ja: 'マフラー' }, { id: 'bag', vi: 'Túi', ja: 'かばん' },
];
type Where = 'start' | 'super' | 'fukuya' | 'gift';
/** warm: how much it keeps the cold out; smart: how dressed-up it reads; sized: the clerk asks for your size. */
export interface Wear { id: string; slot: Slot; ja: string; vi: string; yen: number; at: Where; warm: number; smart: number; sized?: boolean; look: Partial<Look> }
const W = (id: string, slot: Slot, ja: string, vi: string, yen: number, at: Where, warm: number, smart: number, look: Partial<Look>, sized = false): Wear => ({ id, slot, ja, vi, yen, at, warm, smart, look, sized });

export const WEARS: Wear[] = [
  // tops
  W('tee', 'top', 'Tシャツ', 'Áo thun', 0, 'start', 0, 0, { top: '#e9e6df', long: false }),
  W('longtee', 'top', '{長袖|ながそで}シャツ', 'Áo dài tay', 0, 'start', 1, 0, { top: '#3b4a5e', long: true }),
  W('polo', 'top', 'ポロシャツ', 'Áo polo', 1980, 'super', 0, 1, { top: '#2f6f5f', long: false, collar: true }, true),
  W('hoodie', 'top', 'パーカー', 'Áo hoodie', 2980, 'super', 2, 0, { top: '#8a8f98', long: true, hood: true }, true),
  W('sweater', 'top', 'セーター', 'Áo len', 3480, 'super', 3, 1, { top: '#a8553f', long: true }, true),
  W('shirt', 'top', 'ワイシャツ', 'Áo sơ mi', 3900, 'fukuya', 1, 2, { top: '#f1f1ee', long: true, collar: true }, true),
  W('stripe', 'top', 'ボーダーシャツ', 'Áo kẻ ngang', 2900, 'fukuya', 1, 1, { top: '#31507a', long: true, accent: '#f1f1ee', stripes: true }, true),
  // bottoms
  W('jeans', 'bottom', 'ジーンズ', 'Quần jean', 0, 'start', 1, 0, { bottom: '#2f3d55' }),
  W('shorts', 'bottom', '{短|たん}パン', 'Quần short', 1480, 'super', -1, 0, { bottom: '#6b6f58', short: true }, true),
  W('chino', 'bottom', 'チノパン', 'Quần kaki', 2480, 'super', 1, 1, { bottom: '#b39a74' }, true),
  W('slacks', 'bottom', 'スラックス', 'Quần tây', 4900, 'fukuya', 1, 2, { bottom: '#2c3038' }, true),
  W('skirt', 'bottom', 'スカート', 'Chân váy', 3900, 'fukuya', 0, 1, { bottom: '#4d4a5c', skirt: true }, true),
  // outerwear
  W('down', 'outer', 'ダウンジャケット', 'Áo phao', 5980, 'super', 4, 0, { outfit: 'winter', top: '#2f4058', long: true }, true),
  W('coat', 'outer', 'コート', 'Áo măng tô', 12800, 'fukuya', 4, 2, { outfit: 'winter', top: '#6b5a48', long: true }, true),
  W('ohsagari', 'outer', 'お{下|さ}がりのジャンパー', 'Áo khoác đàn anh cho lại', 0, 'gift', 3, 0, { outfit: 'winter', top: '#3d5a40', long: true }),
  // whole outfits
  W('suit', 'set', 'スーツ', 'Bộ vest', 19800, 'fukuya', 2, 3, { outfit: 'suit', top: '#2c3646', bottom: '#2c3646', accent: '#7a2e2e', long: true }, true),
  W('yukata', 'set', '{浴衣|ゆかた}', 'Yukata', 6800, 'fukuya', 0, 2, { outfit: 'yukata', top: '#2f4a7a', bottom: '#2f4a7a', accent: '#e8c35a', long: true }, true),
  W('jinbei', 'set', '{甚平|じんべい}', 'Jinbei (đồ mặc mùa hè)', 2980, 'super', -1, 0, { outfit: 'casual', top: '#3a5068', bottom: '#3a5068', long: false, short: true, collar: true }, true),
  // shoes
  W('sneaker', 'shoes', 'スニーカー', 'Giày thể thao', 0, 'start', 0, 0, { shoes: '#e7e5e0' }),
  W('sandal', 'shoes', 'サンダル', 'Dép xăng đan', 980, 'super', -1, 0, { shoes: '#6b4a32' }),
  W('boots', 'shoes', 'ブーツ', 'Giày bốt', 4980, 'super', 1, 1, { shoes: '#3a2a20' }),
  W('leather', 'shoes', '{革靴|かわぐつ}', 'Giày da', 6900, 'fukuya', 0, 2, { shoes: '#1b1715' }),
  // head
  W('cap', 'head', 'キャップ', 'Mũ lưỡi trai', 1280, 'super', 0, 0, { hat: 'cap', hatColor: '#2f4058' }),
  W('beanie', 'head', 'ニット{帽|ぼう}', 'Mũ len', 1480, 'super', 1, 0, { hat: 'beanie', hatColor: '#8a3a3a' }),
  W('straw', 'head', '{麦|むぎ}わら{帽子|ぼうし}', 'Mũ rơm', 1980, 'fukuya', 0, 1, { hat: 'straw', hatColor: '#d9c08a' }),
  // face
  W('glasses', 'face', '{眼鏡|めがね}', 'Kính', 5500, 'fukuya', 0, 1, { glasses: true }),
  W('mask', 'face', 'マスク', 'Khẩu trang', 298, 'super', 0, 0, { mask: true }),
  // neck
  W('muffler', 'neck', 'マフラー', 'Khăn quàng', 1980, 'super', 1, 1, { scarf: '#b03a2e' }),
  W('teami', 'neck', '{手編|てあ}みのマフラー', 'Khăn len đan tay', 0, 'gift', 2, 1, { scarf: '#d9b45a' }),
  // bags
  W('ruck', 'bag', 'リュック', 'Ba lô', 3980, 'fukuya', 0, 0, { bag: '#30343c' }),
  W('tote', 'bag', 'トートバッグ', 'Túi tote', 1500, 'super', 0, 1, { bag: '#c9b79a' }),
];
export const WEAR = Object.fromEntries(WEARS.map(w => [w.id, w])) as Record<string, Wear>;
export type Wearing = Partial<Record<Slot, string>>;
export const START_WEAR: Wearing = { top: 'longtee', bottom: 'jeans', shoes: 'sneaker' };
export const START_OWNED = WEARS.filter(w => w.at === 'start').map(w => w.id);
export const sold = (at: 'super' | 'fukuya') => WEARS.filter(w => w.at === at);

const clampN = (v: number, [a, b]: readonly [number, number]) => Math.max(a, Math.min(b, Math.round(v)));
/** Repairs anything read from an old save. */
export function fixAvatar(a?: Partial<Avatar> | null): Avatar {
  const base = AVATAR[a?.female ? 'f' : 'm'];
  return {
    female: !!a?.female, cm: clampN(Number(a?.cm) || base.cm, BODY.cm), kg: clampN(Number(a?.kg) || base.kg, BODY.kg),
    skin: SKINS.some(s => s.hex === a?.skin) ? a!.skin! : base.skin, style: HAIR_STYLES.some(h => h.id === a?.style) ? a!.style! : base.style,
    hair: HAIR_COLORS.some(h => h.hex === a?.hair) ? a!.hair! : base.hair,
  };
}
export function fixWearing(w: Wearing | undefined | null, owned: string[]): Wearing {
  const out: Wearing = {};
  for (const [slot, id] of Object.entries(w || {}) as [Slot, string][]) if (WEAR[id]?.slot === slot && owned.includes(id)) out[slot] = id;
  if (!out.set) { out.top ??= 'tee'; out.bottom ??= 'jeans'; }
  out.shoes ??= 'sneaker';
  return out;
}
/** Put an item on (or take it off when it is already on). Tops, bottoms and shoes cannot be left empty. */
export function toggleWear(w: Wearing, id: string): Wearing {
  const it = WEAR[id]; if (!it) return w;
  const on = w[it.slot] === id, must = it.slot === 'top' || it.slot === 'bottom' || it.slot === 'shoes';
  if (on && must) return w;
  const out = { ...w }; if (on) delete out[it.slot]; else out[it.slot] = id;
  return out;
}

const items = (w: Wearing) => (Object.keys(w) as Slot[]).filter(s => !(w.set && (s === 'top' || s === 'bottom'))).map(s => WEAR[w[s]!]).filter(Boolean);
export const warmth = (w: Wearing) => items(w).reduce((a, i) => a + i.warm, 0);
export const smartness = (w: Wearing) => Math.max(0, ...items(w).map(i => i.smart)) + (w.set === 'suit' || (WEAR[w.top || '']?.smart >= 2 && WEAR[w.bottom || '']?.smart >= 2) ? 1 : 0);

/** How wide the body is drawn for a height and weight (1 = average build). */
export const girthOf = (cm: number, kg: number) => Math.max(0.82, Math.min(1.42, 1 + (kg / (cm / 100) ** 2 - 22) * 0.034));
/** 3D look of the player: body + hair + everything worn. */
export function avatarLook(a: Avatar, w: Wearing): Look {
  let l: Look = { outfit: 'casual', top: '#e9e6df', bottom: '#2f3d55', hair: a.hair, style: a.style, skin: a.skin, female: a.female, scale: a.cm / 170, girth: girthOf(a.cm, a.kg), scarf: '' };
  const order: Slot[] = w.set ? ['set', 'outer', 'shoes', 'head', 'face', 'neck', 'bag'] : ['top', 'bottom', 'outer', 'shoes', 'head', 'face', 'neck', 'bag'];
  for (const s of order) { const it = WEAR[w[s] || '']; if (it) l = { ...l, ...it.look }; }
  if (w.set === 'yukata') l = { ...l, scarf: '', bag: undefined }; // nothing over a yukata
  return l;
}

/** Japanese clothing size for a body: S / M / L / LL. */
export const SIZES = ['S', 'M', 'L', 'LL'] as const;
export type Size = typeof SIZES[number];
export function sizeFor(a: Avatar): Size {
  const byHeight = a.cm < (a.female ? 154 : 163) ? 0 : a.cm < (a.female ? 162 : 172) ? 1 : a.cm < (a.female ? 170 : 181) ? 2 : 3;
  const g = girthOf(a.cm, a.kg);
  return SIZES[Math.max(0, Math.min(3, byHeight + (g > 1.2 ? 1 : 0)))];
}

/** What going outside in this outfit does to you: too thin in winter, too heavy in summer. */
export function weatherEffect(w: Wearing, season: Season): { hp: number; ja: string; vi: string } | null {
  const t = warmth(w);
  if (season === 'winter' && t < 4) return { hp: t < 2 ? -12 : -6, ja: '{寒|さむ}い！もっと{暖|あたた}かい{服|ふく}を{着|き}ないと。', vi: 'Lạnh quá! Phải mặc ấm hơn (áo khoác, khăn, mũ len).' };
  if (season === 'summer' && t >= 4) return { hp: -8, ja: '{暑|あつ}い…{汗|あせ}びっしょりだ。', vi: 'Nóng quá, mồ hôi ướt hết. Mùa hè mặc mỏng thôi.' };
  if (season !== 'summer' && season !== 'winter' && t >= 7) return { hp: -4, ja: 'ちょっと{着|き}すぎたかな。', vi: 'Mặc hơi nhiều lớp quá.' };
  return null;
}
/** Dressing for the occasion: a yukata at the shrine, smart clothes for the offices. */
export function occasionBonus(place: LifePlace, w: Wearing): { bond?: string[]; trust?: number; ja: string; vi: string } | null {
  if (place === 'shrine' && w.set === 'yukata') return { bond: ['miko', 'sato', 'tenin'], ja: '{浴衣|ゆかた}でお{参|まい}り、いいですね。', vi: 'Mặc yukata đi đền: mọi người ở đây quý bạn hơn (thân thiết +3).' };
  if ((place === 'cityhall' || place === 'post' || place === 'clinic') && smartness(w) >= 3) return { trust: 2, ja: 'きちんとした{服装|ふくそう}ですね。', vi: 'Ăn mặc chỉnh tề khi đi làm thủ tục: uy tín +2.' };
  return null;
}

/** Friends who give clothes once you are close (2 hearts). */
export const WEAR_GIFTS: Record<string, { id: string; line: LifeLine }> = {
  kanri: { id: 'teami', line: { who: 'kanri', ja: 'これ、{私|わたし}が{編|あ}んだマフラーです。{寒|さむ}いから{使|つか}ってくださいね。', vi: 'Đây là khăn tôi tự đan. Trời lạnh, cháu dùng nhé.' } },
  senpai: { id: 'ohsagari', line: { who: 'senpai', ja: 'このジャンパー、もう{着|き}ないからあげるよ。{冬|ふゆ}は{本当|ほんとう}に{寒|さむ}いからね。', vi: 'Cái áo khoác này anh không mặc nữa, cho em. Mùa đông ở đây lạnh thật đấy.' } },
};

/** Everything other people can see: used to notice that you changed something. */
export const lookKey = (a: Avatar, w: Wearing) => [a.style, a.hair, ...(['set', 'top', 'bottom', 'outer', 'head', 'face', 'neck'] as Slot[]).map(s => w[s] || '')].join('|');
/** What someone says when you turn up looking different from last time (null = nothing to say). `nice` remarks make you closer. */
export function remark(who: string, prev: string | undefined, a: Avatar, w: Wearing, season: Season): { line: LifeLine; nice: boolean } | null {
  const now = lookKey(a, w); if (prev === undefined || prev === now) return null;
  const [style, hair, set, top, , outer, head, face] = prev.split('|');
  const say = (ja: string, vi: string, nice = true) => ({ line: { who, ja, vi }, nice });
  if (season === 'winter' && warmth(w) < 2) return say('その{格好|かっこう}、{寒|さむ}くないですか。{風邪|かぜ}をひきますよ。', 'Mặc thế không lạnh à? Cảm đấy.', false);
  if (w.set && w.set !== set) return w.set === 'suit' ? say('スーツ、よく{似合|にあ}っていますね。', 'Bộ vest hợp với bạn lắm.') : w.set === 'yukata' ? say('{浴衣|ゆかた}、すてきですね！', 'Bộ yukata đẹp quá!') : say('{涼|すず}しそうな{甚平|じんべい}ですね。', 'Bộ jinbei trông mát nhỉ.');
  if (a.style !== style) return say('{髪|かみ}を{切|き}りましたか。さっぱりしましたね。', 'Bạn cắt tóc à? Trông gọn gàng hẳn.');
  if (a.hair !== hair) return say('{髪|かみ}の{色|いろ}、{変|か}えましたね。いい{感|かん}じです。', 'Bạn đổi màu tóc nhỉ. Trông hay đấy.');
  if (w.outer && w.outer !== outer) return say('{暖|あたた}かそうな{上着|うわぎ}ですね。', 'Áo khoác trông ấm nhỉ.');
  if (w.face === 'glasses' && face !== 'glasses') return say('{眼鏡|めがね}をかけたんですね。{似合|にあ}っています。', 'Bạn đeo kính rồi à. Hợp lắm.');
  if (w.head && w.head !== head) return say('その{帽子|ぼうし}、いいですね。', 'Cái mũ đó đẹp đấy.');
  if (w.top && w.top !== top && !w.set) return say('{新|あたら}しい{服|ふく}ですか。{似合|にあ}いますね。', 'Áo mới à? Hợp với bạn đấy.');
  return null;
}

/** What the shop clerk says. */
export const CLERK = {
  show: (it: Wear) => ({ ja: `こちらは${it.ja}です。${it.yen.toLocaleString('ja-JP')}{円|えん}でございます。`, vi: `Đây là ${it.vi.toLowerCase()}. Giá ${it.yen.toLocaleString('ja-JP')} yên ạ.` }),
  tryOn: { ja: 'ご{試着|しちゃく}なさいますか。{試着室|しちゃくしつ}はあちらです。', vi: 'Quý khách mặc thử không ạ? Phòng thử đồ ở đằng kia.' },
  size: { ja: 'サイズはいかがなさいますか。', vi: 'Quý khách lấy cỡ nào ạ?' },
  small: { ja: '{少|すこ}し{小|ちい}さいようです。{一|ひと}つ{上|うえ}のサイズはいかがですか。', vi: 'Có vẻ hơi chật. Quý khách thử cỡ lớn hơn một bậc nhé?' },
  big: { ja: '{少|すこ}し{大|おお}きいようです。{一|ひと}つ{下|した}のサイズはいかがですか。', vi: 'Có vẻ hơi rộng. Quý khách thử cỡ nhỏ hơn một bậc nhé?' },
  fit: { ja: 'よくお{似合|にあ}いです。ありがとうございます。', vi: 'Rất hợp với quý khách. Xin cảm ơn ạ.' },
  thanks: { ja: 'お{買|か}い{上|あ}げありがとうございます。', vi: 'Cảm ơn quý khách đã mua hàng.' },
  poor: { ja: '{申|もう}し{訳|わけ}ございません、お{金|かね}が{足|た}りないようです。', vi: 'Xin lỗi quý khách, hình như không đủ tiền ạ.' },
};
/** What you say to buy it. */
export const ASK = {
  buy: (it: Wear) => ({ ja: `この${it.ja}をください。`, vi: `Cho tôi lấy ${it.vi.toLowerCase()} này.` }),
  size: (s: Size) => ({ ja: `${s}サイズをお{願|ねが}いします。`, vi: `Cho tôi cỡ ${s}.` }),
  color: (c: { ja: string; vi: string }) => ({ ja: `${c.ja}に{染|そ}めてください。`, vi: `Nhuộm màu ${c.vi.toLowerCase()} giúp tôi.` }),
};
export const STYLIST = {
  ask: { ja: '{今日|きょう}はどうなさいますか。', vi: 'Hôm nay anh/chị muốn làm thế nào ạ?' },
  ok: { ja: 'かしこまりました。では、{始|はじ}めますね。', vi: 'Vâng ạ. Vậy tôi bắt đầu nhé.' },
  done: { ja: 'はい、できました。いかがですか。', vi: 'Xong rồi ạ. Anh/chị thấy thế nào?' },
  poor: { ja: '{申|もう}し{訳|わけ}ありません、お{金|かね}が{足|た}りないようです。', vi: 'Xin lỗi, hình như không đủ tiền ạ.' },
};
