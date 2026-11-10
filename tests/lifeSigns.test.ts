import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SIGN_INFO, signInfo } from '../src/components/life/signData';

const KANJI = /[㐀-鿿々]/;
const read = (f: string) => fs.readFileSync(new URL(`../src/components/life/${f}`, import.meta.url), 'utf8');

test('every sign has a kana reading and a Vietnamese meaning', () => {
  for (const [text, info] of Object.entries(SIGN_INFO)) {
    assert.ok(info.read && !KANJI.test(info.read), `reading of ${text} must be kana: ${info.read}`);
    assert.ok(info.vi.trim().length > 1, `meaning of ${text}`);
  }
});

test('sign texts are not declared twice', () => {
  const keys = [...read('signData.ts').matchAll(/^  '((?:[^'\\]|\\.)*)': \{/gm)].map(m => m[1]);
  assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), []);
});

test('every signboard, road sign and poster placed in the 3D world can be read', () => {
  const used = new Set<string>();
  for (const f of ['signs.ts', 'buildings.ts', 'rooms.ts']) {
    const s = read(f);
    for (const m of s.matchAll(/(?:signBoard|poster|kanban|sode|poleSign|standBoard|nobori|plate|signMark)\((?:k, p, |k, g, |p, |g, )?'((?:[^'\\]|\\.)*)'/g)) used.add(m[1].replace(/\\n/g, '\n'));
    for (const m of s.matchAll(/(?:name|aux)\('([^']+)'\)/g)) used.add(m[1]);
    for (const m of s.matchAll(/post\(k, p, [^[]*\[([^\]]*)\]/g)) for (const q of m[1].matchAll(/'([^']+)'/g)) used.add(q[1]);
  }
  assert.ok(used.size > 60, `found only ${used.size} signs`);
  for (const t of used) assert.ok(signInfo(t), `no reading for sign ${JSON.stringify(t)}`);
});

test('a multi-line sign falls back to its first line', () => {
  assert.equal(signInfo('受付\n本日は終了しました')?.read, 'うけつけ');
  assert.equal(signInfo('そんざいしない'), undefined);
});
