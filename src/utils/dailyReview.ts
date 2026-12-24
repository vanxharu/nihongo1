import type { UserProfile, VocabularyItem } from '../types';
import { isDue, reviewSRS } from './srs';
import type { SRSStatus } from '../types';

export type SentenceHint = { word: string; reading?: string; meaning: string };
/** Câu luyện dịch. Câu AI có thêm ngữ cảnh, mẫu ngữ pháp và từ gợi ý. */
export type Sentence = { ja: string; vi: string; word?: VocabularyItem; reading?: string; context?: string; topic?: string; grammar?: { pattern: string; meaning: string } | null; hints?: SentenceHint[]; ai?: boolean };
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
  const step = pool.length % 13 ? 13 : 1; // bước phải nguyên tố cùng nhau với số câu, nếu không sẽ lặp câu
  return Array.from({ length: Math.min(n, pool.length) }, (_, i) => pool[(start + i * step) % pool.length])
    .map(w => ({ ja: w.exampleSentence!, vi: w.exampleTranslation!, word: w }));
}


// ---- Luyện dịch (tab Luyện tập): SRS theo câu, lưu trong hồ sơ (Firebase) ----
export type SentenceSrsRecord = { ja: string; vi: string; wordId?: string; level?: string; srs: SRSStatus };
export type SentenceSrsMap = Record<string, SentenceSrsRecord>;
export const PASS_SCORE = 70;
export const sentenceKey = (s: Sentence) => s.word?.id || `ai:${s.ja}`;
const MAX_SENTENCES = 500;

/** Ghi một lần chấm: dưới 70 điểm là sai (ôn lại ngày mai), từ 70 là đúng (giãn lịch SM-2). */
export function recordSentence(map: SentenceSrsMap = {}, s: Sentence, score: number, level?: string, now = new Date()): SentenceSrsMap {
  const key = sentenceKey(s);
  const next = { ...map, [key]: { ja: s.ja, vi: s.vi, wordId: s.word?.id, level, srs: reviewSRS(map[key]?.srs, score >= PASS_SCORE, now) } };
  // shortcut: giữ tối đa 500 câu (bỏ câu đã thuộc lâu nhất) để hồ sơ Firestore không phình; tăng nếu người học cần nhiều hơn.
  const keys = Object.keys(next);
  if (keys.length > MAX_SENTENCES) keys.sort((a, b) => next[b].srs.interval - next[a].srs.interval).slice(0, keys.length - MAX_SENTENCES).forEach(k => delete next[k]);
  return next;
}

/** Câu đến hạn ôn (của trình độ đang chọn) trước, rồi toàn bộ câu ví dụ của bộ theo thứ tự ngẫu nhiên. */
export function buildTranslateQueue(deck: VocabularyItem[], map: SentenceSrsMap = {}, level?: string, now = new Date(), rand = Math.random): Sentence[] {
  const byId = new Map(deck.map(w => [w.id, w]));
  const due = Object.values(map).filter(r => (!level || r.level === level) && isDue(r.srs, now))
    .map(r => ({ ja: r.ja, vi: r.vi, word: r.wordId ? byId.get(r.wordId) : undefined }));
  const dueKeys = new Set(due.map(sentenceKey));
  const pool = deck.filter(w => w.exampleSentence && w.exampleTranslation && w.exampleSentence !== w.kanji && !dueKeys.has(w.id))
    .map(w => ({ ja: w.exampleSentence!, vi: w.exampleTranslation!, word: w }));
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return [...due, ...pool];
}

// ---- Lịch sử dịch gần đây (trên máy, không lên Firestore) ----
export type TranslateAttempt = { ja: string; vi: string; dir: 'vi-ja' | 'ja-vi'; answer: string; score: number; reference: string; level?: string; at: number };
const HISTORY_KEY = 'translate_history';
const MAX_HISTORY = 30;
export function readHistory(): TranslateAttempt[] {
  try { const v = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function pushHistory(a: TranslateAttempt, list = readHistory()): TranslateAttempt[] {
  const next = [a, ...list].slice(0, MAX_HISTORY);
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  return next;
}
