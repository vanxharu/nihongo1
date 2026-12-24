import { DailyExam, ExamHistoryRecord, JLPTLevel } from '../types';

const STORAGE_KEY = 'nihongo_jlpt_exam_history_v1';
const MAX_CHARS = 1_500_000; // localStorage thường chỉ có khoảng 5 triệu ký tự cho cả trang

export function getExamHistory(): ExamHistoryRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.error('Failed to load exam history from localStorage:', err);
    return [];
  }
}

export function saveExamAttempt(params: {
  examId: string;
  examTitle: string;
  level: JLPTLevel;
  score: number;
  totalQuestions: number;
  percentage: number;
  passed: boolean;
  sectionMode: string;
  timeSpentSeconds: number;
  userAnswers: Record<string, number>;
  questionNotes?: Record<string, string>;
  examSnapshot: DailyExam;
}): ExamHistoryRecord {
  const now = new Date();
  const dateISO = now.toISOString();

  // Format date e.g. "07/09/2026, 11:45"
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const formattedDate = `${day}/${month}/${year}, ${hours}:${minutes}`;

  const dateGroup = dateGroupLabel(dateISO, now);

  const record: ExamHistoryRecord = {
    id: `exam_hist_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    examId: params.examId,
    examTitle: params.examTitle,
    level: params.level,
    date: dateISO,
    formattedDate,
    dateGroup,
    score: params.score,
    totalQuestions: params.totalQuestions,
    percentage: params.percentage,
    passed: params.passed,
    sectionMode: params.sectionMode,
    timeSpentSeconds: params.timeSpentSeconds,
    userAnswers: params.userAnswers,
    questionNotes: params.questionNotes,
    examSnapshot: params.examSnapshot
  };

  try {
    const history = getExamHistory();
    // Add to top of list
    const updated = [record, ...history];
    // Tối đa 50 lần và MAX_CHARS ký tự (mỗi lần kèm cả đề, tới ~70KB): bỏ dần lần cũ nhất, chừa chỗ cho bài làm dở, SRS và tiến độ của khách.
    for (let n = Math.min(50, updated.length); n > 0; n--) {
      const text = JSON.stringify(updated.slice(0, n));
      if (n > 1 && text.length > MAX_CHARS) continue;
      try { localStorage.setItem(STORAGE_KEY, text); break; }
      catch (err) { if (n === 1) throw err; }
    }
  } catch (err) {
    console.error('Failed to save exam history record:', err);
  }

  return record;
}

export function deleteExamAttempt(id: string): void {
  try {
    const history = getExamHistory();
    const updated = history.filter(h => h.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch (err) {
    console.error('Failed to delete exam history record:', err);
  }
}

export function restoreExamAttempt(rec: ExamHistoryRecord): void {
  try {
    const history = getExamHistory();
    if (!history.some(h => h.id === rec.id)) localStorage.setItem(STORAGE_KEY, JSON.stringify([rec, ...history].sort((a, b) => (b.date ?? 0) > (a.date ?? 0) ? 1 : -1)));
  } catch (err) {
    console.error('Failed to restore exam history record:', err);
  }
}

export function clearAllExamHistory(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (err) {
    console.error('Failed to clear exam history:', err);
  }
}

const dmy = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

/** Group label from the attempt date, relative to now ("Hôm nay" must not stick to an old attempt). */
export function dateGroupLabel(dateISO: string | undefined, now = new Date()): string {
  const d = dateISO ? new Date(dateISO) : null;
  if (!d || Number.isNaN(d.getTime())) return 'Khác';
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  if (dmy(d) === dmy(now)) return `Hôm nay (${dmy(d)})`;
  if (dmy(d) === dmy(yesterday)) return `Hôm qua (${dmy(d)})`;
  return `Ngày ${dmy(d)}`;
}

export function groupHistoryByDate(records: ExamHistoryRecord[], now = new Date()): Record<string, ExamHistoryRecord[]> {
  const grouped: Record<string, ExamHistoryRecord[]> = {};
  for (const record of records) {
    const groupKey = record.date ? dateGroupLabel(record.date, now) : record.dateGroup || 'Khác';
    (grouped[groupKey] ||= []).push(record);
  }
  return grouped;
}
