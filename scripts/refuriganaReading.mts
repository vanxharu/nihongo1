// Tạo lại furigana ("[漢字](かな)") cho mọi đoạn tiếng Nhật trong src/data/readingExams.json
// (đoạn văn, lời dẫn, câu hỏi, lựa chọn). Chạy sau khi sửa nội dung: npx tsx scripts/refuriganaReading.mts
import fs from 'node:fs';
import path from 'node:path';
import Kuroshiro from 'kuroshiro';
import KuromojiAnalyzer from 'kuroshiro-analyzer-kuromoji';
import { furi } from '../src/server/furigana';

const pick = (m: any): any => { while (m && typeof m !== 'function' && m.default) m = m.default; return m; };
const kuro = new (pick(Kuroshiro))();
await kuro.init(new (pick(KuromojiAnalyzer))({ dictPath: path.resolve('node_modules/kuromoji/dict') }));
// kuromoji readings that are wrong in these texts.
const FIXES: [RegExp, string][] = [
  [/(こ|そ|あ)の\[間\]\(かん\)/g, '$1の[間](あいだ)'],
  [/\[何\]\(なに\)(?=km|カップ|ですか|と\[言\]|の)/g, '[何](なん)'],
  [/(この|その|た) ?\[後\]\((ご|のち)\)/g, (m: string) => m.replace(/\((ご|のち)\)/, '(あと)')] as any,
];
// Compound groups kuroshiro reads wrongly or merges across two words.
const WORDS: Record<string, string> = {
  '[日本人](にほんひと)': '[日本人](にほんじん)', '[日本語教室](にほんかたりきょうしつ)': '[日本語教室](にほんごきょうしつ)',
  '[今日中](きょうなか)': '[今日中](きょうじゅう)', '[赤繁](あかしげる)': '[赤繁](あかしげ)',
  '[年生](ねんう)': '[年](ねん)[生](う)', '[時間働](じかんはたら)': '[時間](じかん)[働](はたら)',
  '[先週友達](せんしゅうともだち)': '[先週](せんしゅう)[友達](ともだち)',
};
// Dates: 1月 is いちがつ, not いちつき; 1日/2日… have their own readings after a month.
const DAY: Record<string, string> = { '1': 'ついたち', '2': 'ふつか', '3': 'みっか', '4': 'よっか', '5': 'いつか', '6': 'むいか', '7': 'なのか', '8': 'ようか', '9': 'ここのか', '10': 'とおか', '14': 'じゅうよっか', '20': 'はつか', '24': 'にじゅうよっか' };
const half = (n: string) => n.replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
const dates = (s: string) => s
  .replace(/([0-9０-９]+)\[月\]\(つき\)/g, '$1[月](がつ)')
  // 2日, 3日, 14日… read the same as a date or a count of days; 1日 is ついたち after a month, otherwise いちにち.
  .replace(/(月\]\([^)]*\)|月)?([0-9０-９]+)\[日\]\(にち\)/g, (m, mon = '', n) => {
    const k = half(n);
    if (k === '1') return `${mon}[${n}日](${mon ? 'ついたち' : 'いちにち'})`;
    return DAY[k] ? `${mon}[${n}日](${DAY[k]})` : m;
  });
const fix = (s: string) => dates(Object.entries(WORDS).reduce((t, [a, b]) => t.split(a).join(b), FIXES.reduce((t, [re, to]) => t.replace(re, to as any), s)));
const f = async (t: string) => (t ? fix(await furi(kuro, t)) : '');

const FILE = 'src/data/readingExams.json';
const exams = JSON.parse(fs.readFileSync(FILE, 'utf8'));
for (const e of exams) for (const p of e.parts) for (const it of p.items) {
  if (it.intro) it.introF = await f(it.intro);
  for (const l of it.lines) l.f = await f(l.jp);
  for (const q of it.questions) { q.qF = await f(q.q); q.optionsF = await Promise.all(q.options.map(f)); }
}
fs.writeFileSync(FILE, JSON.stringify(exams));
console.log('ok', exams.length);
