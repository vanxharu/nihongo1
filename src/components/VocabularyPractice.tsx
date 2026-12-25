import { rewardAnswer } from '../utils/answerReward';
import VocabularyIllustration, { preloadVocabularyIllustrations } from './VocabularyIllustration';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useParams } from 'react-router-dom';
import { reviewSRS } from '../utils/srs';
import { practicedStatus } from '../data/achievementsData';
import { locateVocabularyInSentence, maskVocabularyInExample } from '../utils/vocabularyCloze';
import HeartLike from './ui/HeartLike';
import './vocabLayout.css';
import SrsSwitch from './ui/SrsSwitch';
import { useSrsAuto } from '../utils/srsMode';
import { hardWords } from '../utils/srs';
import VocabConjugateMode from './VocabConjugateMode';
import VocabSentenceMode from './VocabSentenceMode';
import KanjiWriteMode from './KanjiWriteMode';
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { 
  Volume2, 
  Settings, 
  Heart, 
  ChevronLeft, 
  ChevronRight, 
  ChevronDown, 
  HelpCircle, 
  Layers, 
  CheckCircle, 
  XCircle, 
  Check, 
  BookOpen, 
  Play, 
  Pause,
  Shuffle,
  ArrowLeftRight,
  TrendingUp,
  Download,
  MessageSquare,
  Star,
  Music,
  Maximize2,
  Minimize2,
  X,
  Flame,
  GraduationCap,
  Award,
  Sun,
  Calendar,
  Search,
  Eye,
  EyeOff,
  Lightbulb,
  FastForward,
  RotateCcw
, PenLine } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { VocabularyItem, UserProfile, LearningPosition, JLPTLevel } from '../types';
import { getStoredWords, getStoredNotebooks, addWordToNotebook, deleteWordFromNotebook } from '../utils/notebookStorage';
import { kanjiRowsToVocab, expandKanjiWords, type KanjiRow } from '../data/kanjiAsVocab';
import { 
  getHanViet, 
  getSentenceFuriganaParts, 
  alignWordFurigana,
  cleanVocabSymbols, 
  sanitizeVocabItem,
  ensureVocabExample,
  katakanaToHiragana,
  hiraganaToKatakana,
  isKatakana,
  normalizeLongVowels
} from '../utils/japaneseUtils';
import { getKanjiCategory, autoFixClientBreakdown } from '../utils/kanjiHelper';
import { getKanjiAssociativeColor, getWordAssociativeColor } from '../utils/associativeColorHelper';
import KanjiDetailModal from './KanjiDetailModal';
import PitchAccentDisplay from './PitchAccentDisplay';
import { SelectiveFuriganaWord } from './JapaneseFuriganaText';
import VocabListItemCard from './VocabListItemCard';
import { playCorrectSound, playIncorrectSound, speakJapanese, playTangoClip, preloadTangoClips } from '../utils/audio';
import { TANGO_SPLIT_CLIPS, TANGO_CLIP_NUMBERS } from '../data/tangoN4AudioClips';
import { useAuth } from '../contexts/AuthContext';
import { safeFetchJson } from '../utils/safeApi';

import { shuffled, pickDistractors } from '../utils/quizShuffle';
import { clickOnKey } from '../utils/a11y';
import AiAnalyzeButton from './ai/AiAnalyzeButton';
import { HintButton } from './shop/YenShop';
// Module-level client cache for Kanji Breakdowns
const clientKanjiBreakdownCache = new Map<string, any>();

import { convertRomajiToHiragana } from '../utils/romajiInput';

// Splits a sentence into 3-4 semantic pieces for shadowing reorder
function splitJapaneseSentence(sentence: string): string[] {
  const clean = sentence.trim();
  const particles = /(?<=は|が|を|に|で|と|も|から|まで|、|。)/g;
  let parts = clean.split(particles).map(p => p.trim()).filter(Boolean);
  if (parts.length < 2) {
    const len = clean.length;
    const chunkLen = Math.max(3, Math.ceil(len / 3));
    parts = [];
    for (let i = 0; i < len; i += chunkLen) {
      parts.push(clean.slice(i, i + chunkLen));
    }
  }
  return parts;
}

interface VocabularyPracticeProps {
  userProfile: UserProfile;
  updateProfile: (updated: Partial<UserProfile>) => void;
  onEarnXp: (amount: number) => void;
  initialLevel?: JLPTLevel;
  /** Tab Kanji: dùng chung giao diện, dữ liệu là 209 chữ Hán của Kanji Master N4. */
  kanjiMode?: boolean;
  /** Tab Từ vựng của tôi: dữ liệu là các từ đã lưu trong Sổ tay. */
  myMode?: boolean;
  /** Mục Kính ngữ (/kinh-ngu): bộ thẻ kính ngữ, chia bài theo loại. */
  keigoMode?: boolean;
  /** Báo thẻ đang học cho màn hình chứa (vd. trợ lý AI kính ngữ). */
  onItemChange?: (item: VocabularyItem | null) => void;
}

const KANJI_COMMON_READINGS: Record<string, string[]> = {
  '私': ['わたし', 'わたくし', 'し'],
  '先': ['せん', 'さき'],
  '生': ['せい', 'しょう', 'う', 'なま', 'い'],
  '学': ['がく', 'がっ', 'まな'],
  '会': ['かい', 'え', 'あ'],
  '社': ['しゃ', 'じゃ'],
  '員': ['いん'],
  '医': ['い'],
  '者': ['しゃ', 'もの'],
  '大': ['だい', 'たい', 'おお'],
  '本': ['ほん', 'ぽん', 'ぼん', 'もと'],
  '中': ['ちゅう', 'じゅう', 'なか'],
  '国': ['こく', 'ごく', 'くに'],
  '語': ['ご', 'かた'],
  '何': ['なん', 'なに'],
  '時': ['じ', 'とき', 'どき'],
  '日': ['にち', 'じつ', 'び', 'ひ', 'か', 'に'],
  '月': ['げつ', 'がつ', 'つき'],
  '年': ['ねん', 'とし'],
  '週': ['しゅう'],
  '行': ['こう', 'ぎょう', 'い', 'おこな', 'ゆ'],
  '来': ['らい', 'き', 'く', 'こ'],
  '帰': ['き', 'かえ'],
  '見': ['けん', 'み'],
  '聞': ['ぶん', 'き'],
  '読': ['どく', 'よ'],
  '書': ['しょ', 'か'],
  '話': ['わ', 'はな'],
  '買': ['ばい', 'か'],
  '食': ['しょく', 'た', 'く'],
  '飲': ['いん', 'の'],
  '休': ['きゅう', 'やす'],
  '出': ['しゅつ', 'しゅっ', 'で', 'だ'],
  '入': ['にゅう', 'はい', 'い'],
  '車': ['しゃ', 'くるま'],
  '電': ['でん'],
  '駅': ['えき'],
  '新': ['しん', 'あたら'],
  '古': ['こ', 'ふる'],
  '高': ['こう', 'たか'],
  '安': ['あん', 'やす'],
  '友': ['ゆう', 'とも'],
  '人': ['じん', 'にん', 'ひと', 'びと', 'り'],
  '名': ['めい', 'みょう', 'な'],
  '前': ['ぜん', 'まえ'],
  '後': ['ご', 'こう', 'あと', 'うしろ'],
  '午': ['ご'],
  '朝': ['ちょう', 'あさ'],
  '昼': ['ちゅう', 'ひる'],
  '晩': ['ばん'],
  '夜': ['や', 'よる'],
  '父': ['ちち', 'とう'],
  '母': ['はは', 'かあ'],
  '子': ['し', 'こ'],
  '男': ['おとこ', 'だん'],
  '女': ['おんな', 'じょ'],
  '犬': ['いぬ'],
  '猫': ['ねこ'],
  '魚': ['さかな'],
  '肉': ['にく'],
  '水': ['みず', 'すい'],
  '火': ['か', 'ひ', 'び'],
  '木': ['もく', 'き'],
  '金': ['かね', 'きん'],
  '土': ['ど', 'つち'],
  '山': ['さん', 'やま'],
  '川': ['かわ', 'がわ'],
  '田': ['た', 'だ'],
  '口': ['くち', 'ぐち', 'こう'],
  '手': ['て', 'しゅ'],
  '足': ['あし', 'そく'],
  '目': ['め', 'もく'],
  '耳': ['みみ', 'じ'],
  '花': ['はな', 'か'],
  '雨': ['あめ', 'あま', 'う'],
  '天': ['てん', 'あま'],
  '気': ['き'],
  '多': ['おお', 'た'],
  '少': ['すこ', 'すく', 'しょう'],
  '上': ['うえ', 'じょう', 'あ', 'うわ'],
  '下': ['した', 'か', 'げ', 'くだ', 'さ'],
  '左': ['ひだり', 'さ'],
  '右': ['みぎ', 'う', 'ゆう'],
  '外': ['そと', 'がい'],
  '内': ['うち', 'ない'],
  '東': ['ひがし', 'とう'],
  '西': ['にし', 'せい', 'さい'],
  '南': ['みなみ', 'なん'],
  '北': ['きた', 'ほく'],
  '病': ['びょう'],
  '院': ['いん'],
  '銀': ['ぎん'],
  '究': ['きゅう'],
  '研': ['けん'],
  '校': ['こう', 'っこう'],
  '教': ['きょう', 'おし'],
  '文': ['ぶん', 'もん'],
  '地': ['ち', 'じ'],
  '図': ['ず', 'と'],
  '万': ['まん', 'ばん'],
  '百': ['ひゃく', 'びゃく', 'ぴゃく'],
  '千': ['せん', 'ぜん'],
  '円': ['えん'],
  '歳': ['さい', 'せい'],
  '物': ['もの', 'ぶつ', 'もつ'],
  '毎': ['まい'],
  '半': ['はん'],
  '空': ['そら', 'くう'],
  '道': ['みち', 'どう'],
  '林': ['はやし', 'りん'],
  '森': ['もり', 'しん'],
  '海': ['うみ', 'かい'],
  '化': ['か', 'け'],
  '工': ['こう'],
  '作': ['つく', 'さく'],
  '館': ['かん'],
  '所': ['ところ', 'しょ', 'じょ'],
  '室': ['しつ'],
  '持': ['も', 'じ'],
  '待': ['ま', 'たい'],
  '使': ['つか', 'し'],
  '強': ['つよ', 'きょう'],
  '勉': ['べん'],
  '習': ['なら', 'しゅう'],
  '旅': ['りょ', 'たび'],
  '曜': ['よう'],
  '親': ['おや', 'しん'],
  '切': ['き', 'せつ'],
  '英': ['えい'],
  '店': ['みせ', 'てん'],
  '茶': ['ちゃ', 'さ'],
  '動': ['うご', 'どう'],
  '送': ['おく', 'そう'],
  '配': ['はい', 'ぱい', 'くば'],
  '薬': ['くすり', 'やく'],
  '急': ['いそ', 'きゅう'],
  '乗': ['の', 'じょう'],
  '降': ['お', 'ふ', 'こう'],
  '開': ['あ', 'ひら', 'かい'],
  '閉': ['し', 'と', 'へい'],
  '返': ['かえ', 'へん'],
  '借': ['か', 'しゃく', 'しゃっ'],
  '貸': ['か', 'たい'],
  '通': ['とお', 'かよ', 'つう'],
  '死': ['し'],
  '意': ['い'],
  '味': ['あじ', 'み'],
  '考': ['かんが', 'こう'],
  '思': ['おも', 'し'],
  '知': ['し', 'ち'],
  '同': ['おな', 'どう'],
  '仕': ['つか', 'し', 'じ'],
  '事': ['こと', 'ごと', 'じ'],
  '業': ['ぎょう', 'ごう'],
  '音': ['おと', 'おん'],
  '楽': ['たの', 'がく', 'らく'],
  '歌': ['うた', 'か'],
  '写': ['うつ', 'しゃ'],
  '真': ['ま', 'しん'],
  '画': ['え', 'が', 'かく'],
  '映': ['うつ', 'えい'],
  '宿': ['やど', 'しゅく'],
  '題': ['だい'],
  '春': ['はる', 'しゅん'],
  '夏': ['なつ', 'か'],
  '秋': ['あき', 'しゅう'],
  '冬': ['ふゆ', 'とう'],
  '風': ['かぜ', 'ふう'],
  '寒': ['さむ', 'かん'],
  '暑': ['あつ', 'しょ'],
  '重': ['おも', 'じゅう'],
  '軽': ['かる', 'けい'],
  '暗': ['くら', 'あん'],
  '広': ['ひろ', 'こう'],
  '低': ['ひく', 'てい'],
  '弱': ['よわ', 'じゃく'],
  '良': ['よ', 'りょう'],
  '試': ['ため', 'し'],
  '験': ['けん', 'げん'],
  '説': ['せつ'],
  '明': ['あか', 'あ', 'めい'],
  '言': ['い', 'げん', 'ご'],
  '伝': ['つた', 'でん'],
  '体': ['からだ', 'たい'],
  '頭': ['あたま', 'とう'],
  '顔': ['かお', 'がん'],
  '首': ['くび', 'しゅ'],
  '骨': ['ほね', 'こつ'],
  '毛': ['け', 'もう'],
  '赤': ['あか', 'せき'],
  '青': ['あお', 'せい'],
  '白': ['しろ', 'はく'],
  '黒': ['くろ', 'こく'],
  '自': ['みずか', 'じ', 'し'],
  '由': ['よし', 'ゆう', 'ゆ'],
  '運': ['はこ', 'うん'],
  '転': ['ころ', 'てん'],
  '発': ['はつ', 'ぱつ', 'はっ', 'ぱっ'],
  '売': ['う', 'ばい'],
  '機': ['き'],
  '冷': ['つめ', 'ひ', 'れい'],
  '温': ['あたた', 'おん'],
  '料': ['りょう'],
  '無': ['な', 'む'],
  '提': ['てい'],
  '供': ['とも', 'ども', 'きょう'],
  '能': ['のう'],
  '平': ['ひら', 'たいら', 'へい'],
  '完': ['かん'],
  '成': ['せい'],
  '精': ['せい'],
  '神': ['かみ', 'がみ', 'しん'],
  '受': ['う', 'じゅ'],
  '継': ['つ', 'けい'],
  '相': ['あい', 'そう'],
  '的': ['てき'],
  '方': ['かた', 'ほう'],
  '法': ['ほう', 'ぽう', 'はっ', 'ぽう'],
  '必': ['ひつ', 'ひっ'],
  '要': ['い', 'よう'],
  '係': ['かか', 'けい'],
  '影': ['かげ', 'えい'],
  '響': ['ひび', 'きょう'],
  '功': ['こう'],
  '失': ['うしな', 'しつ', 'しっ'],
  '敗': ['はい', 'ぱい'],
  '経': ['けい'],
  '識': ['しき'],
  '力': ['ちから', 'りょく', 'りき'],
  '努': ['つと', 'ど'],
  '解': ['と', 'かい'],
  '決': ['き', 'けつ', 'けっ'],
  '情': ['なさけ', 'じょう'],
  '報': ['むく', 'ほう'],
  '連': ['つ', 'れん'],
  '絡': ['らく'],
  '談': ['だん'],
  '調': ['しら', 'ちょう'],
  '査': ['さ'],
  '確': ['たし', 'かく'],
  '認': ['みと', 'にん'],
  '参': ['まい', 'さん'],
  '加': ['くわ', 'か'],
  '反': ['はん'],
  '対': ['たい'],
  '賛': ['さん'],
  '可': ['か'],
  '増': ['ふ', 'ま', 'ぞう'],
  '減': ['へ', 'げん'],
  '展': ['てん'],
  '歩': ['ある', 'あゆ', 'ほ', 'ぽ'],
  '統': ['とう'],
  '慣': ['な', 'かん'],
  '態': ['たい'],
  '度': ['ど']
};

const partitionCache = new Map<string, string[]>();

function findBestFuriganaPartition(kanjiString: string, readingString: string): string[] {
  const K = kanjiString.length;
  if (K === 0) return [];
  if (K === 1) return [readingString];

  const cacheKey = `${kanjiString}|${readingString}`;
  if (partitionCache.has(cacheKey)) {
    return partitionCache.get(cacheKey)!;
  }

  // Safety threshold to avoid exponential backtracking on long compounds
  if (K > 5) {
    const result: string[] = [];
    const partLen = Math.max(1, Math.round(readingString.length / K));
    for (let i = 0; i < K; i++) {
      if (i === K - 1) {
        result.push(readingString.slice(i * partLen));
      } else {
        result.push(readingString.slice(i * partLen, (i + 1) * partLen));
      }
    }
    partitionCache.set(cacheKey, result);
    return result;
  }

  // Helper to get common readings
  const getReadings = (char: string): string[] => {
    if (!/[\u4e00-\u9faf]/.test(char)) {
      return [char];
    }
    return KANJI_COMMON_READINGS[char] || [];
  };

  let bestPartition: string[] | null = null;
  let bestScore = -Infinity;

  function backtrack(charIndex: number, currentStrIndex: number, currentPartition: string[], currentScore: number) {
    if (charIndex === K) {
      if (currentStrIndex === readingString.length) {
        if (currentScore > bestScore) {
          bestScore = currentScore;
          bestPartition = [...currentPartition];
        }
      }
      return;
    }

    const remainingChars = K - charIndex;
    const maxLen = readingString.length - currentStrIndex - remainingChars + 1;

    for (let len = 1; len <= maxLen; len++) {
      const part = readingString.slice(currentStrIndex, currentStrIndex + len);
      const kanjiChar = kanjiString[charIndex];
      const isKanjiChar = /[\u4e00-\u9faf]/.test(kanjiChar);
      const knownReadings = getReadings(kanjiChar);

      let score = 0;
      if (!isKanjiChar) {
        if (part === kanjiChar) {
          score = 50;
        } else {
          score = -50;
        }
      } else {
        if (knownReadings.includes(part)) {
          score = 15;
        } else if (knownReadings.some(r => r.startsWith(part) || part.startsWith(r))) {
          score = 3;
        } else {
          if (len === 1 || len === 2) {
            score = 1;
          } else if (len === 3) {
            score = 0;
          } else {
            score = -5;
          }
        }
      }

      backtrack(
        charIndex + 1,
        currentStrIndex + len,
        [...currentPartition, part],
        currentScore + score
      );
    }
  }

  backtrack(0, 0, [], 0);

  let finalResult: string[];
  if (bestPartition) {
    finalResult = bestPartition;
  } else {
    // Fallback: split proportionally
    const result: string[] = [];
    const partLen = Math.max(1, Math.round(readingString.length / K));
    for (let i = 0; i < K; i++) {
      if (i === K - 1) {
        result.push(readingString.slice(i * partLen));
      } else {
        result.push(readingString.slice(i * partLen, (i + 1) * partLen));
      }
    }
    finalResult = result;
  }

  partitionCache.set(cacheKey, finalResult);
  return finalResult;
}

interface TextToken {
  type: 'kanji' | 'kana';
  text: string;
  reading?: string;
}

function tokenizeWithFurigana(kanjiString: string = '', readings: string[] = []): TextToken[] {
  const safeStr = kanjiString || '';
  const safeReadings = readings || [];
  const tokens: TextToken[] = [];
  for (let i = 0; i < safeStr.length; i++) {
    const char = safeStr[i];
    const isKanji = /[\u4e00-\u9faf]/.test(char);
    const reading = safeReadings[i] || '';
    
    if (isKanji) {
      tokens.push({ type: 'kanji', text: char, reading });
    } else {
      const lastToken = tokens[tokens.length - 1];
      if (lastToken && lastToken.type === 'kana') {
        lastToken.text = (lastToken.text || '') + char;
      } else {
        tokens.push({ type: 'kana', text: char });
      }
    }
  }
  return tokens;
}

export interface VocabModeSettings {
  showFurigana: boolean;
  showExampleFurigana: boolean;
  showPitchAccent: boolean;
  showRomaji: boolean;
  autoAdvance: boolean;
  studyDirection: 'JP_VI' | 'VI_JP';
}

// Mặc định: ẩn những gì làm lộ đáp án của chế độ đó, hiện những gì giúp hiểu ngữ cảnh.
export const VOCAB_MODE_DEFAULTS: Record<'flashcard' | 'quiz' | 'cram' | 'conjugate' | 'sentence' | 'write' | 'dokkai' | 'shadowing', VocabModeSettings> = {
  // Lật thẻ: mặt trước chỉ có chữ để tự nhớ cách đọc; lật thẻ mới thấy đọc/nghĩa.
  flashcard: { showFurigana: false, showExampleFurigana: true, showPitchAccent: false, showRomaji: false, autoAdvance: false, studyDirection: 'JP_VI' },
  // Trắc nghiệm: furigana của từ sẽ lộ đáp án câu hỏi cách đọc.
  quiz: { showFurigana: false, showExampleFurigana: true, showPitchAccent: false, showRomaji: false, autoAdvance: false, studyDirection: 'JP_VI' },
  // Luyện gõ: ẩn mọi furigana (kể cả câu ví dụ) vì đáp án chính là cách đọc; gõ đúng tự chuyển.
  cram: { showFurigana: false, showExampleFurigana: false, showPitchAccent: false, showRomaji: false, autoAdvance: true, studyDirection: 'JP_VI' },
  // Chia từ: bài tập tự chứa dữ liệu động từ riêng, không dùng furigana của thẻ.
  conjugate: { showFurigana: false, showExampleFurigana: false, showPitchAccent: false, showRomaji: false, autoAdvance: false, studyDirection: 'JP_VI' },
  // Điền từ (vào câu ví dụ): ẩn furigana câu ví dụ (đó là đáp án).
  sentence: { showFurigana: false, showExampleFurigana: false, showPitchAccent: false, showRomaji: false, autoAdvance: false, studyDirection: 'JP_VI' },
  // Viết Hán (tab Kanji): đề là hiragana, đáp án là chữ Hán nên ẩn furigana.
  write: { showFurigana: false, showExampleFurigana: false, showPitchAccent: false, showRomaji: false, autoAdvance: false, studyDirection: 'JP_VI' },
  // Đọc hiểu: hiện furigana để đọc trôi chảy.
  dokkai: { showFurigana: true, showExampleFurigana: true, showPitchAccent: false, showRomaji: false, autoAdvance: false, studyDirection: 'JP_VI' },
  // Ghép câu (nghe – nói theo): cần cách đọc và trọng âm.
  shadowing: { showFurigana: true, showExampleFurigana: true, showPitchAccent: true, showRomaji: false, autoAdvance: false, studyDirection: 'JP_VI' },
};

export const getVocabModeSettings = (mode: 'flashcard' | 'quiz' | 'cram' | 'conjugate' | 'sentence' | 'write' | 'dokkai' | 'shadowing'): VocabModeSettings => {
  try {
    const saved = localStorage.getItem(`jlpt_vocab_mode_settings_${mode}`);
    if (saved) {
      return { ...VOCAB_MODE_DEFAULTS[mode], ...JSON.parse(saved) };
    }
  } catch {}
  return VOCAB_MODE_DEFAULTS[mode];
};

export const saveVocabModeSettings = (mode: 'flashcard' | 'quiz' | 'cram' | 'conjugate' | 'sentence' | 'write' | 'dokkai' | 'shadowing', settings: Partial<VocabModeSettings>) => {
  try {
    const current = getVocabModeSettings(mode);
    const updated = { ...current, ...settings };
    localStorage.setItem(`jlpt_vocab_mode_settings_${mode}`, JSON.stringify(updated));
  } catch {}
};

// ?mode=quiz (vd. nút "Ôn từ vựng 5 phút") mở thẳng chế độ đó.
const URL_VOCAB_MODE = () => {
  const m = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('mode') : null;
  return (['flashcard', 'quiz', 'cram', 'conjugate', 'sentence', 'write', 'dokkai', 'shadowing'] as const).find(x => x === m);
};

