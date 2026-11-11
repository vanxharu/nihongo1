import content from './n4QuestionContent.json';

export interface N4QuestionImage {
  url: string;
  width: number;
  height: number;
  page: number;
}
export interface N4QuestionContent {
  question: string;
  options: string[];
  images: N4QuestionImage[];
  contextImages: N4QuestionImage[];
  sourcePage: number;
  visualChoices?: boolean;
}
// Cropped source regions preserve ruby, underlined target words, star positions and diagrams.
// Choice strings retain source order; the original answer-key IDs are unchanged.
export const N4_QUESTION_CONTENT = content as Record<string, N4QuestionContent>;
