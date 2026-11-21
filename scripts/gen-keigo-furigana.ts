// Sinh furigana cho mọi chữ tiếng Nhật trong phần Lý thuyết / Tình huống của mục Kính ngữ.
// Chạy: npx tsx scripts/gen-keigo-furigana.ts  →  src/data/keigoFurigana.ts
// kuromoji (IPADIC) đọc từng cụm tiếng Nhật; FIXES sửa các chỗ máy đọc sai (đã rà tay).
import fs from 'node:fs';
import path from 'node:path';
import kuromoji from 'kuromoji';
import * as K from '../src/data/keigo';

const FIXES: [string, string][] = [
  ['{十|じゅう}{日|にち}', '{十日|とおか}'],
  ['{全|ぜん}{問|とい}', '{全|ぜん}{問|もん}'],
  ['ます{形|がた}', 'ます{形|けい}'],
  ['{話|わ}や', '{話|はなし}や'],
  ['{一|いち}{人|にん}', '{一人|ひとり}'],
  ['{御|お}', '{御|ご}'],
];

const isK = (c: string) => /[一-龯㐀-䶿々〆]/.test(c);
const hira = (s: string) => s.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

/** Gắn {漢字|よみ} cho phần chữ Hán của một từ, tách okurigana theo cách đọc. */
export function rubyWord(surface: string, reading: string): string {
  if (![...surface].some(isK) || !reading) return surface;
  const segs: [string, boolean][] = [];
  for (const ch of surface) { const k = isK(ch); const last = segs[segs.length - 1]; if (last && last[1] === k) last[0] += ch; else segs.push([ch, k]); }
  const re = new RegExp('^' + segs.map(([t, k]) => (k ? '(.+?)' : t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('') + '$');
  const m = re.exec(hira(reading));
  if (!m) return `{${surface}|${hira(reading)}}`;
  let g = 1;
  return segs.map(([t, k]) => (k ? `{${t}|${m[g++]}}` : t)).join('');
}

const strings = new Set<string>();
const add = (s?: string) => { if (s && [...s].some(isK)) strings.add(s); };
const ex = (e?: { ja: string; vi: string; plain?: string }) => { if (e) { add(e.ja); add(e.plain); add(e.vi); } };
for (const t of K.KEIGO_TYPES) { [t.name, t.pattern, t.definition, t.definitionVi, ...t.words, ...t.points].forEach(add); t.examples.forEach(ex); }
for (const r of K.KEIGO_RULES) { add(r.title); add(r.vi); [...r.good, ...r.bad].forEach(ex); }
for (const d of K.KEIGO_DECISION) [d.q, d.yes, d.no].forEach(add);
for (const t of K.KEIGO_TIPS) { add(t.title); add(t.body); t.examples.forEach(ex); }
for (const c of K.KEIGO_CONFUSIONS) { [...c.pair, ...c.who, c.trap, c.fix].forEach(add); ex(c.good); ex(c.bad); }
for (const s of K.KEIGO_SITUATIONS) [s.ja, s.vi, s.bad, ...s.good, s.explain, s.group].forEach(add);
for (const v of K.KEIGO_VERBS) { add(v.plain); add(v.note); }
for (const c of K.VERB_COLUMNS) add(c.name);
add(K.KEIGO_SOURCE.credit);

const JP_RUN = /[　-〿぀-ヿ一-龯㐀-䶿々〆ー…‥・「」『』（）＿，．！？！-～]+/g;

kuromoji.builder({ dicPath: path.resolve('node_modules/kuromoji/dict') }).build((err, tk) => {
  if (err) throw err;
  const out: Record<string, string> = {};
  for (const s of strings) {
    let a = s.replace(JP_RUN, run => ([...run].some(isK) ? tk.tokenize(run).map(t => rubyWord(t.surface_form, t.reading || '')).join('') : run));
    for (const [from, to] of FIXES) a = a.split(from).join(to);
    if (a !== s) out[s] = a;
  }
  // Dạng kính ngữ trong bảng động từ: dùng cách đọc có sẵn trong dữ liệu.
  for (const v of K.KEIGO_VERBS) for (const col of K.VERB_COLUMNS) for (const f of v[col.key]) if (f.ja !== f.kana) out[f.ja] = rubyWord(f.ja, f.kana);
  const body = Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n');
  fs.writeFileSync('src/data/keigoFurigana.ts',
    `// Sinh bởi scripts/gen-keigo-furigana.ts — đừng sửa tay, sửa FIXES trong script rồi chạy lại.\n// Dạng {漢字|よみ}: chữ Hán và cách đọc.\nexport const KEIGO_FURIGANA: Record<string, string> = {\n${body}\n};\n`);
  console.log('entries', Object.keys(out).length);
});
