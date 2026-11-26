import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import readings from '../src/data/readingPracticeN4.json' with { type: 'json' };
import existing from '../src/data/readingExams.json' with { type: 'json' };
import covers from '../src/data/readingIllustrations.json' with { type: 'json' };
import { N4_PRACTICE_MOCKS } from '../src/data/n4PracticeMocks';
import { ensureFullExamQuestions, JLPT_LEVEL_TARGETS } from '../src/data/jlptExamGenerator';
import { fixedExamSeconds } from '../src/utils/fixedExamTiming';

const plain = (text: string) => text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

test('new N4 readings have complete translations, matching furigana and usable questions', () => {
  assert.equal(readings.length, 30);
  assert.equal(new Set(readings.map(e => e.id)).size, readings.length);
  assert.deepEqual(['short', 'medium', 'notice'].map(kind => readings.filter(e => e.readingType === kind).length), [10, 10, 10]);
  let count = 0;
  for (const reading of readings) {
    const numbers: number[] = [];
    for (const part of reading.parts) for (const item of part.items) {
      assert.ok(item.lines.length && item.questions.length, reading.id);
      for (const line of item.lines) {
        assert.ok(line.vi.trim(), `${reading.id}: missing translation`);
        assert.equal(plain(line.f), line.jp, `${reading.id}: furigana altered passage`);
      }
      for (const q of item.questions) {
        numbers.push(q.n); count++;
        assert.equal(q.options.length, 4);
        assert.equal(new Set(q.options).size, 4);
        assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4);
        assert.ok(q.exp.trim(), `${reading.id}: missing explanation`);
        assert.equal(plain(q.qF), q.q);
        assert.deepEqual(q.optionsF.map(plain), q.options);
      }
    }
    assert.equal(new Set(numbers).size, numbers.length, `${reading.id}: question numbering`);
  }
  assert.equal(count, 80);
});

test('N4 furigana preserves compound words, clock times and irregular counters', () => {
  const annotated = readings.flatMap(e => e.parts.flatMap(p => p.items.flatMap(i => [
    ...i.lines.map(l => l.f), ...i.questions.flatMap(q => [q.qF, ...q.optionsF])
  ]))).join('\n');
  for (const [word, reading] of [
    ['日本語', 'にほんご'], ['一週間', 'いっしゅうかん'],
    ['四時', 'よじ'], ['九時', 'くじ'], ['十分', 'じゅっぷん'],
    ['一泊', 'いっぱく'], ['三百円', 'さんびゃくえん'],
    ['八百円', 'はっぴゃくえん'], ['外に', 'そとに']
  ]) assert.ok(annotated.includes(`[${word}](${reading})`), `reading: ${word}`);
  assert.ok(!annotated.includes('[一度外](いちどがい)'));
});

test('each reading has its own valid, distinct 16:9 cover', () => {
  const images = new Map(covers.map(c => [c.id, c]));
  const hashes = new Set<string>();
  for (const reading of [...readings, ...existing]) {
    const cover = images.get(reading.id);
    assert.ok(cover, `missing cover: ${reading.id}`);
    assert.match(cover.src, new RegExp(`/reading/covers/${reading.id}-gpt-v\\d+\\.webp$`));
    assert.ok(cover.alt.trim());
    const bytes = fs.readFileSync(path.join(process.cwd(), 'public', cover.src));
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
    const digest = crypto.createHash('sha256').update(bytes).digest('hex');
    assert.ok(!hashes.has(digest), `cover reused: ${reading.id}`); hashes.add(digest);
  }
});

test('four written N4 mocks contain distinct questions and preserve their intended time limit', () => {
  assert.equal(N4_PRACTICE_MOCKS.length, 4);
  const ids = new Set<string>();
  const texts = new Set<string>();
  for (const exam of N4_PRACTICE_MOCKS) {
    assert.equal(exam.category, 'mock_daily');
    assert.match(exam.title, /Rút gọn/);
    assert.equal(exam.questions.length, 30);
    assert.deepEqual(['moji-goi', 'bunpou', 'dokkai'].map(s => exam.questions.filter(q => q.section === s).length), [10, 10, 10]);
    assert.equal(ensureFullExamQuestions(exam).durationMinutes, 50);
    assert.equal(fixedExamSeconds(exam, 'ALL'), 3000);
    assert.equal(fixedExamSeconds(exam, 'dokkai'), 1000);
    assert.equal(fixedExamSeconds(exam, 'choukai'), 0);
    for (const q of exam.questions) {
      assert.ok(!ids.has(q.id), q.id); ids.add(q.id);
      const key = `${q.readingPassage || ''}:${q.question}`;
      assert.ok(!texts.has(key), `duplicate mock question: ${q.id}`); texts.add(key);
      assert.ok(q.options[q.correctIndex] && q.explanation?.trim());
      if (q.section === 'dokkai') {
        const source = readings.flatMap(e => e.parts.flatMap(p => p.items)).find(item => item.lines.map(l => l.jp).join('\n') === q.readingPassage);
        assert.ok(source, `reading source missing: ${q.id}`);
        const original = source.questions.find(candidate => candidate.q === q.question);
        assert.equal(q.options[q.correctIndex], original?.options[original.answer]);
      }
    }
  }
  assert.equal(JLPT_LEVEL_TARGETS.N4.duration, 25 + 55 + 35);
});
