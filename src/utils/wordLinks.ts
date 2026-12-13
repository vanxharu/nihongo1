/**
 * Nối một từ vựng sang các tab học khác (Ngữ pháp, Đọc hiểu, Nghe chép).
 * Hàm ở đây thuần (không nạp dữ liệu) để dùng chung cho script tạo chỉ mục và cho test.
 * Chỉ mục được tạo sẵn bằng `npm run links:build` → src/data/wordLinksIndex.json + wordLinksSnippets.json.
 */

export type WordLinkKind = 'g' | 'r' | 'd';

/** Một câu/đoạn chứa từ, đủ để xem trước mà không phải mở tab kia. */
export interface WordLinkSnippet {
  /** g = ngữ pháp, r = đọc hiểu, d = nghe chép */
  k: WordLinkKind;
  /** Tên bài (mẫu ngữ pháp, tên bài đọc, tên bài nghe) */
  t: string;
  /** Dòng phụ: cấp độ, bài số… */
  s: string;
  jp: string;
  vi: string;
  /** Đường dẫn mở bài đầy đủ trong app */
  u: string;
}

/** Mỗi từ: [tổng số bài ngữ pháp, id câu…, tổng bài đọc, id câu…, tổng bài nghe, id câu…] */
export type WordLinkEntry = [number, number[], number, number[], number, number[]];

export interface WordLinksIndex {
  v: number;
  w: Record<string, WordLinkEntry>;
}

/** Số câu xem trước tối đa cho mỗi loại (tổng số bài vẫn đếm đủ). */
export const MAX_SNIPPETS_PER_KIND = 6;

const KANJI = /[㐀-鿿豈-﫿々]/;
const KATAKANA = /[゠-ヿー]/;
const HIRAGANA = /[぀-ゟ]/;

export const isKanji = (ch: string) => KANJI.test(ch);
export const kanjiChars = (word: string) => [...new Set([...word].filter(isKanji))];

// Đuôi godan → các âm có thể đứng sau thân khi chia (ない/ます/辞書/可能・命令/意向/て・た).
const GODAN_TAILS: Record<string, string> = {
  'う': 'わいうえおっ', 'く': 'かきくけこい', 'ぐ': 'がぎぐげごい', 'す': 'さしすせそ', 'つ': 'たちつてとっ',
  'ぬ': 'なにぬねのん', 'ぶ': 'ばびぶべぼん', 'む': 'まみむめもん', 'る': 'らりるれろっ',
};
// Thân ichidan (食べ|る) đứng trước: る ます た て な よ ら れ さ ろ ず
const ICHIDAN_NEXT = 'るまたてなよられさろずし';
const I_ROW = 'いきぎしじちぢにひびぴみりえけげせぜてでねへべぺめれ';
const I_ADJ_NEXT = 'いかくけさそ';

export type WordPos = 'verb' | 'iadj' | 'other';

/** Đoán từ loại từ dữ liệu sẵn có (partOfSpeech / type / nghĩa tiếng Anh "to …"). */
export function wordPos(v: { kanji?: string; hiragana?: string; partOfSpeech?: string; type?: string; wordType?: string; englishMeaning?: string }): WordPos {
  const tag = `${v.partOfSpeech || ''} ${v.type || ''} ${v.wordType || ''}`;
  if (/動|Động từ|verb/i.test(tag)) return 'verb';
  if (/イ形|đuôi い|i-adj/i.test(tag)) return 'iadj';
  if (/名|ナ形|副|Danh từ|Phó từ|đuôi な|noun|adverb/i.test(tag)) return 'other';
  const en = (v.englishMeaning || '').trim().toLowerCase();
  const w = (v.kanji || v.hiragana || '').trim();
  const hasKanji = [...w].some(isKanji);
  if (/する$/.test(w) && w.length > 2) return 'verb';
  // 食べる, 行く: có chữ Hán và kết thúc bằng kana cột う → động từ. Từ toàn kana chỉ nhận khi nghĩa tiếng Anh là "to …".
  if (/[うくぐすつぬぶむる]$/.test(w) && (hasKanji ? HIRAGANA.test(w[w.length - 2] || '') || isKanji(w[w.length - 2] || '') : en.startsWith('to '))) return 'verb';
  if (/い$/.test(w) && hasKanji && w.length >= 2 && !/^(a|an|the) /.test(en)) return 'iadj';
  return 'other';
}

