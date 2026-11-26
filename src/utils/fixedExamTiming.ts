import type { DailyExam, ExamQuestion } from '../types';

/** A curated shortened test uses one countdown, including when a learner selects one section. */
export function fixedExamSeconds(exam: DailyExam, mode: 'ALL' | ExamQuestion['section']): number | undefined {
  if (exam.durationMode !== 'fixed' || !Number.isFinite(exam.durationMinutes) || exam.durationMinutes <= 0) return undefined;
  const total = Math.round(exam.durationMinutes * 60);
  if (mode === 'ALL') return total;
  const count = exam.questions.filter(q => q.section === mode).length;
  return exam.questions.length ? Math.ceil(total * count / exam.questions.length) : 0;
}
