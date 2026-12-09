import React, { useState } from 'react';
import type { JLPTLevel, VocabularyItem } from '../../types';
import { Heart } from 'lucide-react';
import { addWordToNotebook, deleteWordFromNotebook, getStoredWords } from '../../utils/notebookStorage';

const STAR_KEY = 'jlpt_starred_vocab'; // cùng khoá tim của tab Từ vựng, để hai nơi khớp nhau
const savedIds = (w: VocabularyItem) => getStoredWords().filter(x => x.notebookId === 'default_fav' && x.kanji === w.kanji && !x.id.startsWith('init_')).map(x => x.id);
const setStar = (id: string, on: boolean) => {
  try { const s = JSON.parse(localStorage.getItem(STAR_KEY) || '{}'); if (on) s[id] = true; else delete s[id]; localStorage.setItem(STAR_KEY, JSON.stringify(s)); } catch { /* storage blocked */ }
};

/** Nút tim lưu/bỏ từ vào "Từ vựng của tôi" (giống nút tim ở tab Từ vựng). */
export function SaveWordHeart({ word }: { word: VocabularyItem }) {
  const [, rerender] = useState(0);
  const saved = savedIds(word).length > 0;
  const toggle = () => {
    if (saved) savedIds(word).forEach(deleteWordFromNotebook);
    else addWordToNotebook({ kanji: word.kanji, furigana: word.hiragana, romaji: word.romaji, meaning: word.meaning, hanViet: word.hanViet, example: word.exampleSentence, exampleMeaning: word.exampleTranslation, level: word.level as JLPTLevel, notebookId: 'default_fav', source: 'lesson' });
    setStar(word.id, !saved);
    rerender(n => n + 1);
  };
  // Icon gọn thay cho HeartLike (HeartLike kéo theo CSS, không chạy được trong test SSR của trang chủ).
  return (
    <button type="button" aria-pressed={saved} onClick={toggle} title={saved ? 'Đã lưu vào Từ vựng của tôi' : 'Lưu vào Từ vựng của tôi'}
      aria-label={saved ? `Bỏ lưu ${word.kanji}` : `Lưu ${word.kanji} vào Từ vựng của tôi`} className="shrink-0 rounded-full p-1.5 hover:bg-[#14283d]">
      <Heart className={`w-4 h-4 ${saved ? 'fill-rose-500 text-rose-500' : 'text-slate-400'}`} />
    </button>
  );
}
