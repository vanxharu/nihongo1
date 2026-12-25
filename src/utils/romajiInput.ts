// Romaji to Hiragana basic converter for Cram mode
const ROMAJI_TO_KANA: Record<string, string> = {
  'a':'あ','i':'い','u':'う','e':'え','o':'お',
  'ka':'か','ki':'き','ku':'く','ke':'け','ko':'こ',
  'sa':'さ','shi':'し','si':'し','su':'す','se':'せ','so':'そ',
  'ta':'た','chi':'ち','ti':'ち','tsu':'つ','tu':'つ','te':'て','to':'と',
  'na':'な','ni':'に','nu':'ぬ','ne':'ね','no':'の',
  'ha':'は','hi':'ひ','fu':'ふ','hu':'ふ','he':'へ','ho':'ほ',
  'ma':'ま','mi':'み','mu':'む','me':'め','mo':'も',
  'ya':'や','yu':'ゆ','yo':'よ',
  'ra':'ら','ri':'り','ru':'る','re':'れ','ro':'ろ',
  'la':'ら','li':'り','lu':'る','le':'れ','lo':'ろ',
  'wa':'わ','wo':'を','yi':'い','ye':'いぇ','wi':'うぃ','we':'うぇ',
  'ga':'が','gi':'ぎ','gu':'ぐ','ge':'げ','go':'ご',
  'za':'ざ','ji':'じ','zi':'じ','zu':'ず','ze':'ぜ','zo':'ぞ',
  'da':'だ','di':'ぢ','du':'づ','de':'で','do':'ど',
  'ba':'ば','bi':'び','bu':'ぶ','be':'べ','bo':'ぼ',
  'pa':'ぱ','pi':'ぴ','pu':'ぷ','pe':'ぺ','po':'ぽ',
  // Combos
  'kya':'きゃ','kyu':'きゅ','kyo':'きょ','kye':'きぇ','kyi':'きぃ',
  'sha':'しゃ','shu':'しゅ','sho':'しょ','she':'しぇ','sya':'しゃ','syu':'しゅ','syo':'しょ','sye':'しぇ',
  'cha':'ちゃ','chu':'ちゅ','cho':'ちょ','che':'ちぇ','cya':'ちゃ','cyu':'ちゅ','cyo':'ちょ','cye':'ちぇ','tya':'ちゃ','tyu':'ちゅ','tyo':'ちょ','tye':'ちぇ',
  'nya':'にゃ','nyu':'にゅ','nyo':'にょ','nye':'にぇ','nyi':'にぃ',
  'hya':'ひゃ','hyu':'ひゅ','hyo':'ひょ','hye':'ひぇ','hyi':'ひぃ',
  'mya':'みゃ','myu':'みゅ','myo':'みょ','mye':'みぇ','myi':'みぃ',
  'rya':'りゃ','ryu':'りゅ','ryo':'りょ','rye':'りぇ','ryi':'りぃ',
  'gya':'ぎゃ','gyu':'ぎゅ','gyo':'ぎょ','gye':'ぎぇ','gyi':'ぎぃ',
  'ja':'じゃ','ju':'じゅ','jo':'じょ','je':'じぇ','jya':'じゃ','jyu':'じゅ','jyo':'じょ','jye':'じぇ','zya':'じゃ','zyu':'じゅ','zyo':'じょ','zye':'じぇ',
  'bya':'びゃ','byu':'びゅ','byo':'びょ','bye':'びぇ','byi':'びぃ',
  'pya':'ぴゃ','pyu':'ぴゅ','pyo':'ぴょ','pye':'ぴぇ','pyi':'ぴぃ',
  // Foreign/Katakana extended sounds
  'fa':'ふぁ','fi':'ふぃ','fe':'ふぇ','fo':'ふぉ','fyu':'ふゅ',
  'thi':'てぃ','thu':'とぅ',
  'dhi':'でぃ','dhu':'どぅ',
  'tsa':'つぁ','tsi':'つぃ','tse':'つぇ','tso':'つぉ',
  'va':'ゔぁ','vi':'ゔぃ','vu':'ゔ','ve':'ゔぇ','vo':'ゔぉ',
  'wha':'うぁ','whi':'うぃ','whe':'うぇ','who':'うぉ',
  'xa':'ぁ','xi':'ぃ','xu':'ぅ','xe':'ぇ','xo':'ぉ',
  'xtu':'っ','ltu':'っ','xtsu':'っ','ltsu':'っ',
  'xya':'ゃ','xyu':'ゅ','xyo':'ょ',
  'lya':'ゃ','lyu':'ゅ','lyo':'ょ',
};

