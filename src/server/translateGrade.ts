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

// ---- Câu do AI soạn ----
// Câu cũ ghép 5 từ ngẫu nhiên vào một câu nên ra câu vô nghĩa ("Để du học, chi phí nguyên liệu đã được giảm giá.").
// Giờ mỗi câu dựng từ: 1 tình huống cụ thể + 1 mẫu ngữ pháp của cấp + (tuỳ chọn) 1 từ cần luyện, và AI chỉ dùng từ khi hợp ngữ cảnh.
export const SENTENCE_LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const;
export const GRAMMAR_BY_LEVEL: Record<string, string[]> = {
  N5: ['～たいです', '～ています', '～てください', '～ないでください', '～てもいいですか', '～ましょう／～ませんか', '～から（lý do）', '～たり～たりします', '～前に', '～てから', '～が欲しいです', '～に行きます（mục đích）', '～より～のほうが', '～たことがあります', '～とき'],
  N4: ['～てしまう', '～ておく', '～ても', '～たら', '～ば', '～ようにする', '～ようになる', '～そうだ（trông có vẻ）', '～らしい', '～ために', '～のに', '～ながら', '～ことにする', '～てもらう／～てくれる', '受身（bị động）', '使役（sai khiến）', '～やすい／～にくい', '～ところだ', '～はずだ', '～かもしれない'],
  N3: ['～わけではない', '～ことになっている', '～うちに', '～ついでに', '～かわりに', '～ようとする', '～ことはない', '～わけだ', '～に比べて', '～たとたん', '～おかげで', '～せいで', '～とおりに', '～に対して', '～ばかりでなく', '～によって'],
  N2: ['～わけにはいかない', '～ざるを得ない', '～に違いない', '～ものの', '～に応じて', '～をきっかけに', '～ばかりか', '～に限らず', '～つつある', '～ことから', '～にしては', '～からこそ', '～上で', '～に伴って'],
  N1: ['～ずにはいられない', '～をものともせず', '～ならでは', '～とはいえ', '～が早いか', '～をよそに', '～んばかりに', '～ともなると', '～までもない', '～てやまない', '～きらいがある', '～に至っては'],
};
export const SENTENCE_TOPICS: { id: string; label: string; scenes: string[] }[] = [
  { id: 'daily', label: 'Đời sống', scenes: ['buổi sáng ở nhà', 'dọn dẹp phòng', 'nấu cơm tối', 'đi ngân hàng', 'nói chuyện với hàng xóm'] },
  { id: 'food', label: 'Ăn uống', scenes: ['gọi món ở nhà hàng', 'rủ bạn đi ăn trưa', 'mua cơm hộp ở konbini', 'khen món ăn của bạn'] },
  { id: 'shopping', label: 'Mua sắm', scenes: ['hỏi giá ở cửa hàng quần áo', 'đổi hàng bị lỗi', 'mua quà sinh nhật', 'tìm đồ ở siêu thị'] },
  { id: 'travel', label: 'Đi lại & du lịch', scenes: ['hỏi đường ở ga tàu', 'đặt phòng khách sạn', 'lỡ chuyến tàu', 'lên kế hoạch đi chơi cuối tuần'] },
  { id: 'school', label: 'Trường học', scenes: ['xin nghỉ học với thầy cô', 'ôn thi cùng bạn', 'hỏi bài tập', 'nói về kỳ thi JLPT'] },
  { id: 'work', label: 'Công việc', scenes: ['báo cáo với cấp trên', 'xin nghỉ phép', 'đi làm muộn vì tàu trễ', 'nhờ đồng nghiệp giúp'] },
  { id: 'health', label: 'Sức khoẻ', scenes: ['khám bệnh ở phòng khám', 'hỏi thăm bạn bị cảm', 'mua thuốc ở hiệu thuốc'] },
  { id: 'friends', label: 'Bạn bè & gia đình', scenes: ['gọi điện cho mẹ', 'hẹn bạn đi xem phim', 'xin lỗi vì đến muộn', 'kể về kỳ nghỉ'] },
  { id: 'weather', label: 'Thời tiết & mùa', scenes: ['trời đột nhiên mưa', 'đi ngắm hoa anh đào', 'mùa hè nóng ở Nhật'] },
];
export const BUSINESS_TOPIC = { id: 'business', label: 'Công sở', scenes: ['gọi điện cho khách hàng bằng kính ngữ', 'viết email xin dời lịch họp', 'báo cáo tiến độ dự án', 'chào khách đến công ty', 'xin lỗi vì giao hàng chậm'] };

export interface SentenceWord { word: string; reading?: string; meaning?: string }
export interface SentenceRequest { level: string; biz: boolean; topic: string; scene: string; grammar: string; word?: SentenceWord }
export interface AiSentence { ja: string; vi: string; reading: string; context: string; grammar: { pattern: string; meaning: string } | null; words: GradeWord[] }

const pick = <T,>(xs: T[], rand: () => number) => xs[Math.floor(rand() * xs.length) % xs.length];

