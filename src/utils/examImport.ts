import type { ExamQuestion } from '../types';

// Tên cột trong Excel → trường dữ liệu (so khớp sau khi bỏ dấu, khoảng trắng, chữ hoa).
export const COLS: [string, string, string[]][] = [
  ['section', 'Phần', ['phan', 'section']],
  ['paperHeading', 'Mondai', ['mondai', 'huongdan']],
  ['paperNo', 'Số câu', ['socau', 'so', 'stt']],
  ['readingPassage', 'Bài đọc', ['baidoc', 'doanvan', 'passage']],
  ['question', 'Câu hỏi', ['cauhoi', 'question']],
  ['o1', 'Đáp án 1', ['dapan1', '1']],
  ['o2', 'Đáp án 2', ['dapan2', '2']],
  ['o3', 'Đáp án 3', ['dapan3', '3']],
  ['o4', 'Đáp án 4', ['dapan4', '4']],
  ['correct', 'Đáp án đúng', ['dapandung', 'dung', 'answer']],
  ['explanation', 'Giải thích', ['giaithich', 'explanation']],
  ['image', 'Ảnh', ['anh', 'image', 'hinh']],
  ['audio', 'Audio', ['audio', 'amthanh', 'filenghe']],
  ['audioStart', 'Bắt đầu (giây)', ['batdaugiay', 'batdau', 'start']],
  ['audioEnd', 'Kết thúc (giây)', ['ketthucgiay', 'ketthuc', 'end']],
  ['audioScript', 'Lời thoại', ['loithoai', 'script']],
];
const SECTIONS: Record<string, ExamQuestion['section']> = {
  tuvung: 'moji-goi', chuhan: 'moji-goi', mojigoi: 'moji-goi', nguphap: 'bunpou', bunpou: 'bunpou',
  dochieu: 'dokkai', dokkai: 'dokkai', nghe: 'choukai', nghehieu: 'choukai', choukai: 'choukai',
};
export const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]/g, '');
const cell = (v: unknown) => String(v ?? '').trim();

/** Đổi các dòng Excel thành câu hỏi. Ô "Phần" trống thì lấy của dòng trên; "Bài đọc" ghi ^ thì dùng lại bài đọc của dòng trên. */
export function rowsToQuestions(raw: Record<string, unknown>[], examId: string) {
  const questions: Partial<ExamQuestion>[] = []; const errors: string[] = []; const files = new Set<string>();
  let section: ExamQuestion['section'] | undefined; let passage = '';
  const url = (name: string) => { files.add(name); return `/api/exam-media/${examId}/${encodeURIComponent(name)}`; };
  raw.forEach((r, i) => {
    const line = i + 2;
    const byKey = new Map(Object.entries(r).map(([k, v]) => [norm(k), v]));
    const o: Record<string, string> = {};
    for (const [field, , aliases] of COLS) { const hit = aliases.find(a => byKey.has(a)); o[field] = hit ? cell(byKey.get(hit)) : ''; }
    if (!Object.values(o).some(Boolean)) return;
    if (o.section) { section = SECTIONS[norm(o.section)]; if (!section) errors.push(`Dòng ${line}: cột Phần phải là Từ vựng, Ngữ pháp, Đọc hiểu hoặc Nghe.`); }
    if (!section) { errors.push(`Dòng ${line}: chưa có cột Phần.`); return; }
    passage = o.readingPassage === '^' ? passage : o.readingPassage;
    const options = [o.o1, o.o2, o.o3, o.o4].filter(Boolean);
    const correct = Number(o.correct);
    if (options.length < 2) errors.push(`Dòng ${line}: cần ít nhất 2 đáp án.`);
    if (!Number.isInteger(correct) || correct < 1 || correct > options.length) errors.push(`Dòng ${line}: Đáp án đúng phải là số từ 1 đến ${Math.max(options.length, 2)}.`);
    if (!o.question && !o.image && !o.audio) errors.push(`Dòng ${line}: thiếu Câu hỏi.`);
    questions.push({
      section, question: o.question, options, correctIndex: correct - 1, hint: '', explanation: o.explanation, readingPassage: passage, paperHeading: o.paperHeading,
      paperNo: Number(o.paperNo) || undefined, audioScript: o.audioScript, imageUrl: o.image ? url(o.image) : undefined, audioUrl: o.audio ? url(o.audio) : undefined,
      audioStart: o.audioStart ? Number(o.audioStart) : undefined, audioEnd: o.audioEnd ? Number(o.audioEnd) : undefined,
    });
  });
  return { questions, errors, files: [...files] };
}
