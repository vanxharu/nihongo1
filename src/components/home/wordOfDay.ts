import type { VocabularyItem } from '../../types';
import VocabularyIllustration, { getVocabularyIllustration } from '../VocabularyIllustration';

export { VocabularyIllustration };

/** Days since epoch for a local YYYY-MM-DD, so rotations change exactly at local midnight. */
const dayNumber = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
};

/** Same word all day for a level; illustrated words are preferred when the deck has them. */
export function pickWordOfDay(deck: VocabularyItem[], ymd: string): VocabularyItem | undefined {
  const usable = deck.filter(w => w.kanji && w.meaning);
  const illustrated = usable.filter(w => getVocabularyIllustration(w));
  const pool = illustrated.length ? illustrated : usable;
  return pool.length ? pool[((dayNumber(ymd) % pool.length) + pool.length) % pool.length] : undefined;
}
