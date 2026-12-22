// Recorded Tango clips the web plays before TTS (VocabularyPractice handleSpeak): id → "w" (split <n>w/<n>s.mp3) or "" (one <n>.mp3).
// The value's key is the clip number (audioKey ?? originalNumber). Words without a clip are left out.
// Usage (repo root): npx tsx android-native/scripts/export-clips.ts
import fs from 'node:fs';
import { TANGO_N5_VOCABULARY } from '../../src/data/tangoN5Vocab';
import { TANGO_N4_VOCABULARY } from '../../src/data/tangoN4Vocab';
import { TANGO_N3_VOCABULARY } from '../../src/data/tangoN3Vocab';
import { TANGO_CLIP_NUMBERS, TANGO_SPLIT_CLIPS } from '../../src/data/tangoN4AudioClips';

const root = new URL('../../', import.meta.url).pathname;
const out: Record<string, [number, number]> = {};
for (const v of [...TANGO_N5_VOCABULARY, ...TANGO_N4_VOCABULARY, ...TANGO_N3_VOCABULARY] as any[]) {
  const n = v.audioKey ?? v.originalNumber;
  if (v.id && n && TANGO_CLIP_NUMBERS.has(n)) out[v.id] = [n, TANGO_SPLIT_CLIPS.has(n) ? 1 : 0];
}
fs.writeFileSync(`${root}android-native/app/src/main/assets/data/tango-clips.json`, JSON.stringify(out));
console.log(Object.keys(out).length, 'clips');
