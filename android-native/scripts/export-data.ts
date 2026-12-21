// Exports the web app's bundled study data to JSON assets of the native app (offline first start).
// The app refreshes the same data from the site's /api at runtime; these files are the fallback.
// Usage (repo root): npx tsx android-native/scripts/export-data.ts
import fs from 'node:fs';
import path from 'node:path';
import { GRAMMAR_DATA } from '../../src/data/coreData';
import { FALLBACK_PATTERNS } from '../../src/components/grammarData';
import { deduplicateGrammars } from '../../src/utils/grammarDeduplicator';
import GRAMMAR_AI from '../../src/data/grammarAiContents.json';

const out = path.resolve(new URL('../app/src/main/assets/data', import.meta.url).pathname);
fs.mkdirSync(out, { recursive: true });
const write = (name: string, data: unknown) => {
  fs.writeFileSync(path.join(out, name), JSON.stringify(data));
  console.log(name, (fs.statSync(path.join(out, name)).size / 1024).toFixed(0) + ' KB');
};

// Same list as GrammarPractice's LOCAL_GRAMMARS.
const localGrammars = GRAMMAR_DATA.length ? GRAMMAR_DATA : Object.entries(FALLBACK_PATTERNS).flatMap(([level, lessons]) =>
  Object.entries(lessons as Record<string, any[]>).flatMap(([lesson, patterns]) => patterns.map((p, i) => ({
    ...p, id: `local_${level}_${lesson}_${i}`, level, lessonNumber: Number(lesson), lessonName: `Bài ${lesson}`,
  }))));
write('grammars.json', deduplicateGrammars(localGrammars as any));
write('grammar-ai.json', GRAMMAR_AI);
