import test from 'node:test';
import assert from 'node:assert/strict';
import { weekKey, monthKey, previousWeekKey, previousMonthKey, periodXp } from '../src/server/progressGuard';
import { RANK_REWARD_FRAMES, sortBadges, badgeLabel } from '../src/data/leaderboard';
import { SHOP_ITEMS, applyPurchase, applyEquip } from '../src/data/shop';
import { GIFTABLE_ITEMS } from '../src/data/gifts';
import { bulkPatch, periodEnd, scoreOf, liveStreak, settledLines, rewardText, FIRST_WEEK, FIRST_MONTH, shouldToastRank } from '../src/server/leaderboard';
import { activityText, overtakeText } from '../src/data/activity';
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
      { uid: 'a', rank: 1, score: 1200, name: 'Văn', email: 'v@x.com', reward: rewardText('week', 1, '2026-W50') },
      { uid: 'b', rank: 2, score: 800, name: 'Lan', reward: rewardText('week', 2, '2026-W50') },
    ] },
    { id: 'month-2026-12', kind: 'month', period: '2026-12', winners: [] },
  ]);
  assert.equal(lines['Tuần 2026-W50'], '\n#1 Văn (v@x.com): 1.200 EXP → khung "Quán quân tuần" + huy hiệu Quán quân tuần 50/2026\n#2 Lan: 800 EXP → khung "Á quân tuần" + huy hiệu Á quân tuần 50/2026');
  assert.equal(lines['Tháng 2026-12'], 'không có ai có điểm, không phát thưởng');
  assert.equal(rewardText('month', 3, '2026-12'), 'khung "Hạng 3 tháng" + huy hiệu Hạng 3 tháng 12/2026');
  assert.doesNotMatch(rewardText('week', 1), /\+\d+ EXP|ngày VIP/);
  assert.ok(FIRST_WEEK <= '2026-W50' && FIRST_MONTH === '2026-12');
});

test('top 1-3 toast only on a real climb, not repeated within the cooldown', () => {
  const now = Date.parse('2026-12-13T12:00:00Z');
  assert.equal(shouldToastRank(Infinity, 3, undefined, now), true); // mới vào top 3
  assert.equal(shouldToastRank(5, 2, undefined, now), true);
  assert.equal(shouldToastRank(2, 2, undefined, now), false); // không đổi hạng
  assert.equal(shouldToastRank(6, 4, undefined, now), false); // ngoài top 3
  assert.equal(shouldToastRank(4, 3, { rank: 2, at: '2026-12-13T10:00:00Z' }, now), false); // vừa báo hạng cao hơn
  assert.equal(shouldToastRank(2, 1, { rank: 2, at: '2026-12-13T10:00:00Z' }, now), true); // lên hạng cao hơn thì báo
  assert.equal(shouldToastRank(4, 3, { rank: 3, at: '2026-12-13T01:00:00Z' }, now), true); // quá 6 giờ
});

test('rank and overtake texts', () => {
  assert.equal(activityText({ id: '1', at: '', name: 'Minh T***', kind: 'rank', rank: 1 }), 'Minh T*** vừa lên top 1 bảng xếp hạng tuần');
  assert.equal(overtakeText({ at: '', by: 'Lan***', count: 1, rank: 4 }), 'Lan*** vừa vượt mặt bạn trên bảng xếp hạng tuần, bạn đang hạng #4');
  assert.equal(overtakeText({ at: '', by: '', count: 3, rank: null }), 'Một học viên và 2 người khác vừa vượt mặt bạn trên bảng xếp hạng tuần');
});

test('rank reward frames are not for sale or gifting, badges list newest first', () => {
  for (const id of [...RANK_REWARD_FRAMES.week, ...RANK_REWARD_FRAMES.month]) {
    const item = SHOP_ITEMS.find(i => i.id === id);
    assert.ok(item && item.kind === 'frame' && item.reward && item.xp === null && item.vnd === null, id);
    assert.ok('error' in applyPurchase({ coins: 1e6, xp: 1e6 }, id, 'yen'));
    assert.ok(!GIFTABLE_ITEMS.some(i => i.id === id));
    // Đã có (máy chủ tặng) thì đeo được như khung mua.
    assert.deepEqual(applyEquip({ ownedItems: [id] }, 'frame', id), { patch: { equipped: { frame: id } } });
  }
  const list = sortBadges([{ kind: 'week', period: '2026-W50', rank: 2 }, { kind: 'month', period: '2026-12', rank: 1 }, { kind: 'week', period: 'x', rank: 9 }, null]);
  assert.deepEqual(list.map(badgeLabel), ['Quán quân tháng 12/2026', 'Á quân tuần 50/2026']);
});
