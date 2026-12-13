import type { ExamHistoryRecord, UserProfile } from '../types';

// Nhật ký học của học viên ở trang chủ: gom từ dữ liệu đã có (đề thi, bài kiểm tra mỗi ngày, shadowing, từ đã lưu).
export type LogItem = { at: string; icon: string; text: string; path?: string };

const dayOnly = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T12:00:00+07:00` : s;

export function buildStudyLog(p: Partial<UserProfile>, exams: Pick<ExamHistoryRecord, 'date' | 'examTitle' | 'score' | 'totalQuestions'>[] = [], limit = 15): LogItem[] {
  const out: LogItem[] = [];
  for (const e of exams) if (e.date) out.push({ at: e.date, icon: '📝', text: `Làm đề ${e.examTitle || 'JLPT'}: ${e.score}/${e.totalQuestions} câu đúng`, path: '/jlpt' });
  for (const t of p.dailyTestResults || []) if (t.date) out.push({ at: dayOnly(t.date), icon: t.fullExam ? '📝' : '✅', text: `${t.fullExam ? 'Thi thử' : 'Bài kiểm tra'}${t.level ? ` ${t.level}` : ''}: ${t.score}/${t.total} câu đúng` });
  for (const h of p.shadowingStats?.history || []) if (h.timestamp) out.push({ at: h.timestamp, icon: '🎧', text: `Shadowing "${h.trackTitle}": ${Math.round(h.score)} điểm`, path: '/shadowing' });
  // Từ đã lưu: gộp theo ngày cho gọn.
  const words = new Map<string, string[]>();
  for (const w of [...(p.myWords || []), ...(p.savedWords || [])]) {
    const d = String(w.dateAdded || '').slice(0, 10);
    if (!d) continue;
    const list = words.get(d) || [];
    if (!list.includes(w.kanji)) list.push(w.kanji);
    words.set(d, list);
  }
  for (const [d, list] of words) out.push({ at: dayOnly(d), icon: '💾', text: `Lưu ${list.length} từ vào sổ tay: ${list.slice(0, 3).join(', ')}${list.length > 3 ? '…' : ''}`, path: '/so-tay' });
  const time = (s: string) => new Date(s).getTime() || 0;
  return out.filter(i => time(i.at) > 0).sort((a, b) => time(b.at) - time(a.at)).slice(0, limit);
}
