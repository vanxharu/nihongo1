import { KEIGO_VERBS, VERB_COLUMNS, type KeigoForm, type KeigoVerb } from '../data/keigo';
import { romajiToKana, toHira } from './dictation';

export type KeigoColumn = 'sonkei' | 'kenjou1' | 'kenjou2';

export interface KeigoDrillItem {
  id: string;
  verb: KeigoVerb;
  column: KeigoColumn;
  answers: KeigoForm[];
  options: string[]; // gồm đúng một dạng đúng (answers[0])
}

const shuffle = <T,>(a: T[], rnd: () => number): T[] => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
};

/** Mọi cặp (động từ, loại kính ngữ) có dạng đặc biệt trong bảng. */
export function drillPairs(): { verb: KeigoVerb; column: KeigoColumn }[] {
  return KEIGO_VERBS.flatMap(verb => VERB_COLUMNS.filter(c => verb[c.key].length).map(c => ({ verb, column: c.key })));
}

/**
 * Câu hỏi: "dạng <loại> của <động từ>". Phương án sai ưu tiên các dạng khác của chính động từ đó
 * (để phân biệt tôn kính/khiêm nhường), thêm dạng cùng loại của động từ khác. Không phương án sai nào
 * lại là đáp án đúng của câu hỏi.
 */
export function buildDrill(count = 10, rnd: () => number = Math.random): KeigoDrillItem[] {
  const pairs = shuffle(drillPairs(), rnd).slice(0, count);
  return pairs.map(({ verb, column }) => {
    const answers = verb[column];
    const right = new Set(answers.map(a => a.ja));
    const sameVerb = VERB_COLUMNS.filter(c => c.key !== column).flatMap(c => verb[c.key].map(x => x.ja));
    const sameColumn = KEIGO_VERBS.filter(v => v !== verb).flatMap(v => v[column].map(x => x.ja));
    const wrong = [...new Set([...shuffle(sameVerb, rnd), ...shuffle(sameColumn, rnd)])].filter(x => !right.has(x)).slice(0, 3);
    return { id: `${verb.id}:${column}`, verb, column, answers, options: shuffle([answers[0].ja, ...wrong], rnd) };
  });
}

const norm = (s: string) => toHira(romajiToKana(s.trim(), true)).replace(/[\s　。．.、,]/g, '').replace(/(だ|です)$/, '');

/** Gõ đáp án: nhận kanji, kana hoặc romaji của bất kỳ dạng đúng nào (bỏ だ/です cuối). */
export function isTypedKeigoCorrect(input: string, answers: KeigoForm[]): boolean {
  const v = norm(input);
  if (!v) return false;
  return answers.some(a => norm(a.ja) === v || norm(a.kana) === v);
}

/** Bỏ ghi chú trong ngoặc trước khi đọc to. */
export const speakable = (s: string) => s.replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '').trim();
