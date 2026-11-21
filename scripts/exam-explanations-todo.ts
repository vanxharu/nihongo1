// In các câu N4 chưa có lời giải đầy đủ, theo thứ tự soạn. Dùng: npx tsx scripts/exam-explanations-todo.ts [số câu] [lọc examId]
import { allItems, readExisting } from './exam-explanations-lib';
const [n = '25', only] = process.argv.slice(2);
const have = readExisting();
const items = allItems();
const missing = items.filter(it => !(have[it.id]?.o?.length === it.options.length));
const by = new Map<string, [number, number]>();
for (const it of items) { const k = it.examId; const v = by.get(k) || [0, 0]; v[1]++; if (!missing.includes(it)) v[0]++; by.set(k, v); }
console.error([...by].map(([k, [d, t]]) => `${k} ${d}/${t}`).join(' · '));
console.error(`TỔNG: ${items.length - missing.length}/${items.length}`);
for (const it of missing.filter(it => !only || it.examId.startsWith(only)).slice(0, +n)) console.log(JSON.stringify(it));
