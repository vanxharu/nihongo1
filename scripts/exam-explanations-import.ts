// Nhập lời giải từ file JSONL {"id","e","o":[...]} vào examExplanations.json (đề tương tác) hoặc public/exam-explanations/<examId>.json (đề giấy).
import fs from 'node:fs';
import { allItems, INTERACTIVE_FILE, paperFile } from './exam-explanations-lib';
const file = process.argv[2];
if (!file) throw new Error('Dùng: npx tsx scripts/exam-explanations-import.ts file.jsonl');
const items = new Map(allItems().map(it => [it.id, it]));
const inter = JSON.parse(fs.readFileSync(INTERACTIVE_FILE, 'utf8'));
const papers = new Map<string, Record<string, any>>();
let n = 0;
for (const [i, line] of fs.readFileSync(file, 'utf8').split('\n').entries()) {
  if (!line.trim()) continue;
  const { id, e, o } = JSON.parse(line);
  const it = items.get(id);
  if (!it) throw new Error(`dòng ${i + 1}: không có câu ${id}`);
  if (!e || !Array.isArray(o) || o.length !== it.options.length || o.some((t: any) => !t)) throw new Error(`dòng ${i + 1} (${id}): cần e và đủ ${it.options.length} lý do`);
  if (!/^Đúng/.test(o[it.correct - 1])) throw new Error(`dòng ${i + 1} (${id}): phương án ${it.correct} (đáp án đúng) phải bắt đầu bằng "Đúng"`);
  o.forEach((t: string, k: number) => { if (k !== it.correct - 1 && /^Đúng/.test(t)) throw new Error(`dòng ${i + 1} (${id}): phương án ${k + 1} không phải đáp án nhưng ghi "Đúng"`); });
  if (it.paper) {
    if (!papers.has(it.examId)) papers.set(it.examId, fs.existsSync(paperFile(it.examId)) ? JSON.parse(fs.readFileSync(paperFile(it.examId), 'utf8')) : {});
    papers.get(it.examId)![id] = { e, o };
  } else inter[id] = { e, o };
  n++;
}
fs.writeFileSync(INTERACTIVE_FILE, JSON.stringify(inter, null, 0));
fs.mkdirSync('public/exam-explanations', { recursive: true });
for (const [examId, data] of papers) fs.writeFileSync(paperFile(examId), JSON.stringify(data));
console.log(`Đã nhập ${n} lời giải`);
