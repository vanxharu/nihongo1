import test from 'node:test';
import assert from 'node:assert/strict';
import { romajiToKana, chunkTokens, pickBlanks, isCorrect, type DictationLesson } from '../src/utils/dictation';
import type { JaToken } from '../src/utils/jaWords';
import lessons from '../src/data/dictationLessons.json';
import { lineHash } from '../src/utils/lineHash';

test('romaji typing becomes hiragana, unfinished letters stay', () => {
  const cases: [string, string][] = [['ga', 'が'], ['sensei', 'せんせい'], ['gakkou', 'がっこう'], ['konnichiha', 'こんにちは'],
    ['onna', 'おんな'], ['chotto', 'ちょっと'], ['ryokou', 'りょこう'], ['kopi-', 'こぴー'], ['shinbun', 'しんぶn'], ['k', 'k']];
  for (const [r, k] of cases) assert.equal(romajiToKana(r), k, r);
  assert.equal(romajiToKana('shinbun', true), 'しんぶん');
});

const tk = (s: string, p: string, d: string, r: string): JaToken => ({ s, b: s, p, d, r });
const sentence = [tk('先生', '名詞', '一般', 'センセイ'), tk('が', '助詞', '格助詞', 'ガ'), tk('学生', '名詞', '一般', 'ガクセイ'), tk('に', '助詞', '格助詞', 'ニ'),
  tk('話し', '動詞', '自立', 'ハナシ'), tk('て', '助詞', '接続助詞', 'テ'), tk('い', '動詞', '非自立', 'イ'), tk('ます', '助動詞', '*', 'マス'), tk('。', '記号', '句点', '。')];

test('verbs keep their endings as one word; particles are never blanks', () => {
  const chunks = chunkTokens(sentence);
  assert.deepEqual(chunks.map(c => c.text), ['先生', 'が', '学生', 'に', '話しています', '。']);
  assert.deepEqual(chunks.map(c => c.blankable), [true, false, true, false, true, false]);
  assert.equal(chunks[4].reading, 'はなしています');
});

test('blanks: stable per seed, at least one, all at 100%', () => {
  const chunks = chunkTokens(sentence);
  assert.deepEqual(pickBlanks(chunks, 0.5, 'x'), pickBlanks(chunks, 0.5, 'x'));
  assert.equal(pickBlanks(chunks, 0.5, 'x').length, 2);
  assert.deepEqual(pickBlanks(chunks, 1, 'x'), [0, 2, 4]);
  assert.deepEqual(pickBlanks(chunkTokens([tk('はい', '感動詞', '*', 'ハイ'), tk('。', '記号', '句点', '。')]), 0.5, 'x'), []);
});

test('answers: kana, romaji, katakana or the written word', () => {
  const [sensei, , , , hanashite] = chunkTokens(sentence);
  assert.ok(isCorrect('せんせい', sensei));
  assert.ok(isCorrect('sensei', sensei));
  assert.ok(isCorrect('センセイ', sensei));
  assert.ok(isCorrect('先生', sensei));
  assert.ok(isCorrect('hanashiteimasu', hanashite));
  assert.ok(!isCorrect('はなします', hanashite));
  assert.ok(!isCorrect('', sensei));
});

test('lesson data: every lesson has lines, voices and a level', () => {
  const list = lessons as DictationLesson[];
  assert.ok(list.length >= 60);
  assert.ok(list.filter(l => l.lines.length >= 10).length >= 12, 'long conversations');
  assert.equal(new Set(list.map(l => l.id)).size, list.length);
  for (const l of list) {
    assert.match(l.level, /^N[1-5]$/);
    assert.ok(l.lines.length >= 3, l.id);
    for (const line of l.lines) { assert.match(line.sp, /^[MFNR]$/); if (line.sp === 'R') assert.ok(l.audio && line.t && line.t[1] > line.t[0], l.id); assert.ok(line.ja.length > 0); assert.ok(line.vi, `no translation: ${line.ja}`); }
  }
});

test('voice URLs: line hash is stable and short', () => {
  assert.equal(lineHash('はい、わかりました。'), lineHash('はい、わかりました。'));
  assert.notEqual(lineHash('はい。'), lineHash('いいえ。'));
  assert.match(lineHash('先生'), /^[0-9a-z]{1,7}$/);
});

test('recorded lessons carry the real exam question', () => {
  const rec = (lessons as DictationLesson[]).filter(l => l.id.startsWith('rec_'));
  assert.ok(rec.length >= 10);
  for (const l of rec) {
    assert.ok(l.quiz, l.id);
    assert.equal(l.quiz!.options.length, 4, l.id);
    assert.ok(l.quiz!.correct >= 0 && l.quiz!.correct < 4, l.id);
  }
});

test('dictation ignores caption sound tags like [音楽]', async () => {
  const { normalizeDictation, dictationChunks } = await import('../src/utils/shadowing');
  assert.equal(normalizeDictation('これで[音楽]終わります'), normalizeDictation('これで終わります'));
  assert.equal(normalizeDictation('[音楽]'), '');
  assert.deepEqual(dictationChunks('[音楽]'), []);
});

test('いろどり lessons play the original recording and show their source', () => {
  const iro = (lessons as DictationLesson[]).filter(l => l.id.startsWith('iro_'));
  assert.ok(iro.length >= 19);
  for (const l of iro) {
    assert.match(l.audio || '', /^\/audio\/irodori\/.+\.mp3$/, l.id);
    assert.match(l.credit?.text || '', /いろどり.+第\d+課.+© The Japan Foundation/, l.id);
    assert.match(l.credit?.url || '', /^https:\/\/www\.irodori\.jpf\.go\.jp\//, l.id);
    l.lines.forEach((line, i) => { if (i) assert.ok(line.t![0] >= l.lines[i - 1].t![1], `${l.id} line ${i} overlaps`); });
  }
});