export function convertRomajiToHiragana(text: string, isFinal = false): string {
  let result = '';
  let i = 0;
  const str = text.toLowerCase();
  while (i < str.length) {
    // 0. Convert tildes (~ or ～) to Japanese wave dash (〜) and hyphen (-) to (ー)
    if (str[i] === '~' || str[i] === '～') {
      result += '〜';
      i += 1;
      continue;
    }
    if (str[i] === '-') {
      result += 'ー';
      i += 1;
      continue;
    }

    // 1. Check for double consonants (sokuon) e.g., 'kk', 'tt', etc.
    if (
      i + 1 < str.length &&
      str[i] === str[i + 1] &&
      !'aeiouyn'.includes(str[i])
    ) {
      result += 'っ';
      i += 1;
      continue;
    }

    // 2. Check for Hepburn double consonant 'tch' -> 'っち'
    if (
      i + 2 < str.length &&
      str[i] === 't' &&
      str[i + 1] === 'c' &&
      str[i + 2] === 'h'
    ) {
      result += 'っ';
      i += 1;
      continue;
    }

    // 3. Match 4-character romaji syllables
    if (i + 4 <= str.length && ROMAJI_TO_KANA[str.slice(i, i + 4)]) {
      result += ROMAJI_TO_KANA[str.slice(i, i + 4)];
      i += 4;
    }
    // 4. Match 3-character romaji syllables
    else if (i + 3 <= str.length && ROMAJI_TO_KANA[str.slice(i, i + 3)]) {
      result += ROMAJI_TO_KANA[str.slice(i, i + 3)];
      i += 3;
    }
    // 5. Match 2-character romaji syllables
    else if (i + 2 <= str.length && ROMAJI_TO_KANA[str.slice(i, i + 2)]) {
      result += ROMAJI_TO_KANA[str.slice(i, i + 2)];
      i += 2;
    }
    // 6. Match 1-character romaji syllables
    else if (ROMAJI_TO_KANA[str[i]]) {
      result += ROMAJI_TO_KANA[str[i]];
      i += 1;
    }
    // 7. Special handle for 'n'
    else if (str[i] === 'n') {
      // n' is the IME way to write ん before a vowel (kan'i → かんい).
      if (str[i + 1] === "'") {
        result += 'ん';
        i += 2;
      }
      else if (i + 1 < str.length && str[i + 1] === 'n') {
        result += 'ん';
        i += 2;
      }
      else if (i + 1 < str.length && !'aeiouy'.includes(str[i + 1])) {
        result += 'ん';
        i += 1;
      }
      else if (i + 1 === str.length && isFinal) {
        result += 'ん';
        i += 1;
      }
      else {
        result += text[i];
        i += 1;
      }
    }
    else {
      result += text[i];
      i += 1;
    }
  }
  return result;
}

// Bộ gõ Telex (Unikey, EVKey, bộ gõ tiếng Việt của Windows/macOS) biến phím thành chữ có dấu:
// "kas" → "ká", "ott" + "o" → "ôtt". Hai hàm dưới đây lấy lại đúng các phím đã bấm để đổi sang kana.
const TELEX_TONE: Record<string, string> = { '\u0301': 's', '\u0300': 'f', '\u0309': 'r', '\u0303': 'x', '\u0323': 'j' };

/** Chữ có dấu → [chữ gốc, phím dấu Telex]: 'ấ' → ['a', 'as'], 'đ' → ['d', 'd']. Chữ khác giữ nguyên. */
function telexSplit(ch: string): [string, string] {
  if (ch === 'đ' || ch === 'Đ') return [ch === 'đ' ? 'd' : 'D', 'd'];
  const [base, ...marks] = ch.normalize('NFD');
  if (!marks.length || !/[a-z]/i.test(base)) return [ch, ''];
  let shape = '', tone = '';
  for (const m of marks) {
    if (m === '\u0302') shape = base.toLowerCase();
    else if (m === '\u0306' || m === '\u031b') shape = 'w';
    else if (TELEX_TONE[m]) tone = TELEX_TONE[m];
    else return [ch, ''];
  }
  return [base, shape + tone];
}

/**
 * Đọc ô nhập liệu như chuỗi phím đã bấm, kể cả khi bộ gõ Telex đang bật.
 * Gọi mỗi lần ô thay đổi với giá trị thô (không bao giờ ghi kana đè lại vào ô, vì bộ gõ
 * đếm chữ trong ô để xoá và gõ lại). `at` là thời điểm phím; các thay đổi sát nhau
 * (bộ gõ xoá rồi gõ lại chữ có dấu) được so với trạng thái trước cả cụm.
 */
export function createTelexKeyReader(burstMs = 40) {
  let raw = '', keys: string[] = [], base = { raw, keys }, last = -Infinity;
  return (value: string, at: number, caret: number | null = null): string => {
    if (at - last > burstMs) base = { raw, keys };
    last = at;
    raw = value.normalize('NFC');
    const old = base.raw;
    let p = 0;
    while (p < old.length && p < raw.length && old[p] === raw[p]) p++;
    let s = 0;
    while (s < old.length - p && s < raw.length - p && old[old.length - 1 - s] === raw[raw.length - 1 - s]) s++;
    const removed = old.slice(p, old.length - s), added = raw.slice(p, raw.length - s);
    const r = [...removed].map(telexSplit), a = [...added].map(telexSplit);
    const rBase = r.map(x => x[0]).join(''), aBase = a.map(x => x[0]).join('');
    const rewrite = !!removed && aBase.startsWith(rBase);
    const mid = rewrite
      // Bộ gõ sửa lại chữ đã có: giữ phím cũ của từng chữ.
      ? a.map(([b], j) => (j < r.length ? base.keys[p + j] : b))
      // Chữ mới gõ: 'ư' đứng một mình là phím w, 'ơ' ngay sau 'ư' là bộ gõ tự thêm móc.
      : a.map(([b, m], j) => {
          const ch = added[j], prev = added[j - 1] ?? raw[p - 1];
          if (ch === 'ư' || ch === 'Ư') return ch === 'ư' ? 'w' : 'W';
          return (ch === 'ơ' || ch === 'Ơ') && (prev === 'ư' || prev === 'Ư') ? b : b + m;
        });
    keys = [...base.keys.slice(0, p), ...mid, ...base.keys.slice(old.length - s)];
    if (rewrite) {
      // Phím dấu vừa bấm (s, f, aa, w…) thuộc về chỗ con trỏ, tức là sau mọi phím đã gõ trước nó.
      const before = r.map(x => x[1]).join('');
      const extra = [...new Set(a.map(x => x[1]).join(''))].filter(k => !before.includes(k)).join('');
      const i = Math.min(Math.max((caret ?? p + added.length) - 1, 0), keys.length - 1);
      if (extra) keys[i] += extra;
    }
    return keys.join('');
  };
}
