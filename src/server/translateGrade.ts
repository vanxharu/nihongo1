// Dịch câu + chấm điểm bằng AI (Groq qua callLLM). Prompt và kiểm tra kết quả tách riêng để test được.
export type TranslateDir = 'vi-ja' | 'ja-vi';
export interface GradeInput { dir: TranslateDir; source: string; reference?: string; answer: string; level?: string }
export type GradeError = { wrong: string; fix: string; why: string; type: string };
export type GradeWord = { word: string; reading: string; meaning: string };
export type GradeCriteria = { meaning: number; grammar: number; vocab: number; natural: number };
export interface GradeResult { score: number; verdict: string; corrected: string; reference: string; referenceReading: string; criteria: GradeCriteria; errors: GradeError[]; keywords: GradeWord[]; tip: string }

const clip = (s: unknown, n: number) => String(s ?? '').trim().slice(0, n);

export function parseGradeInput(body: any): GradeInput | null {
  const dir: TranslateDir = body?.dir === 'ja-vi' ? 'ja-vi' : 'vi-ja';
  const source = clip(body?.source, 300), answer = clip(body?.answer, 300);
  if (!source || !answer) return null;
  return { dir, source, answer, reference: clip(body?.reference, 300) || undefined, level: clip(body?.level, 4) || undefined };
}

export function gradePrompt(i: GradeInput) {
  const from = i.dir === 'vi-ja' ? 'tiếng Việt' : 'tiếng Nhật', to = i.dir === 'vi-ja' ? 'tiếng Nhật' : 'tiếng Việt';
  const systemInstruction = `Bạn là giáo viên tiếng Nhật chấm bài dịch cho người Việt${i.level ? ` trình độ JLPT ${i.level}` : ''}. Chấm nghiêm nhưng công bằng: đúng nghĩa và ngữ pháp là chính, cách diễn đạt khác bản tham khảo vẫn được điểm cao nếu tự nhiên. Giải thích bằng tiếng Việt, ngắn gọn. Chỉ trả về JSON hợp lệ.`;
  const prompt = `Câu gốc (${from}): ${i.source}
${i.reference ? `Bản dịch tham khảo (${to}): ${i.reference}\n` : ''}Bài dịch của học viên (${to}): ${i.answer}

Trả về JSON:
{"score": số nguyên 0-100,
 "criteria": {"meaning": 0-100 (đúng nghĩa), "grammar": 0-100 (ngữ pháp), "vocab": 0-100 (dùng từ), "natural": 0-100 (tự nhiên)},
 "verdict": "nhận xét 1-2 câu",
 "corrected": "bài của học viên đã sửa lỗi (giữ ý học viên; nếu bài không dùng được thì để trống)",
 "reference": "bản dịch mẫu tự nhiên",
 "referenceReading": "${i.dir === 'vi-ja' ? 'cách đọc hiragana của bản dịch mẫu' : ''}",
 "errors": [{"wrong": "đoạn sai trong bài", "fix": "sửa thành", "why": "giải thích ngắn", "type": "Ngữ pháp|Từ vựng|Trợ từ|Chia động từ|Thiếu ý|Chính tả|Khác"}],
 "keywords": [{"word": "từ tiếng Nhật quan trọng trong câu mẫu", "reading": "hiragana", "meaning": "nghĩa tiếng Việt"}],
 "tip": "1 mẹo ngắn"}`;
  return { prompt, systemInstruction };
}

export function parseGradeResult(text: string, fallbackRef = ''): GradeResult {
  const j = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  const raw = Math.round(Number(j?.score));
  if (!Number.isFinite(raw)) throw new Error('INVALID_AI_RESPONSE');
  const score = Math.max(0, Math.min(100, raw));
  const pct = (v: unknown) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : score; };
  const c = j.criteria || {};
  return {
    score,
    verdict: clip(j.verdict, 300),
    corrected: clip(j.corrected, 400),
    reference: clip(j.reference, 400) || fallbackRef,
    referenceReading: clip(j.referenceReading, 400),
    criteria: { meaning: pct(c.meaning), grammar: pct(c.grammar), vocab: pct(c.vocab), natural: pct(c.natural) },
    // Model cũ/nhỏ có thể trả lỗi dạng chuỗi: giữ làm phần giải thích.
    errors: (Array.isArray(j.errors) ? j.errors : []).map((e: any): GradeError => typeof e === 'string'
      ? { wrong: '', fix: '', why: clip(e, 300), type: '' }
      : { wrong: clip(e?.wrong, 120), fix: clip(e?.fix, 120), why: clip(e?.why, 300), type: clip(e?.type, 20) })
      .filter((e: GradeError) => e.why || e.fix).slice(0, 6),
    keywords: (Array.isArray(j.keywords) ? j.keywords : []).map((k: any) => ({ word: clip(k?.word, 30), reading: clip(k?.reading, 40), meaning: clip(k?.meaning, 80) }))
      .filter((k: GradeWord) => k.word && k.meaning).slice(0, 6),
    tip: clip(j.tip, 300),
  };
}

// Câu do AI tạo khi hết câu ví dụ có sẵn.
export function sentencePrompt(level: string, words: string[]) {
  return {
    systemInstruction: 'Bạn soạn câu luyện dịch tiếng Nhật cho người Việt. Câu phải tự nhiên, đúng ngữ pháp, đúng trình độ. Chỉ trả về JSON hợp lệ.',
    prompt: `Soạn 1 câu tiếng Nhật ngắn trình độ JLPT ${level}${words.length ? `, dùng ít nhất một từ trong: ${words.slice(0, 5).join('、')}` : ''}.
Trả về JSON: {"ja": "câu tiếng Nhật", "reading": "cách đọc hiragana", "vi": "bản dịch tiếng Việt tự nhiên"}`,
  };
}
export function parseSentence(text: string) {
  const j = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  const ja = clip(j?.ja, 200), vi = clip(j?.vi, 300);
  if (!ja || !vi) throw new Error('INVALID_AI_RESPONSE');
  return { ja, vi, reading: clip(j?.reading, 300) };
}
