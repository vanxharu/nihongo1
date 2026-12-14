import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_QUIZ, quizIndexFor } from '../src/data/dailyQuiz';
import { KOTOWAZA, kotowazaFor, plainReading, rubyParts } from '../src/data/kotowaza';
import { callName } from '../src/utils/callName';

test('every daily quiz has 4 distinct options and a valid answer', () => {
  for (const q of DAILY_QUIZ) {
    assert.equal(new Set(q.options).size, 4, q.ja || q.prompt);
    assert.ok(q.answer >= 0 && q.answer <= 3);
    assert.ok(q.explain.length > 10);
    if (q.ja) assert.ok(q.ja.includes('（　）') || !/[ぁ-ん]/.test(q.ja) || q.ja.length <= 6, q.ja);
  }
});

test('consecutive days give different quizzes, and every quiz comes up', () => {
  const seen = new Set<number>();
  for (let d = 1; d <= DAILY_QUIZ.length; d++) {
    const ymd = new Date(Date.UTC(2027, 0, d)).toISOString().slice(0, 10);
    const next = new Date(Date.UTC(2027, 0, d + 1)).toISOString().slice(0, 10);
    assert.notEqual(quizIndexFor(ymd), quizIndexFor(next));
    seen.add(quizIndexFor(ymd));
  }
  assert.equal(seen.size, DAILY_QUIZ.length);
});

test('kotowaza furigana sits only on kanji', () => {
  assert.deepEqual(rubyParts('猿{さる}も木{き}から落{お}ちる'), [
    { base: '猿', ruby: 'さる' }, { base: 'も' }, { base: '木', ruby: 'き' }, { base: 'から' }, { base: '落', ruby: 'お' }, { base: 'ちる' },
  ]);
  assert.equal(plainReading('猿{さる}も木{き}から落{お}ちる'), 'さるもきからおちる');
  for (const k of KOTOWAZA) {
    for (const p of rubyParts(k.ja)) if (p.ruby) assert.match(p.base, /^[㐀-鿿々]+$/, k.ja);
    assert.doesNotMatch(plainReading(k.ja), /[㐀-鿿]/, k.ja);
  }
  assert.ok(kotowazaFor('2026-12-14'));
});

test('greeting uses the given name', () => {
  assert.equal(callName('Nguyễn Văn An'), 'An');
  assert.equal(callName('van.xharu@gmail.com'), 'van.xharu');
  assert.equal(callName(''), '');
});
