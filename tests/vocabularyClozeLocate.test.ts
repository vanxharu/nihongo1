import test from 'node:test';
import assert from 'node:assert/strict';
import { locateVocabularyInSentence as loc } from '../src/utils/vocabularyCloze';

const pick = (s: string, item: { kanji?: string; hiragana?: string }) => { const r = loc(s, item); return r && s.slice(r.start, r.start + r.length); };

test('finds conjugated forms instead of cutting a word in half', () => {
  assert.equal(pick('先生は来週海外へいらっしゃるんでしたね。', { kanji: 'いらっしゃいます', hiragana: 'いらっしゃいます' }), 'いらっしゃる');
  assert.equal(pick('オリンピックの閉会式は、ご覧になりましたか？', { kanji: '御覧になります', hiragana: 'ごらんになります' }), 'ご覧になりました');
  assert.equal(pick('課長、そのファイルも会議室にお持ちになりますか。', { kanji: 'お……になります', hiragana: 'お……になります' }), 'お持ちになります');
  assert.equal(pick('はさみで かみを きります。', { kanji: 'きる', hiragana: 'きる' }), 'きります');
  assert.equal(pick('学校へ行きます。', { kanji: '学校', hiragana: 'がっこう' }), '学校');
  assert.equal(loc('全然関係ない文です。', { kanji: '犬', hiragana: 'いぬ' }), null);
});
