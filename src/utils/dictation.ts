// Nghe chép: words of a sentence (from kuromoji tokens), which of them become blanks, and romaji → kana typing.
import type { JaToken } from './jaWords';
import { alignWordFurigana, type FuriganaPart } from './japaneseUtils';

/** sp: male / female / narrator voice for TTS; R = a real recording (`t` is its [start, end] in `lesson.audio`). */
/** a: VOICEVOX recording of this line (public/audio/dictation), when generated. */
export interface DictationLine { sp: 'M' | 'F' | 'N' | 'R'; who: string; ja: string; vi?: string; t?: [number, number]; a?: string }
export interface DictationLesson { id: string; level: 'N5' | 'N4' | 'N3' | 'N2' | 'N1'; source: string; q: string; lines: DictationLine[]; audio?: string; voices?: string[];
  /** The real exam question of a recorded lesson (official JLPT sample): options, index of the right one, picture. */
  quiz?: { q: string; options: string[]; correct: number; image?: string; note?: string };
  /** Required source credit for material reused under its owner's terms (shown under the lesson, with a link). */
  credit?: { text: string; url: string };
}

/** One word as heard: a content token with its endings (話して/い/ます → 話しています). */
export interface DictationChunk { text: string; reading: string; parts: FuriganaPart[]; blankable: boolean }

const KANJI = /[㐀-鿿々〆]/;
export const toHira = (s: string) => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
const CONTENT = /^(名詞|動詞|形容詞|副詞|連体詞|感動詞)$/;
const BLANKABLE = /^(名詞|動詞|形容詞|副詞)$/;

// kuromoji's dictionary readings that differ from what the lesson audio says.
const TOKEN_READINGS: Record<string, string> = { 日本: 'にほん' };
/** Whole-word readings kuromoji gets wrong in context (or merges two words into one). */
const READING_FIXES: Record<string, string> = {
  一つ上: 'ひとつうえ', その間: 'そのあいだ', 今日中: 'きょうじゅう', 今部長: 'いまぶちょう', 一日中雨: 'いちにちじゅうあめ',
};
const readingOf = (t: JaToken) => toHira(TOKEN_READINGS[t.s] ?? (t.r && t.r !== '*' ? t.r : t.s));

/** Tokens that belong to the word before them: auxiliaries, て/で, いる/しまう, suffixes (〜さん, 〜時). */
function attaches(t: JaToken, prev: JaToken) {
  // The copula after a noun is its own word: 明日だ / 贈り物な / 学生です would make the noun's answer odd.
  if (t.p === '助動詞' && prev.p === '名詞' && /^(だ|です)$/.test(t.b || '')) return false;
  if (t.p === '助動詞') return true;
  if (t.p === '助詞' && t.d === '接続助詞' && /^(て|で|ば)$/.test(t.s)) return true;
  if ((t.p === '動詞' || t.p === '形容詞') && (t.d === '非自立' || t.d === '接尾')) return true;
  if (t.p === '名詞' && t.d === '接尾') return true;
  return false;
}

/** Helper verbs after て/で that start their own blank (消して|おいて|くれません), so no blank gets too long (also なりません after 〜なければ). ている stays. */
const HELPER = /^(くださる|くれる|もらう|おく|しまう|みる|いく|くる|あげる|いただく)$/;

export function chunkTokens(tokens: JaToken[]): DictationChunk[] {
  type Acc = { toks: JaToken[]; content: boolean; prefix: boolean };
  const groups: Acc[] = [];
  for (const t of tokens) {
    if (!t.s) continue;
    const last = groups[groups.length - 1];
    if (last && last.prefix) { last.toks.push(t); last.prefix = false; last.content = CONTENT.test(t.p); continue; }
    const prev = last?.toks[last.toks.length - 1];
    if (last && prev && t.p === '動詞' && t.d === '非自立' && ((HELPER.test(t.b) && /^(て|で)$/.test(prev.s)) || prev.s === 'ば')) { groups.push({ toks: [t], content: true, prefix: false }); continue; }
    if (last && last.content && attaches(t, last.toks[last.toks.length - 1])) { last.toks.push(t); continue; }
    groups.push({ toks: [t], content: CONTENT.test(t.p) && t.d !== '非自立', prefix: t.p === '接頭詞' });
  }
  return groups.map(g => {
    const text = g.toks.map(t => t.s).join('');
    const reading = READING_FIXES[text] ?? g.toks.map(readingOf).join('');
    const head = g.toks.find(t => CONTENT.test(t.p)) || g.toks[0];
    const blankable = g.content && BLANKABLE.test(head.p) && head.d !== '数' && head.d !== '代名詞'
      && !/[0-9０-９]/.test(text) && reading.length > 1 && /^[ぁ-んァ-ヶー]+$/.test(reading);
    const parts = READING_FIXES[text] ? alignWordFurigana(text, reading)
      : g.toks.flatMap(t => KANJI.test(t.s) && t.r && t.r !== '*' ? alignWordFurigana(t.s, readingOf(t)) : [{ text: t.s }]);
    return { text, reading, parts, blankable };
  });
}

