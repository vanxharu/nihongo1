import test from 'node:test';
import assert from 'node:assert/strict';
import { toneOf, speechTextFor } from '../src/utils/voiceTone';

test('phân loại câu và thêm ？ cho câu hỏi', () => {
  assert.equal(toneOf('勉強'), 'word');
  assert.equal(toneOf('毎朝七時に起きます。'), 'normal');
  assert.equal(toneOf('あしたは何時に来ますか。'), 'question');
  assert.equal(speechTextFor('あしたは何時に来ますか。'), 'あしたは何時に来ますか？');
  assert.equal(toneOf('いいですね！'), 'exclaim');
  assert.equal(toneOf('雨が降るかもしれません。'), 'normal');
  assert.equal(speechTextFor('毎朝七時に起きます。'), '毎朝七時に起きます。');
});
