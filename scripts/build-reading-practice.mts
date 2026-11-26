// Rebuild only the new practice collection; existing imported readings stay intact.
import fs from 'node:fs';
import path from 'node:path';
import Kuroshiro from 'kuroshiro';
import KuromojiAnalyzer from 'kuroshiro-analyzer-kuromoji';
import { furi } from '../src/server/furigana';

const pick = (m: any): any => { while (m && typeof m !== 'function' && m.default) m = m.default; return m; };
const kuro = new (pick(Kuroshiro))();
await kuro.init(new (pick(KuromojiAnalyzer))({ dictPath: path.resolve('node_modules/kuromoji/dict') }));
// Reviewed readings for this collection: counters, clock times and compounds
// cannot be read correctly by converting their individual kanji in isolation.
const readings: Record<string, string> = JSON.parse(fs.readFileSync('scripts/reading/n4-20261124-furigana.json', 'utf8'));
const reviewedPattern = new RegExp(`(${Object.keys(readings).sort((a, b) => b.length - a.length).join('|')})`, 'g');
const convert = async (text: string) => {
  let result = '';
  for (const part of text.split(reviewedPattern)) {
    if (part) result += readings[part] ? `[${part}](${readings[part]})` : await furi(kuro, part);
  }
  return result;
};
const raw = fs.readdirSync('scripts/reading').filter(name => /^n4-20261124-(short|medium|notice)\.json$/.test(name))
  .flatMap(name => JSON.parse(fs.readFileSync(path.join('scripts/reading', name), 'utf8')))
  .sort((a, b) => a.id.localeCompare(b.id));
const ids = new Set<string>();
for (const exam of raw) {
  if (ids.has(exam.id)) throw new Error(`Duplicate reading: ${exam.id}`);
  ids.add(exam.id);
  delete exam.coverScene;
  for (const part of exam.parts) for (const item of part.items) {
    item.lines = await Promise.all(item.lines.map(async ([jp, vi]: [string, string]) => ({ jp, f: await convert(jp), vi })));
    for (const q of item.questions) {
      if (q.options.length !== 4 || new Set(q.options).size !== 4 || !Number.isInteger(q.answer) || q.answer < 0 || q.answer > 3 || !q.exp.trim()) throw new Error(`Invalid question: ${exam.id}/${q.n}`);
      q.qF = await convert(q.q);
      q.optionsF = await Promise.all(q.options.map(convert));
    }
  }
}
fs.writeFileSync('src/data/readingPracticeN4.json', JSON.stringify(raw));
console.log(`Built ${raw.length} new N4 readings / ${raw.reduce((n, e) => n + e.parts.flatMap((p: any) => p.items.flatMap((i: any) => i.questions)).length, 0)} questions`);
