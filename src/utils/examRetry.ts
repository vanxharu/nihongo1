import type { DailyExam, ExamQuestion } from '../types';

/** Bài chỉ gồm câu cần ôn lại: không lưu lịch sử, không lưu bài làm dở, không tính là một lần thi đủ đề. */
export const isRetryExam = (exam: DailyExam) => exam.id === 'srs-review' || exam.id.endsWith(':wrong');

/** Đề nhỏ gồm những câu chưa đúng (sai hoặc bỏ trống) của lần vừa làm, mỗi câu một phút. */
export function wrongQuestionsExam(exam: DailyExam, mode: 'ALL' | ExamQuestion['section'], answers: Record<string, number>): DailyExam {
  const questions = exam.questions.filter(q => (mode === 'ALL' || q.section === mode) && answers[q.id] !== q.correctIndex);
  const again = exam.id.endsWith(':wrong');
  return { ...exam, id: again ? exam.id : `${exam.id}:wrong`, title: again ? exam.title : `Câu chưa đúng · ${exam.title}`, durationMode: 'fixed', durationMinutes: Math.max(5, questions.length), questions };
}
