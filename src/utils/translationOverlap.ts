const NEGATIVE = /không|chưa|chẳng|đừng|ない|なかった|なく|ません/;
const pairs = (s: string) => Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2));

/**
 * Độ giống nhau 0–1 của hai câu đã bỏ dấu câu và khoảng trắng, đếm theo cặp ký tự nên dùng được cho cả tiếng Nhật.
 * Dùng khi AI không chấm được. Một mẩu của đáp án không được tính là đúng; khẳng định và phủ định luôn khác nhau.
 */
export function translationOverlap(answer: string, expected: string): number {
  if (NEGATIVE.test(answer) !== NEGATIVE.test(expected)) return 0;
  const a = pairs(answer), rest = pairs(expected), total = a.length + rest.length;
  const shared = a.filter(p => { const i = rest.indexOf(p); if (i < 0) return false; rest.splice(i, 1); return true; }).length;
  return total ? (2 * shared) / total : 0;
}
