import test from 'node:test';
import assert from 'node:assert/strict';
import { guardProgress, earnedPoints, migrateWallet, newRoadmapDay } from '../src/server/progressGuard';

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

test('EXP khả dụng: XP được chấp nhận + thưởng mốc, không còn thưởng Yên', () => {
  const today = '2026-11-02';
  // learned XP becomes spendable; crossing the 50 XP daily goal adds +50, once per day; coins never change
  const goal = earnedPoints({ xp: 10, xpToday: { d: today, n: 10 } }, { xp: 60, xpToday: { d: today, n: 60 } }, today);
  assert.equal(goal.xpPoints, 50 + 50);
  assert.equal('coins' in goal, false);
  assert.equal(earnedPoints({ xp: 60, xpPoints: 100, xpToday: { d: today, n: 60 } }, { xp: 90, xpToday: { d: today, n: 90 } }, today).xpPoints, 130);
  // level up (level 2 starts at 100 XP): +20 × 2, not again after a reset back below it
  assert.equal(earnedPoints({ xp: 90, xpToday: { d: today, n: 60 } }, { xp: 110, xpToday: { d: today, n: 80 } }, today).xpPoints, 20 + 40);
  assert.equal(earnedPoints({ xp: 0, yenLevel: 2, xpToday: { d: today, n: 60 } }, { xp: 110, xpToday: { d: today, n: 170 } }, today).xpPoints, 110);
  // 7-day streak reached today: +200
  const days = ['2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01'];
  assert.equal(earnedPoints({ xp: 200, studyDays: JSON.stringify(days), xpToday: { d: today, n: 60 } }, { studyDays: [...days, today] }, today).xpPoints, 200);
  // roadmap day: +25 (+100 on a stage's last day), once per day
  assert.deepEqual(earnedPoints({ xp: 200, xpPoints: 7 }, {}, today, { checkpoint: true }), { xpPoints: 132, yenLevel: 2, yenRoadmapDay: today });
  assert.equal(earnedPoints({ xp: 200, xpPoints: 7, yenLevel: 2, yenRoadmapDay: today }, {}, today, { checkpoint: false }).xpPoints, undefined);
});

test('chuyển ví: giữ Yên đã nạp, Yên thưởng cũ đổi ×5 sang EXP khả dụng', () => {
  assert.deepEqual(migrateWallet({ coins: 3000 }, 1000), { coins: 1000, xpPoints: 10000, walletV2: true });
  assert.deepEqual(migrateWallet({ coins: 300, xpPoints: 5 }, 1000), { coins: 300, xpPoints: 5, walletV2: true });
  assert.deepEqual(migrateWallet({ coins: 200 }, -50), { coins: 0, xpPoints: 1000, walletV2: true });
  assert.deepEqual(migrateWallet({}, 0), { coins: 0, xpPoints: 0, walletV2: true });
});

test('newRoadmapDay: only newly completed days, checkpoint at stage ends', () => {
  assert.equal(newRoadmapDay({ completedDays: [1, 2] }, { completedDays: [1, 2], durationDays: 30 }), null);
  assert.deepEqual(newRoadmapDay({ completedDays: [1, 2] }, { completedDays: [1, 2, 3], durationDays: 30 }), { checkpoint: false });
  assert.deepEqual(newRoadmapDay(undefined, { completedDays: [5], durationDays: 30 }), { checkpoint: true });
});
