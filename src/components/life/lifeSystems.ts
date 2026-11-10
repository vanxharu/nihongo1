// Game systems for "Sống ở Nhật" (pure logic, unit-tested): seasons & weather, factory shift orders,
// shop / money / change, the monthly payslip, friendship levels, and pronunciation similarity.
import { normAnswer, type LifeChoice, type LifeJob } from '../../data/lifeStory';

// ── seasons & weather ─────────────────────────────────────────────────
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type Weather = 'clear' | 'rain' | 'snow';
/** "Tháng 6 · 19:00" → 6; the first days ("Ngày 3 · …") are in April, when trainees usually arrive. */
export const monthOf = (time?: string) => { const m = time?.match(/Tháng\s*(\d{1,2})/); return m ? +m[1] : 4; };
export const seasonOf = (month: number): Season => month >= 3 && month <= 5 ? 'spring' : month <= 8 && month >= 6 ? 'summer' : month >= 9 && month <= 11 ? 'autumn' : 'winter';
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
/** Weather of a scene: rainy season in June, snow most winter days, an odd shower otherwise (fixed per scene). */
export function weatherFor(sceneId: string, month: number): Weather {
  const h = hash(sceneId), s = seasonOf(month);
  if (s === 'winter') return h % 3 !== 2 ? 'snow' : 'clear';
  if (month === 6) return h % 3 !== 2 ? 'rain' : 'clear';
  return h % 6 === 0 ? 'rain' : 'clear';
}
export const SEASON_VI: Record<Season, string> = { spring: 'Xuân 🌸', summer: 'Hè ☀️', autumn: 'Thu 🍁', winter: 'Đông ❄️' };
export const WEATHER_JA: Record<Weather, string> = { clear: '晴れ', rain: '雨', snow: '雪' };

// ── factory shift: sort parts by colour, rejects to the 不良品 box ─────
export type Bin = 'left' | 'center' | 'right' | 'ng';
export type PartColor = 'red' | 'blue' | 'yellow';
export const PART: Record<PartColor, { ja: string; vi: string; hex: string }> = {
  red: { ja: '{赤|あか}', vi: 'đỏ', hex: '#d94f3d' }, blue: { ja: '{青|あお}', vi: 'xanh', hex: '#3f7ab0' }, yellow: { ja: '{黄色|きいろ}', vi: 'vàng', hex: '#e8b04a' },
};
export const BIN: Record<Bin, { ja: string; vi: string }> = {
  left: { ja: '{左|ひだり}', vi: 'trái' }, center: { ja: '{真|ま}ん{中|なか}', vi: 'giữa' }, right: { ja: '{右|みぎ}', vi: 'phải' }, ng: { ja: '{不良品|ふりょうひん}', vi: 'hàng lỗi' },
};
export interface Shift { rules: [Record<PartColor, Bin>, Record<PartColor, Bin>]; rounds: { color: PartColor; defect: boolean; phase: 0 | 1 }[]; intro: { ja: string; vi: string }; change: { ja: string; vi: string }; changeAt: number }
const rngOf = (seed: number) => () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
export function makeShift(seed: number, n = 10): Shift {
  const r = rngOf(seed), colors: PartColor[] = ['red', 'blue', 'yellow'], bins: Bin[] = ['left', 'center', 'right'];
  const order = [...bins].sort(() => r() - 0.5);
  const a = Object.fromEntries(colors.map((c, i) => [c, order[i]])) as Record<PartColor, Bin>;
  const [x, y] = [...colors].sort(() => r() - 0.5); // two colours swap boxes half-way
  const b = { ...a, [x]: a[y], [y]: a[x] };
  const changeAt = Math.floor(n / 2) + 1;
  const rounds = Array.from({ length: n }, (_, i) => ({ color: colors[Math.floor(r() * 3)], defect: r() < 0.2, phase: (i >= changeAt ? 1 : 0) as 0 | 1 }));
  const list = (m: Record<PartColor, Bin>, cs = colors) => cs.map(c => `${PART[c].ja}は${BIN[m[c]].ja}`).join('、');
  return {
    rules: [a, b], rounds, changeAt,
    intro: { ja: `{今日|きょう}のルールです。${list(a)}の{箱|はこ}に{入|い}れてください。{傷|きず}がある{部品|ぶひん}は{不良品|ふりょうひん}の{箱|はこ}です。`, vi: `Quy tắc hôm nay: ${colors.map(c => `${PART[c].vi} → ${BIN[a[c]].vi}`).join(', ')}. Linh kiện bị xước → thùng hàng lỗi.` },
    change: { ja: `ちょっと{変更|へんこう}です。これから${list(b, [x, y])}にしてください。`, vi: `Thay đổi nhé: từ giờ ${[x, y].map(c => `${PART[c].vi} → ${BIN[b[c]].vi}`).join(', ')}.` },
  };
}
export const shiftAnswer = (s: Shift, i: number): Bin => s.rounds[i].defect ? 'ng' : s.rules[s.rounds[i].phase][s.rounds[i].color];
export const shiftPay = (correct: number, n: number) => correct * 350 + (correct === n ? 1000 : 0);

