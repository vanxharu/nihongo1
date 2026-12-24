import test from 'node:test';
import assert from 'node:assert/strict';
import { isRetryExam, wrongQuestionsExam } from '../src/utils/examRetry';
import { nextExamPart } from '../src/utils/examParts';
import { getExamHistory, saveExamAttempt } from '../src/utils/examHistoryStorage';

const exam: any = { id: 'ai_exam_1', title: 'Đề', level: 'N4', durationMinutes: 115, questions: [
  { id: 'a', section: 'moji-goi', correctIndex: 0 }, { id: 'b', section: 'moji-goi', correctIndex: 1 }, { id: 'c', section: 'bunpou', correctIndex: 2 },
] };

test('luyện lại câu chưa đúng: gồm câu sai và bỏ trống của phần vừa làm, làm lại nhiều lần không đổi tên', () => {
  const again = wrongQuestionsExam(exam, 'ALL', { a: 0, b: 0 });
  assert.deepEqual(again.questions.map(q => q.id), ['b', 'c']);
  assert.deepEqual(wrongQuestionsExam(exam, 'moji-goi', { a: 0, b: 0 }).questions.map(q => q.id), ['b']);
  assert.ok(isRetryExam(again) && !isRetryExam(exam));
  const third = wrongQuestionsExam(again, 'ALL', { b: 1 });
  assert.deepEqual([third.id, third.title, third.questions.length], [again.id, again.title, 1]);
});

test('bộ nhớ trình duyệt đầy: bỏ lần cũ nhất, lần vừa làm vẫn được lưu', () => {
  const store = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { if (v.length > 3000) throw new Error('QuotaExceededError'); store.set(k, v); },
  };
  const save = (examId: string) => saveExamAttempt({ examId, examTitle: 'x'.repeat(500), level: 'N4', score: 1, totalQuestions: 3, percentage: 33, passed: false, sectionMode: 'ALL', timeSpentSeconds: 1, userAnswers: {}, examSnapshot: exam });
  for (let i = 0; i < 8; i++) save(`e${i}`);
  const kept = getExamHistory().map(r => r.examId);
  assert.equal(kept[0], 'e7'); assert.ok(kept.length >= 2 && kept.length < 8);
  (globalThis as any).localStorage.setItem = (k: string, v: string) => { store.set(k, v); };
  for (let i = 0; i < 4; i++) saveExamAttempt({ examId: `big${i}`, examTitle: 'x'.repeat(600_000), level: 'N4', score: 1, totalQuestions: 3, percentage: 33, passed: false, sectionMode: 'ALL', timeSpentSeconds: 1, userAnswers: {}, examSnapshot: exam });
  assert.deepEqual(getExamHistory().map(r => r.examId), ['big3', 'big2']); // chừa chỗ cho dữ liệu khác
  delete (globalThis as any).localStorage;
});

test('hết giờ một phần: sang phần kế tiếp; mở lại phần đã hết giờ thì về phần đang làm dở', () => {
  const parts = [{ id: 'part1', sections: ['moji-goi'] }, { id: 'part2', sections: ['bunpou'] }, { id: 'part3', sections: ['choukai'] }];
  const all = new Set(['moji-goi', 'bunpou', 'choukai']);
  const go = (times: any, active: string, working: string | null, has = all) => nextExamPart(parts, times, has, active, working)?.id;
  assert.equal(go({ part1: 9, part2: 0, part3: 9 }, 'part2', 'part2'), 'part3');
  assert.equal(go({ part1: 0, part2: 9, part3: 9 }, 'part1', 'part3'), 'part3');
  assert.equal(go({ part1: 9, part2: 9, part3: 0 }, 'part3', 'part3'), 'part1');
  assert.equal(go({ part1: 0, part2: 9, part3: 9 }, 'part1', null, new Set(['moji-goi', 'choukai'])), 'part3');
  assert.equal(go({ part1: 0, part2: 0, part3: 0 }, 'part1', 'part1'), undefined);
});
