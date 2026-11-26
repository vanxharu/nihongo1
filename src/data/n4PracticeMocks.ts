import type { DailyExam, ExamQuestion } from '../types';
import bank from './n4PracticeQuestionBank.json';
import readings from './readingPracticeN4.json';

type Row = [string, string[], number, string];
const passageGroups = [[1, 2, 11, 21], [3, 4, 12, 22], [5, 6, 13, 23], [7, 8, 14, 24]];
const toQuestions = (rows: unknown, id: string, section: ExamQuestion['section']): ExamQuestion[] => (rows as Row[]).map(([question, options, correctIndex, explanation], i) => ({
  id: `${id}-${section}-${i + 1}`, question, options, correctIndex, explanation, section, hint: '',
}));

export const N4_PRACTICE_MOCKS: DailyExam[] = passageGroups.map((numbers, i) => {
  const id = `n4-nihon-written-${i + 1}`;
  const questions: ExamQuestion[] = [
    ...toQuestions(bank.vocabulary[i], id, 'moji-goi'),
    ...toQuestions(bank.grammar[i], id, 'bunpou'),
  ];
  for (const number of numbers) {
    const reading = readings.find(e => e.id === `n4-practice-${String(number).padStart(2, '0')}`);
    if (!reading) throw new Error(`Missing N4 reading ${number}`);
    for (const part of reading.parts) for (const item of part.items) for (const q of item.questions) {
      questions.push({ id: `${id}-${reading.id}-${q.n}`, question: q.q, options: q.options, correctIndex: q.answer,
        section: 'dokkai', readingPassage: item.lines.map(l => l.jp).join('\n'), explanation: q.exp, hint: '' });
    }
  }
  return { id, title: `Thi thử N4 · Rút gọn ${i + 1} · Từ vựng, ngữ pháp, đọc hiểu`, level: 'N4', category: 'mock_daily',
    year: '2026', session: 'NIHON biên soạn · Phần viết', durationMinutes: 50, durationMode: 'fixed', questions };
});