// ── 3D work shifts for the other jobs: each round three pieces, tap the one the rule asks for ──
export type FieldJob = Exclude<LifeJob, 'kojo'>;
export const WORK: Record<FieldJob, { title: string; rule: { ja: string; vi: string }; yes: string; no: string }> = {
  renkon: { title: '🪷 Đào củ sen · レンコン掘り', rule: { ja: '{太|ふと}いレンコンから{掘|ほ}ってください。{細|ほそ}いのはまだです。', vi: 'Đào củ sen to trước. Củ nhỏ thì chưa.' }, yes: '{太|ふと}いレンコン', no: '{細|ほそ}いレンコン' },
  ichigo: { title: '🍓 Hái dâu · いちご摘み', rule: { ja: '{真|ま}っ{赤|か}ないちごだけ{摘|つ}んでください。{白|しろ}いのは{残|のこ}して。', vi: 'Chỉ hái quả đỏ hẳn. Quả còn trắng thì để lại.' }, yes: '{真|ま}っ{赤|か}ないちご', no: '{白|しろ}いいちご' },
  suisan: { title: '🐟 Lọc xương cá · 骨取り', rule: { ja: '{骨|ほね}が{残|のこ}っている{切|き}り{身|み}を{取|と}ってください。', vi: 'Lấy ra miếng cá còn sót xương.' }, yes: '{骨|ほね}がある{切|き}り{身|み}', no: 'きれいな{切|き}り{身|み}' },
  tobi: { title: '🏗️ Kiểm tra giàn giáo · 足場点検', rule: { ja: '{緩|ゆる}んでいるクランプを{締|し}めてください。', vi: 'Siết lại cái kẹp đang bị lỏng.' }, yes: '{緩|ゆる}んだクランプ', no: '{締|し}まったクランプ' },
};
/** n rounds; `yes` = which of the three pieces is the right one. */
export function makeWork(seed: number, n = 10) { const r = rngOf(seed); return Array.from({ length: n }, () => Math.floor(r() * 3)); }

