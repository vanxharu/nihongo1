import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

test('index rebuilds retain reviewed swaps while selecting the newest uncurated image', () => {
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'nihongo-vocab-index-'));
  try {
    for (const dir of ['scripts', 'src/data', ...['n3', 'n4', 'n5'].map(l => `public/vocabulary-illustrations/${l}`)]) {
      fs.mkdirSync(path.join(fixture, dir), { recursive: true });
    }
    for (const script of ['build-vocab-illustration-index.mjs', 'rename-vocab-asset.mjs']) {
      fs.copyFileSync(path.join(process.cwd(), 'scripts', script), path.join(fixture, 'scripts', script));
    }
    for (const level of ['n3', 'n4', 'n5']) {
      const words = level === 'n4' ? [1, 2, 3].map(n => ({ id: `tango_n4_${n}`, kanji: `word-${n}`, hiragana: `reading-${n}` })) : [];
      fs.writeFileSync(path.join(fixture, `src/data/tango${level.toUpperCase()}Vocab.ts`), `export const words = ${JSON.stringify(words).slice(0, -1)}\n];`);
    }
    fs.writeFileSync(path.join(fixture, 'src/data/tangoN3Extra.ts'), 'export const words = [\n];');
    fs.writeFileSync(path.join(fixture, 'scripts/vocab-illustration-overrides.json'), JSON.stringify({
      tango_n4_1: 'tango_n4_2-v1.webp', tango_n4_2: 'tango_n4_1-v1.webp',
    }));
    for (const file of ['tango_n4_1-v1.webp', 'tango_n4_2-v1.webp', 'tango_n4_3-v1.webp', 'tango_n4_3-v2.webp']) {
      fs.writeFileSync(path.join(fixture, 'public/vocabulary-illustrations/n4', file), 'fixture');
    }
    const build = () => execFileSync(process.execPath, [path.join(fixture, 'scripts/build-vocab-illustration-index.mjs')]);
    build();
    const indexPath = path.join(fixture, 'src/data/vocabularyIllustrations.json');
    const first = fs.readFileSync(indexPath, 'utf8');
    assert.deepEqual(JSON.parse(first).map((row: { src: string }) => path.basename(row.src)), [
      'tango_n4_2-v1.webp', 'tango_n4_1-v1.webp', 'tango_n4_3-v2.webp',
    ]);
    build();
    assert.equal(fs.readFileSync(indexPath, 'utf8'), first);
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
});
