// Danh sách mọi câu đề N4 trong app, theo thứ tự soạn lời giải (vì sao đúng / vì sao từng phương án sai).
import fs from 'node:fs';
import path from 'node:path';
import { REAL_EXAMS_N4_OFFICIAL_2012 } from '../src/data/realExamsN4_Official2012';
import { REAL_EXAMS_N4_OFFICIAL } from '../src/data/realExamsN4_Official';
import { REAL_EXAMS_N4_OFFICIAL_2018 } from '../src/data/realExamsN4_Official2018';
import { JLPTSUCCESS_N4_EXAMS } from '../src/data/jlptSuccessN4';
import { N4_PAPER_EXAMS } from '../src/data/n4PaperExams';
import { N4_QUESTION_CONTENT } from '../src/data/n4QuestionContent';

export interface ExplItem {
  id: string; examId: string; examTitle: string; section: string; paper: boolean;
  question: string; context: string; options: string[]; correct: number; // correct: 1-based
  old: string;
}

export const INTERACTIVE_FILE = 'src/data/examExplanations.json';
export const paperFile = (examId: string) => `public/exam-explanations/${examId}.json`;

const runsText = (blocks: any[] = []) => blocks.map(b => b.kind === 'paragraph' ? (b.runs || []).map((r: any) => r.text).join('') : b.kind === 'image' ? '[hình]' : '').join('\n');

export function allItems(): ExplItem[] {
  const out: ExplItem[] = [];
  const order = [REAL_EXAMS_N4_OFFICIAL_2012, REAL_EXAMS_N4_OFFICIAL, REAL_EXAMS_N4_OFFICIAL_2018,
    ...JLPTSUCCESS_N4_EXAMS.filter((e: any) => e.level === 'N4' && e.id.startsWith('jlptdaily')),
    ...JLPTSUCCESS_N4_EXAMS.filter((e: any) => e.level === 'N4' && e.id.startsWith('ozaq')),
    ...JLPTSUCCESS_N4_EXAMS.filter((e: any) => e.level === 'N4' && e.id.startsWith('jlptsuccess'))];
  for (const exam of order as any[]) for (const q of exam.questions) out.push({
    id: q.id, examId: exam.id, examTitle: exam.title, section: q.section || '', paper: false,
    question: q.question || '', context: [q.readingPassage, q.audioScript].filter(Boolean).join('\n'),
    options: q.options, correct: q.correctIndex + 1, old: q.explanation || '',
  });
  for (const exam of N4_PAPER_EXAMS as any[]) for (const sec of exam.sections) for (const q of sec.questions) {
    const c: any = (N4_QUESTION_CONTENT as any)[q.id] || {};
    out.push({
      id: q.id, examId: exam.id, examTitle: exam.title, section: sec.id, paper: true,
      question: c.question || runsText(c.promptBlocks), context: runsText(c.contextBlocks),
      options: c.options || [], correct: q.correctOption, old: '',
    });
  }
  return out;
}

export function readExisting(): Record<string, { e: string; o: string[] }> {
  const all: Record<string, any> = JSON.parse(fs.readFileSync(INTERACTIVE_FILE, 'utf8'));
  const dir = 'public/exam-explanations';
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) Object.assign(all, JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  return all;
}
