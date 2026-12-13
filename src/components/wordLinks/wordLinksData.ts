import type { WordLinkEntry, WordLinkSnippet, WordLinksIndex } from '../../utils/wordLinks';
import type { KanjiInfo } from '../../data/kanjiDictionary';

// Nạp lười: chỉ mục nhỏ (~12 KB gzip) khi thẻ từ hiện ra; câu xem trước + từ điển kanji khi người học bấm vào.
let indexPromise: Promise<WordLinksIndex> | null = null;
let detailPromise: Promise<{ snippets: WordLinkSnippet[]; kanji: Record<string, KanjiInfo> }> | null = null;

export const loadWordLinksIndex = () =>
  (indexPromise ||= import('../../data/wordLinksIndex.json').then(m => m.default as unknown as WordLinksIndex)
    .catch(err => { indexPromise = null; throw err; }));

export const loadWordLinksDetail = () =>
  (detailPromise ||= Promise.all([
    import('../../data/wordLinksSnippets.json').then(m => m.default as unknown as WordLinkSnippet[]),
    import('../../data/kanjiDictionary').then(m => m.KANJI_DICTIONARY),
  ]).then(([snippets, kanji]) => ({ snippets, kanji }))
    .catch(err => { detailPromise = null; throw err; }));

export type LinkKind = 'k' | 'g' | 'r' | 'd';

export const KIND_META: Record<LinkKind, { label: string; short: string; color: string; ring: string; text: string }> = {
  k: { label: 'Kanji', short: '漢', color: '#F472B6', ring: 'border-pink-400/50 bg-pink-500/10', text: 'text-pink-300' },
  g: { label: 'Ngữ pháp', short: '文', color: '#2DD4BF', ring: 'border-teal-400/50 bg-teal-500/10', text: 'text-teal-300' },
  r: { label: 'Đọc hiểu', short: '読', color: '#818CF8', ring: 'border-indigo-400/50 bg-indigo-500/10', text: 'text-indigo-300' },
  d: { label: 'Nghe chép', short: '聴', color: '#38BDF8', ring: 'border-sky-400/50 bg-sky-500/10', text: 'text-sky-300' },
};

/** Tổng số bài và các câu xem trước của một loại. */
export function entryOf(entry: WordLinkEntry | undefined, kind: 'g' | 'r' | 'd'): { total: number; ids: number[] } {
  if (!entry) return { total: 0, ids: [] };
  const at = kind === 'g' ? 0 : kind === 'r' ? 2 : 4;
  return { total: entry[at] as number, ids: entry[at + 1] as number[] };
}
