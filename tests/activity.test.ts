import test from 'node:test';
import assert from 'node:assert/strict';
import { maskName, activityText } from '../src/data/activity';

test('maskName che bớt tên học viên', () => {
  assert.equal(maskName('Minh Tuấn'), 'Minh T***');
  assert.equal(maskName('Nguyễn Văn An'), 'Nguyễn A***');
  assert.equal(maskName('Lan'), 'La***');
  assert.equal(maskName('A'), 'A***');
  assert.equal(maskName('  '), '');
  assert.equal(maskName(undefined), '');
});

test('activityText', () => {
  assert.equal(activityText({ id: '1', at: '', name: 'Minh T***', kind: 'vip', plan: '1 năm' }), 'Minh T*** vừa nâng cấp VIP 1 năm');
  assert.equal(activityText({ id: '2', at: '', name: '', kind: 'level', level: 12 }), 'Một học viên vừa lên cấp 12');
});

test('countdownText', async () => {
  const { countdownText } = await import('../src/data/activity');
  const now = Date.parse('2026-12-13T00:00:00Z');
  assert.equal(countdownText('2026-12-13T03:14:05Z', now), '3:14:05');
  assert.equal(countdownText('2026-12-15T00:00:09Z', now), '2 ngày 0:00:09');
  assert.equal(countdownText('2026-12-12T00:00:00Z', now), '0:00:00');
});
