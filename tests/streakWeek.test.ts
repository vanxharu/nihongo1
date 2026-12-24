import test from 'node:test';
import assert from 'node:assert/strict';
import { streakWeek } from '../src/utils/streak';

test('tuần của màn streak bắt đầu thứ Hai và đánh dấu đúng ngày đã học, hôm nay, ngày tới', () => {
  const w = streakWeek(['2026-12-21', '2026-12-23', '2026-12-20'], '2026-12-23');
  assert.deepEqual(w.map(d => d.ymd), ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27']);
  assert.deepEqual(w.map(d => d.done), [true, false, true, false, false, false, false]);
  assert.equal(w.findIndex(d => d.isToday), 2);
  assert.equal(w.filter(d => d.future).length, 4);
  assert.equal(streakWeek(undefined, '2026-12-27')[6].isToday, true); // Chủ nhật vẫn thuộc tuần cũ
});
