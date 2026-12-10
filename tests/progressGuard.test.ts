import test from 'node:test';
import assert from 'node:assert/strict';
import { guardProgress, earnedYen, newRoadmapDay } from '../src/server/progressGuard';

test('XP gains are capped per save and per day; decreases pass', () => {
  assert.deepEqual(guardProgress({ xp: 100 }, { xp: 150 }, '2026-11-02'), { xp: 150, xpToday: { d: '2026-11-02', n: 50 } });
  assert.equal(guardProgress({ xp: 100 }, { xp: 999999 }, '2026-11-02').xp, 6100);
  assert.equal(guardProgress({ xp: 100, xpToday: { d: '2026-11-02', n: 14950 } }, { xp: 500 }, '2026-11-02').xp, 150);
  assert.equal(guardProgress({ xp: 100, xpToday: { d: '2026-11-01', n: 15000 } }, { xp: 200 }, '2026-11-02').xp, 200); // new day resets
  assert.equal(guardProgress({ xp: 500 }, { xp: 0 }, '2026-11-02').xp, 0);
});

test('study days: only today/yesterday can be added, stored days kept', () => {
  const r = guardProgress({ studyDays: '["2026-10-20"]' }, { studyDays: ['2026-10-01', '2026-11-01', '2026-11-02'] }, '2026-11-02');
  assert.deepEqual(r.studyDays, ['2026-10-20', '2026-11-01', '2026-11-02']);
});

test('coins sent by the client are ignored', () => {
  assert.equal('coins' in guardProgress({ coins: 100 } as any, { coins: 99999 } as any, '2026-11-02'), false);
});

test('Yên rewards are computed on the server, once per milestone', () => {
  const today = '2026-11-02';
  // crossing the 50 XP daily goal: ¥100, only once per day
  assert.equal(earnedYen({ xp: 10, coins: 0, xpToday: { d: today, n: 10 } }, { xp: 60, xpToday: { d: today, n: 60 } }, today).coins, 100);
  assert.equal(earnedYen({ xp: 60, coins: 100, xpToday: { d: today, n: 60 } }, { xp: 90, xpToday: { d: today, n: 90 } }, today).coins, undefined);
  // level up (level 2 starts at 100 XP): ¥300, not again after a reset back below it
  assert.equal(earnedYen({ xp: 90, coins: 0, xpToday: { d: today, n: 60 } }, { xp: 110, xpToday: { d: today, n: 80 } }, today).coins, 300);
  assert.equal(earnedYen({ xp: 0, coins: 0, yenLevel: 2, xpToday: { d: today, n: 60 } }, { xp: 110, xpToday: { d: today, n: 170 } }, today).coins, undefined);
  // 7-day streak reached today: ¥500
  const days = ['2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01'];
  assert.equal(earnedYen({ xp: 200, coins: 0, studyDays: JSON.stringify(days), xpToday: { d: today, n: 60 } }, { studyDays: [...days, today] }, today).coins, 500);
  // roadmap day: ¥5 (+¥20 on a stage's last day), once per day
  assert.deepEqual(earnedYen({ xp: 200, coins: 7 }, {}, today, { checkpoint: true }), { coins: 32, yenLevel: 2, yenRoadmapDay: today });
  assert.equal(earnedYen({ xp: 200, coins: 7, yenLevel: 2, yenRoadmapDay: today }, {}, today, { checkpoint: false }).coins, undefined);
});

test('newRoadmapDay: only newly completed days, checkpoint at stage ends', () => {
  assert.equal(newRoadmapDay({ completedDays: [1, 2] }, { completedDays: [1, 2], durationDays: 30 }), null);
  assert.deepEqual(newRoadmapDay({ completedDays: [1, 2] }, { completedDays: [1, 2, 3], durationDays: 30 }), { checkpoint: false });
  assert.deepEqual(newRoadmapDay(undefined, { completedDays: [5], durationDays: 30 }), { checkpoint: true });
});
