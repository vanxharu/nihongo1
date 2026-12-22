import test from 'node:test';
import assert from 'node:assert/strict';
import { EXAMPLE_FURIGANA } from '../src/data/exampleFurigana';
import { getSentenceHiraganaReading } from '../src/utils/japaneseUtils';

test('marked example sentences are the original sentence plus readings', () => {
  for (const [raw, marked] of Object.entries(EXAMPLE_FURIGANA)) {
    assert.equal(marked.replace(/([\u3400-\u9faf々〆]+)\[[\u3040-\u30ff]+\]/g, '$1'), raw);
  }
});

test('all-kana headwords get no furigana', () => {
  assert.equal(getSentenceHiraganaReading('おべんとうを', { kanji: '（お）べんとう', hiragana: 'べんとう' }), 'おべんとうを');
});
