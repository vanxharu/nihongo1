/** Một lượt học hết bài từ vựng. Mỗi thẻ chỉ tính lần trả lời đầu, làm lại sau khi sai không đổi kết quả. */
export type LessonRun = { first: Map<number, boolean>; ms: number; since: number };
/** Nội dung sự kiện 'nihongo:lesson-done' cho màn chúc mừng xong bài. */
export type LessonDone = { name: string; cards: number; right: number; wrong: number; best: number; seconds: number; xp: number };

const IDLE_MS = 60_000; // bỏ máy đó đi chỗ khác thì mỗi thẻ chỉ tính tối đa 1 phút

export const newRun = (now = Date.now()): LessonRun => ({ first: new Map(), ms: 0, since: now });

export function answerCard(run: LessonRun, card: number, ok: boolean) {
  if (!run.first.has(card)) run.first.set(card, ok);
}

/** Gọi khi rời một thẻ để cộng thời gian học thẻ đó. */
export function leaveCard(run: LessonRun, now = Date.now()) {
  run.ms += Math.min(now - run.since, IDLE_MS);
  run.since = now;
}

export function runStats(run: LessonRun) {
  let right = 0, inRow = 0, best = 0;
  for (const ok of run.first.values()) {
    inRow = ok ? inRow + 1 : 0;
    if (ok) right++;
    best = Math.max(best, inRow);
  }
  return { right, wrong: run.first.size - right, best, seconds: Math.round(run.ms / 1000) };
}

export const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