/** Đọc yêu cầu soạn câu từ client. Chủ đề, tình huống và mẫu ngữ pháp do server chọn nếu client không gửi (hoặc gửi bậy). */
export function parseSentenceRequest(body: any, rand: () => number = Math.random): SentenceRequest {
  const level = (SENTENCE_LEVELS as readonly string[]).includes(String(body?.level)) ? String(body.level) : 'N4';
  const biz = body?.topic === 'business';
  const chosen = biz ? BUSINESS_TOPIC : SENTENCE_TOPICS.find(t => t.id === body?.topic);
  const grammars = GRAMMAR_BY_LEVEL[level];
  const grammar = grammars.includes(String(body?.grammar)) ? String(body.grammar) : pick(grammars, rand);
  // Client cũ gửi words: string[]; chỉ lấy 1 từ, không ép nhiều từ vào một câu.
  const rawWord = body?.word && typeof body.word === 'object' ? body.word : Array.isArray(body?.words) && body.words.length ? { word: body.words[0] } : null;
  const word = rawWord && clip(rawWord.word, 20) ? { word: clip(rawWord.word, 20), reading: clip(rawWord.reading, 30) || undefined, meaning: clip(rawWord.meaning, 60) || undefined } : undefined;
  // Có từ cần luyện mà không chọn chủ đề: để AI tự chọn tình huống hợp với từ, tránh ghép từ vào cảnh lạc đề.
  if (!chosen && word) return { level, biz, topic: '', scene: '', grammar, word };
  const topic = chosen || pick(SENTENCE_TOPICS, rand);
  return { level, biz, topic: topic.label, scene: pick(topic.scenes, rand), grammar, word };
}

const LENGTH: Record<string, string> = {
  N5: '1 mệnh đề, khoảng 8–18 ký tự tiếng Nhật, chỉ dùng kanji N5',
  N4: '1–2 mệnh đề, khoảng 12–28 ký tự, kanji tối đa N4',
  N3: '1–2 mệnh đề, khoảng 18–35 ký tự, từ vựng tối đa N3',
  N2: '2 mệnh đề, khoảng 22–45 ký tự, văn phong tự nhiên của người lớn',
  N1: '2 mệnh đề, khoảng 25–50 ký tự, có thể trang trọng hoặc văn viết',
};

export function sentencePrompt(r: SentenceRequest) {
  const w = r.word ? `${r.word.word}${r.word.reading && r.word.reading !== r.word.word ? `（${r.word.reading}）` : ''}${r.word.meaning ? ` = ${r.word.meaning}` : ''}` : '';
  return {
    systemInstruction: `Bạn là giáo viên tiếng Nhật người Nhật, soạn câu luyện dịch cho học viên Việt Nam trình độ JLPT ${r.level}. Câu phải là câu người Nhật thật sự nói hoặc viết trong một tình huống cụ thể, có chủ thể và mục đích rõ ràng, nghĩa hợp lý. Không ghép các từ không liên quan vào cùng một câu. Chỉ trả về JSON hợp lệ.`,
    prompt: `Soạn 1 câu tiếng Nhật.
- ${r.scene ? `Chủ đề: ${r.topic}. Tình huống gợi ý: ${r.scene}.` : 'Tình huống: tự chọn một tình huống đời thường cụ thể, hợp với từ cần luyện.'}
- Mẫu ngữ pháp bắt buộc: ${r.grammar}.
${w ? `- Từ cần luyện: ${w}. Chỉ dùng nếu hợp tình huống một cách tự nhiên; nếu không hợp thì đổi tình huống cho hợp với từ, đừng ép.\n` : ''}- Độ dài: ${LENGTH[r.level]}.${r.biz ? '\n- Văn phong công sở, dùng kính ngữ/khiêm nhường ngữ đúng chỗ.' : ''}
- Bản dịch tiếng Việt phải tự nhiên như người Việt nói, không dịch word-by-word, đọc một mình vẫn hiểu.
- Tránh câu kiểu "Để du học, chi phí nguyên liệu đã được giảm giá." (ghép từ vô nghĩa) hay "Tôi là táo." (vô lý).

Trả về JSON theo đúng thứ tự khoá:
{"context": "1 câu tiếng Việt mô tả ngắn ai đang nói với ai, ở đâu (vd: Ở quầy lễ tân, bạn hỏi nhân viên khách sạn.)",
 "ja": "câu tiếng Nhật",
 "reading": "cách đọc hiragana của cả câu",
 "vi": "bản dịch tiếng Việt tự nhiên",
 "grammar": {"pattern": "mẫu ngữ pháp đã dùng", "meaning": "nghĩa/cách dùng ngắn bằng tiếng Việt"},
 "words": [{"word": "từ quan trọng trong câu", "reading": "hiragana", "meaning": "nghĩa tiếng Việt"}] (2–4 từ, gợi ý cho người dịch)}`,
  };
}

export function parseSentence(text: string): AiSentence {
  const j = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  const ja = clip(j?.ja, 200), vi = clip(j?.vi, 300);
  if (!ja || !vi) throw new Error('INVALID_AI_RESPONSE');
  const g = j?.grammar && typeof j.grammar === 'object' ? { pattern: clip(j.grammar.pattern, 40), meaning: clip(j.grammar.meaning, 160) } : null;
  return {
    ja, vi,
    reading: clip(j?.reading, 300),
    context: clip(j?.context, 200),
    grammar: g?.pattern ? g : null,
    words: (Array.isArray(j?.words) ? j.words : []).map((k: any) => ({ word: clip(k?.word, 30), reading: clip(k?.reading, 40), meaning: clip(k?.meaning, 80) }))
      .filter((k: GradeWord) => k.word && k.meaning).slice(0, 4),
  };
}
