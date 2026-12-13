/**
 * Gợi ý khi làm trắc nghiệm: loại bớt đáp án sai, chỉ chừa đáp án đúng và 1 đáp án sai (kiểu 50/50).
 * Trả về toàn bộ chỉ số đã loại (gồm cả những đáp án đã loại trước đó). Câu chỉ có 2 đáp án thì không loại gì.
 */
export function hintEliminate(optionCount: number, correct: number, already: number[] = [], random = Math.random): number[] {
  const gone = already.filter(i => i !== correct && i >= 0 && i < optionCount);
  const wrong = Array.from({ length: optionCount }, (_, i) => i).filter(i => i !== correct && !gone.includes(i));
  const remove = Math.max(0, optionCount - 2 - gone.length);
  for (let k = 0; k < remove && wrong.length; k++) gone.push(wrong.splice(Math.floor(random() * wrong.length), 1)[0]);
  return gone;
}

/** Câu này còn dùng Gợi ý được không (còn ít nhất 1 đáp án sai để loại). */
export const canHint = (optionCount: number, already: number[] = []) => optionCount > 2 && already.length < optionCount - 2;
