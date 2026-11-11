import { test } from 'node:test'; import assert from 'node:assert/strict';
import { cleanExam, mediaRange, validMediaName, EXAM_MEDIA_CHUNK as C } from '../src/server/customExams';
import { rowsToQuestions } from '../src/utils/examImport';

const q = { section: 'moji-goi', question: '【山】', options: ['やま', 'かわ', '', ' '], correctIndex: 0, evil: 'x', imageUrl: '/api/exam-media/custom_a/p 1.png' };
test('cleanExam keeps known fields, numbers questions, rejects bad input', () => {
  const e = cleanExam({ id: 'custom_a', title: ' T ', level: 'n4', durationMinutes: 9999, questions: [q] });
  assert.equal(e.title, 'T'); assert.equal(e.level, 'N4'); assert.equal(e.durationMinutes, 300); assert.equal(e.category, 'mock_daily');
  assert.deepEqual(e.questions[0].options, ['やま', 'かわ']); assert.equal(e.questions[0].paperNo, 1); assert.equal(e.questions[0].id, 'custom_a_q1'); assert(!('evil' in e.questions[0]));
  const bad = (patch: any, top: any = {}) => assert.throws(() => cleanExam({ id: 'custom_a', title: 'T', level: 'N4', questions: [{ ...q, ...patch }], ...top }), /INVALID_EXAM/);
  bad({ correctIndex: 2 }); bad({ section: 'x' }); bad({ options: ['a'] }); bad({ imageUrl: 'https://evil.example/x.png' }); bad({ audioUrl: '/api/exam-media/custom_a/../x' });
  bad({}, { id: 'jlpt_n4_official_sample_2012' }); bad({}, { level: 'N9' }); bad({}, { questions: [] });
});
test('mediaRange never crosses a stored part', () => {
  const size = C * 2 + 10;
  assert.deepEqual(mediaRange(size), { start: 0, end: C - 1, index: 0 });
  assert.deepEqual(mediaRange(size, 'bytes=0-'), { start: 0, end: C - 1, index: 0 });
  assert.deepEqual(mediaRange(size, `bytes=${C + 5}-`), { start: C + 5, end: 2 * C - 1, index: 1 });
  assert.deepEqual(mediaRange(size, `bytes=${2 * C}-`), { start: 2 * C, end: size - 1, index: 2 });
  assert.deepEqual(mediaRange(size, 'bytes=3-7'), { start: 3, end: 7, index: 0 });
  assert.equal(mediaRange(size, `bytes=${size}-`), null);
  assert(validMediaName('nghe 1.mp3')); assert(!validMediaName('a/b.mp3')); assert(!validMediaName(''));
});
test('rowsToQuestions inherits section and passage, reports row errors', () => {
  const r = rowsToQuestions([
    { 'Phần': 'Đọc hiểu', 'Bài đọc': 'P', 'Câu hỏi': 'Q1', 'Đáp án 1': 'a', 'Đáp án 2': 'b', 'Đáp án đúng': 2, 'Ảnh': 'x.png' },
    { 'Phần': '', 'Bài đọc': '^', 'Câu hỏi': 'Q2', 'Đáp án 1': 'a', 'Đáp án 2': 'b', 'Đáp án 3': 'c', 'Đáp án đúng': 3, Audio: 'm.mp3', 'Bắt đầu (giây)': 5 },
    { 'Phần': '', 'Câu hỏi': '', 'Đáp án 1': '' },
    { 'Phần': 'Nghe', 'Câu hỏi': 'Q3', 'Đáp án 1': 'a', 'Đáp án 2': 'b', 'Đáp án đúng': 4 },
  ], 'custom_a');
  assert.equal(r.questions.length, 3); assert.equal(r.questions[1].section, 'dokkai'); assert.equal(r.questions[1].readingPassage, 'P'); assert.equal(r.questions[1].correctIndex, 2);
  assert.equal(r.questions[0].imageUrl, '/api/exam-media/custom_a/x.png'); assert.equal(r.questions[1].audioStart, 5); assert.equal(r.questions[2].readingPassage, '');
  assert.deepEqual(r.files, ['x.png', 'm.mp3']); assert.equal(r.errors.length, 1); assert.match(r.errors[0], /Dòng 5/);
  assert.doesNotThrow(() => cleanExam({ id: 'custom_a', title: 'T', level: 'N4', questions: r.questions.slice(0, 2) }));
});
