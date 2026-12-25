import test from 'node:test';
import assert from 'node:assert/strict';
import { vocabResume } from '../src/utils/theoryResume';

test('Tiếp tục: Từ vựng studied last resumes it, as a lesson or an exercise', () => {
  const pos = { tab: 'grammar', theory: 'vocabulary' as const, level: 'N4' as const, lessonId: 'n4_t1', lessonName: 'Sec 1: 時間', mode: 'quiz' };
  assert.deepEqual(vocabResume(pos, 'N4'), { level: 'N4', lessonName: 'Sec 1: 時間', modeName: 'Trắc nghiệm', exercise: true });
  assert.equal(vocabResume({ ...pos, mode: 'flashcard' }, 'N4')?.exercise, false);
});

test('Tiếp tục: grammar last, no lesson or another level keeps the grammar card', () => {
  const pos = { tab: 'vocabulary', theory: 'vocabulary' as const, level: 'N4' as const, lessonId: 'n4_t1' };
  assert.equal(vocabResume(undefined, 'N4'), null);
  assert.equal(vocabResume({ ...pos, theory: 'grammar' }, 'N4'), null);
  assert.equal(vocabResume({ ...pos, lessonId: undefined }, 'N4'), null);
  assert.equal(vocabResume(pos, 'N5'), null);
});
