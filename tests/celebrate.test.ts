import test from 'node:test';
import assert from 'node:assert/strict';
import { levelBand, lessonStars, lessonTier, levelTier, streakTier } from '../src/utils/celebrate';
import { comeback } from '../src/utils/streak';

test('màn mừng hoành tráng dần theo chuỗi ngày và độ đúng', () => {
  assert.deepEqual([1, 2, 3, 7, 29, 30, 100].map(streakTier), [1, 1, 2, 3, 3, 4, 5]);
  assert.equal(lessonTier(10, 10), 5);
  assert.equal(lessonTier(19, 20), 4);
  assert.equal(lessonTier(8, 10), 3);
  assert.equal(lessonTier(5, 10), 2);
  assert.equal(lessonTier(4, 10), 1);
  assert.equal(lessonTier(0, 0), 2); // chỉ xem thẻ
  assert.deepEqual([lessonStars(10, 10), lessonStars(8, 10), lessonStars(5, 10), lessonStars(1, 10), lessonStars(0, 0)], [3, 2, 1, 0, 0]);
  assert.deepEqual([2, 4, 8, 13, 19, 26, 36].map(levelBand), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual([levelTier(2, 3), levelTier(7, 8), levelTier(12, 13), levelTier(30, 31), levelTier(35, 36)], [2, 3, 4, 5, 5]);
});

test('comeback: số ngày nghỉ và chuỗi đã mất', () => {
  assert.equal(comeback(['2026-12-23', '2026-12-24'], '2026-12-25'), null); // hôm qua vẫn học
  assert.equal(comeback([], '2026-12-25'), null); // nick mới
  assert.deepEqual(comeback(['2026-12-21', '2026-12-22', '2026-12-23'], '2026-12-25'), { away: 1, lost: 3 });
  assert.deepEqual(comeback(['2026-12-10', '2026-12-25'], '2026-12-25'), { away: 14, lost: 1 });
});