/** Stable pseudo-random order, so a sentence hides the same words every time at a given level. */
function seeded(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
}

/** Indexes of chunks hidden at `ratio` (0.5 / 0.8 / 1): at least one per sentence that has any word to hide. */
export function pickBlanks(chunks: DictationChunk[], ratio: number, seed: string): number[] {
  const candidates = chunks.map((c, i) => (c.blankable ? i : -1)).filter(i => i >= 0);
  if (!candidates.length) return [];
  const count = ratio >= 1 ? candidates.length : Math.max(1, Math.round(candidates.length * ratio));
  const rnd = seeded(seed);
  const order = candidates.map(i => [rnd(), i] as const).sort((a, b) => a[0] - b[0]).map(x => x[1]);
  return order.slice(0, count).sort((a, b) => a - b);
}

const VOWEL: Record<string, string> = {};
for (const [v, row] of Object.entries({ あ: 'あかさたなはまやらわがざだばぱゃぁ', い: 'いきしちにひみりぎじぢびぴぃ', う: 'うくすつぬふむゆるぐずづぶぷゅぅ', え: 'えけせてねへめれげぜでべぺぇ', お: 'おこそとのほもよろごぞどぼぽょぉを' })) for (const c of row) VOWEL[c] = v;
/** ー as the vowel it lengthens, so コーヒー may be typed koohii as well as ko-hi-. */
const longVowels = (s: string) => s.replace(/(.)ー/g, (m, c: string) => c + (VOWEL[c] || 'ー'));
const norm = (s: string) => longVowels(toHira(romajiToKana(s.normalize('NFKC').replace(/[\s、。・,.!?！？]/g, ''), true)));
/** Words a listener may fairly hear either way (何で: なにで / なんで). */
const ALT_READINGS: [RegExp, string][] = [[/^なんで/, 'なにで'], [/^なにで/, 'なんで']];
/** Kana typed for the reading, or the word as written (an IME may produce kanji). */
export function isCorrect(input: string, chunk: DictationChunk) {
  const v = norm(input);
  if (!v) return false;
  const answers = [chunk.reading, chunk.text, ...ALT_READINGS.filter(([re]) => re.test(chunk.reading)).map(([re, alt]) => chunk.reading.replace(re, alt))];
  return answers.some(a => norm(a) === v);
}

