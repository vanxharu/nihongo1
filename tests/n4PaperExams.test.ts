import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { N4_PAPER_EXAMS, filterPaperExams, gradePaper, newPaperAttempt, paperHistorySnapshot, paperAttemptFromHistory, paperProgressKey, paperQuestions, paperSections, readPaperAttempt, writePaperAttempt } from '../src/data/n4PaperExams';
import type { ExamHistoryRecord } from '../src/types';
import { REAL_EXAMS_N4_OFFICIAL_2018 } from '../src/data/realExamsN4_Official2018';

test('13 source papers: complete answer keys, valid section numbers, and hosted source files', () => {
  assert.equal(N4_PAPER_EXAMS.length, 13);
  assert.equal(N4_PAPER_EXAMS.flatMap(e => e.sections.flatMap(s => s.questions)).length, 1194);
  const ids = new Set<string>();
  for (const exam of N4_PAPER_EXAMS) {
    assert.equal(exam.sections.length, 4);
    for (const section of exam.sections) {
      assert.ok(section.firstPage >= 1 && section.firstPage <= exam.pageCount);
      for (const question of section.questions) {
        assert.ok(!ids.has(question.id)); ids.add(question.id);
        assert.ok(question.correctOption >= 1 && question.correctOption <= question.optionCount, question.id);
        assert.equal(question.optionCount, section.id === 'choukai' && question.mondai >= 3 ? 3 : 4);
      }
    }
    for (const url of [exam.pdfUrl, exam.answerKeyUrl, exam.scriptUrl, exam.audioUrl, exam.extraAudioUrl].filter(Boolean)) {
      const file = path.join(process.cwd(), 'public', url!);
      assert.ok(fs.existsSync(file), file);
      const head = fs.readFileSync(file).subarray(0, 16);
      assert.ok(url!.endsWith('.pdf') ? head.toString('ascii').startsWith('%PDF-') : head.toString('ascii').includes('ftyp'), url!);
    }
  }
});

test('grading follows the provided key; unanswered questions are not counted as correct', () => {
  const exam = N4_PAPER_EXAMS[0];
  const [a, b, c] = paperQuestions(exam);
  // First row of the original 2010–2011 answer sheet: 2, 3, 4.
  assert.deepEqual([a.correctOption, b.correctOption, c.correctOption], [2, 3, 4]);
  const score = gradePaper(exam, { [a.id]: 2, [b.id]: 1, unrelated: 4 });
  assert.deepEqual(score, { correct: 1, answered: 2, total: 97, wrong: 1, unanswered: 95, percentage: 1 });
  const complete = Object.fromEntries(paperQuestions(exam).map(q => [q.id, q.correctOption]));
  assert.equal(gradePaper(exam, complete).percentage, 100);
});

test('N4-01 listening key preserves the split Mondai-3 caption in the original table', () => {
  const exam = N4_PAPER_EXAMS.find(e => e.id === 'n4-paper-ld-01')!;
  const listening = exam.sections.find(s => s.id === 'choukai')!.questions;
  assert.deepEqual(listening.filter(q => q.mondai === 3).map(q => q.correctOption), [3, 2, 2, 3, 1]);
  assert.deepEqual(listening.filter(q => q.mondai === 4).map(q => q.correctOption), [1, 3, 1, 3, 2, 1, 1, 2]);
});

test('missing 2026 audio excludes listening from grading and practice time', () => {
  const exam = N4_PAPER_EXAMS.find(e => e.id === 'n4-paper-2026-07')!;
  assert.equal(exam.audioUrl, null);
  assert.equal(paperQuestions(exam).length, 57);
  assert.equal(paperQuestions(exam, 'choukai').length, 0);
  assert.equal(paperSections(exam).length, 3);
  assert.equal(newPaperAttempt(exam).remainingSeconds, 80 * 60);
});

