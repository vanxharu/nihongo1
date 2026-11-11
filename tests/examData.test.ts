import test from 'node:test';
import assert from 'node:assert/strict';
import type { DailyExam, ExamQuestion } from '../src/types';
import { REAL_EXAMS_N5 } from '../src/data/realExamsN5';
import { REAL_EXAMS_N4 } from '../src/data/realExamsN4';
import { REAL_EXAMS_N3 } from '../src/data/realExamsN3';
import { REAL_EXAMS_N2 } from '../src/data/realExamsN2';
import { REAL_EXAMS_N1 } from '../src/data/realExamsN1';
import { JLPTSUCCESS_N4_EXAMS } from '../src/data/jlptSuccessN4';

const exams: DailyExam[] = [...REAL_EXAMS_N5, ...REAL_EXAMS_N4, ...REAL_EXAMS_N3, ...REAL_EXAMS_N2, ...REAL_EXAMS_N1, ...JLPTSUCCESS_N4_EXAMS];
const all: [DailyExam, ExamQuestion][] = exams.flatMap(e => e.questions.map(q => [e, q] as [DailyExam, ExamQuestion]));
const norm = (s: string) => s.replace(/[\s　]/g, '').normalize('NFKC');

test('every question has a valid answer and distinct options', () => {
  for (const [, q] of all) {
    assert.ok(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < q.options.length, `${q.id}: answer index`);
    assert.equal(new Set(q.options.map(norm)).size, q.options.length, `${q.id}: duplicate options`);
    assert.ok(q.options.every(o => norm(o)), `${q.id}: empty option`);
  }
});

test('question ids are unique', () => {
  const seen = new Set<string>();
  for (const [e, q] of all) {
    const key = `${e.id}:${q.id}`;
    assert.ok(!seen.has(key), `duplicate ${key}`);
    seen.add(key);
  }
});

test('sentence-order (★) questions have one part per slot', () => {
  for (const [, q] of all) {
    if (!q.question.includes('★')) continue;
    const blanks = (q.question.match(/＿＿＿|____|（　）/g) || []).length;
    assert.equal(blanks + 1, q.options.length, `${q.id}: ${blanks + 1} slots for ${q.options.length} parts`);
  }
});

test('only the published JLPT sample papers are labelled as official', () => {
  for (const e of exams) {
    if (e.category !== 'official_past') continue;
    assert.match(e.title, /Đề mẫu chính thức/, `${e.id} is labelled official but is not a published sample`);
  }
});

test('practice sets do not put the right answer in the same place every time', () => {
  for (const e of exams) {
    if (e.category === 'official_past' || e.questions.length < 8) continue;
    const counts = [0, 0, 0, 0];
    e.questions.forEach(q => counts[q.correctIndex]++);
    assert.ok(Math.max(...counts) / e.questions.length <= 0.6, `${e.id}: answers ${counts.join('/')}`);
  }
});

test('いろどり sets credit the Japan Foundation and tag every question with its lesson', () => {
  const sets = REAL_EXAMS_N4.filter(e => e.id.startsWith('iro_e1_'));
  assert.equal(sets.length, 2);
  for (const e of sets) {
    assert.match(e.session || '', /いろどり.+© The Japan Foundation/, e.id);
    for (const q of e.questions) {
      assert.equal(q.options.length, 4, q.id);
      assert.match(q.hint, /いろどり 初級1 第\d+課/, q.id);
      assert.match(q.explanation || '', /第\d+課）$/, q.id);
    }
  }
});
