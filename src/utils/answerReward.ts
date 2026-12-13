// Thưởng EXP từng câu trắc nghiệm đúng: bài tập gọi rewardAnswer(), App cộng XP (mỗi câu một lần mỗi ngày)
// rồi phát hiệu ứng "+EXP" bay lên tại chỗ vừa bấm.
export const ANSWER_EVENT = 'nihongo:answer-correct';
export const BURST_EVENT = 'nihongo:reward-burst';
export type AnswerDetail = { key: string; inRow: number; x: number; y: number };
export type BurstDetail = { xp: number; combo: boolean; x: number; y: number; note?: string };

let inRow = 0;
let lastTap: { x: number; y: number; at: number } | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', e => { lastTap = { x: e.clientX, y: e.clientY, at: Date.now() }; }, { capture: true, passive: true });
}

/** Chỗ hiện hiệu ứng: điểm vừa chạm (trong 3 giây), nếu không thì giữa màn hình. */
function anchor() {
  if (lastTap && Date.now() - lastTap.at < 3000) return { x: lastTap.x, y: lastTap.y };
  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

/** Gọi sau mỗi câu trắc nghiệm. key định danh câu hỏi (cùng key trong một ngày chỉ được thưởng một lần). */
export function rewardAnswer(key: string, correct: boolean) {
  if (!correct) { inRow = 0; return; }
  inRow += 1;
  window.dispatchEvent(new CustomEvent<AnswerDetail>(ANSWER_EVENT, { detail: { key, inRow, ...anchor() } }));
}

/** Hiện chữ "+EXP" bay lên (ví dụ tổng kết khi nộp bài thi). */
export function showRewardBurst(detail: Omit<BurstDetail, 'x' | 'y'> & Partial<Pick<BurstDetail, 'x' | 'y'>>) {
  window.dispatchEvent(new CustomEvent<BurstDetail>(BURST_EVENT, { detail: { ...anchor(), ...detail } }));
}
