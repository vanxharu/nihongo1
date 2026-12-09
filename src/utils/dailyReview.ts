import type { UserProfile, VocabularyItem } from '../types';
import { isDue } from './srs';

export type Sentence = { ja: string; vi: string; word?: VocabularyItem };
type Status = UserProfile['vocabStatus'];
export const COUNTS = [5, 10, 15, 20, 30];
export const DEFAULT_DAILY = 10;
// Số câu dịch đi kèm: 1 câu cho mỗi 5 từ ôn.
export const translateCount = (n: number) => Math.max(1, Math.ceil(n / 5));

/** Hàng ôn hôm nay: từ SRS đến hạn trước, còn chỗ thì thêm từ mới chưa học của bộ. */
export function buildDailyQueue(deck: VocabularyItem[], status: Status, n: number, now = new Date()): VocabularyItem[] {
  const usable = deck.filter(w => w.kanji && w.meaning);
  const due = usable.filter(w => { const s = status?.[w.id]; return typeof s === 'object' && isDue(s, now); });
  const fresh = usable.filter(w => !status?.[w.id]);
  return [...due, ...fresh].slice(0, n);
}

/** Câu ví dụ có sẵn (có bản dịch) của bộ, đổi mỗi ngày; hết thì cho AI tạo câu. */
export function pickSentences(deck: VocabularyItem[], ymd: string, n: number): Sentence[] {
  const pool = deck.filter(w => w.exampleSentence && w.exampleTranslation && w.exampleSentence !== w.kanji);
  if (!pool.length) return [];
  const [y, m, d] = ymd.split('-').map(Number);
  const start = (Math.floor(Date.UTC(y, m - 1, d) / 86400000) * 7) % pool.length;
  return Array.from({ length: Math.min(n, pool.length) }, (_, i) => pool[(start + i * 13) % pool.length])
    .map(w => ({ ja: w.exampleSentence!, vi: w.exampleTranslation!, word: w }));
}