// ── Romaji → hiragana (Hepburn + common IME spellings) ──────────────────────
const ROMAJI: Record<string, string> = {
  a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お',
  ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ', ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご',
  sa: 'さ', si: 'し', shi: 'し', su: 'す', se: 'せ', so: 'そ', za: 'ざ', zi: 'じ', ji: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ',
  ta: 'た', ti: 'ち', chi: 'ち', tu: 'つ', tsu: 'つ', te: 'て', to: 'と', da: 'だ', di: 'ぢ', du: 'づ', de: 'で', do: 'ど',
  na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の', ha: 'は', hi: 'ひ', hu: 'ふ', fu: 'ふ', he: 'へ', ho: 'ほ',
  ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ', pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ',
  ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も', ya: 'や', yu: 'ゆ', yo: 'よ',
  ra: 'ら', ri: 'り', ru: 'る', re: 'れ', ro: 'ろ', la: 'ら', li: 'り', lu: 'る', le: 'れ', lo: 'ろ',
  wa: 'わ', wi: 'うぃ', we: 'うぇ', wo: 'を', nn: 'ん', "n'": 'ん', xn: 'ん',
  xa: 'ぁ', xi: 'ぃ', xu: 'ぅ', xe: 'ぇ', xo: 'ぉ', xya: 'ゃ', xyu: 'ゅ', xyo: 'ょ', xtu: 'っ', xtsu: 'っ', ltu: 'っ',
  sha: 'しゃ', shu: 'しゅ', she: 'しぇ', sho: 'しょ', cha: 'ちゃ', chu: 'ちゅ', che: 'ちぇ', cho: 'ちょ',
  ja: 'じゃ', ju: 'じゅ', je: 'じぇ', jo: 'じょ', tsa: 'つぁ', fa: 'ふぁ', fi: 'ふぃ', fe: 'ふぇ', fo: 'ふぉ',
  thi: 'てぃ', dhi: 'でぃ', twu: 'とぅ', dwu: 'どぅ', va: 'ゔぁ', vi: 'ゔぃ', vu: 'ゔ', ve: 'ゔぇ', vo: 'ゔぉ',
  '-': 'ー',
};
for (const [c, k] of Object.entries({ k: 'き', g: 'ぎ', s: 'し', z: 'じ', t: 'ち', d: 'ぢ', n: 'に', h: 'ひ', b: 'び', p: 'ぴ', m: 'み', r: 'り', j: 'じ', c: 'ち' })) {
  for (const [v, small] of [['ya', 'ゃ'], ['yu', 'ゅ'], ['yo', 'ょ'], ['ye', 'ぇ']]) if (!ROMAJI[c + v]) ROMAJI[c + v] = k + small;
}
for (const [c, s] of [['sy', 'し'], ['zy', 'じ'], ['ty', 'ち'], ['jy', 'じ'], ['cy', 'ち']] as const) {
  ROMAJI[c + 'a'] = s + 'ゃ'; ROMAJI[c + 'u'] = s + 'ゅ'; ROMAJI[c + 'o'] = s + 'ょ';
}

/**
 * Converts the romaji in a typed value to hiragana. Letters that cannot be converted yet (a lone "k",
 * an "n" that may still become "na") stay as typed, so the field updates letter by letter like an IME.
 */
export function romajiToKana(value: string, final = false): string {
  let out = '';
  let i = 0;
  const src = value.replace(/[Ａ-Ｚａ-ｚ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  while (i < src.length) {
    const ch = src[i];
    const lower = src.slice(i, i + 4).toLowerCase();
    if (!/[a-z'-]/i.test(ch)) { out += ch; i++; continue; }
    // っ: doubled consonant (kk, tt, tch)
    if (/^([bcdfghjkmpqrstvwxyz])\1/.test(lower) || lower.startsWith('tch')) { out += 'っ'; i++; continue; }
    // nn + vowel: ん then n… (konnichiha → こんにちは); nn otherwise is ん
    if (lower.startsWith('nn')) { const vowelNext = /[aiueoy]/.test(lower[2] || ''); out += 'ん'; i += vowelNext ? 1 : 2; continue; }
    // ん before a consonant other than y / n
    if (lower[0] === 'n' && lower[1] && /[bcdfghjkmpqrstvwxz]/.test(lower[1])) { out += 'ん'; i++; continue; }
    let hit = '';
    for (let len = 4; len >= 1; len--) {
      const k = lower.slice(0, len);
      if (k.length === len && ROMAJI[k]) { hit = k; break; }
    }
    if (hit) { out += ROMAJI[hit]; i += hit.length; continue; }
    // Not complete yet: keep the rest as typed (it may be the start of a syllable).
    const rest = src.slice(i);
    if (final) { out += rest.replace(/n$/i, 'ん'); break; }
    out += rest; break;
  }
  return out;
}

/** Ratio choices shown as 50% / 80% / 100%. */
export const DICTATION_RATIOS = [0.5, 0.8, 1] as const;
export const ratioHint: Record<number, string> = {
  0.5: 'Dễ: ẩn khoảng 50% từ. Mỗi câu ẩn tối thiểu 1 từ. Nghe và điền từ còn thiếu.',
  0.8: 'Vừa: ẩn khoảng 80% từ. Nghe kỹ từng cụm.',
  1: 'Khó: ẩn toàn bộ từ, chỉ còn trợ từ và dấu câu.',
};
