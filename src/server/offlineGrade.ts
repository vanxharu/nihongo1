// Chấm bài dịch khi AI không dùng được: so độ giống với câu mẫu.
// shortcut: so chữ chứ không hiểu nghĩa, câu đúng nhưng diễn đạt khác hẳn vẫn bị chấm thấp; cần AI mới chấm đúng nghĩa.
const plain = (s: string) => (s || '').normalize('NFC').toLowerCase().replace(/[\p{P}\p{S}\s]/gu, '');

/** Hệ số Dice trên cặp ký tự liền nhau (0..1): thiếu ý hay thừa ý đều bị trừ. */
function similarity(a: string, b: string) {
  if (a === b) return 1;
  const pairs = (s: string) => Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2));
  const x = pairs(a), y = pairs(b), left = [...y];
  if (!x.length || !y.length) return 0;
  let same = 0;
  for (const p of x) { const i = left.indexOf(p); if (i >= 0) { same++; left.splice(i, 1); } }
  return (2 * same) / (x.length + y.length);
}
const NEGATIVE = { ja_to_vi: /(^|\s)(không|chưa|đừng|chẳng|chả)(?=[\s\p{P}]|$)/iu, vi_to_ja: /ない|なかった|ません|なく|なけれ/ };

export function evaluateOfflineTranslation(direction: 'ja_to_vi' | 'vi_to_ja', _source: string, expected: string, answer: string, grammar?: string) {
  const user = plain(answer), want = plain(expected);
  const wrong = (score: number, feedback: string) => ({
    isCorrect: false, score, feedback, correction: expected || '',
    explanation: grammar ? `Cần chú ý cấu trúc "${grammar}" và các từ vựng chính trong câu.` : 'Hãy xem câu mẫu và thử lại nhé.',
  });
  if (!user) return wrong(0, 'Bạn chưa nhập câu trả lời.');
  if (!want) return wrong(0, 'Chưa chấm được vì AI đang tạm nghỉ và câu này không có đáp án mẫu.');
  if (user === want) return {
    isCorrect: true, score: 100, feedback: 'Xuất sắc! Câu dịch trùng khớp với đáp án mẫu.', correction: expected,
    explanation: grammar ? `Áp dụng chuẩn xác mẫu ngữ pháp "${grammar}".` : 'Diễn đạt rất tự nhiên!',
  };
  const re = NEGATIVE[direction] || NEGATIVE.ja_to_vi;
  const same = similarity(user, want);
  if (re.test((answer || '').normalize('NFC')) !== re.test((expected || '').normalize('NFC')))
    return wrong(Math.min(50, Math.round(same * 60)), 'Câu của bạn khác đáp án mẫu ở chỗ khẳng định hay phủ định.');
  if (same >= 0.7) return {
    isCorrect: true, score: Math.min(95, Math.round(same * 100)), feedback: 'Bản dịch tốt! Rất gần với đáp án mẫu.', correction: expected,
    explanation: grammar ? `Đối chiếu thêm mẫu "${grammar}" trong câu mẫu.` : 'Có thể tham khảo thêm cách diễn đạt mẫu để câu văn mượt mà hơn.',
  };
  return wrong(Math.round(same * 60), 'Câu dịch chưa giống đáp án mẫu hoặc còn thiếu ý. Hãy đối chiếu với câu mẫu.');
}