test('section-only practice grades just that section, keeping printed question numbers', () => {
  const exam = N4_PAPER_EXAMS[0];
  const reading = paperQuestions(exam, 'dokkai');
  assert.equal(reading.length, 10);
  assert.equal(reading[0].number, 26);
  assert.equal(gradePaper(exam, { [reading[0].id]: reading[0].correctOption }, 'dokkai').correct, 1);
  assert.equal(gradePaper(exam, {}, 'choukai').total, 27);
  assert.notEqual(paperQuestions(exam, 'moji-goi')[0].id, paperQuestions(exam, 'bunpou')[0].id);
});

test('progress survives refresh and rejects malformed answers or stale source revisions', () => {
  const exam = N4_PAPER_EXAMS[0];
  const data = new Map<string, string>();
  const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
  const attempt = newPaperAttempt(exam);
  const q = paperQuestions(exam)[0];
  attempt.answers = { [q.id]: 2, unknown: 1 };
  attempt.page = 999;
  assert.ok(writePaperAttempt(attempt, storage));
  const restored = readPaperAttempt(exam, 'ALL', storage)!;
  assert.equal(restored.id, attempt.id);
  assert.deepEqual(restored.answers, { [q.id]: 2 });
  assert.equal(restored.page, exam.pageCount);
  assert.equal(readPaperAttempt(exam, 'dokkai', storage), null);
  storage.setItem(paperProgressKey(exam.id, 'ALL'), '{broken');
  assert.equal(readPaperAttempt(exam, 'ALL', storage), null);
  storage.setItem(paperProgressKey(exam.id, 'ALL'), JSON.stringify({ ...attempt, revision: 'stale' }));
  assert.equal(readPaperAttempt(exam, 'ALL', storage), null);
  assert.equal(writePaperAttempt(attempt, { getItem: () => null, setItem: () => { throw Error('quota'); } }), false);
});

test('history preserves source identity and correctly converts zero-based stored answers', () => {
  const exam = N4_PAPER_EXAMS[0];
  const attempt = newPaperAttempt(exam, 'dokkai');
  const q = paperQuestions(exam, 'dokkai')[0];
  attempt.answers[q.id] = 3;
  const snapshot = paperHistorySnapshot(exam, attempt);
  const record = { id: 'history', examSnapshot: snapshot, userAnswers: { [q.id]: 2 }, timeSpentSeconds: 12 } as ExamHistoryRecord;
  const restored = paperAttemptFromHistory(exam, record);
  assert.equal(restored.answers[q.id], 3);
  assert.equal(restored.mode, 'dokkai');
  assert.equal(restored.submitted, true);
  assert.equal(snapshot.sourcePaper?.attemptId, attempt.id);
});

test('catalog search honors level, category, year and Vietnamese accents', () => {
  assert.equal(filterPaperExams('N5', 'ALL', '').length, 0);
  assert.equal(filterPaperExams('N4', 'ALL', 'ĐỀ GỐC 2025').length, 2);
  assert.equal(filterPaperExams('N4', 'mock_daily', '').length, 1);
  assert.equal(filterPaperExams('N4', 'ALL', '07/2026')[0].id, 'n4-paper-2026-07');
  assert.equal(N4_PAPER_EXAMS.filter(e => e.linkedInteractiveId).length, 1);
});

test('2018 keeps source-specific answer order separate from the interactive version', () => {
  const exam = N4_PAPER_EXAMS.find(e => e.id === 'n4-paper-2018')!;
  assert.equal(exam.sections.flatMap(s => s.questions).length, REAL_EXAMS_N4_OFFICIAL_2018.questions.length);
  assert.deepEqual(exam.sections[0].questions.map(q => q.correctOption - 1), REAL_EXAMS_N4_OFFICIAL_2018.questions.filter(q => q.section === 'moji-goi').map(q => q.correctIndex));
  assert.equal(exam.sections.find(s => s.id === 'bunpou')!.questions.find(q => q.number === 21)!.correctOption, 1);
  const interactive = REAL_EXAMS_N4_OFFICIAL_2018.questions.filter(q => q.section === 'bunpou')[20];
  assert.equal(interactive.correctIndex, 2);
  assert.equal(interactive.options[interactive.correctIndex], 'しかし');
  assert.equal(exam.sections.find(s => s.id === 'dokkai')!.questions.find(q => q.number === 26)!.correctOption, 2);
});
