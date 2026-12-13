import test from 'node:test';
import assert from 'node:assert/strict';
import { weekKey, monthKey, previousWeekKey, previousMonthKey, periodXp } from '../src/server/progressGuard';
import { bulkPatch, periodEnd, scoreOf, liveStreak, settledLines, rewardText, FIRST_WEEK, FIRST_MONTH } from '../src/server/leaderboard';
import { lastSeenText, publicName } from '../src/data/leaderboard';

test('ISO week keys (Monday start) and month keys', () => {
  assert.equal(weekKey('2026-12-13'), '2026-W50'); // Chủ nhật
  assert.equal(weekKey('2026-12-14'), '2026-W51'); // thứ Hai
  assert.equal(weekKey('2027-01-01'), '2026-W53');
  assert.equal(weekKey('2024-12-30'), '2025-W01');
  assert.equal(previousWeekKey('2026-12-14'), '2026-W50');
  assert.equal(monthKey('2026-12-13'), '2026-12');
  assert.equal(previousMonthKey('2026-01-15'), '2025-12');
});

test('period XP counts only accepted gains and keeps just the current and previous period', () => {
  const day = '2026-12-14';
  const r = periodXp({ xp: 100, wxp: { '2026-W49': 9, '2026-W50': 40, '2026-W51': 10 }, mxp: { '2026-11': 7, '2026-12': 50 } }, { xp: 130, studyDays: ['2026-12-13', '2026-12-14'] }, day);
  assert.deepEqual(r.wxp, { '2026-W50': 40, '2026-W51': 40 });
  assert.deepEqual(r.mxp, { '2026-11': 7, '2026-12': 80 });
  assert.equal(r.lastStudyDay, '2026-12-14');
  assert.deepEqual(periodXp({ xp: 100 }, { xp: 50 }, day), {}); // đặt lại tiến độ không cộng
  assert.deepEqual(periodXp({ xp: 100 }, {}, day), {});
});

test('scores per tab; a broken streak counts as 0', () => {
  const u = { xp: 900, streak: 12, lastStudyDay: '2026-12-12', wxp: { '2026-W50': 70 }, mxp: { '2026-12': 300 } };
  assert.equal(scoreOf(u, 'week', '2026-12-13'), 70);
  assert.equal(scoreOf(u, 'month', '2026-12-13'), 300);
  assert.equal(scoreOf(u, 'total', '2026-12-13'), 900);
  assert.equal(liveStreak(u, '2026-12-13'), 12);
  assert.equal(liveStreak(u, '2026-12-14'), 0);
});

test('admin bulk patch validates values and targets the current period', () => {
  const now = new Date('2026-12-13T05:00:00Z');
  assert.deepEqual(bulkPatch({ weekXp: 120, monthXp: '300', xp: '', hideFromLeaderboard: true }, now), { 'wxp.2026-W50': 120, 'mxp.2026-12': 300, hideFromLeaderboard: true });
  assert.deepEqual(bulkPatch({ lastSeenAt: '2026-12-13T01:00:00Z' }, now), { lastSeenAt: '2026-12-13T01:00:00.000Z' });
  assert.equal(bulkPatch({ weekXp: -1 }, now), null);
  assert.equal(bulkPatch({ lastSeenAt: '2027-01-01T00:00:00Z' }, now), null); // không cho đặt giờ ở tương lai
  assert.equal(bulkPatch({}, now), null);
  assert.equal(bulkPatch({ streak: 99 }, now), null); // streak không sửa tay
});

test('period end is 00:00 Vietnam time of the next period', () => {
  assert.equal(periodEnd('week', '2026-12-13'), '2026-12-13T17:00:00.000Z');
  assert.equal(periodEnd('week', '2026-12-14'), '2026-12-20T17:00:00.000Z');
  assert.equal(periodEnd('month', '2026-12-13'), '2026-12-31T17:00:00.000Z');
  assert.equal(periodEnd('total', '2026-12-13'), null);
});

test('last seen text and masked public names', () => {
  const now = Date.parse('2026-12-13T12:00:00Z');
  assert.equal(lastSeenText('2026-12-13T11:58:00Z', now), 'Đang online');
  assert.equal(lastSeenText('2026-12-13T11:30:00Z', now), '30 phút trước');
  assert.equal(lastSeenText('2026-12-13T07:00:00Z', now), '5 giờ trước');
  assert.equal(lastSeenText('2026-12-12T10:00:00Z', now), 'hôm qua');
  assert.equal(lastSeenText(null, now), 'chưa rõ');
  assert.equal(publicName({ name: 'abc123', email: 'abc123@x.com' }), 'Học viên ab***');
  assert.equal(publicName({ name: 'Văn', email: 'v@x.com' }), 'Văn');
});

test('Telegram notice lists each winner with rank, score and reward', () => {
  const lines = settledLines([
    { id: 'week-2026-W50', kind: 'week', period: '2026-W50', winners: [
      { uid: 'a', rank: 1, score: 1200, name: 'Văn', email: 'v@x.com', reward: rewardText('week', 1) },
      { uid: 'b', rank: 2, score: 800, name: 'Lan', reward: rewardText('week', 2) },
    ] },
    { id: 'month-2026-12', kind: 'month', period: '2026-12', winners: [] },
  ]);
  assert.equal(lines['Tuần 2026-W50'], '\n#1 Văn (v@x.com): 1.200 EXP → +500 EXP khả dụng\n#2 Lan: 800 EXP → +300 EXP khả dụng');
  assert.equal(lines['Tháng 2026-12'], 'không có ai có điểm, không phát thưởng');
  assert.equal(rewardText('month', 3), '+3 ngày VIP');
  assert.ok(FIRST_WEEK <= '2026-W50' && FIRST_MONTH === '2026-12');
});
