import catalog from './n4PaperExams.json';
import type { DailyExam, ExamHistoryRecord, ExamQuestion } from '../types';

export type PaperSectionId = ExamQuestion['section'];
export type PaperMode = PaperSectionId | 'ALL';
export interface PaperQuestion {
  id: string;
  mondai: number;
  number: number;
  correctOption: number;
  optionCount: number;
}
export interface PaperSection {
  id: PaperSectionId;
  title: string;
  firstPage: number;
  questions: PaperQuestion[];
}
export interface N4PaperExam {
  id: string;
  title: string;
  level: 'N4';
  year: string;
  kind: 'past' | 'practice';
  durationMinutes: number;
  pdfUrl: string;
  pageCount: number;
  answerKeyUrl: string;
  answerKeyPage: number;
  scriptUrl: string;
  audioUrl: string | null;
  extraAudioUrl: string | null;
  sourceUrl: string;
  revision: string;
  linkedInteractiveId?: string;
  sections: PaperSection[];
}
export const N4_PAPER_EXAMS: N4PaperExam[] = (catalog as N4PaperExam[]).map(exam => exam.id === 'n4-paper-2018' ? { ...exam, linkedInteractiveId: 'jlpt_n4_official_sample_2018' } : exam);

export const PAPER_MODE_LABELS: Record<PaperMode, string> = {
  ALL: 'Toàn bộ đề', 'moji-goi': 'Từ vựng', bunpou: 'Ngữ pháp', dokkai: 'Đọc hiểu', choukai: 'Nghe hiểu',
};
export function paperSections(exam: N4PaperExam, mode: PaperMode = 'ALL') {
  return exam.sections.filter(s => (mode === 'ALL' || s.id === mode) && (s.id !== 'choukai' || Boolean(exam.audioUrl)));
}
export function paperQuestions(exam: N4PaperExam, mode: PaperMode = 'ALL') {
  return paperSections(exam, mode).flatMap(s => s.questions.map(q => ({ ...q, section: s.id })));
}
export function paperPracticeMinutes(exam: N4PaperExam, mode: PaperMode = 'ALL') {
  if (mode === 'ALL') return exam.durationMinutes - (exam.audioUrl ? 0 : 35);
  if (mode === 'choukai') return 35;
  if (mode === 'moji-goi') return exam.durationMinutes >= 125 ? 30 : 25;
  return mode === 'bunpou' ? 30 : (exam.durationMinutes >= 125 ? 30 : 25);
}
const normalized = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd');
export function filterPaperExams(level: string, category: string, query: string) {
  if (level !== 'ALL' && level !== 'N4') return [];
  const words = normalized(query.trim()).split(/\s+/).filter(Boolean);
  return N4_PAPER_EXAMS.filter(exam => {
    if (category === 'ai_generated') return false;
    if (category === 'mock_daily' && exam.kind !== 'practice') return false;
    if (category === 'official_past' && exam.kind === 'practice') return false;
    const haystack = normalized(`${exam.title} ${exam.year} ${exam.id} de goc N4`);
    return words.every(word => haystack.includes(word));
  }).sort((a, b) => Number(a.kind === 'practice') - Number(b.kind === 'practice') || b.id.localeCompare(a.id));
}

export function gradePaper(exam: N4PaperExam, answers: Record<string, number>, mode: PaperMode = 'ALL') {
  const questions = paperQuestions(exam, mode);
  const correct = questions.filter(q => answers[q.id] === q.correctOption).length;
  const answered = questions.filter(q => Number.isInteger(answers[q.id]) && answers[q.id] >= 1 && answers[q.id] <= q.optionCount).length;
  return { correct, answered, total: questions.length, wrong: answered - correct, unanswered: questions.length - answered, percentage: questions.length ? Math.round(correct / questions.length * 100) : 0 };
}

