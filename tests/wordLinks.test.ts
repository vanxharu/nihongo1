import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildWordMatcher, highlightRange, kanjiChars, matches, surfaceForms, wordPos } from '../src/utils/wordLinks';
import { buildWordLinks } from '../scripts/wordLinksSource.mts';

const hit = (word: { kanji?: string; hiragana?: string; englishMeaning?: string; partOfSpeech?: string }, text: string) => {
  const m = buildWordMatcher(word);
  return !!m && matches(m, text);
};
const mark = (word: { kanji?: string; hiragana?: string; englishMeaning?: string }, text: string) => {
  const r = highlightRange(word, text);
  return r && text.slice(r[0], r[1]);
};

test('matches conjugated verbs and i-adjectives', () => {
  assert.equal(wordPos({ kanji: '食べる', englishMeaning: 'eat' }), 'verb');
  assert.ok(hit({ kanji: '食べる' }, '毎朝パンを食べます。'));
  assert.ok(hit({ kanji: '行く' }, '山田さん、週末はどこかへ行きましたか。'));
  assert.ok(hit({ kanji: '帰る' }, 'じゃあ、今頼んだことをやってから帰ってね。'));
  assert.ok(hit({ kanji: '高い' }, '背が高くなるんですか。'));
  assert.equal(mark({ kanji: '食べる' }, 'いっしょに昼ごはんを食べませんか。'), '食べませんか');
  assert.equal(mark({ kanji: '行く' }, '来週日本へ行きます。'), '行きます');
  assert.equal(mark({ kanji: '高い' }, 'ちょっと高いですね。'), '高い');
});

test('keeps kanji nouns whole and skips words too short to link', () => {
  assert.ok(hit({ kanji: '雨' }, '明日は雨が降ると思います。'));
  assert.ok(!hit({ kanji: '雨' }, '梅雨季に入りました。'), 'a one-kanji noun must not match inside a compound');
  assert.ok(!hit({ kanji: '学生', hiragana: 'がくせい' }, '大学生です。'));
  assert.equal(buildWordMatcher({ kanji: 'はい', hiragana: 'はい' }), null);
  assert.equal(buildWordMatcher({ kanji: '〜です', hiragana: '〜です' }), null);
});

test('splits alternative spellings', () => {
  assert.deepEqual(surfaceForms('あそこ／あちら'), ['あそこ', 'あちら']);
  assert.deepEqual(surfaceForms('(お)茶'), ['お茶', '茶']);
  assert.deepEqual(kanjiChars('図書館'), ['図', '書', '館']);
});

test('committed link index matches the study data (run npm run links:build)', () => {
  const out = buildWordLinks();
  const index = JSON.parse(fs.readFileSync('src/data/wordLinksIndex.json', 'utf8'));
  const snippets = JSON.parse(fs.readFileSync('src/data/wordLinksSnippets.json', 'utf8'));
  assert.deepEqual(index, out.index);
  assert.deepEqual(snippets, out.snippets);
  assert.ok(Object.keys(out.index.w).length > 900, 'most N5–N3 words should link somewhere');
  for (const s of out.snippets) assert.match(s.u, /^\/(bunpo\/\d+\?cap=N\d|doc-hieu\?bai=|nghe-chep\?bai=)/);
});
