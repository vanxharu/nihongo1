import test from 'node:test';
import assert from 'node:assert/strict';
import { convertRomajiToHiragana as kana } from '../src/utils/romajiInput';

test('romaji follows IME rules (Kunrei ti/di, n\', nn, sokuon)', () => {
  const cases: Record<string, string> = { ti: 'ち', di: 'ぢ', thi: 'てぃ', "kan'i": 'かんい', konnnichiha: 'こんにちは', shinbun: 'しんぶん', matcha: 'まっちゃ', gakkou: 'がっこう', nyuugaku: 'にゅうがく', hon: 'ほん' };
  for (const [r, k] of Object.entries(cases)) assert.equal(kana(r, true), k, r);
  assert.equal(kana('hon'), 'ほn', 'a trailing n waits while typing');
});