/** Các dạng viết của từ: tách "あそこ／あちら", bỏ 〜, "(お)茶" → お茶 và 茶. */
export function surfaceForms(raw: string): string[] {
  const out = new Set<string>();
  for (const part of String(raw || '').split(/[、,，／/・;；]/)) {
    const clean = part.replace(/[〜～~…\s]/g, '').replace(/[「」『』。！？!?]/g, '');
    if (!clean) continue;
    if (/[（(]/.test(clean)) {
      out.add(clean.replace(/[（()）]/g, ''));
      out.add(clean.replace(/[（(][^）)]*[）)]/g, ''));
    } else out.add(clean);
  }
  return [...out].filter(Boolean);
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Ranh giới: chữ Hán ở mép không được dính chữ Hán khác (雨 ≠ 雨季); katakana không dính katakana. */
function edge(form: string) {
  const first = form[0], last = form[form.length - 1];
  const before = isKanji(first) ? '(?<![\\u3400-\\u9fff々])' : KATAKANA.test(first) ? '(?<![\\u30a0-\\u30ffー])' : '';
  const after = isKanji(last) ? '(?![\\u3400-\\u9fff々])' : KATAKANA.test(last) ? '(?![\\u30a0-\\u30ffー])' : '';
  return { before, after };
}

export interface WordMatcher {
  /** chuỗi con bắt buộc có (lọc nhanh trước khi chạy regex) */
  needles: string[];
  re: RegExp;
}

/** Quá ngắn hoặc quá chung (は, いい, ここ) sẽ khớp bừa: bỏ qua. */
function usable(form: string) {
  if ([...form].some(isKanji)) return true;
  if (KATAKANA.test(form[0])) return form.length >= 3;
  return form.length >= 3;
}

function patternsFor(form: string, pos: WordPos): { needle: string; pattern: string }[] {
  const { before, after } = edge(form);
  if (pos === 'verb') {
    if (form.endsWith('する') && form.length > 2) {
      const stem = form.slice(0, -2);
      return [{ needle: stem, pattern: `${before}${esc(stem)}(?:し|す|さ|せ|でき)` }];
    }
    if (form.endsWith('くる') || form.endsWith('来る')) {
      const stem = form.slice(0, -2);
      const kuru = form.endsWith('来る') ? '来(?:る|ま|た|て|な|れ|ら|よ|い)' : '(?:くる|き|こ)';
      return stem ? [{ needle: stem, pattern: `${before}${esc(stem)}${kuru}` }] : [{ needle: '来', pattern: kuru }];
    }
    const last = form[form.length - 1];
    const stem = form.slice(0, -1);
    if (!stem || !GODAN_TAILS[last]) return [{ needle: form, pattern: `${before}${esc(form)}` }];
    // Thân 1 chữ kana (いる, ねる…) quá dễ khớp nhầm: chỉ nhận đúng nguyên dạng.
    if (stem.length === 1 && !isKanji(stem)) return [{ needle: form, pattern: `${before}${esc(form)}` }];
    let tails = GODAN_TAILS[last];
    if (last === 'る' && I_ROW.includes(stem[stem.length - 1])) tails += ICHIDAN_NEXT;
    // 見る / 寝る: thân là chữ Hán + る, đọc theo cột い/え → cũng nhận dạng ichidan.
    if (last === 'る' && isKanji(stem[stem.length - 1])) tails += ICHIDAN_NEXT;
    return [{ needle: stem, pattern: `${before}${esc(stem)}[${[...new Set(tails)].join('')}]` }];
  }
  if (pos === 'iadj' && form.endsWith('い') && form.length >= 2) {
    const stem = form.slice(0, -1);
    if (stem.length === 1 && !isKanji(stem)) return [{ needle: form, pattern: `${before}${esc(form)}` }];
    return [{ needle: stem, pattern: `${before}${esc(stem)}[${I_ADJ_NEXT}]` }];
  }
  return [{ needle: form, pattern: `${before}${esc(form)}${after}` }];
}

/** Tạo bộ khớp cho một từ; null nếu từ quá ngắn/chung để nối đáng tin. */
export function buildWordMatcher(v: { kanji?: string; hiragana?: string; partOfSpeech?: string; type?: string; wordType?: string; englishMeaning?: string }): WordMatcher | null {
  const pos = wordPos(v);
  const forms = new Set(surfaceForms(v.kanji || v.hiragana || ''));
  // Chữ kana của từ có kanji: chỉ thêm khi đủ dài, tránh かう/かく khớp khắp nơi.
  for (const f of surfaceForms(v.hiragana || '')) if (f.length >= 4 || !forms.size) forms.add(f);
  const parts = [...forms].filter(usable).flatMap(f => patternsFor(f, pos));
  if (!parts.length) return null;
  return { needles: [...new Set(parts.map(p => p.needle))], re: new RegExp(parts.map(p => p.pattern).join('|')) };
}

export function matches(m: WordMatcher, text: string) {
  return !!text && m.needles.some(n => text.includes(n)) && m.re.test(text);
}

// Đuôi chia hay gặp, để tô cả 食べました / 行きます / 高くて chứ không chỉ thân từ.
const SUFFIX = /^(?:ませんでした|ませんか|ません|ましょう|ました|ます|なかった|なくて|なければ|ないで|ない|たかった|たくない|たい|ています|ていました|ている|ていた|てください|てから|ても|て|ったら|たら|たり|った|た|んだ|んで|れば|ば|られる|られ|れる|れ|させる|せる|よう|ろう|う|る|く|い|かった|くない|くて|く|そう|さ|し|す)/;
const longestSuffix = (rest: string) => {
  const direct = rest.match(SUFFIX)?.[0] || '';
  const viaTail = HIRAGANA.test(rest[0] || '') ? rest[0] + (rest.slice(1).match(SUFFIX)?.[0] || '') : '';
  return direct.length >= viaTail.length ? direct : viaTail;
};

/** Vị trí đoạn khớp đầu tiên, để tô đậm trong khung xem trước. */
export function highlightRange(word: { kanji?: string; hiragana?: string; partOfSpeech?: string; type?: string; wordType?: string; englishMeaning?: string }, text: string): [number, number] | null {
  const m = buildWordMatcher(word);
  if (!m) return null;
  const hit = new RegExp(m.re.source, 'g').exec(text);
  if (!hit) return null;
  let end = hit.index + hit[0].length;
  if (wordPos(word) !== 'other') {
    // Bỏ âm đuôi vừa khớp rồi lấy đuôi chia dài nhất từ đó.
    const stemEnd = HIRAGANA.test(text[end - 1]) ? end - 1 : end;
    end = Math.max(end, stemEnd + longestSuffix(text.slice(stemEnd)).length);
  }
  return [hit.index, end];
}