export interface PaperAttempt {
  version: 1;
  id: string;
  examId: string;
  revision: string;
  mode: PaperMode;
  answers: Record<string, number>;
  remainingSeconds: number;
  selectedSection: PaperSectionId;
  page: number;
  questionId?: string;
  submitted: boolean;
  historySaved: boolean;
  /** Đáp án đã bị nút Gợi ý loại, theo câu (chỉ số từ 0). */
  hinted?: Record<string, number[]>;
}
export function newPaperAttempt(exam: N4PaperExam, mode: PaperMode = 'ALL'): PaperAttempt {
  const section = paperSections(exam, mode)[0] || exam.sections[0];
  return { version: 1, id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, examId: exam.id, revision: exam.revision, mode, answers: {}, remainingSeconds: paperPracticeMinutes(exam, mode) * 60, selectedSection: section.id, page: section.firstPage, questionId: section.questions[0]?.id, submitted: false, historySaved: false };
}
export const paperProgressKey = (id: string, mode: PaperMode) => `nihongo_n4_paper_v1:${id}:${mode}`;
type PaperStorage = Pick<Storage, 'getItem' | 'setItem'>;
function browserStorage(): PaperStorage | undefined {
  try { return typeof localStorage === 'undefined' ? undefined : localStorage; } catch { return undefined; }
}
export function readPaperAttempt(exam: N4PaperExam, mode: PaperMode = 'ALL', storage = browserStorage()): PaperAttempt | null {
  try {
    const value = JSON.parse(storage?.getItem(paperProgressKey(exam.id, mode)) || 'null');
    if (!value || value.version !== 1 || value.examId !== exam.id || value.mode !== mode || value.revision !== exam.revision || typeof value.id !== 'string') return null;
    const base = newPaperAttempt(exam, mode);
    const questions = paperQuestions(exam, mode);
    const answers: Record<string, number> = {};
    for (const q of questions) {
      const n = value.answers?.[q.id];
      if (Number.isInteger(n) && n >= 1 && n <= q.optionCount) answers[q.id] = n;
    }
    const hinted: Record<string, number[]> = {};
    for (const q of questions) {
      const gone = value.hinted?.[q.id];
      if (Array.isArray(gone)) { const ok = gone.filter((i: unknown) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < q.optionCount && i !== q.correctOption - 1); if (ok.length) hinted[q.id] = ok; }
    }
    const selectedSection = paperSections(exam, mode).some(s => s.id === value.selectedSection) ? value.selectedSection : base.selectedSection;
    const questionId = questions.some(q => q.id === value.questionId) ? value.questionId : questions.find(q => q.section === selectedSection)?.id;
    return { ...base, id: value.id, answers, remainingSeconds: Number.isFinite(value.remainingSeconds) ? Math.max(0, Math.min(base.remainingSeconds, Math.floor(value.remainingSeconds))) : base.remainingSeconds, page: Number.isInteger(value.page) ? Math.max(1, Math.min(exam.pageCount, value.page)) : base.page, selectedSection, questionId, submitted: value.submitted === true, historySaved: value.historySaved === true, hinted };
  } catch { return null; }
}
export function writePaperAttempt(attempt: PaperAttempt, storage = browserStorage()) {
  try { if (!storage) return false; storage.setItem(paperProgressKey(attempt.examId, attempt.mode), JSON.stringify(attempt)); return true; } catch { return false; }
}
export function paperHistorySnapshot(exam: N4PaperExam, attempt: PaperAttempt): DailyExam {
  return { id: exam.id, title: exam.title, level: 'N4', year: exam.year, category: exam.kind === 'practice' ? 'mock_daily' : 'official_past', durationMinutes: paperPracticeMinutes(exam, attempt.mode), sourcePaper: { id: exam.id, attemptId: attempt.id, mode: attempt.mode }, questions: paperQuestions(exam, attempt.mode).map(q => ({ id: q.id, section: q.section, paperNo: q.number, paperHeading: `問題 ${q.mondai}`, question: `${PAPER_MODE_LABELS[q.section]} · Mondai ${q.mondai} · Câu ${q.number} trong bản đề gốc`, hint: '', options: Array.from({ length: q.optionCount }, (_, i) => String(i+1)), correctIndex: q.correctOption - 1 })) };
}
export function paperAttemptFromHistory(exam: N4PaperExam, record: ExamHistoryRecord): PaperAttempt {
  const mode = record.examSnapshot.sourcePaper?.mode || 'ALL';
  return { ...newPaperAttempt(exam, mode), id: record.examSnapshot.sourcePaper?.attemptId || record.id, answers: Object.fromEntries(Object.entries(record.userAnswers).map(([id, option]) => [id, option + 1])), remainingSeconds: Math.max(0, paperPracticeMinutes(exam, mode) * 60 - record.timeSpentSeconds), submitted: true, historySaved: true };
}
