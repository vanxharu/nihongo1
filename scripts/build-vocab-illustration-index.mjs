import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renameVocabularyAsset } from './rename-vocab-asset.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Keep reviewed corrections when new assets trigger an index rebuild.
const overrides = JSON.parse(await fs.readFile(path.join(root, 'scripts/vocab-illustration-overrides.json'), 'utf8'));
const images = [];
for (const level of ['n4', 'n3', 'n5']) {
  const source = await fs.readFile(path.join(root, `src/data/tango${level.toUpperCase()}Vocab.ts`), 'utf8');
  const start = source.indexOf('= [') + 2;
  const words = JSON.parse(source.slice(start, source.indexOf('\n];', start) + 2));
  if (level === 'n3') {
    const extra = await fs.readFile(path.join(root, 'src/data/tangoN3Extra.ts'), 'utf8');
    const extraStart = extra.indexOf('= [') + 2;
    words.push(...JSON.parse(extra.slice(extraStart, extra.indexOf('\n];', extraStart) + 2)));
  }
  const directory = path.join(root, `public/vocabulary-illustrations/${level}`);
  await fs.mkdir(directory, { recursive: true });
  const files = new Set(await fs.readdir(directory));
  const found = words.flatMap(word => {
    const versionPattern = new RegExp(`^${word.id}-v(\\d+)\\.webp$`);
    const versions = [...files].flatMap(name => {
      const match = name.match(versionPattern);
      return match ? [{ name, version: Number(match[1]) }] : [];
    }).sort((left, right) => right.version - left.version);
    const override = overrides[word.id];
    if (override && (path.basename(override) !== override || !files.has(override))) {
      throw new Error(`Invalid illustration override for ${word.id}: ${override}`);
    }
    const filename = override || versions[0]?.name || (files.has(`${word.id}.webp`) ? `${word.id}.webp` : null);
    return filename ? [{
      id: word.id, word: word.kanji, reading: word.hiragana,
      src: `/vocabulary-illustrations/${level}/${filename}`,
      alt: `Minh họa ngữ cảnh của ${word.kanji || word.hiragana}`,
    }] : [];
  });
  images.push(...found);
  console.log(`${level.toUpperCase()} illustrations: ${found.length}/${words.length}`);
}
const destination = path.join(root, 'src/data/vocabularyIllustrations.json');
const temporary = destination + '.' + process.pid + '.tmp';
try {
  await fs.writeFile(temporary, JSON.stringify(images, null, 2) + '\n');
  await renameVocabularyAsset(temporary, destination);
} finally {
  await fs.rm(temporary, { force: true });
}