// ── shop & money ──────────────────────────────────────────────────────
export interface Item { id: string; ja: string; vi: string; yen: number; hp: number; warm?: boolean }
export const SHOP: Record<'konbini' | 'super', Item[]> = {
  konbini: [
    { id: 'onigiri', ja: 'おにぎり', vi: 'Cơm nắm', yen: 150, hp: 8 }, { id: 'bento', ja: 'お{弁当|べんとう}', vi: 'Cơm hộp', yen: 550, hp: 25, warm: true },
    { id: 'sando', ja: 'サンドイッチ', vi: 'Bánh mì kẹp', yen: 320, hp: 12 }, { id: 'karaage', ja: 'からあげ', vi: 'Gà rán', yen: 220, hp: 10 },
    { id: 'ramen', ja: 'カップラーメン', vi: 'Mì ly', yen: 230, hp: 12 }, { id: 'ocha', ja: 'お{茶|ちゃ}', vi: 'Trà', yen: 140, hp: 4 },
  ],
  super: [
    { id: 'kome', ja: 'お{米|こめ} 5kg', vi: 'Gạo 5 kg', yen: 1980, hp: 40 }, { id: 'tamago', ja: '{卵|たまご}', vi: 'Trứng (10 quả)', yen: 198, hp: 10 },
    { id: 'yasai', ja: '{野菜|やさい}セット', vi: 'Rau củ', yen: 398, hp: 15 }, { id: 'toriniku', ja: '{鶏肉|とりにく}', vi: 'Thịt gà', yen: 458, hp: 20 },
    { id: 'gyunyu', ja: '{牛乳|ぎゅうにゅう}', vi: 'Sữa', yen: 210, hp: 6 }, { id: 'pan', ja: '{食|しょく}パン', vi: 'Bánh mì gối', yen: 168, hp: 8 },
  ],
};
export const COINS = [10000, 5000, 1000, 500, 100, 50, 10, 5, 1];
const DIG = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
/** 1753 → 千七百五十三 (how prices are read out). */
export function yenKanji(n: number): string {
  if (n === 0) return '零';
  const part = (v: number) => [[1000, '千'], [100, '百'], [10, '十']].reduce((s, [u, k]) => { const d = Math.floor(v / (u as number)) % 10; return d ? s + (d === 1 ? '' : DIG[d]) + k : s; }, '') + DIG[v % 10];
  return (n >= 10000 ? part(Math.floor(n / 10000)) + '万' : '') + part(n % 10000);
}
/** Change in the fewest coins/notes, largest first. */
export function changeCoins(change: number): number[] {
  const out: number[] = []; for (const c of COINS) while (change >= c) { out.push(c); change -= c; } return out;
}

// ── monthly pay slip (給与明細) ─────────────────────────────────────────
export const PAYSLIP = [
  { ja: '{基本給|きほんきゅう}', vi: 'Lương cơ bản', yen: 160000 }, { ja: '{社会保険料|しゃかいほけんりょう}', vi: 'Bảo hiểm xã hội', yen: -22000 },
  { ja: '{所得税|しょとくぜい}・{住民税|じゅうみんぜい}', vi: 'Thuế thu nhập & cư trú', yen: -6000 }, { ja: '{家賃|やちん}', vi: 'Tiền phòng ký túc xá', yen: -30000 },
  { ja: '{水道光熱費|すいどうこうねつひ}', vi: 'Điện, nước, gas', yen: -8000 },
];
export const NET_PAY = PAYSLIP.reduce((s, l) => s + l.yen, 0);

// ── friendship ────────────────────────────────────────────────────────
export const BOND_STEPS = [0, 15, 35, 60, 85];
export const bondLevel = (p = 0) => BOND_STEPS.filter(s => p >= s).length - 1; // 0..4 hearts
export const sceneBond = (mistakes: number) => Math.max(3, 10 - 3 * mistakes);

// ── pronunciation ─────────────────────────────────────────────────────
function lev(a: string, b: string) {
  const d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { let prev = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; } }
  return d[b.length];
}
/** 0..1: how close what was heard is to the answer, compared both as written (kanji) and as read (kana). */
export function sayScore(heard: string, c: LifeChoice) {
  const h = normAnswer(heard), forms = [normAnswer(c.ja), normAnswer(c.ja.replace(/\{([^|}]+)\|[^}]+\}/g, '$1')), ...(c.k || []).map(normAnswer)];
  return Math.max(...forms.map(f => (f.length ? 1 - lev(h, f) / Math.max(h.length, f.length) : 0)));
}