/** Meaning shown as a quiz option: without the "· thể từ điển: …" note, which would give the word away. */
const quizMeaning = (m: string) => (m || '').replace(/\s*·\s*thể từ điển:.*$/u, '').trim();
/** The core sense of a meaning ("đi / đến / ở"), to keep two words with the same sense out of one question. */
const meaningCore = (m: string) => quizMeaning(m).split(/[(（]/)[0].trim().toLowerCase();

export default function VocabularyPractice({ userProfile, updateProfile, onEarnXp, initialLevel, kanjiMode, myMode, keigoMode, onItemChange }: VocabularyPracticeProps) {
  // Mục tiêu "Công sở": tab Từ vựng mở bộ từ công sở thay cho bộ từ JLPT (link theo cấp /jlpt/:level vẫn mở JLPT).
  const businessMode = !kanjiMode && !myMode && !keigoMode && !initialLevel && userProfile.studyTrack === 'business';
  // Bộ riêng không thuộc cấp JLPT: không lọc theo cấp, không ghi đè vị trí học Tango.
  const deckMode = businessMode || !!keigoMode;
  const [vocabData, setVocabData] = useState<VocabularyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);



  useEffect(() => {
    let isMounted = true;
    let cleanup = () => {};
    const fetchVocabularies = async () => {
      if (myMode) {
        const load = () => {
          const names = new Map(getStoredNotebooks().map(n => [n.id, n.name]));
          const items = getStoredWords().filter(w => !w.id.startsWith('init_')).map((w): VocabularyItem => sanitizeVocabItem({
            id: `my_${w.id}`, kanji: w.kanji, hiragana: w.furigana || w.kanji, romaji: w.romaji, meaning: w.meaning,
            hanViet: w.hanViet || getHanViet(w.kanji || ''), exampleSentence: w.example || w.kanji, exampleTranslation: w.exampleMeaning || '',
            notes: w.note || undefined, level: (w.level || 'N5') as JLPTLevel, curriculum: 'tango',
            lessonId: `my_${w.notebookId}`, lessonName: names.get(w.notebookId) || 'Sổ tay của tôi',
          } as VocabularyItem));
          if (isMounted) { setVocabData(items); setLoading(false); }
        };
        load();
        window.addEventListener('saved_words_updated', load);
        cleanup = () => window.removeEventListener('saved_words_updated', load);
        return;
      }
      if (keigoMode) {
        const { KEIGO_VOCABULARY } = await import('../data/keigoVocab');
        if (isMounted) { setVocabData(KEIGO_VOCABULARY.map(v => sanitizeVocabItem(v))); setLoading(false); }
        return;
      }
      if (businessMode) {
        const { BUSINESS_VOCABULARY } = await import('../data/businessVocab');
        if (isMounted) { setVocabData(BUSINESS_VOCABULARY.map(v => sanitizeVocabItem({ ...v, hanViet: getHanViet(v.kanji) }))); setLoading(false); }
        return;
      }
      if (kanjiMode) {
        const r = await safeFetchJson<KanjiRow[]>('/api/kanji-master');
        const ok = r.ok && Array.isArray(r.data);
        if (isMounted) { setVocabData(ok ? kanjiRowsToVocab(r.data!).map(v => sanitizeVocabItem(v)) : []); setLoadError(!ok); setLoading(false); }
        return;
      }
      try {
        // The open level first (about a third of the list), then the other levels in the background:
        // SRS due words, the kanji family popup and jump-to-word look across every level.
        const first = /^N[1-5]$/.test(levelFilter) ? levelFilter : '';
        const result = await safeFetchJson<VocabularyItem[]>(first ? `/api/vocabularies?level=${first}` : '/api/vocabularies');
        // An empty level (no N2/N1 words yet) is a valid answer: the other levels still come below.
        if (isMounted && result.ok && Array.isArray(result.data) && (result.data.length > 0 || first)) {
          setVocabData(result.data.map(v => sanitizeVocabItem(v)));
          setLoading(false);
          if (first) {
            const rest = await Promise.all(['N5', 'N4', 'N3', 'N2', 'N1'].filter(l => l !== first)
              .map(l => safeFetchJson<VocabularyItem[]>(`/api/vocabularies?level=${l}`)));
            const more = rest.flatMap(r => (r.ok && Array.isArray(r.data) ? r.data : [])).map(v => sanitizeVocabItem(v));
            if (isMounted && more.length) setVocabData(prev => [...prev, ...more]);
          }
          return;
        }
      } catch {
        // Fallback below
      }

      // High resilience fallback: full static dataset (loaded only when the API fails, ~2.5 MB).
      const { VOCABULARY_DATA } = await import('../data');
      if (isMounted) {
        const fallbackList: VocabularyItem[] = VOCABULARY_DATA.map(v => sanitizeVocabItem({
          ...v,
          hanViet: v.hanViet || getHanViet(v.kanji || '')
        }));
        setVocabData(fallbackList);
        setLoading(false);
      }
    };

    // Offline, the static lists cannot be downloaded either: show the retry screen, not an endless spinner.
    fetchVocabularies().catch(() => { if (isMounted) { setLoadError(true); setLoading(false); } });
    return () => {
      isMounted = false;
      cleanup();
    };
  }, [kanjiMode, myMode, businessMode, keigoMode, reloadKey]);


  const { user } = useAuth();

  // Level filter state - initialized from last saved position if authenticated
  const [levelFilter, setLevelFilter] = useState<string>(() => {
    if (initialLevel) return initialLevel;
    // The saved target level wins; a lastPosition from another level must not override it.
    return userProfile?.targetLevel || 'N4';
  });

  // Chỉ còn giáo trình Tango 1500
  const selectedCurriculum = 'tango' as const;

  // App States
  const [currentIndex, setCurrentIndex] = useState(0);
  const [cardSlideDirection, setCardSlideDirection] = useState(1);
  const reduceCardMotion = useReducedMotion();
  const [selectedMode, setSelectedMode] = useState<'flashcard' | 'quiz' | 'cram' | 'conjugate' | 'sentence' | 'write' | 'dokkai' | 'shadowing'>(() => {
    const urlMode = URL_VOCAB_MODE();
    if (urlMode) return urlMode;
    if (!user) return 'flashcard';
    const pos = userProfile?.lastPosition;
    if (pos?.tab === 'vocabulary' && pos.mode) {
      return pos.mode as any;
    }
    return 'flashcard';
  });

  // Filter vocab by selected level & selected curriculum
  const filteredVocab = useMemo(() => {
    const list = vocabData.filter(v => {
      const matchLevel = myMode || deckMode || levelFilter === 'ALL' ? true : v.level === levelFilter;
      const matchCurriculum = v.curriculum 
        ? v.curriculum === selectedCurriculum 
        : (selectedCurriculum === 'tango' ? v.id.startsWith('v_tango') : !v.id.startsWith('v_tango'));
      return matchLevel && matchCurriculum;
    });

    const levelOrderMap: Record<string, number> = { N5: 1, N4: 2, N3: 3, N2: 4, N1: 5 };
    return [...list].sort((a, b) => {
      const lvlA = levelOrderMap[a.level] || 99;
      const lvlB = levelOrderMap[b.level] || 99;
      if (lvlA !== lvlB) return lvlA - lvlB;

      if (selectedCurriculum === 'tango') {
        const chA = parseInt(a.lessonId?.match(/(?:ch|_c)(\d+)/)?.[1] || '0', 10);
        const chB = parseInt(b.lessonId?.match(/(?:ch|_c)(\d+)/)?.[1] || '0', 10);
        if (chA !== chB) return chA - chB;
        const secA = parseInt(a.lessonId?.match(/(?:sec|_s)(\d+)/)?.[1] || '0', 10);
        const secB = parseInt(b.lessonId?.match(/(?:sec|_s)(\d+)/)?.[1] || '0', 10);
        if (secA !== secB) return secA - secB;
        return (a.originalNumber || 0) - (b.originalNumber || 0);
      }

      const numA = parseInt(a.lessonId?.match(/\d+/)?.[0] || '0', 10);
      const numB = parseInt(b.lessonId?.match(/\d+/)?.[0] || '0', 10);
      if (numA !== numB) return numA - numB;

      const idA = parseInt(String(a.id || '').replace(/\D/g, '') || '0', 10);
      const idB = parseInt(String(b.id || '').replace(/\D/g, '') || '0', 10);
      return idA - idB;
    });
  }, [vocabData, levelFilter, selectedCurriculum]);
  
  // Lessons group
  // SRS due items should include any studied item within the allowed target levels
  // Kanji: các chế độ luyện tách mỗi chữ thành từng từ (id …_wN) nhưng lịch ôn tính theo chữ.
  const srsKey = (v: { id: string }) => (kanjiMode ? v.id.replace(/_w\d+$/, '') : v.id);
  // Đến hạn tính trên cả bộ đang mở (mọi cấp, mọi giáo trình) để khớp số đếm ở thanh SRS trên điện thoại.
  const srsDueItems = useMemo(() => {
    const now = new Date();
    return vocabData.filter(v => {
      const s = userProfile.vocabStatus[v.id] as any;
      if (s && typeof s === 'object' && s.nextReviewDate) {
        return new Date(s.nextReviewDate) <= now;
      }
      return false;
    });
  }, [vocabData, userProfile.vocabStatus]);

  const hardItems = useMemo(() => hardWords(vocabData, userProfile.vocabStatus), [vocabData, userProfile.vocabStatus]);
  const [hardSession, setHardSession] = useState(false); // phiên ôn đang mở là "Từ khó", không phải từ đến hạn

  // SRS tự động (công tắc SRS): bật + có từ đến hạn thì vào phiên ôn một lần mỗi lần mở trang; tắt thì thoát phiên.
  const [srsOn] = useSrsAuto();
  const srsAutoStarted = useRef(false);
  useEffect(() => {
    if (!srsOn) { srsAutoStarted.current = false; if (!hardSession) setIsSrsReviewActive(false); return; }
    if (srsAutoStarted.current || srsDueItems.length === 0) return;
    srsAutoStarted.current = true;
    setIsSrsReviewActive(true);
  }, [srsOn, srsDueItems.length]);

  const QUIZ_PRAISES = [
    '🎉 Đỉnh nóc kịch trần bay phấp phới! Não bộ siêu cấp N1!',
    '⚡ Quá chuẩn! Người Nhật nghe xong cũng phải gật gù bái phục!',
    '🌟 10 điểm không có nhưng! Tốc độ phản xạ như chớp giật!',
    '🔥 Trí nhớ đỉnh cao, xứng danh cao thủ tiếng Nhật số 1!',
    '👑 Tuyệt cú mèo! Não nhảy số nhanh hơn cả tàu Shinkansen!',
    '🏆 Chuẩn không cần chỉnh! Một phát ăn ngay, đỉnh của chóp!'
  ];

  const QUIZ_ROASTS = [
    '😅 Úi chà, chọn câu này thì người Nhật nghe xong cũng sang chấn tâm lý luôn đấy!',
    '🥶 Sai rồi đồng chí ơi! Học hành kiểu này qua Tokyo khéo đi lạc tới Bắc Cực!',
    '🎯 Khai thật đi, tổ tiên mách bảo nhầm địa chỉ đúng không?',
    '💀 Sai bét nhè! Mau uống hớp nước lọc cho tỉnh táo rồi làm lại nào!',
    '🍵 Ây da, chọn đáp án này thì thầy cô khóc thét trong góc phòng!',
    '👀 Khoanh bừa lộ liễu quá nha! Hãy nhìn kỹ lại từ vựng nào!'
  ];

  const [quizFeedbackMessage, setQuizFeedbackMessage] = useState<string>('');

  const baseLessons = useMemo(() => {
    const levelOrder: Record<string, number> = { N5: 1, N4: 2, N3: 3, N2: 4, N1: 5 };
    const uniqueIds = Array.from(new Set(filteredVocab.map(v => v.lessonId)));
    return uniqueIds.map((id: string) => {
      const firstMatch = filteredVocab.find(v => v.lessonId === id);
      // Extract lesson number properly: look for number after mn or at end, or from lessonName
      let lessonNumber: number | null = null;
      if (firstMatch?.lessonName) {
        const nameMatch = firstMatch.lessonName.match(/(?:bài|lesson)\s*(\d+)/i);
        if (nameMatch) lessonNumber = parseInt(nameMatch[1], 10);
      }
      if (lessonNumber === null) {
        const idClean = id.replace(/^[nN]\d+[_/]/i, '');
        const idMatch = idClean.match(/(\d+)/);
        if (idMatch) lessonNumber = parseInt(idMatch[1], 10);
      }
      return { 
        id, 
        name: firstMatch?.lessonName || 'Bài học từ vựng',
        lessonTitleJp: firstMatch?.lessonTitleJp,
        level: firstMatch?.level || 'N4',
        lessonNumber,
        chapter: firstMatch?.chapter,
        section: firstMatch?.section
      };
    }).sort((a, b) => {
      const levelA = levelOrder[a.level] || 99;
      const levelB = levelOrder[b.level] || 99;
      if (levelA !== levelB) return levelA - levelB;
      if (selectedCurriculum === 'tango') {
        const chA = parseInt(a.id.match(/(?:ch|_c)(\d+)/)?.[1] || '0', 10);
        const chB = parseInt(b.id.match(/(?:ch|_c)(\d+)/)?.[1] || '0', 10);
        if (chA !== chB) return chA - chB;
        const secA = parseInt(a.id.match(/(?:sec|_s)(\d+)/)?.[1] || '0', 10);
        const secB = parseInt(b.id.match(/(?:sec|_s)(\d+)/)?.[1] || '0', 10);
        return secA - secB;
      }
      if (a.lessonNumber !== null && b.lessonNumber !== null) {
        return a.lessonNumber - b.lessonNumber;
      }
      if (a.lessonNumber !== null) return -1;
      if (b.lessonNumber !== null) return 1;
      return a.name.localeCompare(b.name, undefined, { numeric: true });
    });
  }, [filteredVocab, selectedCurriculum]);
  
  const [srsActiveSessionItems, setSrsActiveSessionItems] = useState<VocabularyItem[] | null>(null);
  const [isSrsReviewActive, setIsSrsReviewActive] = useState(false);

  const lessons = baseLessons;

  const [currentLessonIndex, setCurrentLessonIndex] = useState(0);
  const [isQuickLessonSelectorOpen, setIsQuickLessonSelectorOpen] = useState(false);
  const [quickLessonSearch, setQuickLessonSearch] = useState('');

  // Map counts per lesson for quick reference
  const lessonVocabCountMap = useMemo(() => {
    const counts: Record<string, { total: number; learned: number }> = {};
    filteredVocab.forEach(v => {
      if (!counts[v.lessonId]) {
        counts[v.lessonId] = { total: 0, learned: 0 };
      }
      counts[v.lessonId].total++;
      if (practicedStatus(userProfile.vocabStatus?.[v.id])) {
        counts[v.lessonId].learned++;
      }
    });
    return counts;
  }, [filteredVocab, userProfile.vocabStatus]);

  // Filter lessons for quick picker
  const quickFilteredLessons = useMemo(() => {
    if (!quickLessonSearch.trim()) return lessons;
    const q = quickLessonSearch.toLowerCase().trim();
    return lessons.filter((l, i) => 
      String(i + 1) === q || // số "Bài N" hiển thị trong ô chọn bài
      l.name.toLowerCase().includes(q) || 
      (l.lessonNumber !== null && l.lessonNumber.toString().includes(q)) ||
      (l.lessonTitleJp && l.lessonTitleJp.toLowerCase().includes(q))
    );
  }, [lessons, quickLessonSearch]);

  // Reset currentLessonIndex when lessons change or levelFilter changes ONLY if already restored and index out of bounds
  useEffect(() => {
    if (isRestoredRef.current && currentLessonIndex >= lessons.length && lessons.length > 0) {
      setCurrentLessonIndex(0);
      setCurrentIndex(0);
    }
  }, [lessons.length, currentLessonIndex]);

  // Safely restore or set current indices on initial load
  const isRestoredRef = useRef(false);
  const { lessonId: routeLessonId } = useParams<{ lessonId?: string }>();

  useEffect(() => {
    if (isRestoredRef.current || lessons.length === 0 || lessons[0]?.id === 'default') return;

    // Liên kết trực tiếp /tango/:lessonId mở đúng bài đó.
    const routeIdx = routeLessonId ? lessons.findIndex(l => l.id === routeLessonId) : -1;
    if (routeIdx !== -1) {
      setCurrentLessonIndex(routeIdx);
      setCurrentIndex(0);
      isRestoredRef.current = true;
      return;
    }

    if (!user) {
      setCurrentLessonIndex(0);
      setCurrentIndex(0);
      setSelectedMode(URL_VOCAB_MODE() || 'flashcard');
      isRestoredRef.current = true;
      return;
    }

    const pos = userProfile?.lastPosition?.tab === 'vocabulary' && (!userProfile.lastPosition.level || userProfile.lastPosition.level === userProfile.targetLevel)
      ? userProfile.lastPosition : null;

    if (pos) {
      if (pos.level && pos.level !== levelFilter) {
        setLevelFilter(pos.level);
        return;
      }

      if (pos.lessonId) {
        const idx = lessons.findIndex(l => l.id === pos.lessonId);
        if (idx !== -1) {
          setCurrentLessonIndex(idx);
        }
      }
      if (pos.itemIndex !== undefined && pos.itemIndex >= 0) {
        setCurrentIndex(pos.itemIndex);
      }
      if (pos.mode && !URL_VOCAB_MODE()) {
        setSelectedMode(pos.mode as any);
      }
      isRestoredRef.current = true;
      return;
    }

    const levelPrefix = (userProfile?.targetLevel || 'N5').toLowerCase() + '_';
    const levelIdx = lessons.findIndex(l => l.id.startsWith(levelPrefix));
    if (levelIdx !== -1) {
      setCurrentLessonIndex(levelIdx);
    } else {
      setCurrentLessonIndex(0);
    }
    setCurrentIndex(0);
    isRestoredRef.current = true;
  }, [lessons, levelFilter, userProfile?.lastPosition, user]);

  // When targetLevel manually changes
  const prevTargetLevelRef = useRef(userProfile.targetLevel);
  const skipPositionSaveRef = useRef(false);
  useEffect(() => {
    if (prevTargetLevelRef.current !== userProfile.targetLevel) {
      prevTargetLevelRef.current = userProfile.targetLevel;
      skipPositionSaveRef.current = true;
      setIsSrsReviewActive(false);
      setLevelFilter(userProfile.targetLevel);
      const levelPrefix = userProfile.targetLevel.toLowerCase() + '_';
      const levelIdx = lessons.findIndex(l => l.id.startsWith(levelPrefix));
      if (levelIdx !== -1) {
        setCurrentLessonIndex(levelIdx);
      } else {
        setCurrentLessonIndex(0);
      }
      setCurrentIndex(0);
    }
  }, [userProfile.targetLevel, lessons]);

  const currentLesson = isSrsReviewActive && hardSession
    ? { id: 'HARD_REVIEW', name: 'Từ khó của bạn', lessonTitleJp: '復習', lessonNumber: null, level: userProfile.targetLevel }
    : isSrsReviewActive
    ? { id: 'SRS_REVIEW', name: 'Ôn tập SRS (' + srsDueItems.length + ')', lessonTitleJp: '復習', lessonNumber: null, level: userProfile.targetLevel }
    : (lessons[currentLessonIndex] || { id: 'default', name: 'Trống', lessonTitleJp: undefined, lessonNumber: null, level: userProfile.targetLevel });

  // Save the last selected lesson ID and sync learning position (for authenticated users)
  useEffect(() => {
    // The business deck is not a JLPT level, so it must not overwrite the saved Tango position.
    if (!user || !isRestoredRef.current || deckMode) return;
    // Right after a target-level change the lesson is still from the old level; don't save it.
    if (skipPositionSaveRef.current) { skipPositionSaveRef.current = false; return; }
    if (currentLesson && currentLesson.id && currentLesson.id !== 'SRS_REVIEW' && currentLesson.id !== 'default') {
      const currentLevel = currentLesson.level || levelFilter || userProfile.targetLevel;
      localStorage.setItem(`last_lesson_id_${currentLevel}`, currentLesson.id);

      // Save learning position to user profile for cross-device sync
      updateProfile({
        lastPosition: {
          tab: 'vocabulary',
          level: currentLevel as any,
          lessonId: currentLesson.id,
          lessonName: currentLesson.name,
          itemIndex: currentIndex,
          mode: selectedMode,
          timestamp: new Date().toISOString()
        }
      });
    }
  }, [currentLesson?.id, currentIndex, selectedMode, levelFilter, userProfile.targetLevel, user]);

  const baseLessonItems = useMemo(() => {
    if (isSrsReviewActive) {
      return srsActiveSessionItems || srsDueItems;
    }
    return filteredVocab.filter(v => v.lessonId === currentLesson.id as string);
  }, [isSrsReviewActive, srsActiveSessionItems, srsDueItems, filteredVocab, currentLesson.id]);
  // Kanji: thẻ lật/danh sách gộp theo chữ; các chế độ luyện chạy qua từng từ (mỗi từ một câu ví dụ).
  const lessonItems = useMemo(
    () => kanjiMode && selectedMode !== 'flashcard' ? expandKanjiWords(baseLessonItems) : baseLessonItems,
    [kanjiMode, selectedMode, baseLessonItems]);

  // Preload every illustration of the active deck so card flips never flash an
  // empty frame while the file is fetched on first access.
  useEffect(() => {
    preloadVocabularyIllustrations(baseLessonItems as VocabularyItem[]);
  }, [baseLessonItems]);

  useEffect(() => {
    if (isSrsReviewActive) {
      if (!srsActiveSessionItems || srsActiveSessionItems.length === 0) {
        setSrsActiveSessionItems(srsDueItems);
      }
    } else {
      setSrsActiveSessionItems(null);
      setHardSession(false);
    }
  }, [isSrsReviewActive]);

  // Local persistence for Starred words
  const isStarredRef = useRef<Record<string, boolean>>({});
  const [isStarred, setIsStarred] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('jlpt_starred_vocab');
      return saved ? JSON.parse(saved) : {};
    } catch { return {}; }
  });

  isStarredRef.current = isStarred;

  // Intelligent Mode Defaults
  const initialModeSettings = useMemo(() => getVocabModeSettings(selectedMode), [selectedMode]);

  const [showRomaji, setShowRomaji] = useState<boolean>(initialModeSettings.showRomaji);

  const [showFurigana, setShowFurigana] = useState<boolean>(initialModeSettings.showFurigana);

  const [showExampleFurigana, setShowExampleFurigana] = useState<boolean>(initialModeSettings.showExampleFurigana);

  const [showPitchAccent, setShowPitchAccent] = useState<boolean>(initialModeSettings.showPitchAccent);

  const [autoAdvance, setAutoAdvance] = useState<boolean>(initialModeSettings.autoAdvance);

  const [expandedWords, setExpandedWords] = useState<Record<string, boolean>>({});

  // Mode specific sub-states
  const [showFlashcardAnswer, setShowFlashcardAnswer] = useState(false);
  const [flashcardView, setFlashcardView] = useState<'word' | 'example'>('word');
  const [studyDirection, setStudyDirection] = useState<'JP_VI' | 'VI_JP'>(initialModeSettings.studyDirection);
  const [flashcardDirection, setFlashcardDirection] = useState<'JP_VI' | 'VI_JP'>(initialModeSettings.studyDirection);
  const [isAutoplay, setIsAutoplay] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const [shuffledIndices, setShuffledIndices] = useState<number[]>([]);

  // Switch mode with smart defaults
  const handleSwitchMode = useCallback((newMode: 'flashcard' | 'quiz' | 'cram' | 'conjugate' | 'sentence' | 'write' | 'dokkai' | 'shadowing') => {
    setSelectedMode(newMode);
    if (kanjiMode) setCurrentIndex(0); // số câu thay đổi khi chuyển giữa thẻ gộp và từng từ
    const cfg = getVocabModeSettings(newMode);
    setShowFurigana(cfg.showFurigana);
    setShowExampleFurigana(cfg.showExampleFurigana);
    setShowPitchAccent(cfg.showPitchAccent);
    setShowRomaji(cfg.showRomaji);
    setAutoAdvance(cfg.autoAdvance);
    setStudyDirection(cfg.studyDirection);
    setFlashcardDirection(cfg.studyDirection);
  }, [kanjiMode]);

  const handleResetModeDefaults = () => {
    const defaults = VOCAB_MODE_DEFAULTS[selectedMode];
    setShowFurigana(defaults.showFurigana);
    setShowExampleFurigana(defaults.showExampleFurigana);
    setShowPitchAccent(defaults.showPitchAccent);
    setShowRomaji(defaults.showRomaji);
    setAutoAdvance(defaults.autoAdvance);
    setStudyDirection(defaults.studyDirection);
    setFlashcardDirection(defaults.studyDirection);
    saveVocabModeSettings(selectedMode, defaults);
  };

  const toggleSetting = (key: keyof VocabModeSettings, value: any) => {
    if (key === 'showFurigana') setShowFurigana(value);
    if (key === 'showExampleFurigana') setShowExampleFurigana(value);
    if (key === 'showPitchAccent') setShowPitchAccent(value);
    if (key === 'showRomaji') setShowRomaji(value);
    if (key === 'autoAdvance') setAutoAdvance(value);
    if (key === 'studyDirection') { setStudyDirection(value); setFlashcardDirection(value); }
    saveVocabModeSettings(selectedMode, { [key]: value });
  };

  const toggleStudyDirection = () => {
    const nextDir = studyDirection === 'JP_VI' ? 'VI_JP' : 'JP_VI';
    toggleSetting('studyDirection', nextDir);
  };

  const [quizQueryType, setQuizQueryType] = useState<'reading' | 'kanji' | 'meaning'>('reading');
  const [quizOptions, setQuizOptions] = useState<string[]>([]);
  const [hiddenOptions, setHiddenOptions] = useState<number[]>([]); // đáp án sai đã bỏ bằng gợi ý 50/50
  const hiddenOptionsRef = useRef<number[]>([]); hiddenOptionsRef.current = hiddenOptions; // phím 1–4 dùng closure cũ
  useEffect(() => setHiddenOptions([]), [quizOptions]);
  const [selectedAnswerIndex, setSelectedAnswerIndex] = useState<number | null>(null);
  const [hasAnswered, setHasAnswered] = useState(false);
  
  const [cramInput, setCramInput] = useState('');
  const [cramHintsUsed, setCramHintsUsed] = useState(0);
  const [cramFeedback, setCramFeedback] = useState<'neutral' | 'correct' | 'wrong'>('neutral');
  const cramInputRef = useRef<HTMLInputElement>(null);

  const [dokkaiOptions, setDokkaiOptions] = useState<string[]>([]);
  const [selectedDokkaiIndex, setSelectedDokkaiIndex] = useState<number | null>(null);
  const [dokkaiHasAnswered, setDokkaiHasAnswered] = useState(false);
  const [showDokkaiTranslation, setShowDokkaiTranslation] = useState(true);

  const [shadowingChips, setShadowingChips] = useState<string[]>([]);
  const [shadowingSelectedIndices, setShadowingSelectedIndices] = useState<number[]>([]);
  const [shadowingIsCorrect, setShadowingIsCorrect] = useState<boolean | null>(null);
  const [isPlayingWave, setIsPlayingWave] = useState(false);
  // Text currently being spoken (null = silent): drives the 'playing' highlight on speaker buttons.
  const [speakingText, setSpeakingText] = useState<string | null>(null);
  const speakCls = speakingText ? ' vocab-audio-playing' : '';
  const speakClassFor = (text: string) => speakingText === text ? speakCls : '';

  const [reactionState, setReactionState] = useState<'neutral' | 'correct' | 'wrong' | 'surrender'>('neutral');
  const [showMascotBubble, setShowMascotBubble] = useState(false);

  // SRS Tab States
  const [activeSubTab, setActiveSubTab] = useState<'lessons' | 'srs'>('lessons');
  const [srsSearchQuery, setSrsSearchQuery] = useState('');
  const [srsFilterStage, setSrsFilterStage] = useState<string>('all');

  // Feedback Modal
  const [showFeedback, setShowFeedback] = useState(false);
  const [feedbackType, setFeedbackType] = useState('spelling');
  const [feedbackText, setFeedbackText] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);

  // Collapsible display settings for mobile responsiveness
  const [showOptions, setShowOptions] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  // Resolve current item
  const getActiveItem = (): VocabularyItem | undefined => {
    if (isShuffle && shuffledIndices.length === lessonItems.length) {
      const idx = shuffledIndices[currentIndex];
      return lessonItems[idx];
    }
    return lessonItems[currentIndex];
  };
  const currentItem = getActiveItem();
  // A word without kanji (おいでになります) shows its own reading: asking "Cách đọc"/"Kanji" would print the
  // answer on the card, so such words are asked by meaning instead.
  const itemHasKanji = !!currentItem && /[\u3400-\u9fff々]/.test(currentItem.kanji || '');
  const quizType: 'reading' | 'kanji' | 'meaning' =
    studyDirection === 'JP_VI' && quizQueryType !== 'meaning' && currentItem && !itemHasKanji ? 'meaning' : quizQueryType;
  useEffect(() => { onItemChange?.(currentItem || null); }, [currentItem?.id, onItemChange]);

  // State và Logic cho Kanji Decomposition & Kanji Family
  const [kanjiBreakdown, setKanjiBreakdown] = useState<any | null>(null);
  const [loadingBreakdown, setLoadingBreakdown] = useState<boolean>(false);
  
  // Interactive Kanji modal states & auto-fix log toggling
  const [selectedKanji, setSelectedKanji] = useState<string | null>(null);
  const [isKanjiModalOpen, setIsKanjiModalOpen] = useState<boolean>(false);
  const [showAutoFixLogs, setShowAutoFixLogs] = useState<boolean>(false);
  const [autoFixReports, setAutoFixReports] = useState<any[]>([]);

  useEffect(() => {
    if (!currentItem) {
      setKanjiBreakdown(null);
      return;
    }
    const word = currentItem.kanji || '';
    const kanjiChars = word.split('').filter(char => /[\u4e00-\u9faf]/.test(char));
    if (kanjiChars.length === 0) {
      setKanjiBreakdown(null);
      return;
    }

    const cacheKey = `${word}_${currentItem.hiragana || ''}_${currentItem.meaning || ''}`;

    // 1. Instantly display client-side baseline breakdown (0ms latency, zero flash, 100% resilient)
    const localBaseline = autoFixClientBreakdown(
      currentItem.kanji || '',
      currentItem.hiragana || '',
      currentItem.meaning || '',
      clientKanjiBreakdownCache.get(cacheKey) || null
    );
    setKanjiBreakdown(localBaseline);

    // If already in client cache, skip background fetch
    if (clientKanjiBreakdownCache.has(cacheKey)) {
      setLoadingBreakdown(false);
      return;
    }

    setLoadingBreakdown(true);
    let isMounted = true;

    safeFetchJson(`/api/vocab/kanji-breakdown?word=${encodeURIComponent(currentItem.kanji || '')}&reading=${encodeURIComponent(currentItem.hiragana || '')}&meaning=${encodeURIComponent(currentItem.meaning || '')}`)
      .then(res => {
        if (!isMounted) return;
        if (res.ok && res.data?.success && res.data?.isKanji && res.data?.data) {
          const enriched = autoFixClientBreakdown(
            currentItem.kanji || '',
            currentItem.hiragana || '',
            currentItem.meaning || '',
            res.data.data
          );
          clientKanjiBreakdownCache.set(cacheKey, res.data.data);
          setKanjiBreakdown(enriched);
        }
      })
      .catch(() => {
        // Keep the local baseline seamlessly
      })
      .finally(() => {
        if (isMounted) {
          setLoadingBreakdown(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [currentItem?.id]);

  const jumpToVocabularyById = (vId: string) => {
    const numericId = parseInt(vId.replace(/\D/g, ''), 10);
    if (isNaN(numericId)) return;

    // Tìm trong toàn bộ danh sách vocabData
    const targetVocab = vocabData.find(v => v.id === vId || v.originalNumber === numericId || v.id === `v_${numericId}`);
    if (!targetVocab) return;

    // Tìm chỉ số trong bài học hiện tại trước
    const idxInCurrentLesson = lessonItems.findIndex(l => l.id === targetVocab.id);
    if (idxInCurrentLesson !== -1) {
      setCurrentIndex(idxInCurrentLesson);
      setHasAnswered(false);
      setDokkaiHasAnswered(false);
      setSelectedAnswerIndex(null);
      setSelectedDokkaiIndex(null);
      setCramHintsUsed(0);
      setCramInput('');
      return;
    }

    // Nếu thuộc bài học khác, tìm bài học của từ đó
    const targetLessonIdx = lessons.findIndex(l => l.id === targetVocab.lessonId);
    if (targetLessonIdx !== -1) {
      // Đặt trigger tạm thời trong localStorage
      localStorage.setItem('pending_jump_vocab_id', targetVocab.id);
      setCurrentLessonIndex(targetLessonIdx);
      // Khi lessonItems thay đổi, useEffect bên dưới sẽ chọn đúng từ đó
    }
  };

  const renderKanjiColoredBreakdown = (word: string, size: 'sm' | 'md' | 'lg' = 'md') => {
    if (!word) return null;
    const kanjiChars = word.split('').filter(char => /[\u4e00-\u9faf]/.test(char));
    if (kanjiChars.length === 0) return null;

    return (
      <div className="flex flex-wrap items-center justify-center gap-1.5 mt-2 select-none">
        {kanjiChars.map((char, index) => {
          const cat = getKanjiCategory(char);
          const hv = (getHanViet(char) || '').toUpperCase();
          const padding = size === 'sm' ? 'px-2.5 py-1 text-xs' : size === 'lg' ? 'px-4.5 py-3 text-lg' : 'px-3.5 py-2 text-sm';
          return (
            <motion.button
              key={index}
              type="button"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={(e) => {
                e.stopPropagation();
                setSelectedKanji(char);
                setIsKanjiModalOpen(true);
              }}
              title={`Bấm xem chi tiết chữ ${char} (${hv})`}
              className={`flex flex-col items-center justify-center border rounded-xl shadow-2xs font-display font-bold cursor-pointer transition-all ${cat.lightBg} ${cat.lightText} ${cat.lightBorder} hover:brightness-95 ${padding}`}
            >
              <span className="font-extrabold text-base sm:text-lg">{char}</span>
              <span className="text-[10px] uppercase font-black tracking-wider text-slate-400 mt-0.5">{hv || 'chữ'}</span>
            </motion.button>
          );
        })}
      </div>
    );
  };

  const getKanjiSemanticColor = (kanji: string): { bg: string; text: string; border: string; badgeBg: string; badgeText: string; badgeBorder: string; darkText: string; responsiveText: string } => {
    const cat = kanji ? getKanjiCategory(kanji) : null;
    const assoc = kanji ? getKanjiAssociativeColor(kanji) : null;
    const defaultBg = "bg-slate-50 dark:bg-slate-900/40";
    const defaultText = "text-slate-900 dark:text-slate-100";
    const defaultBorder = "border-slate-200 dark:border-slate-800";
    const defaultBadgeBg = "bg-slate-100 dark:bg-slate-800";
    const defaultBadgeText = "text-slate-700 dark:text-slate-300";
    const defaultBadgeBorder = "border-slate-200 dark:border-slate-700";
    const defaultFurigana = "text-slate-400";

    return {
      bg: assoc?.bg || cat?.lightBg || defaultBg,
      text: assoc?.text || cat?.lightText || defaultText,
      border: assoc?.border || cat?.lightBorder || defaultBorder,
      badgeBg: assoc?.badgeBg || cat?.badgeBg || defaultBadgeBg,
      badgeText: assoc?.badgeText || cat?.badgeText || defaultBadgeText,
      badgeBorder: assoc?.badgeBorder || cat?.badgeBorder || defaultBadgeBorder,
      darkText: assoc?.furigana || (cat ? `text-${cat.colorName}-300` : defaultFurigana),
      responsiveText: (assoc?.text || cat?.lightText || defaultText) + " dark:" + (assoc?.furigana || (cat ? `text-${cat.colorName}-300` : defaultFurigana))
    };
  };

  const renderColorizedKanjiWord = (
    word: string, 
    isLarge = false, 
    disableClick = false,
    meaning = '',
    hiragana = '',
    forceDark = false
  ) => {
    if (!word) return null;
    const hasAnyKanji = /[\u4e00-\u9faf]/.test(word);

    if (!hasAnyKanji) {
      return (
        <span className={`font-display font-bold tracking-wide ${forceDark ? 'text-white' : 'text-slate-900 dark:text-white'} ${isLarge ? 'text-2xl sm:text-4xl' : 'text-inherit'}`}>
          {word}
        </span>
      );
    }

    return (
      <span className="inline-flex items-center justify-center flex-wrap gap-1">
        {word.split('').map((char, index) => {
          const isKanji = /[\u4e00-\u9faf]/.test(char);
          if (isKanji) {
            const colors = getKanjiSemanticColor(char);
            return (
              <span role={disableClick ? undefined : 'button'} tabIndex={disableClick ? undefined : 0} onKeyDown={disableClick ? undefined : clickOnKey}
                key={index}
                onClick={disableClick ? undefined : (e) => {
                  e.stopPropagation();
                  setSelectedKanji(char);
                  setIsKanjiModalOpen(true);
                }}
                title={disableClick ? undefined : `Bấm xem chi tiết chữ ${char}`}
                className={`inline-flex items-center justify-center font-display font-black transition-all border
                  ${colors.bg} ${colors.text} ${colors.border}
                  ${disableClick ? 'cursor-inherit' : 'cursor-pointer hover:scale-105 hover:brightness-95 hover:shadow-2xs active:scale-90 select-all'}
                  ${isLarge 
                    ? 'mx-0.5 sm:mx-1 px-2 sm:px-3.5 py-1 sm:py-2 rounded-2xl text-2xl sm:text-4xl shadow-xs' 
                    : 'mx-px px-1.5 py-0.5 rounded-md text-[0.95em] shadow-3xs'
                  }
                `}
              >
                {char}
              </span>
            );
          }
          return (
            <span 
              key={index} 
              className={`font-bold ${forceDark ? 'text-white' : 'text-slate-900 dark:text-white'} ${isLarge ? 'text-2xl sm:text-4xl px-0.5' : 'text-inherit px-px'}`}
            >
              {char}
            </span>
          );
        })}
      </span>
    );
  };

  const renderWordWithFurigana = (
    kanji: string | undefined,
    hiragana: string,
    disableClick = false,
    forceDark = false,
    meaning = '',
    hanViet?: string,
    showHanVietUnder = true
  ) => {
    if (!kanji) {
      return (
        <span className={`text-lg sm:text-2xl font-bold tracking-wide font-display ${forceDark ? 'text-white' : 'text-slate-900 dark:text-white'} leading-none select-all whitespace-nowrap`}>
          {cleanVocabSymbols(hiragana)}
        </span>
      );
    }

    const hasKanji = kanji.split('').some(char => /[\u4e00-\u9faf]/.test(char));
    if (!hasKanji) {
      return (
        <span className={`text-lg sm:text-2xl font-bold tracking-wide font-display ${forceDark ? 'text-white' : 'text-slate-900 dark:text-white'} leading-none select-all whitespace-nowrap`}>
          {cleanVocabSymbols(kanji)}
        </span>
      );
    }

    const cleanHira = cleanVocabSymbols(hiragana);
    const cleanK = cleanVocabSymbols(kanji);
    const allKanjiChars = cleanK.split('').filter(char => /[\u4e00-\u9faf]/.test(char));
    const resolvedHanViet = hanViet || getHanViet(cleanK);
    const hvParts = resolvedHanViet ? resolvedHanViet.trim().split(/\s+/) : [];
    const hasAnyKanjiHanViet = showHanVietUnder && allKanjiChars.length > 0 && hvParts.length > 0;

    const segments = cleanK.split(/([、,／/])/);
    const hiraParts = cleanHira.split(/[、,／/]/).map(p => p.trim()).filter(Boolean);

    let subWordIndex = 0;
    const allSegments: { type: 'delimiter' | 'segment'; text: string; parts?: { text: string; furigana?: string }[] }[] = [];

    for (let s = 0; s < segments.length; s++) {
      const seg = segments[s];
      if (!seg) continue;
      if (seg === '、' || seg === ',' || seg === '/' || seg === '／') {
        allSegments.push({ type: 'delimiter', text: seg });
        continue;
      }

      let segReading = hiraParts[subWordIndex] || hiraParts[0] || cleanHira;
      subWordIndex++;

      if (seg.endsWith('す') && !seg.endsWith('ます') && segReading.endsWith('します')) {
        segReading = segReading.slice(0, -3) + 'す';
      } else if (seg.endsWith('る') && !seg.endsWith('ます') && segReading.endsWith('ます')) {
        segReading = segReading.slice(0, -2) + 'る';
      }

      const alignedParts = alignWordFurigana(seg, segReading);
      allSegments.push({ type: 'segment', text: seg, parts: alignedParts });
    }

    let kanjiCharIndex = 0;

    return (
      <div className="inline-flex items-end flex-nowrap whitespace-nowrap leading-none">
        {(allSegments || []).map((segItem, sIdx) => {
          if (!segItem) return null;
          if (segItem.type === 'delimiter') {
            return (
              <span key={`del-${sIdx}`} className="inline-flex flex-col items-center justify-end leading-none mx-0.5">
                <span className="text-[10px] sm:text-[12px] invisible select-none pb-0.5" style={{ minHeight: '1.2em' }}>&nbsp;</span>
                <span className={`text-lg sm:text-2xl font-bold font-display ${forceDark ? 'text-white' : 'text-slate-900 dark:text-white'} leading-none py-0.5`}>
                  {segItem.text || ''}
                </span>
                {hasAnyKanjiHanViet && (
                  <span className="text-[8px] sm:text-[9.5px] invisible select-none mt-1 py-0.5 px-1 block leading-none" aria-hidden="true">&nbsp;</span>
                )}
              </span>
            );
          }

          return (
            <span key={`seg-${sIdx}`} className="inline-flex items-end flex-nowrap leading-none">
              {(segItem.parts || []).map((part, pIdx) => {
                if (!part || !part.text) return null;
                const isKanjiPart = (part.text || '').split('').some(c => /[\u4e00-\u9faf]/.test(c));

                if (isKanjiPart && part.furigana) {
                  // If multiple kanji characters in a single chunk (e.g. 参加 -> さんか)
                  if ((part.text || '').length > 1) {
                    const subReadings = findBestFuriganaPartition(part.text || '', part.furigana);
                    return (
                      <span key={pIdx} className="inline-flex items-end justify-center flex-nowrap">
                        {(part.text || '').split('').map((char, cIdx) => {
                          const colors = getKanjiSemanticColor(char);
                          const subFurigana = subReadings[cIdx] || '';
                          const charHv = getHanViet(char) || (allKanjiChars.length === hvParts.length ? hvParts[kanjiCharIndex] : null) || '';
                          kanjiCharIndex++;

                          return (
                            <span
                              key={cIdx}
                              className="inline-flex flex-col items-center justify-end leading-none mx-[1px]"
                            >
                              {/* Furigana */}
                              <span
                                className="text-[10px] sm:text-[12px] text-[#43EEF7] font-bold tracking-normal select-none pb-0.5 text-center block whitespace-nowrap"
                                style={{ minHeight: '1.2em' }}
                              >
                                {subFurigana}
                              </span>
                              {/* Kanji Badge */}
                              <span role={disableClick ? undefined : 'button'} tabIndex={disableClick ? undefined : 0} onKeyDown={disableClick ? undefined : clickOnKey}
                                onClick={disableClick ? undefined : (e) => {
                                  e.stopPropagation();
                                  setSelectedKanji(char);
                                  setIsKanjiModalOpen(true);
                                }}
                                title={disableClick ? undefined : `Bấm xem chi tiết chữ ${char}${charHv ? ` (${charHv})` : ''}`}
                                className={`inline-flex items-center justify-center font-display font-bold text-lg sm:text-2xl transition-all border
                                  ${colors.bg} ${colors.text} ${colors.border}
                                  ${disableClick ? 'cursor-inherit' : 'cursor-pointer hover:scale-105 hover:brightness-95 hover:shadow-2xs active:scale-90 select-all'}
                                  px-1 sm:px-1.5 py-0.5 rounded-md shadow-3xs leading-none`}
                              >
                                {char}
                              </span>
                              {/* Hán Việt directly under Kanji */}
                              {showHanVietUnder && charHv ? (
                                <span role={disableClick ? undefined : 'button'} tabIndex={disableClick ? undefined : 0} onKeyDown={disableClick ? undefined : clickOnKey}
                                  onClick={disableClick ? undefined : (e) => {
                                    e.stopPropagation();
                                    setSelectedKanji(char);
                                    setIsKanjiModalOpen(true);
                                  }}
                                  title={disableClick ? undefined : `Bấm xem chi tiết chữ ${char} (${charHv})`}
                                  className={`font-black tracking-wider uppercase border rounded shadow-3xs mt-1
                                    ${colors.badgeBg} ${colors.badgeText} ${colors.badgeBorder}
                                    ${disableClick ? 'cursor-inherit' : 'cursor-pointer hover:scale-105 hover:brightness-95 active:scale-95'}
                                    px-1 sm:px-1.5 py-0.5 text-[8px] sm:text-[9.5px] select-none text-center whitespace-nowrap leading-none`}
                                >
                                  {charHv}
                                </span>
                              ) : (
                                hasAnyKanjiHanViet ? (
                                  <span className="text-[8px] sm:text-[9.5px] invisible select-none mt-1 py-0.5 px-1 block leading-none" aria-hidden="true">&nbsp;</span>
                                ) : null
                              )}
                            </span>
                          );
                        })}
                      </span>
                    );
                  }

                  const char = part.text || '';
                  const colors = getKanjiSemanticColor(char);
                  const charHv = getHanViet(char) || (allKanjiChars.length === hvParts.length ? hvParts[kanjiCharIndex] : null) || '';
                  kanjiCharIndex++;

                  return (
                    <span
                      key={pIdx}
                      className="inline-flex flex-col items-center justify-end leading-none mx-[1px]"
                    >
                      {/* Furigana */}
                      <span
                        className="text-[10px] sm:text-[12px] text-[#43EEF7] font-bold tracking-normal select-none pb-0.5 text-center block whitespace-nowrap"
                        style={{ minHeight: '1.2em' }}
                      >
                        {part.furigana}
                      </span>
                      {/* Kanji Badge */}
                      <span role={disableClick ? undefined : 'button'} tabIndex={disableClick ? undefined : 0} onKeyDown={disableClick ? undefined : clickOnKey}
                        onClick={disableClick ? undefined : (e) => {
                          e.stopPropagation();
                          setSelectedKanji(char);
                          setIsKanjiModalOpen(true);
                        }}
                        title={disableClick ? undefined : `Bấm xem chi tiết chữ ${char}${charHv ? ` (${charHv})` : ''}`}
                        className={`inline-flex items-center justify-center font-display font-bold text-lg sm:text-2xl transition-all border
                          ${colors.bg} ${colors.text} ${colors.border}
                          ${disableClick ? 'cursor-inherit' : 'cursor-pointer hover:scale-105 hover:brightness-95 hover:shadow-2xs active:scale-90 select-all'}
                          px-1 sm:px-1.5 py-0.5 rounded-md shadow-3xs leading-none`}
                      >
                        {char}
                      </span>
                      {/* Hán Việt directly under Kanji */}
                      {showHanVietUnder && charHv ? (
                        <span role={disableClick ? undefined : 'button'} tabIndex={disableClick ? undefined : 0} onKeyDown={disableClick ? undefined : clickOnKey}
                          onClick={disableClick ? undefined : (e) => {
                            e.stopPropagation();
                            setSelectedKanji(char);
                            setIsKanjiModalOpen(true);
                          }}
                          title={disableClick ? undefined : `Bấm xem chi tiết chữ ${char} (${charHv})`}
                          className={`font-black tracking-wider uppercase border rounded shadow-3xs mt-1
                            ${colors.badgeBg} ${colors.badgeText} ${colors.badgeBorder}
                            ${disableClick ? 'cursor-inherit' : 'cursor-pointer hover:scale-105 hover:brightness-95 active:scale-95'}
                            px-1 sm:px-1.5 py-0.5 text-[8px] sm:text-[9.5px] select-none text-center whitespace-nowrap leading-none`}
                        >
                          {charHv}
                        </span>
                      ) : (
                        hasAnyKanjiHanViet ? (
                          <span className="text-[8px] sm:text-[9.5px] invisible select-none mt-1 py-0.5 px-1 block leading-none" aria-hidden="true">&nbsp;</span>
                        ) : null
                      )}
                    </span>
                  );
                }

                if (isKanjiPart && !part.furigana) {
                  const char = part.text || '';
                  const colors = getKanjiSemanticColor(char);
                  const charHv = getHanViet(char) || (allKanjiChars.length === hvParts.length ? hvParts[kanjiCharIndex] : null) || '';
                  kanjiCharIndex++;

                  return (
                    <span
                      key={pIdx}
                      className="inline-flex flex-col items-center justify-end leading-none mx-[1px]"
                    >
                      <span className="text-[10px] sm:text-[12px] invisible select-none pb-0.5 block" style={{ minHeight: '1.2em' }}>&nbsp;</span>
                      <span role={disableClick ? undefined : 'button'} tabIndex={disableClick ? undefined : 0} onKeyDown={disableClick ? undefined : clickOnKey}
                        onClick={disableClick ? undefined : (e) => {
                          e.stopPropagation();
                          setSelectedKanji(char);
                          setIsKanjiModalOpen(true);
                        }}
                        title={disableClick ? undefined : `Bấm xem chi tiết chữ ${char}${charHv ? ` (${charHv})` : ''}`}
                        className={`inline-flex items-center justify-center font-display font-bold text-lg sm:text-2xl transition-all border
                          ${colors.bg} ${colors.text} ${colors.border}
                          ${disableClick ? 'cursor-inherit' : 'cursor-pointer hover:scale-105 hover:brightness-95 hover:shadow-2xs active:scale-90 select-all'}
                          px-1 sm:px-1.5 py-0.5 rounded-md shadow-3xs leading-none`}
                      >
                        {char}
                      </span>
                      {showHanVietUnder && charHv ? (
                        <span role={disableClick ? undefined : 'button'} tabIndex={disableClick ? undefined : 0} onKeyDown={disableClick ? undefined : clickOnKey}
                          onClick={disableClick ? undefined : (e) => {
                            e.stopPropagation();
                            setSelectedKanji(char);
                            setIsKanjiModalOpen(true);
                          }}
                          title={disableClick ? undefined : `Bấm xem chi tiết chữ ${char} (${charHv})`}
                          className={`font-black tracking-wider uppercase border rounded shadow-3xs mt-1
                            ${colors.badgeBg} ${colors.badgeText} ${colors.badgeBorder}
                            ${disableClick ? 'cursor-inherit' : 'cursor-pointer hover:scale-105 hover:brightness-95 active:scale-95'}
                            px-1 sm:px-1.5 py-0.5 text-[8px] sm:text-[9.5px] select-none text-center whitespace-nowrap leading-none`}
                        >
                          {charHv}
                        </span>
                      ) : (
                        hasAnyKanjiHanViet ? (
                          <span className="text-[8px] sm:text-[9.5px] invisible select-none mt-1 py-0.5 px-1 block leading-none" aria-hidden="true">&nbsp;</span>
                        ) : null
                      )}
                    </span>
                  );
                }

                // Non-kanji token (Hiragana, Katakana, punctuation, etc.)
                return (
                  <span
                    key={pIdx}
                    className="inline-flex flex-col items-center justify-end leading-none mx-0.5"
                  >
                    <span
                      className="text-[10px] sm:text-[12px] invisible select-none pb-0.5 block"
                      style={{ minHeight: '1.2em' }}
                    >
                      &nbsp;
                    </span>
                    <span className={`text-lg sm:text-2xl font-bold font-display ${forceDark ? 'text-white' : 'text-slate-900 dark:text-white'} leading-none select-all inline-block py-0.5 px-0.5 align-bottom`}>
                      {part?.text || ''}
                    </span>
                    {hasAnyKanjiHanViet && (
                      <span className="text-[8px] sm:text-[9.5px] invisible select-none mt-1 py-0.5 px-1 block leading-none" aria-hidden="true">&nbsp;</span>
                    )}
                  </span>
                );
              })}
            </span>
          );
        })}
      </div>
    );
  };

  const renderFlashcardWordTypes = (item: VocabularyItem) => {
    const labels: Record<string, string> = { '名': 'Danh từ', '名詞': 'Danh từ', noun: 'Danh từ', '副': 'Phó từ', '副詞': 'Phó từ', adverb: 'Phó từ', '動': 'Động từ', '動詞': 'Động từ', verb: 'Động từ', '形': 'Tính từ', '形容詞': 'Tính từ', adjective: 'Tính từ' };
    const types = (item.partOfSpeech || item.wordType || '').split(/[、,;/・]+/).map(type => type.trim()).filter(Boolean);
    return <div className="flex flex-wrap justify-center gap-1">{types.map(type => <span key={type} className="vocab-word-type px-1.5 py-0.5 rounded text-[10px] text-slate-300">{labels[type] || type}</span>)}</div>;
  };

  const renderExampleSentenceWithFurigana = (sentence: string, currentItem?: any, disableClick = false, forceDark = false) => {
    if (!sentence) return null;

    if (!showExampleFurigana) {
      return (
        <span className={forceDark ? 'text-white' : 'text-slate-800 dark:text-white'}>
          {sentence}
        </span>
      );
    }

    const parts = getSentenceFuriganaParts(sentence, currentItem || {}, vocabData);

    return (
      <span className="inline-flex items-end flex-wrap leading-none gap-y-2">
        {(parts || []).map((part, index) => {
          if (!part || !part.text) return null;
          const hasKanji = (part.text || '').split('').some(char => /[\u4e00-\u9faf]/.test(char));
          
          if (part.furigana && hasKanji) {
            const readings = findBestFuriganaPartition(part.text || '', part.furigana);
            const tokens = tokenizeWithFurigana(part.text || '', readings);
            
            return (
              <span key={index} className="inline-flex items-end flex-nowrap leading-none whitespace-nowrap align-bottom">
                {(tokens || []).map((token, tIdx) => {
                  if (!token || !token.text) return null;
                  if (token.type === 'kanji') {
                    const colors = getKanjiSemanticColor(token.text || '');
                    return (
                      <span key={tIdx} className="inline-flex flex-col items-center justify-end leading-none align-bottom">
                        {/* Furigana */}
                        <span
                          className="text-[8px] sm:text-[9px] jp-furigana font-bold tracking-normal select-none pb-0.5 text-center block whitespace-nowrap"
                          style={{ minHeight: '1.2em' }}
                        >
                          {token.reading || ''}
                        </span>
                        {/* Kanji text with optional click to inspect */}
                        <span role={disableClick ? undefined : 'button'} tabIndex={disableClick ? undefined : 0} onKeyDown={disableClick ? undefined : clickOnKey}
                          onClick={disableClick ? undefined : (e) => {
                            e.stopPropagation();
                            setSelectedKanji(token.text || '');
                            setIsKanjiModalOpen(true);
                          }}
                          className={`${forceDark ? colors?.darkText || '' : colors?.text || ''} font-semibold ${disableClick ? '' : 'cursor-pointer hover:underline'} px-[1px]`}
                        >
                          {token.text || ''}
                        </span>
                      </span>
                    );
                  }

                  // Grouped Non-kanji token (Hiragana) - standard white / neutral
                  return (
                    <span key={tIdx} className="inline-flex flex-col items-center justify-end leading-none align-bottom">
                      <span
                        className="text-[8px] sm:text-[9px] invisible select-none pb-0.5 block"
                        style={{ minHeight: '1.2em' }}
                      >
                        &nbsp;
                      </span>
                      <span className={`${forceDark ? 'text-white' : 'text-slate-800 dark:text-slate-100'} px-[1px]`}>
                        {token.text || ''}
                      </span>
                    </span>
                  );
                })}
              </span>
            );
          }

          // Non-kanji text / No furigana shown (Hiragana parts) - standard white / neutral
          return (
            <span key={index} className="inline-flex flex-col items-center justify-end leading-none align-bottom">
              <span
                className="text-[8px] sm:text-[9px] invisible select-none pb-0.5 block"
                style={{ minHeight: '1.2em' }}
              >
                &nbsp;
              </span>
              <span className={`${forceDark ? 'text-white' : 'text-slate-800 dark:text-slate-100'}`}>
                {part.text || ''}
              </span>
            </span>
          );
        })}
      </span>
    );
  };

  const renderDokkaiSentenceWithCloze = (
    sentence: string,
    item: VocabularyItem,
    answered: boolean,
    selectedIdx: number | null,
    options: string[]
  ) => {
    if (!sentence) return null;

    // Vị trí từ cần điền, kể cả khi câu dùng dạng chia khác (いらっしゃいます → いらっしゃる).
    const found = locateVocabularyInSentence(sentence, item);
    const matchStart = found ? found.start : -1;
    const matchLen = found ? found.length : 0;

    let prefix = '';
    let target = '';
    let suffix = '';

    if (matchStart !== -1) {
      prefix = sentence.slice(0, matchStart);
      target = sentence.slice(matchStart, matchStart + matchLen);
      suffix = sentence.slice(matchStart + matchLen);
    } else {
      // Không tìm được vị trí: che từ (nếu có) rồi đặt ô trống ở cuối, không cắt đôi một từ giữa câu.
      prefix = maskVocabularyInExample(sentence, item);
      target = item.kanji || item.hiragana;
    }

    const correctVal = item.kanji || item.hiragana;
    const isCorrect = selectedIdx !== null && options[selectedIdx] === correctVal;
    const chosenText = selectedIdx !== null ? options[selectedIdx] : '';

    return (
      <div className="flex flex-wrap items-center justify-center gap-x-1 gap-y-2 leading-relaxed text-lg sm:text-2xl font-medium font-sans text-slate-900">
        {/* Phần đầu câu */}
        {prefix && (
          <span className="inline-flex items-center">
            {renderExampleSentenceWithFurigana(prefix, item)}
          </span>
        )}

        {/* Vị trí đục lỗ cần điền */}
        {!answered ? (
          <span className="inline-flex items-center justify-center mx-1 text-current select-none">
            {'＿'.repeat(Math.max(2, Array.from(target.replace(/\s/g, '')).length))}
          </span>
        ) : isCorrect ? (
          <motion.span
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-4.5 py-1 sm:py-1.5 mx-1.5 rounded-2xl bg-emerald-100/90 border-2 border-emerald-500 text-emerald-900 font-bold text-sm sm:text-lg shadow-sm"
          >
            <span className="font-mono text-emerald-700 font-bold">（</span>
            <span className="text-emerald-900 font-extrabold">{target}</span>
            <span className="text-emerald-600 font-black text-sm">✓</span>
            <span className="font-mono text-emerald-700 font-bold">）</span>
          </motion.span>
        ) : (
          <motion.span
            initial={{ scale: 0.85, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="inline-flex flex-wrap items-center gap-1.5 px-3 sm:px-4 py-1 sm:py-1.5 mx-1 rounded-2xl bg-rose-50 border-2 border-rose-400 text-rose-900 font-bold text-xs sm:text-base shadow-sm"
          >
            <span className="font-mono text-rose-600 font-bold">（</span>
            <s className="text-rose-500 opacity-80 decoration-2">{chosenText || '—'}</s>
            <span className="text-slate-400 text-xs">➔</span>
            <span className="text-emerald-700 font-black">{target}</span>
            <span className="font-mono text-rose-600 font-bold">）</span>
          </motion.span>
        )}

        {/* Phần cuối câu */}
        {suffix && (
          <span className="inline-flex items-center">
            {renderExampleSentenceWithFurigana(suffix, item)}
          </span>
        )}
      </div>
    );
  };

  const renderColorizedHanViet = (kanji: string | undefined, hanViet: string | undefined, isLarge = false) => {
    if (!kanji) return null;
    const resolvedHanViet = hanViet || getHanViet(kanji);
    if (!resolvedHanViet) return null;

    // Extract all Kanji characters
    const kanjiChars = kanji.split('').filter(char => /[\u4e00-\u9faf]/.test(char));
    // Split Han Viet into parts by space
    const hvParts = resolvedHanViet.trim().split(/\s+/);

    if (kanjiChars.length > 0 && kanjiChars.length === hvParts.length) {
      return (
        <span className={`inline-flex items-center gap-1.5 flex-wrap ${isLarge ? 'mt-1.5' : ''}`}>
          {hvParts.map((part, index) => {
            const char = kanjiChars[index];
            const colors = getKanjiSemanticColor(char);
            return (
              <span
                key={index}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedKanji(char);
                  setIsKanjiModalOpen(true);
                }}
                title={`Bấm xem chi tiết chữ ${char} (${part})`}
                className={`font-black tracking-wide uppercase cursor-pointer hover:scale-105 active:scale-95 transition-all shadow-3xs border
                  ${colors.bg} ${colors.text} ${colors.border} hover:brightness-95
                  ${isLarge 
                    ? 'px-2.5 py-1 rounded-lg text-xs sm:text-sm' 
                    : 'px-1.5 py-0.5 rounded-md text-[9px] sm:text-[10px]'
                  }
                `}
              >
                {part}
              </span>
            );
          })}
        </span>
      );
    }

    // Fallback if length doesn't match: colorized by the first kanji's color, or just map them as best as we can
    if (kanjiChars.length > 0) {
      const colors = getKanjiSemanticColor(kanjiChars[0]);
      return (
        <span className={`font-black tracking-wide uppercase border rounded-md shadow-3xs
          ${colors.bg} ${colors.text} ${colors.border}
          ${isLarge ? 'px-2.5 py-1 text-xs sm:text-sm mt-1.5' : 'px-1.5 py-0.5 text-[9px] sm:text-[10px]'}
        `}>
          {resolvedHanViet}
        </span>
      );
    }

    return (
      <span className={`font-black text-slate-500 uppercase tracking-wide ${isLarge ? 'text-xs sm:text-sm mt-1.5' : 'text-[9px] sm:text-[10px]'}`}>
        {resolvedHanViet}
      </span>
    );
  };

  // Lắng nghe trigger nhảy trang bài học
  useEffect(() => {
    const pendingId = localStorage.getItem('pending_jump_vocab_id');
    if (pendingId && lessonItems.length > 0) {
      const idx = lessonItems.findIndex(item => item.id === pendingId);
      if (idx !== -1) {
        setCurrentIndex(idx);
        localStorage.removeItem('pending_jump_vocab_id');
      }
    }
  }, [lessonItems, currentIndex]);

  // Autoplay Effect
  useEffect(() => {
    if (!isAutoplay) return;
    const interval = setInterval(() => {
      if (!showFlashcardAnswer) {
        setShowFlashcardAnswer(true);
        if (currentItem) handleSpeak(currentItem.kanji || currentItem.hiragana);
      } else {
        handleNext();
      }
    }, 3500);
    return () => clearInterval(interval);
  }, [isAutoplay, showFlashcardAnswer, currentIndex, currentLessonIndex]);

  // Auto Advance Effect (for Quiz, Cram, Dokkai, Shadowing modes)
  useEffect(() => {
    if ((reactionState === 'correct' || reactionState === 'wrong' || reactionState === 'surrender') && autoAdvance && selectedMode !== 'flashcard') {
      const timer = setTimeout(() => {
        handleNext();
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [reactionState, autoAdvance, selectedMode]);

  // Dynamic feedback and hints from Cố vấn Cú Già
  const getCorrectXpText = () => {
    if (selectedMode === 'flashcard') return 'Tuyệt vời! Bạn được cộng +10 EXP.';
    if (selectedMode === 'quiz') return 'Tuyệt vời! Bạn được cộng +15 EXP.';
    if (selectedMode === 'cram') return 'Tuyệt vời! Bạn được cộng +20 EXP.';
    if (selectedMode === 'dokkai') return 'Tuyệt vời! Bạn được cộng +20 EXP.';
    if (selectedMode === 'shadowing') return 'Tuyệt vời! Bạn được cộng +25 EXP.';
    return 'Tuyệt vời! Bạn đã trả lời đúng.';
  };

  const getWrongText = () => {
    if (selectedMode === 'flashcard') return 'Chưa thuộc từ này! Hãy ôn tập lại nhé.';
    return 'Sai mất rồi! Ôn tập lại hoặc chạm vào Cú Già để xem gợi ý 💡.';
  };

  const getMascotHint = (): string => {
    if (!currentItem) return 'Cố vấn Cú Già đang suy nghĩ gợi ý...';
    
    switch (selectedMode) {
      case 'flashcard':
        return `Từ này bắt đầu bằng chữ "${currentItem.hiragana[0]}". Hãy nhấp 'Lật thẻ' để xem toàn bộ cách đọc và câu ví dụ!`;
      case 'quiz':
        if (quizType === 'reading') {
          return `Từ "${currentItem.kanji || currentItem.hiragana}" có nghĩa là "${currentItem.meaning}". Chọn đáp án có cách đọc Hiragana tương ứng!`;
        } else if (quizType === 'kanji') {
          return `Từ này có nghĩa là "${currentItem.meaning}" và phát âm là "${currentItem.hiragana}". Chọn chữ Kanji tương ứng!`;
        } else {
          return `Từ "${currentItem.kanji || currentItem.hiragana}" đọc là "${currentItem.hiragana}". Chọn ý nghĩa tiếng Việt đúng nhất!`;
        }
      case 'cram':
        return `Từ này gồm ${currentItem.hiragana.length} ký tự Hiragana. Ký tự đầu tiên bắt đầu bằng chữ "${currentItem.hiragana[0]}".`;
      case 'dokkai':
        return `Từ cần điền vào chỗ trống đọc là "${currentItem.hiragana}" (nghĩa là: "${currentItem.meaning}").`;
      case 'shadowing':
        return `Câu ví dụ này dịch là: "${currentItem.exampleTranslation}". Hãy bắt đầu câu bằng mảnh ghép "${currentItem.exampleSentence.trim().split(/\s+/)[0] || ''}".`;
      default:
        return `Hãy phân tích kỹ âm Hiragana "${currentItem.hiragana}" và nghĩa "${currentItem.meaning}".`;
    }
  };

  // Shuffle Init Effect
  useEffect(() => {
    if (isShuffle && lessonItems.length > 0) {
      const indices = Array.from({ length: lessonItems.length }, (_, i) => i);
      setShuffledIndices(shuffled(indices));
      setCurrentIndex(0);
    } else {
      setShuffledIndices([]);
    }
  }, [isShuffle, currentLessonIndex]);

  // Generation of options whenever active word changes
  useEffect(() => {
    if (!currentItem) return;

    // Quiz options setup
    // Distractors: never another right answer (same word, reading or meaning), and taken from the same lesson
    // first, then the same level, so the wrong options are words of a similar kind instead of random ones.
    const word = (v: VocabularyItem) => v.kanji || v.hiragana;
    const others = vocabData.filter(v => v.id !== currentItem.id && word(v) !== word(currentItem)
      && v.hiragana !== currentItem.hiragana && v.meaning !== currentItem.meaning
      && meaningCore(v.meaning) !== meaningCore(currentItem.meaning)); // synonyms: いらっしゃる / おいでになる
    const tiers = [others.filter(v => v.lessonId === currentItem.lessonId), others.filter(v => v.level === currentItem.level), others];
    const distractorsFor = (pick: (v: VocabularyItem) => string, correct: string, avoid = '') => {
      const out: string[] = [];
      for (const tier of tiers) {
        for (const option of pickDistractors(tier.map(pick).filter(x => !(avoid && x && avoid.includes(x))), correct, 3)) {
          if (out.length < 3 && !out.includes(option)) out.push(option);
        }
        if (out.length >= 3) break;
      }
      return out;
    };
    let correctQuizAns = '';
    let pick: (v: VocabularyItem) => string;
    if (quizType === 'reading') { correctQuizAns = currentItem.hiragana; pick = v => v.hiragana; }
    else if (studyDirection === 'VI_JP' || quizType === 'kanji') { correctQuizAns = word(currentItem); pick = word; }
    else { correctQuizAns = quizMeaning(currentItem.meaning); pick = v => quizMeaning(v.meaning); }
    setQuizOptions(shuffled([correctQuizAns, ...distractorsFor(pick, correctQuizAns)]));
    setSelectedAnswerIndex(null);
    setHasAnswered(false);

    // Dokkai options setup: a wrong option must not already appear in the sentence.
    const correctDokkai = word(currentItem);
    setDokkaiOptions(shuffled([correctDokkai, ...distractorsFor(word, correctDokkai, currentItem.exampleSentence || '')]));
    setSelectedDokkaiIndex(null);
    setDokkaiHasAnswered(false);
    setShowDokkaiTranslation(true);

    // Cram setup
    setCramInput('');
    setCramHintsUsed(0);
    setCramFeedback('neutral');

    // Shadowing chips
    const chips = splitJapaneseSentence(currentItem.exampleSentence);
    setShadowingChips(shuffled(chips));
    setShadowingSelectedIndices([]);
    setShadowingIsCorrect(null);

    // Reset general
    setReactionState('neutral');
    setShowFlashcardAnswer(false);
    setShowMascotBubble(false);
  }, [currentIndex, currentLessonIndex, selectedMode, quizQueryType, quizType, isShuffle, studyDirection]);

  // Auto-focus Cram input on question or mode change
  useEffect(() => {
    if (selectedMode === 'cram') {
      const timer = setTimeout(() => {
        cramInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [selectedMode, currentIndex, currentLessonIndex]);

  const speakTimer = useRef<number | null>(null);
  const markSpeaking = (text: string) => {
    setSpeakingText(text);
    if (speakTimer.current !== null) clearTimeout(speakTimer.current);
    speakTimer.current = window.setTimeout(() => setSpeakingText(null), 8000); // safety net if no end event fires
  };
  useEffect(() => {
    const n = currentItem?.curriculum === 'tango' ? (currentItem.audioKey ?? currentItem.originalNumber) : undefined;
    if (n && TANGO_CLIP_NUMBERS.has(n)) preloadTangoClips(n, TANGO_SPLIT_CLIPS.has(n));
  }, [currentItem]);
  const handleSpeak = useCallback((text: string, isSentence?: boolean, sourceItem: VocabularyItem | undefined = currentItem) => {
    if (!text.trim()) return;
    const matchesExample = !!sourceItem?.exampleSentence?.trim() && text.trim() === sourceItem.exampleSentence.trim();
    const wantSentence = isSentence ?? matchesExample;
    const isWord = !!sourceItem && !wantSentence &&
      [sourceItem.kanji, sourceItem.hiragana].some(word => word?.trim() === text.trim());
    // Resolve recordings from the clicked row, not the active flashcard.
    // Generated/replaced examples must use their displayed text instead of unrelated audio.
    if (sourceItem?.curriculum === 'tango' && (sourceItem.audioKey ?? sourceItem.originalNumber) && (isWord || (wantSentence && matchesExample))) {
      const n = (sourceItem.audioKey ?? sourceItem.originalNumber) as number;
      if (TANGO_CLIP_NUMBERS.has(n)) {
        playTangoClip(n, TANGO_SPLIT_CLIPS.has(n) ? (wantSentence ? 's' : 'w') : '', () => setSpeakingText(null),
          () => speakJapanese(isWord && sourceItem.hiragana ? sourceItem.hiragana : text, undefined, () => setSpeakingText(null), { isSentence: wantSentence }));
        markSpeaking(text); // after play: starting a clip fires the interrupted one's end callback
        if (selectedMode === 'shadowing') {
          setIsPlayingWave(true);
          setTimeout(() => setIsPlayingWave(false), wantSentence ? 4000 : 1500);
        }
        return;
      }
    }
    // Từ riêng: đọc theo cách đọc (hiragana) để không đọc sai kanji; câu ví dụ đọc nguyên câu.
    const spoken = isWord && sourceItem?.hiragana ? sourceItem.hiragana : text;
    speakJapanese(spoken, undefined, () => setSpeakingText(null), { isSentence: wantSentence });
    markSpeaking(text);

    // Animate wave if shadowing
    if (selectedMode === 'shadowing') {
      setIsPlayingWave(true);
      setTimeout(() => setIsPlayingWave(false), 2000);
    }
  }, [selectedMode, currentItem]);

  const stateRef = useRef({
    selectedMode,
    currentItem,
    showFlashcardAnswer,
    flashcardView,
    flashcardDirection,
    hasAnswered,
    dokkaiHasAnswered,
    shadowingChips,
    shadowingSelectedIndices,
    shadowingIsCorrect,
    cramInput,
    cramFeedback,
    currentIndex,
    lessonItems,
    currentLesson,
    userProfile,
    studyDirection,
    showFurigana,
    showPitchAccent,
    quizOptions,
    dokkaiOptions,
    quizQueryType,
  });

  // Always update stateRef synchronously in render body
  stateRef.current = {
    selectedMode,
    currentItem,
    showFlashcardAnswer,
    flashcardView,
    flashcardDirection,
    hasAnswered,
    dokkaiHasAnswered,
    shadowingChips,
    shadowingSelectedIndices,
    shadowingIsCorrect,
    cramInput,
    cramFeedback,
    currentIndex,
    lessonItems,
    currentLesson,
    userProfile,
    studyDirection,
    showFurigana,
    showPitchAccent,
    quizOptions,
    dokkaiOptions,
    quizQueryType,
  };

  const handlePrev = useCallback(() => {
    setCardSlideDirection(-1);
    setCurrentIndex(prev => (prev > 0 ? prev - 1 : 0));
  }, []);

  const handleNext = useCallback(() => {
    const { currentItem: item, currentIndex: idx, lessonItems: items, currentLesson: lesson, userProfile: profile } = stateRef.current;
    if (!item) return;
    if (idx < items.length - 1) {
      setCardSlideDirection(1);
      setCurrentIndex(prev => prev + 1);
    } else {
      const review = lesson?.id === 'SRS_REVIEW' || lesson?.id === 'HARD_REVIEW';
      const firstCompletion = lesson?.id !== 'HARD_REVIEW' && (lesson?.id === 'SRS_REVIEW' || !profile.completedLessons.includes(lesson?.id as string));
      alert(`🎉 Hoàn thành bài học: ${lesson?.name || 'Bài học'}!${firstCompletion ? ' Thêm +50 EXP.' : ''}`);
      if (firstCompletion) onEarnXp(50); // replaying a finished lesson must not farm EXP
      if (review) {
        setSrsActiveSessionItems(null);
        setIsSrsReviewActive(false);
      } else if (lesson?.id) {
        if (!profile.completedLessons.includes(lesson.id as string)) {
          updateProfile({ completedLessons: [...profile.completedLessons, lesson.id as string] });
        }
      }
      setCurrentIndex(0);
    }
  }, [onEarnXp, updateProfile]);

  const markTimerRef = useRef<number | null>(null);
  useEffect(() => () => { if (markTimerRef.current !== null) clearTimeout(markTimerRef.current); }, []);
  const handleFlashcardMark = useCallback((mastered: boolean) => {
    const { currentItem: item, userProfile: profile } = stateRef.current;
    if (!item || markTimerRef.current !== null) return; // a mark is already pending: ignore repeats (no EXP farming / double skip)
    const status = { ...profile.vocabStatus };
    const oldStatus = typeof status[srsKey(item)] === 'object' ? (status[srsKey(item)] as any) : null;
    status[srsKey(item)] = reviewSRS(oldStatus, mastered);
    updateProfile({ vocabStatus: status });
    if (mastered) {
      playCorrectSound();
    } else {
      playIncorrectSound();
    }
    onEarnXp(mastered ? 10 : 2);
    markTimerRef.current = window.setTimeout(() => {
      markTimerRef.current = null;
      handleNext();
    }, 250);
  }, [updateProfile, onEarnXp, handleNext]);

  const normalizeCramStr = (str: string) => {
    if (!str) return '';
    return cleanVocabSymbols(str)
      .toLowerCase()
      .replace(/[\[\]［］()（）{}＜＞<>「」~～〜〰]/g, '')
      .replace(/[-–—]/g, 'ー')
      .replace(/[\s\t\n\r]/g, '');
  };

  const stripSymbols = (str: string) => {
    if (!str) return '';
    return normalizeCramStr(str).replace(/[〜ー.,\/#!$%\^&\*;:{}=\-_`~()（）?？!！]/g, '');
  };

  const handleProvideHint = () => {
    if (!currentItem || cramFeedback === 'correct') return;

    const targetIsKatakana = isKatakana(currentItem.hiragana || '') || isKatakana(currentItem.kanji || '');
    let targetHira = normalizeCramStr(currentItem.hiragana);
    if (targetIsKatakana) {
      targetHira = hiraganaToKatakana(targetHira);
    }

    const currentVal = cramInput.trim().toLowerCase();
    let currentConverted = normalizeCramStr(convertRomajiToHiragana(currentVal, true));
    if (targetIsKatakana) {
      currentConverted = hiraganaToKatakana(currentConverted);
    }

    let currentPos = cramHintsUsed;
    if (currentConverted.length > 0 && targetHira.startsWith(currentConverted)) {
      currentPos = Math.max(cramHintsUsed, currentConverted.length);
    }

    if (currentPos < targetHira.length) {
      const nextHints = currentPos + 1;
      setCramHintsUsed(nextHints);
      
      // Reveal exactly 1 next character in input field and underline slots
      const hintText = targetHira.slice(0, nextHints);
      setCramInput(hintText);

      if (cramFeedback !== 'neutral') {
        setCramFeedback('neutral');
      }

      setTimeout(() => {
        cramInputRef.current?.focus();
      }, 10);
    }
  };

  const handleCheckCram = () => {
    if (!currentItem) return;

    const cramRaw = cramInput.normalize('NFKC').trim().toLowerCase(); // NFKC: full-width letters / half-width kana
    if (!cramRaw) return; // empty input must never match an empty romaji/kanji field
    const val = convertRomajiToHiragana(cramRaw, true);
    const convertedInput = convertRomajiToHiragana(val, true);

    // Words with several valid forms ("おっと / しゅじん", "夫 / 主人") accept any one of them.
    const splitAlt = (v?: string | null) => (v || '').split(/[\/／]/).map(x => x.trim()).filter(Boolean);
    const hs = splitAlt(currentItem.hiragana), ks = splitAlt(currentItem.kanji), rs = splitAlt(currentItem.romaji);
    const variants = [{ hiragana: currentItem.hiragana, kanji: currentItem.kanji, romaji: currentItem.romaji }];
    for (let i = 0; i < Math.max(hs.length, ks.length, rs.length); i++) {
      variants.push({ hiragana: hs[i] ?? hs[0] ?? '', kanji: ks[i] ?? ks[0] ?? '', romaji: rs[i] ?? rs[0] ?? '' });
    }
    const matchesItem = (item: { hiragana: string; kanji?: string | null; romaji?: string | null }): boolean => {
    const normHira = katakanaToHiragana(normalizeCramStr(item.hiragana));
    const normKanji = katakanaToHiragana(normalizeCramStr(item.kanji || ''));
    const normRomaji = normalizeCramStr(item.romaji || '');

    const stripHira = katakanaToHiragana(stripSymbols(item.hiragana));
    const stripKanji = katakanaToHiragana(stripSymbols(item.kanji || ''));
    const stripRomaji = stripSymbols(item.romaji || '');

    const normVal = katakanaToHiragana(normalizeCramStr(val));
    const normRaw = katakanaToHiragana(normalizeCramStr(cramRaw));
    const normConverted = katakanaToHiragana(normalizeCramStr(convertedInput));

    const stripVal = katakanaToHiragana(stripSymbols(val));
    const stripRaw = katakanaToHiragana(stripSymbols(cramRaw));
    const stripConverted = katakanaToHiragana(stripSymbols(convertedInput));

    const normValLong = normalizeLongVowels(normVal);
    const normHiraLong = normalizeLongVowels(normHira);
    const normConvertedLong = normalizeLongVowels(normConverted);
    const normRawLong = normalizeLongVowels(normRaw);

    const isMatch =
      normVal === normHira || (normKanji && normVal === normKanji) || (normRomaji && normVal === normRomaji) ||
      normConverted === normHira || (normKanji && normConverted === normKanji) || (normRomaji && normConverted === normRomaji) ||
      normRaw === normHira || (normKanji && normRaw === normKanji) || (normRomaji && normRaw === normRomaji) ||
      normValLong === normHiraLong || normConvertedLong === normHiraLong || normRawLong === normHiraLong ||
      (stripHira && (stripVal === stripHira || stripConverted === stripHira || stripRaw === stripHira)) ||
      (stripKanji && (stripVal === stripKanji || stripConverted === stripKanji || stripRaw === stripKanji)) ||
      (stripRomaji && (stripVal === stripRomaji || stripConverted === stripRomaji || stripRaw === stripRomaji));
    return isMatch;
    };
    const isMatch = !!normalizeCramStr(cramRaw) && variants.some(matchesItem);

    if (isMatch) {
      setCramFeedback('correct');
      setReactionState('correct');
      playCorrectSound();
      onEarnXp(20);
      const status = { ...userProfile.vocabStatus };
      const oldStatus = typeof status[srsKey(currentItem)] === 'object' ? (status[srsKey(currentItem)] as any) : null;
      status[srsKey(currentItem)] = reviewSRS(oldStatus, true);
      updateProfile({ vocabStatus: status });
    } else {
      setCramFeedback('wrong');
      setReactionState('wrong');
      playIncorrectSound();
      const status = { ...userProfile.vocabStatus };
      const oldStatus = typeof status[srsKey(currentItem)] === 'object' ? (status[srsKey(currentItem)] as any) : null;
      status[srsKey(currentItem)] = reviewSRS(oldStatus, false);
      updateProfile({ vocabStatus: status });
    }
  };

  const quizCorrectValue = () => !currentItem ? '' : studyDirection === 'VI_JP'
    ? (quizType === 'reading' ? currentItem.hiragana : (currentItem.kanji || currentItem.hiragana))
    : (quizType === 'reading' ? currentItem.hiragana : quizType === 'kanji' ? currentItem.kanji || currentItem.hiragana : quizMeaning(currentItem.meaning));

  const handleSelectAnswer = (idx: number) => {
    if (hasAnswered || !currentItem || hiddenOptionsRef.current.includes(idx)) return;
    setSelectedAnswerIndex(idx);
    setHasAnswered(true);
    
    const chosen = quizOptions[idx];
    const correct = studyDirection === 'VI_JP'
      ? (quizType === 'reading' ? currentItem.hiragana : (currentItem.kanji || currentItem.hiragana))
      : (quizType === 'reading' 
        ? currentItem.hiragana 
        : quizType === 'kanji' 
        ? currentItem.kanji || currentItem.hiragana 
        : quizMeaning(currentItem.meaning));

    if (chosen === correct) {
      setReactionState('correct');
      playCorrectSound();
      rewardAnswer(`vocab:${quizType}:${studyDirection}:${srsKey(currentItem)}`, true);
      const randomPraise = QUIZ_PRAISES[Math.floor(Math.random() * QUIZ_PRAISES.length)];
      setQuizFeedbackMessage(randomPraise);
      const status = { ...userProfile.vocabStatus };
      const oldStatus = typeof status[srsKey(currentItem)] === 'object' ? (status[srsKey(currentItem)] as any) : null;
      status[srsKey(currentItem)] = reviewSRS(oldStatus, true);
      updateProfile({ vocabStatus: status });
    } else {
      setReactionState('wrong');
      rewardAnswer('', false);
      playIncorrectSound();
      const randomRoast = QUIZ_ROASTS[Math.floor(Math.random() * QUIZ_ROASTS.length)];
      setQuizFeedbackMessage(randomRoast);
      const status = { ...userProfile.vocabStatus };
      const oldStatus = typeof status[srsKey(currentItem)] === 'object' ? (status[srsKey(currentItem)] as any) : null;
      status[srsKey(currentItem)] = reviewSRS(oldStatus, false);
      updateProfile({ vocabStatus: status });
    }
  };

  const handleSurrender = () => {
    if (hasAnswered || !currentItem) return;
    setReactionState('surrender');
    setHasAnswered(true);
    const correct = studyDirection === 'VI_JP'
      ? (quizType === 'reading' ? currentItem.hiragana : (currentItem.kanji || currentItem.hiragana))
      : (quizType === 'reading' 
        ? currentItem.hiragana 
        : quizType === 'kanji' 
        ? currentItem.kanji || currentItem.hiragana 
        : quizMeaning(currentItem.meaning));
    const correctIdx = quizOptions.indexOf(correct);
    if (correctIdx !== -1) {
      setSelectedAnswerIndex(correctIdx);
      playIncorrectSound();
    }
    // Đầu hàng = không nhớ: đưa vào lịch ôn như trả lời sai.
    const status = { ...userProfile.vocabStatus };
    const oldStatus = typeof status[srsKey(currentItem)] === 'object' ? (status[srsKey(currentItem)] as any) : null;
    status[srsKey(currentItem)] = reviewSRS(oldStatus, false);
    updateProfile({ vocabStatus: status });
  };

  const handleSelectDokkai = (idx: number) => {
    if (dokkaiHasAnswered || !currentItem) return;
    setSelectedDokkaiIndex(idx);
    setDokkaiHasAnswered(true);
    const chosen = dokkaiOptions[idx];
    const correct = currentItem.kanji || currentItem.hiragana;

    if (chosen === correct) {
      setReactionState('correct');
      playCorrectSound();
      rewardAnswer(`dokkai:${srsKey(currentItem)}`, true);
      const randomPraise = QUIZ_PRAISES[Math.floor(Math.random() * QUIZ_PRAISES.length)];
      setQuizFeedbackMessage(randomPraise);
      const status = { ...userProfile.vocabStatus };
      const oldStatus = typeof status[srsKey(currentItem)] === 'object' ? (status[srsKey(currentItem)] as any) : null;
      status[srsKey(currentItem)] = reviewSRS(oldStatus, true);
      updateProfile({ vocabStatus: status });
    } else {
      setReactionState('wrong');
      rewardAnswer('', false);
      playIncorrectSound();
      const randomRoast = QUIZ_ROASTS[Math.floor(Math.random() * QUIZ_ROASTS.length)];
      setQuizFeedbackMessage(randomRoast);
      const status = { ...userProfile.vocabStatus };
      const oldStatus = typeof status[srsKey(currentItem)] === 'object' ? (status[srsKey(currentItem)] as any) : null;
      status[srsKey(currentItem)] = reviewSRS(oldStatus, false);
      updateProfile({ vocabStatus: status });
    }
  };

  // Keyboard Event Handlers with full compatibility
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      // Native controls and dialogs own their keys; card shortcuts still work on the card/canvas.
      if (e.defaultPrevented || e.isComposing || document.querySelector('[role="dialog"][aria-modal="true"]') /* any open modal swallows the shortcuts */ ||
        (target?.closest('button,a[href],select,[role="button"]') && !target.matches('.responsive-flashcard'))) return;
      const { 
        selectedMode: mode, 
        currentItem: item, 
        showFlashcardAnswer: showAns, 
        flashcardView: fView,
        hasAnswered: hasAns, 
        dokkaiHasAnswered: dokkaiHasAns, 
        shadowingChips: sChips,
        shadowingIsCorrect: sIsCorrect,
        cramFeedback: cFeedback,
      } = stateRef.current;

      const activeEl = document.activeElement as HTMLElement | null;
      const isTyping = !!(
        activeEl && 
        activeEl !== document.body && 
        activeEl !== document.documentElement &&
        (
          (activeEl.tagName === 'INPUT' && (activeEl as HTMLInputElement).type !== 'button' && (activeEl as HTMLInputElement).type !== 'checkbox' && (activeEl as HTMLInputElement).type !== 'radio' && activeEl !== cramInputRef.current) || 
          activeEl.tagName === 'TEXTAREA' || 
          activeEl.isContentEditable
        )
      );

      // Typing in another field (admin chat, search): that field owns every key, Enter included. The cram input is not counted as typing.
      if (isTyping) return;

      // Key normalizations across all browsers & Vietnamese IME modes
      const key = e.key || '';
      const keyLow = key.toLowerCase();
      const code = e.code || '';
      const keyCode = e.keyCode || e.which || 0;

      const isSpace = key === ' ' || keyLow === 'spacebar' || keyLow === 'space' || code === 'Space' || keyCode === 32 || e.which === 32;
      const isEnter = keyLow === 'enter' || code === 'Enter' || code === 'NumpadEnter' || keyCode === 13;
      const isZ = keyLow === 'z' || code === 'KeyZ' || keyCode === 90;
      const isX = keyLow === 'x' || code === 'KeyX' || keyCode === 88;
      const isR = keyLow === 'r' || code === 'KeyR' || keyCode === 82;
      const isS = keyLow === 's' || code === 'KeyS' || keyCode === 83;
      const isD = keyLow === 'd' || code === 'KeyD' || keyCode === 68;
      const isA = keyLow === 'a' || code === 'KeyA' || keyCode === 65;
      const isF = keyLow === 'f' || code === 'KeyF' || keyCode === 70;
      const is1 = key === '1' || code === 'Digit1' || code === 'Numpad1' || keyCode === 49 || keyCode === 97;
      const is2 = key === '2' || code === 'Digit2' || code === 'Numpad2' || keyCode === 50 || keyCode === 98;
      const is3 = key === '3' || code === 'Digit3' || code === 'Numpad3' || keyCode === 51 || keyCode === 99;
      const is4 = key === '4' || code === 'Digit4' || code === 'Numpad4' || keyCode === 52 || keyCode === 100;
      const isRight = keyLow === 'arrowright' || code === 'ArrowRight' || keyCode === 39;
      const isLeft = keyLow === 'arrowleft' || code === 'ArrowLeft' || keyCode === 37;
      const isUp = keyLow === 'arrowup' || code === 'ArrowUp' || keyCode === 38;
      const isDown = keyLow === 'arrowdown' || code === 'ArrowDown' || keyCode === 40;

      // Ignore key repeats for toggling/flipping actions to prevent rapid oscillating flips
      if (e.repeat) {
        if (isSpace || isZ || isX || is1 || is2 || isF || isUp || isDown) {
          e.preventDefault();
        }
        return;
      }

      // Special handling for Cram mode input
      if (mode === 'cram') {
        if (
          keyLow === 'tab' || 
          (e.shiftKey && isEnter) || 
          keyLow === 'f1' || 
          ((e.ctrlKey || e.altKey) && (keyLow === 'h' || code === 'KeyH' || keyLow === 'g' || code === 'KeyG'))
        ) {
          e.preventDefault();
          e.stopPropagation();
          handleProvideHint();
          return;
        }

        if (isEnter) {
          e.preventDefault();
          e.stopPropagation();
          if (cFeedback === 'correct') {
            handleNext();
          } else {
            handleCheckCram();
          }
          return;
        }
      }

      // Global: Quick Direction Toggle with 'D' (when not modifying)
      if (isD && !e.ctrlKey && !e.altKey && !e.metaKey && mode !== 'cram') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation?.();
        toggleStudyDirection();
        return;
      }

      // Global: Audio playback with 'R' or 'S'
      if ((isR || isS) && !e.ctrlKey && !e.altKey && !e.metaKey && mode !== 'cram') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation?.();
        if (item) {
          if (mode === 'flashcard') {
            if (fView === 'example' && !showAns) {
              handleSpeak(item.exampleSentence, true);
            } else {
              handleSpeak(item.kanji || item.hiragana);
            }
          } else if (mode === 'shadowing' || mode === 'dokkai') {
            handleSpeak(item.exampleSentence, true);
          } else {
            handleSpeak(item.kanji || item.hiragana);
          }
        }
        return;
      }

      // FLASHCARD MODE
      if (mode === 'flashcard') {
        // Space / F / Up / Down: Toggle flip front <-> back
        if (isSpace || isF || isUp || isDown) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation?.();
          setShowFlashcardAnswer(prev => !prev);
          return;
        }

        // Enter / ArrowRight: Next card
        if (isEnter || isRight) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation?.();
          handleNext();
          return;
        }

        // ArrowLeft / A: Previous card
        if (isLeft || isA) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation?.();
          handlePrev();
          return;
        }

        // Z / 1: Mastered (Đã thuộc)
        if (isZ || is1) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation?.();
          handleFlashcardMark(true);
          return;
        }

        // X / 2: Not Mastered (Chưa thuộc)
        if (isX || is2) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation?.();
          handleFlashcardMark(false);
          return;
        }
      }

      // QUIZ MODE
      if (mode === 'quiz') {
        if (!hasAns) {
          if (is1) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation?.(); handleSelectAnswer(0); return; }
          if (is2) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation?.(); handleSelectAnswer(1); return; }
          if (is3) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation?.(); handleSelectAnswer(2); return; }
          if (is4) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation?.(); handleSelectAnswer(3); return; }
        } else {
          if (isSpace || isEnter || isRight) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation?.();
            handleNext();
            return;
          }
        }
      }

      // DOKKAI MODE
      if (mode === 'dokkai') {
        if (!dokkaiHasAns) {
          if (is1) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation?.(); handleSelectDokkai(0); return; }
          if (is2) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation?.(); handleSelectDokkai(1); return; }
          if (is3) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation?.(); handleSelectDokkai(2); return; }
          if (is4) { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation?.(); handleSelectDokkai(3); return; }
        } else {
          if (isSpace || isEnter || isRight) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation?.();
            handleNext();
            return;
          }
        }
      }

      // SHADOWING MODE
      if (mode === 'shadowing') {
        if (keyCode >= 49 && keyCode <= 57) {
          const numIdx = keyCode - 49;
          if (numIdx < sChips.length) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation?.();
            handleSelectChipIndex(numIdx);
            return;
          }
        }
        if (keyCode >= 97 && keyCode <= 105) {
          const numIdx = keyCode - 97;
          if (numIdx < sChips.length) {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation?.();
            handleSelectChipIndex(numIdx);
            return;
          }
        }
        if (keyLow === 'backspace' || code === 'Backspace' || keyCode === 8) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation?.();
          handleRemoveLastChip();
          return;
        }
        if (sIsCorrect !== null && (isSpace || isEnter || isRight)) {
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation?.();
          handleNext();
          return;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [
    handleNext, 
    handlePrev, 
    handleFlashcardMark, 
    handleSpeak, 
    handleProvideHint, 
    handleCheckCram, 
    toggleStudyDirection
  ]);

  const handleDokkaiBỏTay = () => {
    if (dokkaiHasAnswered) return;
    setDokkaiHasAnswered(true);
    setReactionState('surrender');
    playIncorrectSound();
  };

  const handleSelectChipIndex = (chipIdx: number) => {
    if (shadowingIsCorrect !== null) return;
    if (shadowingSelectedIndices.includes(chipIdx)) return;

    const nextSelected = [...shadowingSelectedIndices, chipIdx];
    setShadowingSelectedIndices(nextSelected);

    if (nextSelected.length === shadowingChips.length) {
      const assembled = nextSelected.map(i => shadowingChips[i]).join('').replace(/[、。！？\s]/g, '');
      const correct = (currentItem?.exampleSentence || '').replace(/[、。！？\s]/g, '');
      if (assembled === correct) {
        setShadowingIsCorrect(true);
        setReactionState('correct');
        playCorrectSound();
        onEarnXp(25);
      } else {
        setShadowingIsCorrect(false);
        setReactionState('wrong');
        playIncorrectSound();
      }
    }
  };

  const handleRemoveLastChip = () => {
    if (shadowingIsCorrect !== null) return;
    setShadowingSelectedIndices(prev => prev.slice(0, -1));
  };

  const handleRemoveChipAtIndex = (sIdx: number) => {
    if (shadowingIsCorrect !== null) return;
    setShadowingSelectedIndices(prev => prev.filter((_, i) => i !== sIdx));
  };

  // Trái tim = lưu/bỏ lưu vào "Từ vựng của tôi" (Sổ tay, mục yêu thích), đồng bộ theo tài khoản ở App.
  const toggleStar = useCallback((vocabId: string, item?: VocabularyItem) => {
    if (myMode) { deleteWordFromNotebook(vocabId.replace(/^my_/, '')); return; }
    const adding = !isStarredRef.current[vocabId];
    if (item) {
      if (adding) addWordToNotebook({ kanji: item.kanji, furigana: item.hiragana, romaji: item.romaji, meaning: item.meaning, hanViet: item.hanViet, example: item.exampleSentence, exampleMeaning: item.exampleTranslation, level: item.level as JLPTLevel, notebookId: 'default_fav', source: 'lesson' });
      else getStoredWords().filter(w => w.notebookId === 'default_fav' && w.kanji === item.kanji && !w.id.startsWith('init_')).forEach(w => deleteWordFromNotebook(w.id));
    }
    setIsStarred(prev => {
      const next = { ...prev };
      if (next[vocabId]) delete next[vocabId];
      else next[vocabId] = true;
      localStorage.setItem('jlpt_starred_vocab', JSON.stringify(next));
      return next;
    });
  }, [myMode]);

  const toggleMastered = useCallback((vocabId: string) => {
    const status = { ...(userProfile.vocabStatus || {}) };
    const curr = status[vocabId];
    const isMastered = typeof curr === 'object' ? (curr as any)?.status === 'mastered' : curr === 'mastered';
    // Giữ lịch SRS khi đánh dấu/bỏ đánh dấu "đã thuộc" (trước đây chuỗi 'mastered' ghi đè làm từ rơi khỏi lịch ôn).
    if (isMastered) {
      if (typeof curr === 'object') { const { status: _m, ...rest } = curr as any; status[vocabId] = rest; } else delete status[vocabId];
    } else {
      status[vocabId] = { ...(typeof curr === 'object' ? curr : reviewSRS(null, true)), status: 'mastered' } as any;
    }
    updateProfile({ vocabStatus: status });
  }, [userProfile.vocabStatus, updateProfile]);

  const handleSelectKanji = useCallback((char: string) => {
    setSelectedKanji(char);
    setIsKanjiModalOpen(true);
  }, []);

  // Generate downloadable txt practice layout
  const handleExportPracticeFile = () => {
    let doc = `========================================================================\n`;
    doc += `         BẢNG LUYỆN VIẾT CHỮ HÁN & TỪ VỰNG - JLPT ${userProfile.targetLevel}\n`;
    doc += `         Bài học: ${currentLesson.name}\n`;
    doc += `========================================================================\n\n`;
    lessonItems.forEach((item, idx) => {
      doc += `${idx + 1}. Từ vựng: ${item.kanji || '—'} (${item.hiragana})\n`;
      doc += `   Phiên âm: [${item.romaji}] -- Ý nghĩa: ${item.meaning}\n`;
      doc += `   Luyện viết chữ Hán:\n`;
      doc += item.kanji 
        ? `   [ ${item.kanji.split('').join(' ]  [ ')} ]  [   ]  [   ]  [   ]  [   ]\n` 
        : `   [   ]  [   ]  [   ]  [   ]  [   ]  [   ]  [   ]\n`;
      doc += `   Luyện viết cách đọc (Hiragana):\n`;
      doc += `   [ ${item.hiragana.split('').join(' ]  [ ')} ]  [   ]  [   ]  [   ]  [   ]\n`;
      doc += `   Ví dụ: ${item.exampleSentence}\n`;
      doc += `   Dịch ví dụ: ${item.exampleTranslation}\n`;
      doc += `   -------------------------------------------------------------------\n\n`;
    });
    const blob = new Blob([doc], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `WritingSheet_Tango_${userProfile.targetLevel}_${currentLesson.id as string}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleSendFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackSent(true);
    setTimeout(() => {
      setShowFeedback(false);
      setFeedbackSent(false);
      setFeedbackText('');
    }, 1800);
  };

  // Compute SRS statistics
  const srsStats = useMemo(() => {
    let apprentice = 0;
    let guru = 0;
    let master = 0;
    let enlightened = 0;
    let burned = 0;
    let unstarted = 0;

    filteredVocab.forEach(v => {
      const s = userProfile.vocabStatus[v.id];
      if (!s || s === 'new') {
        unstarted++;
      } else if (s === 'learning') {
        apprentice++;
      } else if (s === 'mastered') {
        burned++;
      } else if (typeof s === 'object' && s !== null) {
        const interval = (s as any).interval || 0;
        if (interval <= 2) apprentice++;
        else if (interval <= 7) guru++;
        else if (interval <= 15) master++;
        else if (interval <= 30) enlightened++;
        else burned++;
      } else {
        unstarted++;
      }
    });

    return { apprentice, guru, master, enlightened, burned, unstarted };
  }, [filteredVocab, userProfile.vocabStatus]);

if (loading) {
    return <div className="flex items-center justify-center min-h-[60vh]"><div role="status" aria-label="Đang tải" className="animate-spin rounded-full h-8 w-8 border-b-2 border-[color:var(--ui-primary)]"></div></div>;
  }

  if (loadError && lessonItems.length === 0) {
    // The lessons come from the server: say so and offer a retry instead of "no lessons for this level".
    return (
      <div className="p-8 text-center bg-white border border-slate-100 rounded-[2rem] shadow-xs max-w-2xl mx-auto my-12">
        <HelpCircle className="w-12 h-12 text-slate-600 mx-auto mb-4" />
        <h3 className="text-xl font-bold text-slate-950 mb-2">Không tải được bài học</h3>
        <p className="text-slate-500 mb-6">Kiểm tra kết nối mạng rồi thử lại.</p>
        <button onClick={() => { setLoadError(false); setLoading(true); setReloadKey(k => k + 1); }} className="px-5 py-2.5 bg-slate-600 hover:bg-slate-500 text-white rounded-xl font-bold text-sm transition-all shadow-md">
          Thử lại
        </button>
      </div>
    );
  }

  if (lessonItems.length === 0 && myMode) {
    return (
      <div className="p-8 text-center bg-white border border-slate-100 rounded-[2rem] shadow-xs max-w-2xl mx-auto my-12">
        <HelpCircle className="w-12 h-12 text-slate-600 mx-auto mb-4" />
        <h3 className="text-xl font-bold text-slate-950 mb-2">Bạn chưa lưu từ nào</h3>
        <p className="text-slate-500">Bấm tim ở thẻ từ vựng, hoặc lưu từ khi đọc bài và tra từ điển. Từ đã lưu sẽ hiện ở đây để học.</p>
      </div>
    );
  }

  if (lessonItems.length === 0) {
    return (
      <div className="p-8 text-center bg-white border border-slate-100 rounded-[2rem] shadow-xs max-w-2xl mx-auto my-12">
        <HelpCircle className="w-12 h-12 text-slate-600 mx-auto mb-4 animate-bounce" />
        <h3 className="text-xl font-bold text-slate-950 mb-2">Chưa có dữ liệu bài học trình độ {userProfile.targetLevel}</h3>
        <p className="text-slate-500 mb-6">Đổi mục tiêu trong Hồ sơ (góc trên cùng bên phải) để cập nhật nhanh chóng.</p>
        <button onClick={() => updateProfile({ targetLevel: 'N4' })} className="px-5 py-2.5 bg-slate-600 hover:bg-slate-500 text-white rounded-xl font-bold text-sm transition-all shadow-md">
          Trải nghiệm ngay bài học N4
        </button>
      </div>
    );
  }

  return (
    <div className={`vocabulary-practice vp-layout${isExpanded ? ' vp-expanded' : ''} w-full max-w-5xl mx-auto px-2 sm:px-4 pt-1 sm:pt-2 pb-6 space-y-2.5 sm:space-y-3.5 select-none flex flex-col items-center`}>
      <div className="vp-study w-full space-y-2.5 sm:space-y-3 animate-fade-in flex flex-col items-center">

      {/* Container Thẻ học chính */}
      <div className={`vp-card w-full mx-auto mt-0 sm:mt-1 transition-all duration-300 flex flex-col items-center ${isExpanded ? 'max-w-5xl' : 'max-w-[780px]'}`}>
        <div className="w-full">
          {/* Main Study Card Stage */}
          <div onClick={e => (e.target as HTMLElement).closest('button')?.blur()} /* keep Space/shortcuts on the card, not on the last-clicked button */ data-vocab-mode={selectedMode} className={`vocab-fixed-stage relative flex flex-col justify-between transition-all duration-300 w-full ${(selectedMode === 'flashcard' || selectedMode === 'quiz' || selectedMode === 'dokkai') ? 'vocab-flashcard-stage text-white' : 'bg-[#242b45] text-white border border-[#343d5f] shadow-2xl shadow-slate-950/40 rounded-2xl sm:rounded-3xl p-3 sm:p-5 md:p-6 overflow-hidden min-h-[220px] sm:min-h-[280px] md:min-h-[340px]'}`}>
        {/* Top Header Inside Card Frame: Integrated Lesson Navigator & Study Controls */}
        <div className={`${(selectedMode === 'flashcard' || selectedMode === 'quiz' || selectedMode === 'dokkai') ? 'vocab-flashcard-lesson-nav' : 'vocab-study-toolbar'} flex flex-row items-center justify-between gap-1 sm:gap-2 mb-2.5 sm:mb-3.5 pb-2 sm:pb-2.5 border-b border-[#343d5f]/80 relative z-10 w-full flex-nowrap`}>
          {/* Left Controls */}
          <div className={`${(selectedMode === 'flashcard' || selectedMode === 'quiz' || selectedMode === 'dokkai') ? 'hidden' : 'flex'} items-center gap-1 sm:gap-1.5 shrink-0`}>
            {selectedMode === 'dokkai' ? (
              <button 
                onClick={() => currentItem && handleSpeak(currentItem.exampleSentence)}
                className="flex items-center gap-1 text-slate-300 hover:text-white text-xs font-bold bg-[#1a1f33]/90 hover:bg-[#2b3353] border border-[#343d5f] px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-xl transition-all cursor-pointer shadow-2xs"
                title="Phát âm câu mẫu"
              >
                <Volume2 className="w-3.5 h-3.5 text-indigo-400" />
                <span className="hidden xs:inline">Nghe câu</span>
              </button>
            ) : (
              <button 
                onClick={() => {
                  if (!currentItem) return;
                  if (flashcardView === 'example') {
                    handleSpeak(currentItem.exampleSentence, true);
                  } else {
                    handleSpeak(currentItem.kanji || currentItem.hiragana);
                  }
                }}
                className={`w-7 h-7 sm:w-8 sm:h-8 bg-[#1a1f33]/90 border border-[#343d5f] rounded-lg sm:rounded-xl flex items-center justify-center hover:bg-[#2b3353] text-slate-300 hover:text-white cursor-pointer transition-colors shadow-2xs shrink-0${speakCls}`}
                title={flashcardView === 'example' ? 'Phát âm câu ví dụ' : 'Phát âm từ vựng'}
              >
                <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            )}
            {currentItem && <AiAnalyzeButton kind="vocab" text={currentItem.kanji || currentItem.hiragana} context={`${currentItem.hiragana} — ${currentItem.meaning}`} />}
            <span className="flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs text-slate-300 font-mono font-bold bg-[#1a1f33]/90 px-1.5 py-1 sm:px-2.5 sm:py-1 rounded-lg sm:rounded-xl border border-[#343d5f] shadow-2xs shrink-0 whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <span>
                <span className="hidden sm:inline">Từ </span>{currentIndex + 1}/{lessonItems.length}
                <span className="hidden md:inline">{currentItem?.originalNumber ? ` (No. ${currentItem.originalNumber})` : ''}</span>
              </span>
            </span>
          </div>

          {/* Center: Integrated Lesson Navigator (< Bài 1 ... >) */}
          <div className="flex items-center justify-center gap-0.5 sm:gap-1.5 flex-1 min-w-0 max-w-sm mx-1">
            <button 
              disabled={currentLessonIndex <= 0 || isSrsReviewActive}
              onClick={() => { 
                if (currentLessonIndex > 0) {
                  setCurrentLessonIndex(c => c - 1); 
                  setCurrentIndex(0); 
                }
              }}
              className="p-1 sm:p-1.5 rounded-lg sm:rounded-xl bg-[#1a1f33]/90 hover:bg-[#2b3353] text-slate-300 hover:text-white disabled:opacity-30 transition-all shrink-0 active:scale-95 cursor-pointer border border-[#343d5f]"
              title="Bài trước"
            >
              <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>

            {isSrsReviewActive ? (
              <div className="flex items-center justify-center gap-1 bg-rose-950/80 border border-rose-500/50 rounded-lg sm:rounded-xl px-2 sm:px-3 h-7 sm:h-8 transition-all flex-1 min-w-0">
                <span className="text-rose-300 text-[10px] sm:text-xs font-extrabold truncate">{hardSession ? `💪 Từ khó (${lessonItems.length})` : `🚨 SRS (${srsDueItems.length})`}</span>
                <button
                  onClick={() => setIsSrsReviewActive(false)}
                  className="text-[9px] text-white bg-rose-600 hover:bg-rose-500 px-1 py-0.5 rounded font-bold transition-all cursor-pointer shrink-0"
                >
                  Dừng
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setIsQuickLessonSelectorOpen(true)}
                className="flex-1 min-w-0 h-7 sm:h-8 inline-flex items-center justify-between bg-[#1a1f33]/90 hover:bg-[#252c48] active:bg-[#2b3353] border border-[#343d5f] hover:border-sky-500/60 rounded-lg sm:rounded-xl px-1.5 sm:px-2.5 transition-all shadow-inner cursor-pointer group"
                title="Bấm để chọn bài nhanh"
              >
                <span className="font-extrabold text-white text-[10px] sm:text-xs md:text-sm tracking-tight truncate flex-1 text-center">
                  {currentLesson.name}
                </span>
                <ChevronDown className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400 group-hover:text-sky-300 transition-transform shrink-0 ml-0.5" />
              </button>
            )}

            <button 
              disabled={currentLessonIndex >= lessons.length - 1 || isSrsReviewActive}
              onClick={() => { setCurrentLessonIndex(c => c + 1); setCurrentIndex(0); }}
              className="p-1 sm:p-1.5 rounded-lg sm:rounded-xl bg-[#1a1f33]/90 hover:bg-[#2b3353] text-slate-300 hover:text-white disabled:opacity-30 transition-all shrink-0 active:scale-95 cursor-pointer border border-[#343d5f]"
              title="Bài tiếp theo"
            >
              <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          </div>

          {/* Right Controls */}
          <div className={`fc-toolbar ${(selectedMode === 'flashcard' || selectedMode === 'quiz' || selectedMode === 'dokkai') ? 'hidden' : 'flex'} items-center gap-1 sm:gap-1.5 shrink-0`}>
            {selectedMode === 'dokkai' && (
              <>
                <button
                  onClick={() => {
                    toggleSetting('autoAdvance', !autoAdvance);
                  }}
                  className={`flex items-center gap-1 px-1.5 py-1 sm:px-2.5 sm:py-1.5 rounded-lg sm:rounded-xl border text-[10px] sm:text-[11px] font-semibold transition-all cursor-pointer shrink-0 ${
                    autoAdvance 
                      ? 'bg-emerald-950/70 border-emerald-500 text-emerald-300 font-bold shadow-3xs' 
                      : 'bg-[#1a1f33]/80 border-[#343d5f] text-slate-400 hover:text-white'
                  }`}
                  title={autoAdvance ? 'Tự chuyển câu: ĐANG BẬT' : 'Tự chuyển câu: ĐANG TẮT'}
                >
                  <FastForward className={`w-3 h-3 ${autoAdvance ? 'text-emerald-400' : 'text-slate-400'}`} />
                  <span className="hidden xs:inline">{autoAdvance ? 'Bật' : 'Tắt'}</span>
                </button>

                <button
                  onClick={() => {
                    toggleSetting('showExampleFurigana', !showExampleFurigana);
                  }}
                  className={`flex items-center gap-1 px-1.5 py-1 sm:px-2.5 sm:py-1.5 rounded-lg sm:rounded-xl border text-[10px] sm:text-[11px] font-semibold transition-all cursor-pointer shrink-0 ${
                    showExampleFurigana 
                      ? 'bg-amber-950/60 border-amber-500 text-amber-300 font-bold' 
                      : 'bg-[#1a1f33]/80 border-[#343d5f] text-slate-400 hover:text-white'
                  }`}
                  title="Bật/Tắt Furigana Ví dụ"
                >
                  <span>Furigana</span>
                </button>
              </>
            )}

            <HeartLike size={34} className="shrink-0 text-slate-300" pressed={myMode || !!isStarred[currentItem?.id || '']} onToggle={() => currentItem && toggleStar(currentItem.id, currentItem)} label={isStarred[currentItem?.id || ''] ? 'Bỏ lưu' : 'Lưu từ vựng'} />
            <button
              onClick={() => setShowOptions(prev => !prev)}
              className={`p-1 sm:p-1.5 rounded-lg sm:rounded-xl border transition-all cursor-pointer shrink-0 ${
                showOptions 
                  ? 'bg-slate-700 text-white border-slate-600 shadow-xs' 
                  : 'bg-[#1a1f33]/90 text-slate-300 border-[#343d5f] hover:text-white hover:bg-[#2b3353]'
              }`}
              title="Tùy chọn hiển thị & Cài đặt"
            >
              <Settings className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${showOptions ? 'animate-spin-slow text-amber-400' : ''}`} />
            </button>
            <button
              onClick={() => setIsExpanded(prev => !prev)}
              className="hidden md:flex p-1 sm:p-1.5 rounded-lg sm:rounded-xl border transition-all cursor-pointer shrink-0 bg-[#1a1f33]/90 text-slate-300 border-[#343d5f] hover:text-white hover:bg-[#2b3353]"
              title={isExpanded ? 'Thu nhỏ giao diện' : 'Phóng to giao diện'}
            >
              {isExpanded ? (
                <Minimize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-400" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Universal Expandable Options Deck */}
        <AnimatePresence>
          {showOptions && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="w-full overflow-hidden bg-[#1a1f33]/95 border border-[#343d5f] rounded-2xl p-3 sm:p-4 mb-3 relative z-20 shadow-xl text-slate-200"
            >
              {/* Mode Contextual Info Banner */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[#343d5f]/70 text-xs">
                <div className="flex items-center gap-2 text-slate-300 font-medium">
                  <span className="px-2.5 py-0.5 rounded-lg bg-indigo-950/90 text-indigo-300 border border-indigo-500/40 font-bold uppercase text-[11px]">
                    Chế độ {selectedMode === 'flashcard' ? 'Lật thẻ' : selectedMode === 'quiz' ? 'Trắc nghiệm' : selectedMode === 'cram' ? 'Luyện gõ' : selectedMode === 'sentence' ? 'Điền từ' : selectedMode === 'write' ? 'Viết Hán' : selectedMode === 'conjugate' ? 'Chia từ' : selectedMode === 'dokkai' ? 'Đọc hiểu' : 'Ghép câu'}
                  </span>
                  <span className="text-slate-400 text-[11px] leading-tight">
                    {selectedMode === 'flashcard' && '💡 Bật Furigana & Dấu nhấn âm điệu để ghi nhớ chữ Nhật và âm đọc chuẩn xác nhất.'}
                    {selectedMode === 'quiz' && '💡 Tắt Tự chuyển câu để bạn thoải mái xem đáp án, Hán tự và giải thích chi tiết.'}
                    {selectedMode === 'cram' && '💡 Bật Tự chuyển câu khi gõ đúng. Tạm ẩn Furigana từ khi gõ để kiểm tra khả năng nhớ mặt chữ.'}
                    {selectedMode === 'dokkai' && '💡 Bật Furigana câu ví dụ & từ vựng để hỗ trợ việc đọc hiểu ngữ cảnh dễ dàng.'}
                    {selectedMode === 'shadowing' && '💡 Bật Furigana và Biểu đồ cao độ Pitch Accent để luyện ngữ điệu giọng chuẩn.'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleResetModeDefaults}
                  className="flex items-center gap-1 text-[11px] font-bold text-amber-400 hover:text-amber-300 bg-amber-950/40 hover:bg-amber-950/70 border border-amber-500/40 px-2.5 py-1 rounded-lg transition-all cursor-pointer shrink-0"
                  title="Khôi phục thiết lập tối ưu cho chế độ này"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Khôi phục mặc định chế độ</span>
                </button>
              </div>

              {/* Action Buttons Grid */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {/* Study Direction Toggle */}
                <button 
                  type="button"
                  onClick={toggleStudyDirection}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border rounded-xl transition-all cursor-pointer shrink-0 ${
                    studyDirection === 'VI_JP' 
                      ? 'bg-purple-950/80 text-purple-300 border-purple-500 shadow-3xs' 
                      : 'bg-sky-950/80 text-sky-300 border-sky-500 shadow-3xs'
                  }`}
                  title="Đổi chiều học: Nhật - Việt hoặc Việt - Nhật (Phím D)"
                >
                  <span>{studyDirection === 'VI_JP' ? '🇻🇳➔🇯🇵 Việt-Nhật' : '🇯🇵➔🇻🇳 Nhật-Việt'}</span>
                  <span className="text-[10px] font-mono bg-black/40 px-1 py-0.2 rounded text-slate-300">D</span>
                </button>

                {/* Auto Next Toggle */}
                <button 
                  type="button"
                  onClick={() => toggleSetting('autoAdvance', !autoAdvance)}
                  className={`flex items-center gap-2 px-3 py-1.5 text-xs font-bold border rounded-xl transition-all cursor-pointer shrink-0 ${
                    autoAdvance 
                      ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500 shadow-3xs' 
                      : 'bg-[#242b45] text-slate-400 border-[#343d5f] hover:text-white'
                  }`}
                  title="Tự động chuyển câu tiếp theo sau khi trả lời"
                >
                  <FastForward className={`w-3.5 h-3.5 ${autoAdvance ? 'text-emerald-400' : 'text-slate-400'}`} />
                  <span>Tự chuyển câu</span>
                  <span className={`w-2 h-2 rounded-full shrink-0 ${autoAdvance ? 'bg-emerald-400 shadow-xs shadow-emerald-400' : 'bg-slate-500'}`} />
                </button>

                {/* Furigana Word Toggle */}
                <button 
                  type="button"
                  onClick={() => toggleSetting('showFurigana', !showFurigana)}
                  className={`flex items-center gap-2 px-3 py-1.5 text-xs font-bold border rounded-xl transition-all cursor-pointer shrink-0 ${
                    showFurigana 
                      ? 'bg-amber-950/80 text-amber-300 border-amber-500 shadow-3xs' 
                      : 'bg-[#242b45] text-slate-400 border-[#343d5f] hover:text-white'
                  }`}
                  title="Bật/Tắt Furigana âm đọc trên Kanji của từ"
                >
                  <span>Furigana từ</span>
                  <span className={`w-2 h-2 rounded-full shrink-0 ${showFurigana ? 'bg-amber-400 shadow-xs shadow-amber-400' : 'bg-slate-500'}`} />
                </button>

                {/* Example Furigana Toggle */}
                <button 
                  type="button"
                  onClick={() => toggleSetting('showExampleFurigana', !showExampleFurigana)}
                  className={`flex items-center gap-2 px-3 py-1.5 text-xs font-bold border rounded-xl transition-all cursor-pointer shrink-0 ${
                    showExampleFurigana 
                      ? 'bg-amber-950/80 text-amber-300 border-amber-500 shadow-3xs' 
                      : 'bg-[#242b45] text-slate-400 border-[#343d5f] hover:text-white'
                  }`}
                  title="Bật/Tắt Furigana âm đọc trong câu ví dụ"
                >
                  <span>Furigana ví dụ</span>
                  <span className={`w-2 h-2 rounded-full shrink-0 ${showExampleFurigana ? 'bg-amber-400 shadow-xs shadow-amber-400' : 'bg-slate-500'}`} />
                </button>

                {/* Pitch Accent Toggle */}
                <button 
                  type="button"
                  onClick={() => toggleSetting('showPitchAccent', !showPitchAccent)}
                  className={`flex items-center gap-2 px-3 py-1.5 text-xs font-bold border rounded-xl transition-all cursor-pointer shrink-0 ${
                    showPitchAccent 
                      ? 'bg-sky-950/80 text-sky-300 border-sky-500 shadow-3xs' 
                      : 'bg-[#242b45] text-slate-400 border-[#343d5f] hover:text-white'
                  }`}
                  title="Bật/Tắt biểu đồ dấu nhấn cao độ Pitch Accent"
                >
                  <span>Dấu nhấn âm</span>
                  <span className={`w-2 h-2 rounded-full shrink-0 ${showPitchAccent ? 'bg-sky-400 shadow-xs shadow-sky-400' : 'bg-slate-500'}`} />
                </button>

                {/* Feedback */}
                <button 
                  type="button"
                  onClick={() => setShowFeedback(true)}
                  className="flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-300 bg-[#242b45] border border-[#343d5f] rounded-xl hover:bg-[#2e3758] transition-all cursor-pointer shrink-0 ml-auto"
                >
                  <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                  <span>Góp ý</span>
                </button>
              </div>

              {/* Keyboard Shortcuts in Settings Deck */}
              <div className="hidden md:flex pt-2.5 mt-2.5 border-t border-[#343d5f]/70 flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-slate-300">
                  <span className="text-sm">⌨️</span>
                  <span>Phím tắt thao tác nhanh:</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 font-mono text-[11px] text-slate-300 font-bold">
                  <span className="bg-[#242b45] px-2 py-0.5 rounded-md border border-[#343d5f] flex items-center gap-1">
                    <kbd className="text-white font-black">Space</kbd>
                    <span className="font-sans font-medium text-slate-400">Lật thẻ / Tiếp</span>
                  </span>
                  <span className="bg-emerald-950/80 px-2 py-0.5 rounded-md border border-emerald-600 text-emerald-300 flex items-center gap-1">
                    <kbd className="font-black">Z</kbd>
                    <span className="font-sans font-medium">✓ Đã thuộc</span>
                  </span>
                  <span className="bg-rose-950/80 px-2 py-0.5 rounded-md border border-rose-600 text-rose-300 flex items-center gap-1">
                    <kbd className="font-black">X</kbd>
                    <span className="font-sans font-medium">✗ Chưa thuộc</span>
                  </span>
                  <span className="bg-[#242b45] px-2 py-0.5 rounded-md border border-[#343d5f] flex items-center gap-1">
                    <kbd className="text-white font-black">1 - 4</kbd>
                    <span className="font-sans font-medium text-slate-400">Chọn câu</span>
                  </span>
                  <span className="bg-[#242b45] px-2 py-0.5 rounded-md border border-[#343d5f] flex items-center gap-1">
                    <kbd className="text-white font-black">R</kbd>
                    <span className="font-sans font-medium text-slate-400">Nghe Audio</span>
                  </span>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Dynamic Mode Render Space */}
        <div className={`flex-1 flex flex-col justify-center relative ${(selectedMode === 'flashcard' || selectedMode === 'quiz' || selectedMode === 'dokkai') ? '' : 'py-1 sm:py-2'}`}>
          {selectedMode === 'flashcard' && currentItem && (
            <div className="vocab-flashcard-block w-full min-w-0 bg-[#242b45] border border-[#343d5f] rounded-lg overflow-hidden shadow-md">
              <div className="vocab-flashcard-face relative">
                <div className="vocab-flashcard-star absolute top-2 right-2 z-20"><HeartLike size={40} className="text-slate-400" pressed={myMode || !!isStarred[currentItem.id]} onToggle={() => toggleStar(currentItem.id, currentItem)} label={isStarred[currentItem.id] ? 'Bỏ lưu từ vựng' : 'Lưu từ vựng'} /></div>
                <button type="button" onClick={handlePrev} aria-label="Thẻ trước" title="Thẻ trước (←)" className="vocab-flashcard-arrow vocab-flashcard-arrow-prev absolute left-2 top-1/2 -translate-y-1/2 z-20 rounded-full bg-[#1a1f33]/90 text-slate-400 hover:text-white p-2"><ChevronLeft className="w-4 h-4" /></button>
                <button type="button" onClick={handleNext} aria-label="Thẻ tiếp theo" title="Thẻ tiếp theo (→)" className="vocab-flashcard-arrow vocab-flashcard-arrow-next absolute right-2 top-1/2 -translate-y-1/2 z-20 rounded-full bg-[#1a1f33]/90 text-slate-400 hover:text-white p-2"><ChevronRight className="w-4 h-4" /></button>
              {/* Main Card Flip Area - Fixed Height so it never changes size when flipping */}
              <AnimatePresence initial={false} mode="wait" custom={cardSlideDirection}>
              <motion.div
                key={currentItem.id + '-' + currentIndex}
                custom={cardSlideDirection}
                variants={{
                  enter: (direction: number) => ({ x: reduceCardMotion ? 0 : direction * 100, opacity: reduceCardMotion ? 1 : 0 }),
                  center: { x: 0, opacity: 1 },
                  leave: (direction: number) => ({ x: reduceCardMotion ? 0 : direction * -100, opacity: reduceCardMotion ? 1 : 0 }),
                }}
                initial="enter" animate="center" exit="leave"
                transition={{ duration: reduceCardMotion ? 0 : 0.2, ease: 'easeOut' }}
                drag={reduceCardMotion ? false : 'x'}
                dragSnapToOrigin
                dragElastic={0.5}
                onDragEnd={(_, info) => {
                  // Vuốt phải = đã thuộc, vuốt trái = chưa thuộc (cùng logic nút đánh dấu)
                  if (info.offset.x > 90) handleFlashcardMark(true);
                  else if (info.offset.x < -90) handleFlashcardMark(false);
                }}
                tabIndex={0}
                role="button"
                aria-label="Lật thẻ Flashcard (Space)"
                onClick={() => setShowFlashcardAnswer(prev => !prev)}
                onKeyDown={(e) => {
                  if (e.key === ' ' || e.code === 'Space' || e.keyCode === 32 || e.key === 'f' || e.key === 'F') {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowFlashcardAnswer(prev => !prev);
                  }
                }}
                className={`responsive-flashcard vocab-reference-flip w-full bg-[#1e243b]/90 focus:outline-none cursor-pointer relative flex flex-col ${showFlashcardAnswer && flashcardView === 'word' ? 'vocab-word-answer-face' : ''}`}
              >
                <AnimatePresence initial={false} mode="wait">
                  {!showFlashcardAnswer ? (
                    <motion.div 
                      key={`front-${flashcardView}`} 
                      initial={{ rotateY: reduceCardMotion ? 0 : -90 }}
                      animate={{ rotateY: 0 }}
                      exit={{ rotateY: reduceCardMotion ? 0 : 90 }}
                      transition={{ duration: reduceCardMotion ? 0 : 0.18, ease: 'easeInOut' }}
                      style={{ transformPerspective: 1200, backfaceVisibility: 'hidden' }}
                className="vocab-flashcard-content w-full flex flex-col items-center justify-center text-center space-y-2"
                    >
                      {flashcardView === 'word' ? <VocabularyIllustration key={currentItem.id} item={currentItem} /> : null}
                      {flashcardView === 'word' ? (
                        flashcardDirection === 'JP_VI' ? (
                          <div className="flex flex-col items-center gap-1 w-full">
                            <SelectiveFuriganaWord
                              kanji={currentItem.kanji}
                              hiragana={currentItem.hiragana}
                              showFurigana={showFurigana}
                              sizeClassName="text-2xl sm:text-3xl md:text-4xl"
                            />
                            {showPitchAccent && (
                              <div className="mt-0.5 text-center max-w-full scale-90 sm:scale-100 origin-center">
                                <PitchAccentDisplay 
                                  kanji={currentItem.kanji} 
                                  reading={currentItem.hiragana} 
                                  meaning={currentItem.meaning}
                                />
                              </div>
                            )}
                          </div>
                        ) : (
                          <h3 className="text-lg sm:text-2xl md:text-3xl font-extrabold text-sky-400 break-words whitespace-normal leading-snug px-2">
                            {currentItem.meaning}
                          </h3>
                        )
                      ) : (
                        // Prompt: cloze sentence with its Vietnamese translation.
                        (() => {
                          const ex = ensureVocabExample(currentItem);
                          return (
                            <div className="space-y-4 w-full max-w-md mx-auto px-2">
                              <div className="text-base sm:text-xl font-medium text-slate-100 leading-relaxed break-words whitespace-normal">
                                {renderExampleSentenceWithFurigana(maskVocabularyInExample(ex.exampleSentence, currentItem), currentItem)}
                              </div>
                              {ex.exampleTranslation && <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">{ex.exampleTranslation}</p>}
                            </div>
                          );
                        })()
                      )}
                    </motion.div>
                  ) : (
                    <motion.div 
                      key={`back-${flashcardView}`} 
                      initial={{ rotateY: reduceCardMotion ? 0 : -90 }}
                      animate={{ rotateY: 0 }}
                      exit={{ rotateY: reduceCardMotion ? 0 : 90 }}
                      transition={{ duration: reduceCardMotion ? 0 : 0.18, ease: 'easeInOut' }}
                      style={{ transformPerspective: 1200, backfaceVisibility: 'hidden' }}
                      className="vocab-flashcard-content w-full flex flex-col justify-center items-center text-center space-y-2"
                    >
                      {flashcardView === 'word' ? (
                        <div className="vocab-word-answer w-full flex flex-col items-center gap-2">
                          {currentItem.onyomi || currentItem.kunyomi ? (
                            <div lang="ja" className="vocab-answer-reading flex flex-col items-center gap-0.5 text-xl sm:text-2xl font-bold text-slate-100">
                              {currentItem.onyomi && <span><b className="text-sky-300 text-base mr-1">音</b>{currentItem.onyomi}</span>}
                              {currentItem.kunyomi && <span><b className="text-amber-300 text-base mr-1">訓</b>{currentItem.kunyomi}</span>}
                            </div>
                          ) : <PitchAccentDisplay kanji={currentItem.kanji} reading={currentItem.hiragana} meaning={currentItem.meaning} variant="transparent" className="vocab-answer-reading" />}
                          {(currentItem.hanViet || (currentItem.kanji && getHanViet(currentItem.kanji))) && <p className="vocab-answer-hanviet text-sm font-semibold uppercase text-emerald-400">{currentItem.hanViet || getHanViet(currentItem.kanji)}</p>}
                          <h3 className="text-base sm:text-lg font-bold text-emerald-400">{currentItem.meaning}</h3>
                          {renderFlashcardWordTypes(currentItem)}
                          <button type="button" onClick={e => { e.stopPropagation(); handleSpeak(currentItem.kanji || currentItem.hiragana); }} onKeyDown={e => e.stopPropagation()} aria-label="Phát âm từ vựng" className={`p-1 text-slate-400 hover:text-white rounded${speakClassFor(currentItem.kanji || currentItem.hiragana)}`}><Volume2 className="w-4 h-4" /></button>
                          {currentItem.kanjiWords?.length ? <div className="w-full max-w-lg mt-1 space-y-3 text-left">
                            {currentItem.kanjiWords.map((w: any, i: number) => <div key={i} className="pt-3 border-t border-[#343d5f]/40">
                              {w.word && /[\u4e00-\u9faf]/.test(w.word) && getHanViet(w.word) && <div className="text-[10px] font-bold uppercase tracking-wide text-rose-500 leading-none mb-1">{getHanViet(w.word)}</div>}
                              {w.word && <p lang="ja" className="text-sm"><b className="text-emerald-600 text-base">{w.word}</b> <span className="text-slate-500">（{w.reading}）</span> <span className="text-slate-700">{w.meaning}</span></p>}
                              {w.sentence && <div className="mt-2 flex items-start gap-2">
                                <div className="flex-1 min-w-0 text-base sm:text-lg text-slate-100 leading-[2.2] pt-1">{renderExampleSentenceWithFurigana(w.sentence, currentItem)}</div>
                                <button type="button" onClick={e => { e.stopPropagation(); handleSpeak(w.sentence, true); }} onKeyDown={e => e.stopPropagation()} aria-label="Phát âm câu ví dụ" className={`p-1 shrink-0 text-slate-400 hover:text-white rounded${speakClassFor(w.sentence)}`}><Volume2 className="w-4 h-4" /></button>
                              </div>}
                              {w.sentenceVi && <p className="mt-1 text-xs text-slate-400 leading-relaxed">{w.sentenceVi}</p>}
                            </div>)}
                            {currentItem.notes && <div className="pt-3 border-t border-[#343d5f]/40"><div className="text-[11px] font-bold text-sky-600 mb-1">🧩 Mẹo nhớ</div><p className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line">{currentItem.notes}</p></div>}
                          </div> : (<>
                          {(() => {
                            const ex = ensureVocabExample(currentItem);
                            return <div className="vocab-word-example w-full max-w-lg mt-2 pt-3 text-left relative border-t border-[#343d5f]/40">
                              <button type="button" onClick={e => { e.stopPropagation(); handleSpeak(ex.exampleSentence, true); }} onKeyDown={e => e.stopPropagation()} aria-label="Phát âm câu ví dụ" className={`absolute right-0 top-3 p-1 text-slate-400 hover:text-white rounded${speakClassFor(ex.exampleSentence)}`}><Volume2 className="w-3 h-3" /></button>
                              <div className="pr-8 text-base sm:text-lg text-slate-100 leading-relaxed">{renderExampleSentenceWithFurigana(ex.exampleSentence, currentItem)}</div>
                              {ex.exampleTranslation && <p className="mt-2 text-xs text-slate-400 leading-relaxed">{ex.exampleTranslation}</p>}
                              {currentItem.exampleCredit && <p className="mt-1 text-[10px] text-slate-500">{currentItem.exampleCredit}</p>}
                            </div>;
                          })()}
                          {currentItem.id.startsWith('kg_') && currentItem.notes && <div className="w-full max-w-lg mt-1 pt-3 border-t border-[#343d5f]/40 text-left"><div className="text-[11px] font-bold text-sky-600 mb-1">🧩 Mẹo nhớ & dễ nhầm</div><p className="text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line">{currentItem.notes}</p></div>}
                          {currentItem.kanjiWords?.length > 1 && <div className="w-full max-w-lg mt-1 space-y-2 text-left">
                            {currentItem.kanjiWords.slice(1).map((w: any, i: number) => <div key={i} className="pt-2 border-t border-[#343d5f]/40">
                              <p lang="ja" className="text-sm"><b className="text-emerald-300 text-base">{w.word}</b> <span className="text-slate-400">（{w.reading}）</span> <span className="text-slate-300">{w.meaning}</span></p>
                              {w.sentence && <div className="text-base text-slate-100 leading-relaxed">{renderExampleSentenceWithFurigana(w.sentence, currentItem)}</div>}
                              {w.sentenceVi && <p className="text-xs text-slate-400">{w.sentenceVi}</p>}
                            </div>)}
                          </div>}
                          </>)}
                        </div>
                      ) : (
                        <div className="space-y-2 flex flex-col items-center w-full">
                          {currentItem.onyomi || currentItem.kunyomi ? (
                            <div lang="ja" className="vocab-answer-reading flex flex-col items-center gap-0.5 text-xl sm:text-2xl font-bold text-slate-100">
                              {currentItem.onyomi && <span><b className="text-sky-300 text-base mr-1">音</b>{currentItem.onyomi}</span>}
                              {currentItem.kunyomi && <span><b className="text-amber-300 text-base mr-1">訓</b>{currentItem.kunyomi}</span>}
                            </div>
                          ) : <PitchAccentDisplay kanji={currentItem.kanji} reading={currentItem.hiragana} meaning={currentItem.meaning} variant="transparent" className="vocab-answer-reading" />}
                          {(currentItem.hanViet || (currentItem.kanji && getHanViet(currentItem.kanji))) && <p className="vocab-answer-hanviet text-sm font-semibold uppercase text-emerald-400">{currentItem.hanViet || getHanViet(currentItem.kanji)}</p>}
                          <h3 className="text-base sm:text-lg font-bold text-emerald-400">{currentItem.meaning}</h3>
                          {renderFlashcardWordTypes(currentItem)}
                          {currentItem.id.startsWith('kj_') && currentItem.notes && <p className="w-full max-w-lg mt-2 pt-2 border-t border-[#343d5f]/40 text-left text-xs sm:text-sm text-slate-300 leading-relaxed whitespace-pre-line">{currentItem.notes}</p>}
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
                {!(showFlashcardAnswer && flashcardView === 'word') && <button type="button" onClick={e => { e.stopPropagation(); handleSpeak(flashcardView === 'example' && !showFlashcardAnswer ? ensureVocabExample(currentItem).exampleSentence : currentItem.kanji || currentItem.hiragana, flashcardView === 'example' && !showFlashcardAnswer); }} onKeyDown={e => e.stopPropagation()} aria-label={flashcardView === 'example' && !showFlashcardAnswer ? 'Phát âm câu ví dụ' : 'Phát âm từ vựng'} title="Nghe âm thanh (R)" className={`vocab-flashcard-audio self-center p-2 text-slate-400 hover:text-white rounded-lg${speakClassFor(flashcardView === 'example' && !showFlashcardAnswer ? ensureVocabExample(currentItem).exampleSentence : currentItem.kanji || currentItem.hiragana)}`}><Volume2 className="w-5 h-5" /></button>}
              </motion.div>
              </AnimatePresence>
              </div>

              <div className="vocab-flashcard-shortcuts bg-[#242b45] text-slate-400" aria-label="Phím tắt học từ vựng">
                <span>Phím tắt:</span><span><kbd>Space</kbd> lật</span><span><kbd>Z</kbd> biết</span><span><kbd>X</kbd> chưa biết</span><span><kbd>←</kbd><kbd>→</kbd> chuyển thẻ</span><span><kbd>R</kbd> nghe</span>
              </div>
              <div className="vocab-flashcard-controls bg-[#1a1f33]/90 border-t border-[#343d5f]">
                <div className="vocab-flashcard-tabs flex items-center gap-1" role="group" aria-label="Nội dung thẻ">
                  <button type="button" onClick={() => { setFlashcardView('word'); setShowFlashcardAnswer(false); }} aria-pressed={flashcardView === 'word'} className={`px-2 py-1 rounded-md text-xs transition-colors ${flashcardView === 'word' ? 'bg-[#00c975] text-white' : 'text-slate-400 hover:text-white'}`}>Từ đơn</button>
                  <button type="button" onClick={() => { setFlashcardView('example'); setShowFlashcardAnswer(false); }} aria-pressed={flashcardView === 'example'} className={`px-2 py-1 rounded-md text-xs transition-colors ${flashcardView === 'example' ? 'bg-[#00c975] text-white' : 'text-slate-400 hover:text-white'}`}>Ví dụ</button>
                </div>
                <div className="vocab-flashcard-review flex items-center justify-center gap-3">
                <button
                  type="button"
                  id="btn-flashcard-fail"
                  onClick={() => handleFlashcardMark(false)}
                  className="vocab-flashcard-mark bg-rose-950/70 hover:bg-rose-900/80 text-rose-400 rounded-lg flex items-center justify-center transition-colors touch-manipulation"
                  title="Chưa thuộc (Phím tắt: X)"
                  aria-label="Chưa thuộc (Phím tắt: X)"
                >
                  <X className="w-5 h-5 text-rose-400 stroke-[2.5] shrink-0" />
                </button>
                <span className="text-xs font-semibold tabular-nums whitespace-nowrap text-slate-200" aria-live="polite">{currentIndex + 1} / {lessonItems.length}</span>
                <button
                  type="button"
                  id="btn-flashcard-pass"
                  onClick={() => handleFlashcardMark(true)}
                  className="vocab-flashcard-mark bg-emerald-950/70 hover:bg-emerald-900/80 text-emerald-400 rounded-lg flex items-center justify-center transition-colors touch-manipulation"
                  title="Đã thuộc (Phím tắt: Z)"
                  aria-label="Đã thuộc (Phím tắt: Z)"
                >
                  <Check className="w-5 h-5 text-emerald-400 stroke-[2.5] shrink-0" />
                </button>
                </div>
                <button type="button" onClick={() => { setFlashcardDirection(p => p === 'JP_VI' ? 'VI_JP' : 'JP_VI'); setShowFlashcardAnswer(false); }} className="vocab-flashcard-direction flex items-center justify-center gap-1 text-slate-300 hover:text-white text-[11px] whitespace-nowrap rounded-md" title="Đổi chiều học" aria-label="Đổi chiều học"><ArrowLeftRight className="w-3 h-3" />{flashcardDirection === 'JP_VI' ? 'JP–VI' : 'VI–JP'}</button>
                <div className="vocab-flashcard-tools flex items-center justify-end gap-1" role="group" aria-label="Công cụ học">
                  <SrsSwitch compact />
                  {currentItem && (flashcardView === 'example' && currentItem.exampleSentence
                    ? <AiAnalyzeButton kind="sentence" text={currentItem.exampleSentence} context={currentItem.exampleTranslation} />
                    : <AiAnalyzeButton kind="vocab" text={currentItem.kanji || currentItem.hiragana} context={`${currentItem.hiragana} — ${currentItem.meaning}`} />)}
                  <button type="button" onClick={() => { setIsAutoplay(false); setCurrentIndex(0); setShowFlashcardAnswer(false); setReactionState('neutral'); }} title="Học lại từ đầu" aria-label="Học lại từ đầu"><RotateCcw className="w-4 h-4" /></button>
                  <button type="button" onClick={() => setIsAutoplay(p => !p)} title={isAutoplay ? 'Dừng tự động lật thẻ' : 'Tự động lật thẻ'} aria-label={isAutoplay ? 'Dừng tự động lật thẻ' : 'Tự động lật thẻ'} aria-pressed={isAutoplay} className={isAutoplay ? 'text-amber-400' : ''}>{isAutoplay ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}</button>
                  <button type="button" onClick={() => setIsShuffle(p => !p)} title="Đổi thứ tự ngẫu nhiên" aria-label="Đổi thứ tự ngẫu nhiên" aria-pressed={isShuffle} className={isShuffle ? 'text-emerald-400' : ''}><Shuffle className="w-4 h-4" /></button>
                  <button type="button" onClick={() => setIsExpanded(p => !p)} title={isExpanded ? 'Thu nhỏ giao diện' : 'Phóng to giao diện'} aria-label={isExpanded ? 'Thu nhỏ giao diện' : 'Phóng to giao diện'} aria-pressed={isExpanded}>{isExpanded ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}</button>
                  <button type="button" onClick={() => setShowOptions(p => !p)} title="Tùy chọn hiển thị & Cài đặt" aria-label="Tùy chọn hiển thị & Cài đặt" aria-expanded={showOptions} className={showOptions ? 'text-amber-400' : ''}><Settings className="w-4 h-4" /></button>
                </div>
              </div>
            </div>
          )}

          {/* QUIZ MODE - Clean, Compact, Scalable & Dual Direction */}
          {selectedMode === 'quiz' && currentItem && (
            <div className="vocab-quiz-block bg-[#242b45] border border-[#343d5f] rounded-lg p-4 sm:p-5 w-full relative z-10 flex flex-col justify-between">
              {/* Quiz Header Bar: Audio on Left, Direction Toggle & Pills & Settings on Right */}
              <div className="flex flex-wrap items-center justify-between pb-2 border-b border-[#343d5f]/60 gap-2">
                <button 
                  onClick={() => currentItem && handleSpeak(currentItem.kanji || currentItem.hiragana)}
                  className={`flex items-center gap-1.5 text-slate-400 hover:text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer${speakCls}`}
                  title="Phát âm từ vựng (Phím R)"
                >
                  <Volume2 className="w-4 h-4 text-slate-300 group-hover:text-white shrink-0" />
                  <span>Bí quá thì nghe (R)</span>
                </button>

                <div className="flex items-center gap-1.5 sm:gap-2">
                  <div className="flex items-center gap-0.5 bg-[#1a1f33]/70 p-0.5 rounded-md" role="group" aria-label="Kiểu câu hỏi">
                    {([['reading', 'Cách đọc'], ['kanji', 'Kanji'], ['meaning', 'Ý nghĩa']] as const).map(([type, label]) => (
                      <button key={type} type="button" onClick={() => setQuizQueryType(type)} aria-pressed={quizQueryType === type} className={`px-2 py-1 rounded text-[11px] transition-colors ${quizQueryType === type ? 'bg-[#00c975] text-white' : 'text-slate-400 hover:text-white'}`}>{label}</button>
                    ))}
                  </div>
                  <button type="button" onClick={() => setShowOptions(p => !p)} aria-label="Cài đặt trắc nghiệm" aria-expanded={showOptions} className="p-1 text-slate-400 hover:text-white rounded"><Settings className="w-3.5 h-3.5" /></button>
                </div>
              </div>

              {/* Question Center: Adapts to studyDirection */}
              <div className="vocab-quiz-prompt text-center py-4 flex flex-col items-center justify-center min-h-[140px] sm:min-h-[150px]">
                {studyDirection === 'VI_JP' ? (
                  // VIETNAMESE -> JAPANESE MODE
                  <div className="space-y-1 sm:space-y-2">
                    <span className="inline-block px-2.5 py-0.5 bg-purple-950/60 border border-purple-500/40 text-purple-300 text-[11px] font-bold rounded-full uppercase tracking-wider">
                      🇻🇳 Nghĩa tiếng Việt
                    </span>
                    <h2 className="text-xl sm:text-2xl md:text-3xl font-bold text-white tracking-wide font-display text-center">
                      {hasAnswered ? currentItem.meaning : quizMeaning(currentItem.meaning)}
                    </h2>
                    <p className="text-xs text-slate-400 font-medium">
                      Chọn từ tiếng Nhật tương ứng bên dưới
                    </p>

                    {/* Reveal Japanese details if answered */}
                    {hasAnswered && (
                      <motion.div 
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="pt-2 flex flex-col items-center gap-1 border-t border-[#343d5f]/60 mt-2"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-xl sm:text-2xl font-bold text-emerald-400">
                            {currentItem.kanji || currentItem.hiragana}
                          </span>
                          <button
                            onClick={() => currentItem && handleSpeak(currentItem.kanji || currentItem.hiragana)}
                            className={`p-1 rounded-md bg-[#1a1f33] hover:bg-[#2b3353] text-slate-300 hover:text-white transition-colors${speakCls}`}
                            title="Nghe phát âm"
                          >
                            <Volume2 className="w-4 h-4 text-emerald-400" />
                          </button>
                        </div>
                        {currentItem.kanji && (
                          <div className="flex items-center gap-2 text-xs">
                            <span className="text-slate-400">Cách đọc: <strong className="text-slate-200">{currentItem.hiragana}</strong></span>
                            <span className="text-[#38bdf8] font-bold uppercase">[{currentItem.hanViet || getHanViet(currentItem.kanji)}]</span>
                          </div>
                        )}
                      </motion.div>
                    )}
                  </div>
                ) : (
                  // JAPANESE -> VIETNAMESE MODE
                  <div className="space-y-0.5 sm:space-y-1">
                    <div className="flex justify-center my-0.5 sm:my-1">
                      <div className="space-y-2">
                        <h2 className="text-2xl sm:text-3xl md:text-4xl font-medium text-white tracking-wide text-center">
                          {quizType === 'kanji' && !hasAnswered ? currentItem.hiragana : currentItem.kanji || currentItem.hiragana}
                        </h2>
                        {(quizType === 'meaning' || hasAnswered || (showFurigana && quizType === 'reading')) && itemHasKanji && <p className="text-sm text-slate-300">{currentItem.hiragana}</p>}
                        {quizType !== quizQueryType && !hasAnswered && (
                          <p className="text-[11px] text-slate-400 text-center">Từ này không có Kanji nên hỏi nghĩa</p>
                        )}
                      </div>
                    </div>

                    {/* Sino-Vietnamese (Hán Việt) in sky blue */}
                    {itemHasKanji && (quizType !== 'meaning' || hasAnswered) && (
                      <p className="text-xs sm:text-sm font-bold text-[#38bdf8] uppercase tracking-wider text-center mt-0.5">
                        {currentItem.hanViet || getHanViet(currentItem.kanji)}
                      </p>
                    )}

                    {/* Vietnamese Meaning shown if answered or in non-meaning modes */}
                    {(hasAnswered || quizType !== 'meaning') && (
                      <p className="text-xs sm:text-sm md:text-base text-slate-300 font-medium text-center mt-0.5 max-w-md mx-auto">
                        {currentItem.meaning}
                      </p>
                    )}

                    {/* Pitch Accent Display if enabled */}
                    {showPitchAccent && hasAnswered && (
                      <div className="mt-1 scale-85 sm:scale-95 origin-center">
                        <PitchAccentDisplay 
                          kanji={currentItem.kanji} 
                          reading={currentItem.hiragana} 
                          meaning={currentItem.meaning}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 4 Choices Grid (2x2) */}
              <div className="vocab-quiz-choices grid grid-cols-2 gap-2 my-2 sm:my-3">
                {quizOptions.map((option, idx) => {
                  const isSelected = selectedAnswerIndex === idx;
                  const correctVal = studyDirection === 'VI_JP'
                    ? (quizType === 'reading' ? currentItem.hiragana : (currentItem.kanji || currentItem.hiragana))
                    : (quizType === 'reading' 
                      ? currentItem.hiragana 
                      : quizType === 'kanji' 
                      ? currentItem.kanji || currentItem.hiragana 
                      : quizMeaning(currentItem.meaning));
                  const isCorrectAnswer = option === correctVal;
                  
                  let btnStyle = hiddenOptions.includes(idx) ? 'bg-[#202742]/40 border-slate-700/40 text-slate-500 opacity-25 line-through' : 'bg-[#2b3353]/70 hover:bg-[#343e65] border-[#3e4873] text-white';
                  if (hasAnswered) {
                    if (isCorrectAnswer) {
                      btnStyle = 'bg-emerald-950/70 border-emerald-500 text-emerald-300 ring-1 ring-emerald-500 font-bold';
                    } else if (isSelected) {
                      btnStyle = 'bg-rose-950/70 border-rose-500 text-rose-300 ring-1 ring-rose-500 font-bold';
                    } else {
                      btnStyle = 'bg-[#202742]/40 border-slate-700/40 text-slate-500 opacity-35';
                    }
                  }

                  return (
                    <button
                      key={idx}
                      disabled={hasAnswered || hiddenOptions.includes(idx)}
                      onClick={() => handleSelectAnswer(idx)}
                      className={`px-3.5 sm:px-5 py-2.5 sm:py-3.5 rounded-md border text-left flex items-center justify-between transition-all group cursor-pointer ${btnStyle}`}
                    >
                      <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
                        <span className="text-slate-400 text-xs sm:text-sm font-mono font-bold shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-medium tracking-wide text-sm sm:text-base whitespace-normal break-words">
                          {option}
                        </span>
                      </div>
                      {hasAnswered && isCorrectAnswer && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>

              {/* Feedback & Continue Button when Answered */}
              {hasAnswered && (
                <div className="space-y-2 pt-1">
                  {/* Supplementary example sentence */}
                  {(() => {
                    const ex = ensureVocabExample(currentItem);
                    return (
                      <div className="p-2.5 sm:p-3 bg-[#1a1f33]/80 border border-[#343d5f] rounded-xl text-xs space-y-1 text-left">
                        <div className="flex items-center justify-between text-slate-400">
                          <span className="font-bold uppercase text-[10px] text-sky-400">Ví dụ minh họa:</span>
                          <button 
                            onClick={() => handleSpeak(ex.exampleSentence, true)}
                            className={`text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer${speakCls}`}
                          >
                            <Volume2 className="w-3 h-3 text-sky-400" />
                            <span>Nghe câu</span>
                          </button>
                        </div>
                        <div className="text-slate-200 font-medium py-1">
                          {renderExampleSentenceWithFurigana(ex.exampleSentence, currentItem)}
                        </div>
                        {ex.exampleTranslation && (
                          <p className="text-slate-400 italic text-[11px]">
                            {ex.exampleTranslation}
                          </p>
                        )}
                      </div>
                    );
                  })()}

                  <div className="flex justify-center">
                    <button 
                      onClick={handleNext}
                      className="px-6 py-2.5 bg-[#00c975] hover:bg-emerald-600 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transform active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>{autoAdvance ? '⏳ Tự chuyển sau 1.5s... hoặc Bấm Tiếp tục (Enter / Space)' : 'Tiếp tục (Enter / Space)'}</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              <div className="vocab-quiz-footer flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 mt-2">
                <div className="flex-1 text-center">Nhấn <kbd>1–4</kbd> để chọn · <kbd>Space</kbd> để tiếp tục · <kbd>R</kbd> nghe audio</div>
                <HintButton label="50/50" disabled={hasAnswered || hiddenOptions.length > 0} onUse={() => {
                  const correct = quizCorrectValue();
                  setHiddenOptions(shuffled(quizOptions.map((o, i) => o === correct ? -1 : i).filter(i => i >= 0)).slice(0, 2));
                }} />
                <button type="button" onClick={handleSurrender} disabled={hasAnswered} className="inline-flex items-center gap-1 text-slate-400 hover:text-white disabled:opacity-40"><Heart className="w-3 h-3" /> Câu này bó tay</button>
              </div>
              <div className="mt-5 text-xs text-slate-400">{currentIndex + 1} / {lessonItems.length}</div>
              <div className="absolute bottom-0 left-0 h-0.5 bg-[#00c975]" style={{ width: `${((currentIndex + 1) / lessonItems.length) * 100}%` }} />
            </div>
          )}

          {selectedMode === 'conjugate' && <VocabConjugateMode items={lessonItems} />}

          {selectedMode === 'sentence' && currentItem && <VocabSentenceMode item={currentItem} onNext={handleNext} />}
          {selectedMode === 'write' && currentItem && <KanjiWriteMode item={currentItem} onNext={handleNext} />}

          {selectedMode === 'cram' && currentItem && (
            <div className="vocab-cram-exercise w-full max-w-lg mx-auto space-y-5 relative">
              {/* Mascot decoration */}
              <div className="absolute left-[-100px] top-4 opacity-10 select-none pointer-events-none hidden lg:flex flex-col items-center">
                <span className="text-7xl">🦉</span>
                <span className="text-3xl absolute -right-3 -bottom-1">
                  ⌨️
                </span>
              </div>

              <div className="text-center space-y-3">
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono font-bold uppercase tracking-wide">
                  Nhập từ vựng tương ứng nghĩa:
                </span>
                <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight font-display">
                  {currentItem.meaning}
                </h3>
                
                {/* Unified Interactive Character Slots */}
                <div 
                  onClick={() => cramInputRef.current?.focus()}
                  className="relative py-3 px-3 flex flex-wrap justify-center items-center gap-2 sm:gap-2.5 cursor-text select-none min-h-[70px]"
                >
                  {/* Invisible input capturing keystrokes & converting Romaji */}
                  <input 
                   
                    ref={cramInputRef}
                    type="text"
                    autoFocus
                    value={cramInput}
                    onChange={(e) => {
                      const targetIsKatakana = isKatakana(currentItem?.hiragana || '') || isKatakana(currentItem?.kanji || '');
                      let text = convertRomajiToHiragana(e.target.value);
                      if (targetIsKatakana) {
                        text = hiraganaToKatakana(text);
                      }
                      setCramInput(text);
                      if (cramFeedback !== 'neutral') {
                        setCramFeedback('neutral');
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.nativeEvent.isComposing) return; // Enter chốt chữ của bộ gõ Nhật
                      if (
                        e.key === 'Tab' || 
                        (e.shiftKey && e.key === 'Enter') || 
                        e.key === 'F1' || 
                        ((e.ctrlKey || e.altKey) && (e.key === 'h' || e.key === 'H' || e.key === 'g' || e.key === 'G'))
                      ) {
                        e.preventDefault();
                        e.stopPropagation();
                        handleProvideHint();
                        return;
                      }

                      if (e.key === 'Enter') {
                        e.preventDefault();
                        e.stopPropagation();
                        if (cramFeedback === 'correct') {
                          handleNext();
                        } else {
                          handleCheckCram();
                        }
                      }
                    }}
                    className="absolute inset-0 opacity-0 w-full h-full cursor-text pointer-events-auto"
                    aria-label="Nhập từ vựng tiếng Nhật"
                  />

                  {/* Character Slot Dashes with Direct Real-time Display */}
                  {(() => {
                    const targetIsKatakana = isKatakana(currentItem.hiragana || '') || isKatakana(currentItem.kanji || '');
                    let targetStr = normalizeCramStr(currentItem.hiragana);
                    if (targetIsKatakana) {
                      targetStr = hiraganaToKatakana(targetStr);
                    }
                    const totalSlots = Math.max(targetStr.length, cramInput.length);
                    const slotIndices = Array.from({ length: totalSlots }, (_, i) => i);

                    return slotIndices.map((idx) => {
                      const typedChar = cramInput[idx] || '';
                      const isHinted = idx < cramHintsUsed && !typedChar;
                      const displayChar = typedChar || (isHinted ? targetStr[idx] : '');
                      const isActive = idx === cramInput.length && cramFeedback === 'neutral';

                      return (
                        <div
                          key={idx}
                          className={`
                            relative flex items-center justify-center font-jp font-bold transition-all duration-200 transform
                            w-10 sm:w-12 h-12 sm:h-14 text-xl sm:text-2xl rounded-2xl border-2
                            ${
                              cramFeedback === 'correct'
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-400 dark:text-emerald-300 font-extrabold ring-2 ring-emerald-400/40 shadow-lg shadow-emerald-500/20 scale-105'
                                : cramFeedback === 'wrong'
                                ? 'bg-rose-500/20 border-rose-400 text-rose-500 dark:text-rose-300 font-extrabold ring-2 ring-rose-400/40 shadow-lg shadow-rose-500/20'
                                : typedChar
                                ? 'bg-sky-500/15 border-sky-400 dark:border-sky-400 text-slate-900 dark:text-sky-200 font-extrabold shadow-sm shadow-sky-500/10'
                                : isHinted
                                ? 'bg-amber-500/15 border-amber-400 text-amber-600 dark:text-amber-300 font-bold shadow-sm shadow-amber-500/10'
                                : isActive
                                ? 'bg-indigo-500/20 border-indigo-500 dark:border-indigo-400 text-indigo-500 dark:text-indigo-300 ring-2 ring-indigo-500/40 shadow-md shadow-indigo-500/30 scale-105'
                                : 'bg-slate-100/90 dark:bg-[#181d30]/90 border-slate-300 dark:border-[#2e3756] text-slate-400 dark:text-slate-500 shadow-inner'
                            }
                          `}
                        >
                          {displayChar ? (
                            <span>{displayChar}</span>
                          ) : isActive ? (
                            <span className="w-0.5 h-6 bg-indigo-500 dark:bg-indigo-400 animate-pulse rounded-full shadow-sm shadow-indigo-400" />
                          ) : (
                            <span className="w-2 h-2 rounded-full bg-slate-400/60 dark:bg-slate-600/60" />
                          )}
                        </div>
                      );
                    });
                  })()}
                </div>
              </div>

              {/* Standard Keyboard Action Buttons & Feedback */}
              <div className="space-y-4">
                <div className="flex gap-2 sm:gap-3">
                  <button 
                    type="button"
                    onClick={handleProvideHint}
                    disabled={
                      (() => {
                        const targetIsKatakana = isKatakana(currentItem.hiragana || '') || isKatakana(currentItem.kanji || '');
                        let str = normalizeCramStr(currentItem.hiragana);
                        if (targetIsKatakana) str = hiraganaToKatakana(str);
                        return cramHintsUsed >= str.length || cramFeedback === 'correct';
                      })()
                    }
                    className="flex-1 py-3 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/30 dark:hover:bg-amber-950/50 text-amber-900 dark:text-amber-200 font-bold text-xs sm:text-sm rounded-xl border border-amber-200 dark:border-amber-800 transition-all disabled:opacity-40 cursor-pointer flex items-center justify-center gap-2"
                  >
                    <span>💡 Gợi ý ({cramHintsUsed}/{
                      (() => {
                        const targetIsKatakana = isKatakana(currentItem.hiragana || '') || isKatakana(currentItem.kanji || '');
                        let str = normalizeCramStr(currentItem.hiragana);
                        if (targetIsKatakana) str = hiraganaToKatakana(str);
                        return str.length;
                      })()
                    })</span>
                    <span className="text-[10px] font-mono font-bold bg-amber-200/80 dark:bg-amber-900/80 text-amber-900 dark:text-amber-100 px-1.5 py-0.5 rounded border border-amber-300 dark:border-amber-700">
                      Tab
                    </span>
                  </button>
                  <button 
                    type="button"
                    onClick={() => {
                      if (cramFeedback === 'correct') {
                        handleNext();
                      } else {
                        handleCheckCram();
                      }
                    }}
                    className={`flex-1 py-3 font-bold text-xs sm:text-sm rounded-xl transition-all shadow-md cursor-pointer flex items-center justify-center gap-1.5 ${
                      cramFeedback === 'correct'
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/20 ring-2 ring-emerald-400'
                        : 'bg-slate-800 hover:bg-slate-700 dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white shadow-slate-600/10'
                    }`}
                  >
                    <span>{cramFeedback === 'correct' ? 'Câu kế tiếp' : 'Kiểm tra'}</span>
                    <span className="text-[10px] font-mono opacity-80">(Enter ↵)</span>
                  </button>
                </div>

                {/* Submitting Feedback Notification */}
                {cramFeedback !== 'neutral' && (
                  <div className={`p-3 rounded-xl border text-center text-xs font-bold ${
                    cramFeedback === 'correct'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                      : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                  }`}>
                    {cramFeedback === 'correct'
                      ? '🎉 Chính xác! Nhấn Enter ↵ một lần nữa để chuyển sang câu kế tiếp.'
                      : '😿 Chưa đúng! Gõ lại hoặc nhấn Gợi ý, sau đó nhấn Enter ↵ để kiểm tra.'}
                  </div>
                )}
              </div>
            </div>
          )}

          {selectedMode === 'dokkai' && currentItem && (
            <div className="vocab-quiz-block vocab-dokkai-block border rounded-lg p-4 sm:p-5 w-full relative z-10 flex flex-col">
              <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
                <button type="button" onClick={() => handleSpeak(currentItem.exampleSentence, true)} className={`flex items-center gap-2 py-1${speakClassFor(currentItem.exampleSentence)}`} aria-label="Nghe câu đọc hiểu"><Volume2 className="w-4 h-4" /><span>Bí quá thì nghe</span></button>
                <div className="flex items-center gap-2">
                  <AiAnalyzeButton kind="sentence" text={currentItem.exampleSentence} context={currentItem.exampleTranslation} />
                  <button type="button" onClick={() => setShowDokkaiTranslation(value => !value)} aria-pressed={showDokkaiTranslation} aria-label="Hiện nghĩa tiếng Việt" title="Ẩn / hiện nghĩa tiếng Việt" className="p-2 rounded">{showDokkaiTranslation ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}</button>
                  <button type="button" onClick={() => setShowOptions(value => !value)} aria-label="Cài đặt đọc hiểu" className="p-2"><Settings className="w-4 h-4" /></button>
                </div>
              </div>
              <div className="vocab-dokkai-prompt flex flex-col items-center justify-center text-center gap-3 px-2">
                <div className="w-full text-lg sm:text-2xl leading-relaxed">{renderDokkaiSentenceWithCloze(currentItem.exampleSentence, currentItem, dokkaiHasAnswered, selectedDokkaiIndex, dokkaiOptions)}</div>
                {(showDokkaiTranslation || dokkaiHasAnswered) && <p className="text-xs sm:text-sm text-slate-400">{currentItem.exampleTranslation}</p>}
              </div>
              <div className="vocab-quiz-choices grid grid-cols-2 gap-2 my-3">
                {dokkaiOptions.map((option, idx) => {
                  const correct = option === (currentItem.kanji || currentItem.hiragana);
                  const selected = selectedDokkaiIndex === idx;
                  const state = dokkaiHasAnswered ? correct ? 'correct' : selected ? 'incorrect' : 'inactive' : '';
                  return <button type="button" key={idx} disabled={dokkaiHasAnswered} onClick={() => handleSelectDokkai(idx)} className={`vocab-dokkai-choice ${state} flex items-center gap-3 text-left px-4 py-3 rounded-md border`}>
                    <span className="text-xs text-slate-400 shrink-0">{idx + 1}</span><span className="flex-1 text-base sm:text-lg break-words">{option}</span>
                    {dokkaiHasAnswered && correct && <Check className="w-4 h-4 shrink-0" />}{dokkaiHasAnswered && selected && !correct && <X className="w-4 h-4 shrink-0" />}
                  </button>;
                })}
              </div>
              <div className="vocab-quiz-footer flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 mt-2">
                <div className="flex-1 text-center">Nhấn <kbd>1–4</kbd> để chọn, <kbd>Space</kbd> để tiếp tục, <kbd>R</kbd> nghe audio</div>
                <button type="button" disabled={dokkaiHasAnswered} onClick={handleDokkaiBỏTay} className="py-2 disabled:opacity-40">♡ Câu này bó tay</button>
              </div>
              <div className="vocab-dokkai-bottom flex items-center justify-between gap-3 mt-auto pt-5 text-xs text-slate-400"><span>{currentIndex + 1} / {lessonItems.length}</span>{dokkaiHasAnswered && <button type="button" onClick={handleNext} className="flex items-center gap-1 py-2 text-emerald-400">Tiếp tục <ChevronRight className="w-4 h-4" /></button>}</div>
              <div className="vocab-dokkai-progress"><span style={{width: `${((currentIndex + (dokkaiHasAnswered ? 1 : 0)) / Math.max(1, lessonItems.length)) * 100}%`}} /></div>
            </div>
          )}
          {selectedMode === 'shadowing' && currentItem && (
            <div className="vocab-shadowing-exercise space-y-6 w-full max-w-3xl mx-auto relative">
              {/* Mascot decoration */}
              <div className="absolute right-0 bottom-0 opacity-10 select-none pointer-events-none hidden lg:flex flex-col items-center">
                <span className="text-7xl">🦉</span>
                <span className="text-3xl absolute -left-3 -top-1">🎧</span>
              </div>

              <div className="text-center space-y-1.5">
                <span className="text-xs text-slate-600 font-mono font-bold uppercase block">Nghe đuổi & Sắp xếp câu ghép chuẩn xác</span>
                <p className="text-xs text-slate-400">Hãy nghe phát âm rồi ráp mảnh ghép thành câu văn mẫu Nhật Bản hoàn chỉnh</p>
              </div>

              {/* Audio player simulator wave */}
              <div className="bg-slate-50/50 border border-slate-100 p-4 rounded-2xl flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <button 
                    type="button"
                    onClick={() => handleSpeak(currentItem.exampleSentence)}
                    aria-label="Phát câu ví dụ"
                    className={`w-10 h-10 bg-slate-600 hover:bg-slate-500 text-white rounded-full flex items-center justify-center shadow-sm${speakClassFor(currentItem.exampleSentence)}`}
                  >
                    <Volume2 className="w-5 h-5" />
                  </button>
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">Ví dụ Nhật ngữ chuẩn mẫu</span>
                    <span className="text-[10px] text-slate-400 font-mono block">Nhấn loa để phát đi phát lại từ vựng dài</span>
                  </div>
                </div>

                {/* Equalizer: idle breathing, bouncing while the sentence plays */}
                <div
                  className={`vocab-shadow-wave${isPlayingWave || speakingText === currentItem.exampleSentence ? ' is-playing' : ''}`}
                  aria-hidden="true"
                >
                  {[0, 1, 2, 3, 4, 5, 6].map(i => <span key={i} />)}
                </div>
              </div>

              {/* Empty slots for assembled fragments */}
              <div className="min-h-[70px] bg-slate-50/20 border-2 border-dashed border-slate-200 p-4 rounded-xl flex flex-wrap gap-2.5 items-center justify-center">
                {shadowingSelectedIndices.length === 0 ? (
                  <span className="text-xs text-slate-400 font-medium">Nhấp các từ phía dưới hoặc gõ phím số để ghép câu</span>
                ) : (
                  shadowingSelectedIndices.map((chipIdx, sIdx) => {
                    const chip = shadowingChips[chipIdx];
                    return (
                      <span 
                        key={sIdx} 
                        onClick={() => handleRemoveChipAtIndex(sIdx)}
                        className="px-3.5 py-1.5 bg-slate-700 text-white rounded-lg text-sm font-semibold shadow-xs cursor-pointer hover:bg-rose-600 transition-all inline-flex items-center gap-1.5 group"
                      >
                        <span className="text-[10px] bg-slate-600 group-hover:bg-rose-700 text-slate-200 px-1.5 py-0.5 rounded font-bold font-mono">
                          {chipIdx + 1}
                        </span>
                        {renderColorizedKanjiWord(chip, false, true)}
                      </span>
                    );
                  })
                )}
              </div>

              {/* Shuffled pool chips */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Danh sách mảnh ghép</span>
                  <span className="text-[10px] text-emerald-600 font-semibold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100 font-mono">
                    Bấm số 1-{shadowingChips.length} để chọn nhanh
                  </span>
                </div>
                <div className="flex flex-wrap justify-center gap-2.5 p-3 bg-slate-50/50 border border-slate-100 rounded-xl">
                  {shadowingChips.map((chip, idx) => {
                    const isUsed = shadowingSelectedIndices.includes(idx);
                    return (
                      <button
                        key={idx}
                        disabled={isUsed}
                        onClick={() => handleSelectChipIndex(idx)}
                        className={`px-3.5 py-2 rounded-xl text-sm font-semibold border transition-all inline-flex items-center gap-2 ${
                          isUsed 
                            ? 'bg-slate-100 border-slate-200 text-slate-400 opacity-40 cursor-not-allowed' 
                            : 'bg-white border-slate-200 hover:border-emerald-500 hover:shadow-md text-slate-900 shadow-xs cursor-pointer active:scale-95'
                        }`}
                      >
                        <span className={`w-5 h-5 rounded-md flex items-center justify-center text-[11px] font-bold font-mono ${
                          isUsed ? 'bg-slate-200 text-slate-400' : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        }`}>
                          {idx + 1}
                        </span>
                        {renderColorizedKanjiWord(chip, false, true)}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Checker feedback status & Continue button */}
              {shadowingIsCorrect !== null && (
                <div className="space-y-3 pt-1">
                  <div className={`p-3.5 rounded-xl border text-center text-xs font-bold ${shadowingIsCorrect ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-rose-50 border-rose-200 text-rose-700'}`}>
                    {shadowingIsCorrect ? '🎉 Hoàn hảo! Bạn đã sắp xếp chuẩn xác 100% ngữ pháp.' : '😿 Trình tự chưa chính xác! Vui lòng xóa bớt hoặc nhấn Backspace rồi thử lại.'}
                  </div>
                  <div className="flex justify-center">
                    <button 
                      onClick={handleNext}
                      className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm rounded-xl shadow-md transform active:scale-95 transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Tiếp tục (Enter / Space)</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          </div>
        </div>
      </div>

        {/* Dynamic mascot message bottom status bar */}
        {selectedMode === 'dokkai' ? (
          <div className="hidden">
            {/* Left side: Current slide number fraction */}
            <div className="flex items-center gap-2 select-none">
              <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse" />
              <span className="text-sm font-bold text-slate-800">
                Câu {currentIndex + 1} / {lessonItems.length}
              </span>
            </div>

            {/* Middle: Shortcut indicators */}
            <div className="hidden md:flex items-center gap-1 text-slate-400 text-xs font-medium">
              <span>Nhấn</span>
              <kbd className="bg-white border border-slate-100 px-1.5 py-0.5 rounded text-slate-800 font-mono text-[10px] mx-1">1-4</kbd>
              <span>để chọn,</span>
              <kbd className="bg-white border border-slate-100 px-1.5 py-0.5 rounded text-slate-800 font-mono text-[10px] mx-1">Enter / Space</kbd>
              <span>để tiếp tục</span>
            </div>
          </div>
        ) : null}
      </div>

      {/* Responsive Cohesive Mode Selectors Bar */}
      <div className="vp-modes w-full max-w-[780px] space-y-1.5 -mt-2">
        {kanjiMode ? (() => {
          // Kanji: 8 chế độ gom thành 5 nhóm; nhóm có 2 chế độ thì hiện thêm hàng nút nhỏ để chọn.
          const GROUPS: { label: string; Icon: any; modes: { id: any; label: string }[] }[] = [
            { label: 'Lật thẻ', Icon: BookOpen, modes: [{ id: 'flashcard', label: 'Lật thẻ' }] },
            { label: 'Trắc nghiệm', Icon: Layers, modes: [{ id: 'quiz', label: 'Trắc nghiệm' }, { id: 'dokkai', label: 'Đọc hiểu' }] },
            { label: 'Luyện gõ', Icon: TrendingUp, modes: [{ id: 'cram', label: 'Gõ cách đọc' }, { id: 'write', label: 'Viết Hán' }] },
            { label: 'Chia từ', Icon: Layers, modes: [{ id: 'conjugate', label: 'Chia từ' }] },
            { label: 'Luyện câu', Icon: PenLine, modes: [{ id: 'sentence', label: 'Điền từ' }, { id: 'shadowing', label: 'Ghép câu' }] },
          ];
          const cur = GROUPS.find(g => g.modes.some(m => m.id === selectedMode)) || GROUPS[0];
          return (
            <div className="space-y-1">
              <div className="grid grid-cols-5 gap-0.5 p-0.5 bg-[#151a2e] rounded-xl sm:rounded-2xl border border-[#2b3353] shadow-inner">
                {GROUPS.map(g => {
                  const on = g === cur;
                  return (
                    <button key={g.label} type="button" onClick={() => { if (!on) handleSwitchMode(g.modes[0].id); }}
                      className={`py-1.5 px-0.5 rounded-lg sm:rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-all text-[10.5px] sm:text-xs font-bold cursor-pointer ${on ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 ring-1 ring-blue-400/50' : 'text-slate-400 hover:text-slate-200 hover:bg-[#1f2642]'}`}>
                      <g.Icon className="w-3.5 h-3.5 shrink-0" /><span className="truncate">{g.label}</span>
                    </button>
                  );
                })}
              </div>
              {cur.modes.length > 1 && (
                <div className="flex gap-1.5 justify-center" role="group" aria-label="Kiểu luyện">
                  {cur.modes.map(m => (
                    <button key={m.id} type="button" onClick={() => handleSwitchMode(m.id)} aria-pressed={selectedMode === m.id}
                      className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer border ${selectedMode === m.id ? 'bg-blue-600 border-blue-400 text-white' : 'border-[#2b3353] text-slate-400 hover:text-slate-200'}`}>{m.label}</button>
                  ))}
                </div>
              )}
            </div>
          );
        })() : (
        <div className="vocab-mode-tabs grid grid-cols-7 gap-0.5 p-0.5 bg-[#151a2e] rounded-xl sm:rounded-2xl border border-[#2b3353] shadow-inner">
          <button 
            type="button"
            onClick={() => handleSwitchMode('flashcard')} 
            className={`py-1.5 px-0.5 rounded-lg sm:rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-all text-[10.5px] sm:text-xs font-bold cursor-pointer ${
              selectedMode === 'flashcard' 
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 ring-1 ring-blue-400/50' 
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#1f2642]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Lật thẻ</span>
          </button>

          <button 
            type="button"
            onClick={() => handleSwitchMode('quiz')} 
            className={`py-1.5 px-0.5 rounded-lg sm:rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-all text-[10.5px] sm:text-xs font-bold cursor-pointer ${
              selectedMode === 'quiz' 
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30 ring-1 ring-emerald-400/50' 
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#1f2642]'
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Trắc nghiệm</span>
          </button>

          <button 
            type="button"
            onClick={() => handleSwitchMode('cram')} 
            className={`py-1.5 px-0.5 rounded-lg sm:rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-all text-[10.5px] sm:text-xs font-bold cursor-pointer ${
              selectedMode === 'cram' 
                ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30 ring-1 ring-amber-400/50' 
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#1f2642]'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Luyện gõ</span>
          </button>

          <button 
            type="button"
            onClick={() => handleSwitchMode('conjugate')}
            className={`py-1.5 px-0.5 rounded-lg sm:rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-all text-[10.5px] sm:text-xs font-bold cursor-pointer ${
              selectedMode === 'conjugate' 
                ? 'bg-violet-600 text-white shadow-md ring-1 ring-violet-400/50' 
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#1f2642]'
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Chia từ</span>
          </button>

          <button 
            type="button"
            onClick={() => handleSwitchMode('sentence')} 
            className={`py-1.5 px-0.5 rounded-lg sm:rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-all text-[10.5px] sm:text-xs font-bold cursor-pointer ${
              selectedMode === 'sentence' 
                ? 'bg-teal-600 text-white shadow-md shadow-teal-600/30 ring-1 ring-teal-400/50' 
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#1f2642]'
            }`}
          >
            <PenLine className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Điền từ</span>
          </button>

          {kanjiMode && (
            <button
              type="button"
              onClick={() => handleSwitchMode('write')}
              className={`py-1.5 px-0.5 rounded-lg sm:rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-all text-[10.5px] sm:text-xs font-bold cursor-pointer ${
                selectedMode === 'write'
                  ? 'bg-amber-600 text-white shadow-md shadow-amber-600/30 ring-1 ring-amber-400/50'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-[#1f2642]'
              }`}
            >
              <PenLine className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Viết Hán</span>
            </button>
          )}

          <button 
            type="button"
            onClick={() => handleSwitchMode('dokkai')} 
            className={`py-1.5 px-0.5 rounded-lg sm:rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-all text-[10.5px] sm:text-xs font-bold cursor-pointer ${
              selectedMode === 'dokkai' 
                ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30 ring-1 ring-purple-400/50' 
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#1f2642]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Đọc hiểu</span>
          </button>

          <button 
            type="button"
            onClick={() => handleSwitchMode('shadowing')} 
            className={`py-1.5 px-0.5 rounded-lg sm:rounded-xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 transition-all text-[10.5px] sm:text-xs font-bold cursor-pointer ${
              selectedMode === 'shadowing' 
                ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30 ring-1 ring-rose-400/50' 
                : 'text-slate-400 hover:text-slate-200 hover:bg-[#1f2642]'
            }`}
          >
            <Music className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Ghép câu</span>
          </button>
        </div>
        )}
      </div>
    </div>

      {/* Dynamic Report/Góp ý Modal overlay */}
      {showFeedback && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-100 p-6 rounded-3xl shadow-xl w-full max-w-md space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-bold text-slate-950">Góp ý sửa đổi thuật ngữ</h3>
              <button onClick={() => setShowFeedback(false)} className="text-slate-400 hover:text-slate-800 text-xl font-bold">×</button>
            </div>

            {feedbackSent ? (
              <div className="p-6 text-center space-y-2">
                <span className="text-4xl block">🎉</span>
                <p className="text-sm font-bold text-slate-950">Cảm ơn ý kiến vàng ngọc của bạn!</p>
                <p className="text-xs text-slate-500">Hệ thống sẽ cập nhật và phản hồi trong thời gian sớm nhất.</p>
              </div>
            ) : (
              <form onSubmit={handleSendFeedback} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-800 block">Loại lỗi:</label>
                  <select 
                    aria-label="Loại góp ý"
                    value={feedbackType} 
                    onChange={e => setFeedbackType(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50/50 border border-slate-100 rounded-lg text-sm"
                  >
                    <option value="spelling">Chính tả / Từ vựng sai nét</option>
                    <option value="audio">Lỗi phát âm / Audio rè</option>
                    <option value="translation">Bản dịch tiếng Việt sai nghĩa</option>
                    <option value="other">Ý kiến đóng góp khác</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-800 block">Mô tả chi tiết:</label>
                  <textarea 
                    aria-label="Nội dung góp ý"
                    value={feedbackText}
                    onChange={e => setFeedbackText(e.target.value)}
                    required
                    placeholder="Hãy điền chi tiết lỗi hoặc góp ý sửa đổi tại đây..."
                    rows={4}
                    className="w-full px-3 py-2 bg-slate-50/50 border border-slate-100 rounded-lg text-sm focus:ring-2 focus:ring-slate-500/20"
                  />
                </div>

                <button type="submit" className="w-full py-2.5 bg-slate-600 hover:bg-slate-500 text-white text-sm font-bold rounded-xl transition-all shadow-md shadow-slate-600/10">
                  Gửi báo cáo góp ý
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Vocabulary terms list section */}
      <div className="vp-list space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <h3 className="text-lg font-bold text-slate-950 tracking-tight">Thuật ngữ trong bài này ({baseLessonItems.length})</h3>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {baseLessonItems.map((v, index) => {
            const isWordStarred = myMode || isStarred[v.id] || false;
            const statusVal = userProfile.vocabStatus?.[v.id];
            const isMastered = typeof statusVal === 'object' ? (statusVal as any)?.status === 'mastered' : statusVal === 'mastered';
            return (
              <VocabListItemCard
                key={v.id}
                v={v}
                index={index}
                isWordStarred={isWordStarred}
                isMastered={isMastered}
                showPitchAccent={showPitchAccent}
                onToggleStar={(id: string) => toggleStar(id, v)}
                onToggleMastered={toggleMastered}
                onSpeak={(text, isSentence) => handleSpeak(text, isSentence, v)}
                speakingText={speakingText}
                onSelectKanji={handleSelectKanji}
              />
            );
          })}
        </div>
      </div>

      {/* Quick Lesson Selector Modal */}
      <AnimatePresence>
        {isQuickLessonSelectorOpen && (
          <div 
            role="dialog" aria-modal="true" aria-label="Chọn bài học nhanh"
            className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            onClick={() => setIsQuickLessonSelectorOpen(false)}
          >
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              transition={{ duration: 0.15 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-[#1a1f33] border border-[#343d5f] rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-xl max-h-[85vh] flex flex-col overflow-hidden text-slate-100"
            >
              {/* Modal Header */}
              <div className="p-3.5 sm:p-4 border-b border-[#343d5f] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-500/30 flex items-center justify-center text-sky-400 font-black text-xs">
                    {keigoMode ? '敬' : businessMode ? '社' : levelFilter || userProfile.targetLevel}
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold text-white tracking-tight">Chọn bài học nhanh</h3>
                    <p className="text-[11px] text-slate-400">
                      📗 {keigoMode ? 'Kính ngữ' : businessMode ? 'Từ vựng công sở' : `Tango ${levelFilter || userProfile.targetLevel}`} • {lessons.length} bài
                    </p>
                  </div>
                </div>
                <button 
                  onClick={() => setIsQuickLessonSelectorOpen(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-[#252c48] transition-all cursor-pointer"
                  title="Đóng"
                >
                  <X className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              </div>

              {/* Search input */}
              <div className="p-3 sm:p-4 border-b border-[#252c48] shrink-0">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input 
                    aria-label="Tìm bài học"
                    type="text"
                    value={quickLessonSearch}
                    onChange={(e) => setQuickLessonSearch(e.target.value)}
                    placeholder="Tìm bài học (ví dụ: 1, 25...)"
                    className="w-full bg-[#111422] border border-[#343d5f] focus:border-sky-500/80 rounded-xl pl-9 pr-8 py-2 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none transition-colors"
                    autoFocus
                  />
                  {quickLessonSearch && (
                    <button 
                      onClick={() => setQuickLessonSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {hardItems.length > 0 && !quickLessonSearch && (
                <button
                  type="button"
                  id="btn-hard-words"
                  onClick={() => { setSrsActiveSessionItems(hardItems.slice(0, 30)); setHardSession(true); setIsSrsReviewActive(true); setCurrentIndex(0); setIsQuickLessonSelectorOpen(false); }}
                  className="mx-3 sm:mx-4 mt-3 shrink-0 flex items-center justify-between gap-2 rounded-xl border border-rose-500/50 bg-rose-950/40 px-3 py-2 text-left cursor-pointer"
                >
                  <span className="text-xs font-bold text-white">💪 Từ khó của bạn <span className="block text-[11px] font-normal text-slate-400">Những từ bạn hay trả lời sai nhất</span></span>
                  <span className="shrink-0 text-xs font-bold text-rose-300">{Math.min(hardItems.length, 30)} từ</span>
                </button>
              )}

              {/* Lessons List/Grid */}
              <div className="p-3 sm:p-4 overflow-y-auto custom-scrollbar flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                {quickFilteredLessons.length === 0 ? (
                  <div className="col-span-full py-8 text-center text-slate-400 text-xs sm:text-sm">
                    Không tìm thấy bài học nào phù hợp với "{quickLessonSearch}"
                  </div>
                ) : (
                  quickFilteredLessons.map((les, i) => {
                    const originalIndex = lessons.findIndex(l => l.id === les.id);
                    // Tango: "Sec 1: 時間 (Thời gian) · Phần 1: 私たちの毎日" → nhóm theo Phần, thẻ đánh số bài liên tục.
                    const split = (n: string) => { const m = n.match(/^(Sec\s*\d+):\s*(.+?)\s*·\s*(Phần\s*\d+)/); return m ? { sec: m[1], title: m[2], part: m[3] } : null; };
                    const info = split(les.name);
                    const prev = i > 0 ? split(quickFilteredLessons[i - 1].name) : null;
                    const partHeader = info && info.part !== prev?.part;
                    const isCurrent = originalIndex === currentLessonIndex;
                    const stats = lessonVocabCountMap[les.id] || { total: 0, learned: 0 };

                    return (
                      <React.Fragment key={les.id}>
                      {partHeader && (
                        <div
                          className={`col-span-full sticky top-0 z-10 flex items-center gap-3 rounded-xl border-l-4 border-sky-400 px-3 py-2.5 ${i > 0 ? 'mt-3' : ''}`}
                          style={{ background: 'color-mix(in srgb, #38bdf8 16%, var(--ui-surface, #161b2e))', boxShadow: '0 4px 12px rgba(0,0,0,.18)' }}
                        >
                          <span className="shrink-0 rounded-lg bg-sky-500 px-2.5 py-1 text-xs sm:text-sm font-black uppercase tracking-wide" style={{ color: '#0b1220' }}>{info!.part}</span>
                          <span className="min-w-0 truncate text-sm sm:text-base font-extrabold" style={{ color: 'var(--ui-ink, #f1f5f9)' }}>{les.lessonTitleJp}</span>
                        </div>
                      )}
                      <button
                        onClick={() => {
                          if (originalIndex !== -1) {
                            setCurrentLessonIndex(originalIndex);
                            setCurrentIndex(0);
                          }
                          setIsQuickLessonSelectorOpen(false);
                          setQuickLessonSearch('');
                        }}
                        className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer group ${
                          isCurrent
                            ? 'bg-emerald-950/40 border-emerald-500/80 text-emerald-300 ring-1 ring-emerald-500/30'
                            : 'bg-[#121626] border-[#2b3353] hover:border-sky-500/60 hover:bg-[#1a2035] text-slate-200'
                        }`}
                      >
                        {info && (
                          <span className={`shrink-0 w-9 h-9 rounded-lg flex flex-col items-center justify-center leading-none ${isCurrent ? 'bg-emerald-500 text-slate-950' : 'bg-[#1d2440] text-sky-200'}`}>
                            <span className="text-[8px] font-bold opacity-80">BÀI</span>
                            <span className="text-sm font-black">{originalIndex + 1}</span>
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-extrabold text-xs sm:text-sm truncate">
                              {info ? info.title : les.name}
                            </span>
                            {isCurrent && (
                              <span className="text-[9px] bg-emerald-500 text-slate-950 font-black px-1.5 py-0.2 rounded-full shrink-0">
                                Đang học
                              </span>
                            )}
                          </div>
                          {info ? (
                            <p className="text-[11px] text-slate-400 truncate mt-0.5">{info.part} · {info.sec}</p>
                          ) : les.lessonTitleJp && (
                            <p className="text-[11px] text-slate-400 truncate mt-0.5">
                              {les.lessonTitleJp}
                            </p>
                          )}
                        </div>
                        
                        <div className="text-right shrink-0 text-[10px] sm:text-[11px] font-mono text-slate-400 group-hover:text-slate-300">
                          <span className="font-bold text-slate-300">{stats.total}</span> từ
                        </div>
                      </button>
                      </React.Fragment>
                    );
                  })
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Interactive Kanji Detail Modal Popup */}
      <KanjiDetailModal
        kanjiChar={selectedKanji || ''}
        isOpen={isKanjiModalOpen}
        onClose={() => {
          setIsKanjiModalOpen(false);
          setSelectedKanji(null);
        }}
        onSelectWord={jumpToVocabularyById}
        allVocabData={vocabData}
      />
    </div>
  );
}
