// Regenerates overlay/app/src/main/assets/words.json from the web app's data.
// Usage (repo root): bun android/overlay/build-words.ts
// Row: [id, word, reading, meaning, level, example, exampleVi, wordRuby, exampleRuby, hasImage, imageSrc, notes, credit, lessonId, hanViet,
//       pos, english, englishExample, synonyms, antonyms, related, listNotes, number]
// The widget reads columns 0-10; notes/credit (11-12) are only filled in other decks (Kính ngữ); the native app
// also uses the lesson and Hán Việt (13-14) and the list-view columns (15-22). Lesson names go to
// android-native/app/src/main/assets/data/tango-lessons.json as [id, level, chapter, section].
// imageSrc: the file the web app shows (src/data/vocabularyIllustrations.json), e.g. n4/tango_n4_300-v1.webp.
// *Ruby = parts array: plain text as a string, furigana as [base, reading]; made by the same functions the
// web app uses (alignWordFurigana / getSentenceFuriganaParts).
import fs from 'node:fs';
import { TANGO_N5_VOCABULARY } from '../../src/data/tangoN5Vocab';
import { TANGO_N4_VOCABULARY } from '../../src/data/tangoN4Vocab';
import { TANGO_N3_VOCABULARY } from '../../src/data/tangoN3Vocab';
import { EXAMPLE_FURIGANA } from '../../src/data/exampleFurigana';
import { getSentenceFuriganaParts, alignWordFurigana, getHanViet } from '../../src/utils/japaneseUtils';
import ILLUSTRATIONS from '../../src/data/vocabularyIllustrations.json';

const root = new URL('../../', import.meta.url).pathname;
const clean = (s: unknown) => (typeof s === 'string' ? s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() : '');
// Optional parts are written [お]互いに in the data: show them as （お）互いに.
const optional = (s: string) => s.replace(/\[([^\]]*)\]/g, '（$1）');
// Copy of the web's getPartOfSpeechBadge (VocabListItemCard.tsx imports CSS, so it cannot be imported here).
const getPartOfSpeechBadge = (v: any): string => {
  if (v.partOfSpeech) return v.partOfSpeech;
  const t: string = v.wordType || '', l = t.toLowerCase();
  if (!t) return '';
  if (t.includes('名') || l.includes('noun')) return '名';
  if (t.includes('動') || l.includes('verb')) return '動';
  if (t.includes('副') || l.includes('adverb')) return '副';
  if (t.includes('イ') || l.includes('i-adj')) return 'イ形';
  if (t.includes('ナ') || l.includes('na-adj')) return 'ナ形';
  if (t.includes('接') || l.includes('conj')) return '接';
  return '';
};
const seen = new Set<string>();
const rows: unknown[][] = [];
const lessons = new Map<string, string[]>();
let images = 0, furigana = 0;
// Same mapping as the web app. For N4 229-894 the plain tango_n4_<n>.webp files are old icon placeholders;
// the real illustrations are the -v1 files listed here.
const imageById = new Map((ILLUSTRATIONS as { id: string; src: string }[]).map((x) => [x.id, x.src.replace(/^\/vocabulary-illustrations\//, '')]));
const all = [...TANGO_N5_VOCABULARY, ...TANGO_N4_VOCABULARY, ...TANGO_N3_VOCABULARY] as any[];
const ruby = (parts: { text: string; furigana?: string }[]) => {
  const out: (string | [string, string])[] = [];
  for (const p of parts) {
    if (!p.text) continue;
    if (p.furigana && p.furigana !== p.text) out.push([p.text, p.furigana]);
    else if (typeof out[out.length - 1] === 'string') out[out.length - 1] += p.text;
    else out.push(p.text);
  }
  return out;
};
const plain = (parts: (string | [string, string])[]) => parts.map((p) => (typeof p === 'string' ? p : p[0])).join('');
await new Promise((r) => setTimeout(r, 300)); // let japaneseUtils finish loading its Tango N4 keywords
for (const v of all) {
  const word = clean(v.kanji) || clean(v.hiragana);
  const reading = clean(v.hiragana);
  const meaning = clean(v.meaning);
  // By id like the web's decks: same-kanji words with another reading (開く ひらく / あく) are separate cards there too.
  if (!v.id || !word || !meaning || seen.has(v.id)) continue;
  seen.add(v.id);
  let ex = clean(v.exampleSentence), exVi = clean(v.exampleTranslation);
  if (ex.length > 60) { ex = ''; exVi = ''; }
  const wordRuby = reading && reading !== word ? ruby(alignWordFurigana(word, reading)) : [word];
  // The hand-checked readings are keyed by the raw sentence (line breaks and all).
  const marked = clean(EXAMPLE_FURIGANA[v.exampleSentence]) || ex;
  let exFuri = ex ? ruby(getSentenceFuriganaParts(marked, { kanji: v.kanji, hiragana: v.hiragana }, all)) : [];
  if (plain(exFuri) !== ex) exFuri = ex ? [ex] : []; // never show furigana that does not match the sentence
  const src = imageById.get(v.id) ?? '';
  const img = src && fs.existsSync(`${root}public/vocabulary-illustrations/${src}`) ? 1 : 0;
  images += img; if (exFuri.some((p) => typeof p !== 'string')) furigana++;
  if (plain(wordRuby) !== word) throw new Error(`word ruby mismatch: ${word}`);
  const fix = (parts: (string | [string, string])[]) =>
    parts.map((p) => (typeof p === 'string' ? optional(p) : [optional(p[0]), p[1]] as [string, string]));
  rows.push([v.id, optional(word), reading === word ? '' : reading, meaning, v.level, optional(ex), exVi, fix(wordRuby), fix(exFuri), img, img ? src : '', '', '',
    v.lessonId ?? '', clean(v.hanViet) || getHanViet(clean(v.kanji)),
    // List view (VocabListItemCard): part of speech, English meaning / example, synonyms, antonyms, related words, notes.
    getPartOfSpeechBadge(v), clean(v.englishMeaning), ex ? clean(v.englishExampleTranslation) : '', clean(v.synonyms), clean(v.antonyms), clean(v.relatedWords), clean(v.notes), v.originalNumber ?? 0]);
  if (v.lessonId && !lessons.has(v.lessonId)) lessons.set(v.lessonId, [v.lessonId, v.level, clean(v.chapter), clean(v.section) || clean(v.lessonName)]);
}
fs.writeFileSync(new URL('./app/src/main/assets/words.json', import.meta.url), JSON.stringify(rows));
fs.mkdirSync(`${root}android-native/app/src/main/assets/data`, { recursive: true });
fs.writeFileSync(`${root}android-native/app/src/main/assets/data/tango-lessons.json`, JSON.stringify([...lessons.values()]));
console.log(`${rows.length} words, ${images} with image, ${furigana} examples with furigana`);
