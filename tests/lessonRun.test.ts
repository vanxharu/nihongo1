import test from 'node:test';
import assert from 'node:assert/strict';
import { answerCard, clock, leaveCard, newRun, runStats } from '../src/utils/lessonRun';

test('thống kê xong bài chỉ tính lần trả lời đầu của mỗi thẻ', () => {
  const run = newRun(0);
  for (const [card, ok] of [[0, true], [1, true], [2, false], [2, true], [3, true]] as const) answerCard(run, card, ok);
  leaveCard(run, 5_000);
  leaveCard(run, 3_600_000); // bỏ máy cả tiếng: chỉ tính 1 phút
  assert.deepEqual(runStats(run), { right: 3, wrong: 1, best: 2, seconds: 65 });
  assert.deepEqual(runStats(newRun(0)), { right: 0, wrong: 0, best: 0, seconds: 0 });
  assert.equal(clock(65), '1:05');
});
