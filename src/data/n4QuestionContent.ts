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
  promptBlocks: N4RichBlock[];
  contextBlocks: N4RichBlock[];
  optionRuns: N4RichRun[][];
}
export interface N4RichRun {
  text: string;
  ruby?: string;
  underline?: boolean;
  blank?: boolean;
}
export type N4RichBlock = { kind: 'paragraph'; runs: N4RichRun[] } | { kind: 'image'; image: N4QuestionImage };
// Native text preserves source ruby, underlined targets and the four ordered star slots.
// Images are limited to illustrations, charts and real grids; source answer IDs stay unchanged.
export const N4_QUESTION_CONTENT = content as Record<string, N4QuestionContent>;
