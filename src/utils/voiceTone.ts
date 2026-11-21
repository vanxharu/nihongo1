/**
 * Ngữ điệu cho từng câu khi tạo giọng VOICEVOX/AivisSpeech.
 * - Câu hỏi: engine chỉ lên giọng cuối câu khi có dấu ？ → câu kết thúc bằng か/かな/かい/かしら đổi 。 thành ？.
 * - Câu cảm thán (！), câu thường, từ đơn: có thể gán kiểu nói (style) riêng và tốc độ riêng.
 */
export type VoiceTone = 'word' | 'normal' | 'question' | 'exclaim';

export const TONE_LABELS: Record<VoiceTone, string> = {
  word: 'Từ đơn',
  normal: 'Câu thường',
  question: 'Câu hỏi',
  exclaim: 'Câu cảm thán',
};

const EXCLAIM_END = /[！!][」』）)]?$/;

export function toneOf(text: string): VoiceTone {
  const t = text.trim();
  if (EXCLAIM_END.test(t)) return 'exclaim';
  if (/[？?]$/.test(t) || /(?:か|かな|かい|かしら)[。．.]?$/.test(t)) return 'question';
  // "…の。/でしょう。" chỉ là câu hỏi khi đã có ？ (tránh nhầm câu kể).
  if (!/[。、．，,.\s]/.test(t) && t.length <= 12) return 'word';
  return 'normal';
}

/** Chuỗi gửi engine: câu hỏi kết thúc bằng ？ để lên giọng; nội dung lưu trên web vẫn là câu gốc. */
export function speechTextFor(text: string, tone = toneOf(text)): string {
  const t = text.trim();
  if (tone !== 'question' || /[？?]$/.test(t)) return t;
  return t.replace(/[。．.]$/, '') + '？';
}

/** Tốc độ đọc mặc định theo loại câu: từ đơn đọc chậm hơn chút cho rõ. */
export const TONE_SPEED: Record<VoiceTone, number> = { word: 0.9, normal: 1, question: 1, exclaim: 1 };

