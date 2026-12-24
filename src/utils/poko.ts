import data from '../data/pokoReactions.json';
import type { LearningFeedback } from './learningMotion';

// Ảnh và câu nói của Poko nằm ở data/pokoReactions.json (app Android dùng bản chép của cùng tệp). Đổi xong chạy scripts/make-poko-sprites.py.
export type PokoMood = keyof typeof data.moods;
export type PokoRun = { right: number; wrong: number };
export type PokoReaction = { mood: PokoMood; sprite: string; ja: string; vi: string; line: number };

/** Cứ 5 câu đúng liền thì mừng lớn hơn, cứ 3 câu sai liền thì cổ vũ thay vì trêu. */
export function pokoMood(run: PokoRun, kind: LearningFeedback): { run: PokoRun; mood: PokoMood } {
  if (kind === 'milestone') return { run: { right: 0, wrong: 0 }, mood: 'milestone' };
  if (kind === 'correct') { const right = run.right + 1; return { run: { right, wrong: 0 }, mood: right % 5 ? 'correct' : 'combo' }; }
  const wrong = run.wrong + 1;
  return { run: { right: 0, wrong }, mood: wrong % 3 ? 'incorrect' : 'cheer' };
}

/** Câu nói ngẫu nhiên, khác câu vừa nói; câu thứ i đi với ảnh thứ i (quay vòng). */
export function pokoReaction(mood: PokoMood, n: number, last?: PokoReaction | null, random = Math.random): PokoReaction {
  const { sprites, lines } = data.moods[mood];
  const skip = last?.mood === mood && lines.length > 1 ? last.line : -1;
  let line = Math.floor(random() * (skip < 0 ? lines.length : lines.length - 1));
  if (skip >= 0 && line >= skip) line++;
  const [ja, vi] = lines[line].map(s => s.replace('{n}', String(n)));
  return { mood, sprite: sprites[line % sprites.length], ja, vi, line };
}

/** Ảnh lúc Poko ngồi chờ ở từng phần học. */
export const pokoIdle = (tab: string): string => (data.idle as Record<string, string>)[tab] || data.idle.default;

const KEY = 'poko_buddy_enabled';
export const POKO_SETTING_EVENT = 'nihongo:poko-setting';
export function isPokoEnabled(): boolean {
  try { return localStorage.getItem(KEY) !== 'false'; } catch { return true; }
}
export function setPokoEnabled(on: boolean) {
  try { localStorage.setItem(KEY, String(on)); } catch { /* bộ nhớ bị chặn: chỉ đổi trong phiên */ }
  window.dispatchEvent(new CustomEvent(POKO_SETTING_EVENT, { detail: on }));
}
