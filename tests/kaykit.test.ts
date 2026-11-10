import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The model list is read from the source (kaykit.ts imports three's GLTFLoader, which needs no test here).
const root = new URL('../', import.meta.url);
const read = (p: string) => fs.readFileSync(new URL(p, root), 'utf8');
const src = read('src/components/life/kaykit.ts');
const list = (pack: string) => [...(src.match(new RegExp(`${pack}: \\[([^\\]]*)\\]`))?.[1] ?? '').matchAll(/'([^']+)'/g)].map(m => m[1]);

test('every KayKit model in the list ships with its .gltf, .bin and the pack texture', () => {
  for (const pack of ['furniture', 'restaurant', 'city']) {
    const names = list(pack); assert.ok(names.length > 5, pack);
    for (const n of names) {
      const g = JSON.parse(read(`public/models/kaykit/${pack}/${n}.gltf`));
      for (const b of g.buffers) assert.ok(fs.existsSync(new URL(`public/models/kaykit/${pack}/${b.uri}`, root)), `${pack}/${b.uri}`);
      for (const i of g.images ?? []) assert.ok(fs.existsSync(new URL(`public/models/kaykit/${pack}/${i.uri}`, root)), `${pack}/${i.uri}`);
    }
  }
  assert.match(read('public/models/kaykit/LICENSE.txt'), /CC0/);
});

test('the game only places models that are in the list', () => {
  for (const f of ['buildings.ts', 'rooms.ts', 'traffic.ts']) {
    const s = read(`src/components/life/${f}`);
    for (const m of s.matchAll(/'(furniture|restaurant|city)\/([A-Za-z_0-9]+)'/g)) assert.ok(list(m[1]).includes(m[2]), `${f}: ${m[1]}/${m[2]} is not loaded`);
  }
});
