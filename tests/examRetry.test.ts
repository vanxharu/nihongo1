import test from 'node:test';
import assert from 'node:assert/strict';
import { isRetryExam, wrongQuestionsExam } from '../src/utils/examRetry';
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
  delete (globalThis as any).localStorage;
});
