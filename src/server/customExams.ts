// Đề do admin tự nhập từ Excel (kèm ảnh, audio). Phần kiểm tra dữ liệu tách riêng để test được.
// Firestore giới hạn 1MB mỗi bản ghi: media được cắt thành phần 512KB (base64 ≈ 683KB).
export const EXAM_MEDIA_CHUNK = 512 * 1024;
export const EXAM_MEDIA_MIME = /^(image\/(png|jpeg|webp|gif)|audio\/(mpeg|mp4|wav|ogg|x-m4a|aac))$/;
const SECTIONS = ['moji-goi', 'bunpou', 'dokkai', 'choukai'];
const EXAM_ID = /^custom_[a-z0-9_-]{1,50}$/;
const MEDIA_URL = /^\/api\/exam-media\/custom_[a-z0-9_-]{1,50}\/[^/?#]{1,300}$/;

export const validExamId = (id: unknown) => EXAM_ID.test(String(id));
export const validMediaName = (name: unknown) => typeof name === 'string' && name.length > 0 && name.length <= 120 && !/[/\\?#\u0000-\u001f]/.test(name);

/** Chỉ giữ các trường đã biết, cắt độ dài, kiểm tra đáp án. Ném 'INVALID_EXAM: lý do' nếu sai. */
export function cleanExam(input: any) {
  const bad = (why: string): never => { throw new Error(`INVALID_EXAM: ${why}`); };
  const t = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
  const id = t(input?.id, 60);
  if (!validExamId(id)) bad('mã đề không hợp lệ');
  const title = t(input.title, 150);
  if (!title) bad('thiếu tên đề');
  const level = t(input.level, 2).toUpperCase();
  if (!/^N[1-5]$/.test(level)) bad('cấp độ phải là N1 đến N5');
  if (!Array.isArray(input.questions) || !input.questions.length || input.questions.length > 300) bad('đề cần 1 đến 300 câu');
  const media = (v: unknown, n: number) => { const u = t(v, 400); if (u && !MEDIA_URL.test(u)) bad(`câu ${n}: đường dẫn ảnh/audio không hợp lệ`); return u || undefined; };
  const sec = (v: unknown) => { const n = Number(v); return v !== '' && v != null && Number.isFinite(n) && n >= 0 ? n : undefined; };
  const questions = input.questions.map((q: any, i: number) => {
    const n = i + 1;
    const options = (Array.isArray(q?.options) ? q.options : []).map((o: unknown) => t(o, 500)).filter(Boolean);
    if (options.length < 2 || options.length > 4) bad(`câu ${n}: cần 2 đến 4 đáp án`);
    const correctIndex = Number(q.correctIndex);
    if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex >= options.length) bad(`câu ${n}: đáp án đúng nằm ngoài số đáp án`);
    if (!SECTIONS.includes(q.section)) bad(`câu ${n}: phần thi không hợp lệ`);
    const out: Record<string, unknown> = {
      id: `${id}_q${n}`, question: t(q.question, 2000), hint: t(q.hint, 300), options, correctIndex, section: q.section,
      explanation: t(q.explanation, 3000) || undefined, audioScript: t(q.audioScript, 6000) || undefined, readingPassage: t(q.readingPassage, 8000) || undefined,
      paperHeading: t(q.paperHeading, 400) || undefined, paperNo: Number.isInteger(Number(q.paperNo)) && Number(q.paperNo) > 0 ? Number(q.paperNo) : n,
      imageUrl: media(q.imageUrl, n), audioUrl: media(q.audioUrl, n), audioStart: sec(q.audioStart), audioEnd: sec(q.audioEnd),
    };
    if (!out.question && !out.imageUrl && !out.audioUrl) bad(`câu ${n}: thiếu câu hỏi`);
    for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
    return out;
  });
  const exam = { id, title, level, year: t(input.year, 10) || undefined, session: t(input.session, 200) || undefined, category: 'mock_daily',
    durationMinutes: Math.min(Math.max(Math.round(Number(input.durationMinutes)) || 60, 1), 300), questions };
  if (Buffer.byteLength(JSON.stringify(exam)) > 900_000) bad('đề quá dài (hơn 900KB chữ), hãy tách thành hai đề');
  return exam;
}

/** Đoạn byte sẽ trả cho một yêu cầu Range: không vượt qua ranh giới phần 512KB. null = ngoài phạm vi. */
export function mediaRange(size: number, header?: string) {
  const m = /^bytes=(\d+)-(\d*)$/.exec(header || '');
  const start = m ? Number(m[1]) : 0;
  if (start >= size) return null;
  const index = Math.floor(start / EXAM_MEDIA_CHUNK);
  const end = Math.min(size, (index + 1) * EXAM_MEDIA_CHUNK, m && m[2] ? Number(m[2]) + 1 : Infinity) - 1;
  return { start, end, index };
}
