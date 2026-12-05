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
