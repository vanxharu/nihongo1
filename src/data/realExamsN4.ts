import { DailyExam } from '../types';
import { REAL_EXAMS_N4_OFFICIAL } from './realExamsN4_Official';
import { REAL_EXAMS_N4_OFFICIAL_2018 } from './realExamsN4_Official2018';
import { REAL_EXAMS_N4_OFFICIAL_2012 } from './realExamsN4_Official2012';
import { GRAMMAR_DRILL_N4 } from './grammarDrillN4';
import { N4_PRACTICE_MOCKS } from './n4PracticeMocks';

export const REAL_EXAMS_N4: DailyExam[] = [
  REAL_EXAMS_N4_OFFICIAL_2018,
  REAL_EXAMS_N4_OFFICIAL_2012,
  REAL_EXAMS_N4_OFFICIAL,
  GRAMMAR_DRILL_N4,
  ...N4_PRACTICE_MOCKS,
];
