import type { LearningPosition } from '../types';

const VOCAB_MODE_NAMES: Record<string, string> = {
  flashcard: 'Lật thẻ', quiz: 'Trắc nghiệm', cram: 'Luyện gõ', conjugate: 'Chia từ',
  sentence: 'Điền từ', write: 'Viết Hán', dokkai: 'Đọc hiểu', shadowing: 'Shadowing',
};

/**
 * Thẻ Tiếp tục của Lý thuyết: bài Từ vựng mở gần nhất, khi Từ vựng là nơi học sau cùng.
 * null thì thẻ giữ Ngữ pháp như cũ.
 */
export function vocabResume(pos: LearningPosition | undefined, targetLevel: string) {
  if (!pos || pos.theory !== 'vocabulary' || !pos.lessonId) return null;
  // Same rule as VocabularyPractice's restore: a lesson of another level is not reopened.
  if (pos.level && pos.level !== targetLevel) return null;
  const mode = pos.mode && VOCAB_MODE_NAMES[pos.mode] ? pos.mode : 'flashcard';
  return {
    level: pos.level || targetLevel,
    lessonName: pos.lessonName || '',
    modeName: VOCAB_MODE_NAMES[mode],
    // Lật thẻ là học bài; các chế độ còn lại là làm bài.
    exercise: mode !== 'flashcard',
  };
}
