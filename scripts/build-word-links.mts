/**
 * Tạo chỉ mục "từ vựng → bài ngữ pháp / bài đọc / bài nghe chép" cho tab Từ vựng.
 *   npm run links:build          ghi src/data/wordLinksIndex.json + wordLinksSnippets.json
 *   npm run links:build -- --check   chỉ kiểm tra file đã cập nhật chưa (CI/test)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildWordLinks } from './wordLinksSource.mts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = buildWordLinks();
const files: [string, string][] = [
  [path.join(root, 'src/data/wordLinksIndex.json'), JSON.stringify(out.index)],
  [path.join(root, 'src/data/wordLinksSnippets.json'), JSON.stringify(out.snippets)],
];
if (process.argv.includes('--check')) {
  const stale = files.filter(([f, body]) => !fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== body);
  if (stale.length) { console.error('Chỉ mục liên kết đã cũ, chạy: npm run links:build'); process.exit(1); }
  console.log('Chỉ mục liên kết đã cập nhật.');
} else {
  for (const [f, body] of files) fs.writeFileSync(f, body);
  const linked = Object.keys(out.index.w).length;
  console.log(`${linked}/${out.total} từ có liên kết · ${out.snippets.length} câu xem trước`);
}
