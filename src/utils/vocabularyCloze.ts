/** Mask the studied word, including kana spellings and spacing in imported examples. */
export function maskVocabularyInExample(sentence: string, item: { kanji?: string; hiragana?: string }): string {
  const candidates = [...new Set([item.kanji, item.hiragana]
    .filter((word): word is string => !!word)
    .map(word => word.normalize('NFC').replace(/\s/g, ''))
    .filter(Boolean))].sort((a, b) => b.length - a.length);
  if (!sentence || !candidates.length) return sentence;

  const pattern = candidates.map(word => Array.from(word)
    .map(char => char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('\\s*')).join('|');
  return sentence.normalize('NFC').replace(new RegExp(pattern, 'gu'), word =>
    '＿'.repeat(Array.from(word.replace(/\s/g, '')).length));
}

const BOUNDARY = /[はがをにでともかのん、。！？!?「」\s]/;

/**
 * Where the studied word sits in its example, conjugated forms included (いらっしゃいます in いらっしゃるんでしたね):
 * the written word, else its kanji, else the longest kana stem, each run on to the next particle. null when absent.
 */
export function locateVocabularyInSentence(sentence: string, item: { kanji?: string; hiragana?: string }): { start: number; length: number } | null {
  if (!sentence) return null;
  const base = [item.kanji, item.hiragana].filter((w): w is string => !!w).map(w => w.replace(/[〜～~\s]/g, '')).filter(Boolean);
  // Examples often spell 御覧 / お目に掛かる in kana: ご覧, お目にかかる.
  const words = [...new Set([...base, ...base.map(w => w.replace(/^御/, 'ご').replace(/掛か/g, 'かか')), ...base.map(w => w.replace(/^御/, 'お'))])];
  for (const w of words) {
    const i = sentence.indexOf(w);
    if (i !== -1) return { start: i, length: w.length };
  }
  // Conjugated ending: up to the next particle, a て-form's て, or a few kana past the stem.
  const runOn = (i: number, from: number, max = 6) => {
    let end = from;
    while (end < sentence.length && end - from < max && !BOUNDARY.test(sentence[end])) { end++; if (sentence[end - 1] === 'て') break; }
    return { start: i, length: end - i };
  };
  const kanji = (item.kanji || '').replace(/[^一-龯々]/g, '');
  if (kanji) {
    const i = sentence.indexOf(kanji);
    if (i !== -1) return runOn(i, i + kanji.length);
  }
  for (const w of words) {
    for (let len = w.length - 1; len >= Math.max(2, w.length - 4); len--) {
      const i = sentence.indexOf(w.slice(0, len));
      if (i !== -1) return runOn(i, i + len, 4);
    }
  }
  // Keigo patterns (お……になります, ご……します, ……なさいます): the slot and the start of the pattern's ending.
  for (const w of base) {
    if (!w.includes('……')) continue;
    const [head, tail = ''] = w.split('・')[0].split('……');
    if (!tail) continue;
    const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = new RegExp(`${head ? esc(head).replace(/^[ごお]/, c => `[${c}御]`) + '[^、。，,\\s]{1,8}?' : '[\u4e00-\u9faf]{1,4}'}${esc(tail.slice(0, 2))}`).exec(sentence);
    if (m) return runOn(m.index, m.index + m[0].length, 4);
  }
  // Short dictionary forms (きる, ぬぐ, いる): find the ます-stem (きり, ぬぎ) or an ichidan stem followed by ます/ない/て.
  const I_ROW: Record<string, string> = { う: 'い', く: 'き', ぐ: 'ぎ', す: 'し', つ: 'ち', ぬ: 'に', ぶ: 'び', む: 'み', る: 'り' };
  for (const w of words) {
    const last = w.slice(-1), stem = w.slice(0, -1);
    if (!I_ROW[last] || !stem) continue;
    const godan = sentence.indexOf(stem + I_ROW[last]);
    if (godan !== -1) return runOn(godan, godan + stem.length + 1, 4);
    if (last === 'る') {
      const m = new RegExp(`${stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=ま|な|て|た|よう|られ)`).exec(sentence);
      if (m) return runOn(m.index, m.index + stem.length, 4);
    }
  }
  return null;
}
