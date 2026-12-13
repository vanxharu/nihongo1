import test from 'node:test';
import assert from 'node:assert/strict';
import { guardProgress, earnedPoints, migrateWallet, mergeExp, newRoadmapDay } from '../src/server/progressGuard';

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

test('EXP: thưởng mốc cộng thẳng vào xp, không còn thưởng Yên', () => {
  const today = '2026-11-02';
  // crossing the 50 EXP daily goal adds +50 on top of the accepted xp, once per day; coins never change
  const goal = earnedPoints({ xp: 10, xpToday: { d: today, n: 10 } }, { xp: 60, xpToday: { d: today, n: 60 } }, today);
  assert.equal(goal.xp, 60 + 50);
  assert.equal('coins' in goal, false);
  assert.equal(earnedPoints({ xp: 60, xpToday: { d: today, n: 60 } }, { xp: 90, xpToday: { d: today, n: 90 } }, today).xp, undefined);
  // level up (level 2 starts at 100 XP): +20 × 2, not again after dropping back below it
  assert.equal(earnedPoints({ xp: 90, xpToday: { d: today, n: 60 } }, { xp: 110, xpToday: { d: today, n: 80 } }, today).xp, 110 + 40);
  assert.equal(earnedPoints({ xp: 0, yenLevel: 2, xpToday: { d: today, n: 60 } }, { xp: 110, xpToday: { d: today, n: 170 } }, today).xp, undefined);
  // 7-day streak reached today: +200
  const days = ['2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01'];
  assert.equal(earnedPoints({ xp: 200, studyDays: JSON.stringify(days), xpToday: { d: today, n: 60 } }, { studyDays: [...days, today] }, today).xp, 400);
  // roadmap day: +25 (+100 on a stage's last day), once per day
  assert.deepEqual(earnedPoints({ xp: 200 }, {}, today, { checkpoint: true }), { xp: 325, yenLevel: 2, yenRoadmapDay: today });
  assert.equal(earnedPoints({ xp: 200, yenLevel: 2, yenRoadmapDay: today }, {}, today, { checkpoint: false }).xp, undefined);
});

test('xpGain: cộng vào số EXP đang lưu, nên lần lưu với số cũ không xoá phần đã trừ / đã thưởng', () => {
  const today = '2026-11-02';
  // client still thinks xp = 1000, but server already took 50 for a hint (950): +10 learned -> 960
  assert.equal(guardProgress({ xp: 950 }, { xp: 1010, xpGain: 10 }, today).xp, 960);
  // server added a 40 bonus (1040): an older client total must not wipe it
  assert.equal(guardProgress({ xp: 1040 }, { xp: 1010, xpGain: 10 }, today).xp, 1050);
  assert.equal(guardProgress({ xp: 100 }, { xp: 999999, xpGain: 999999 }, today).xp, 6100);
  // a reset (xp only) still sets the number
  assert.equal(guardProgress({ xp: 500 }, { xp: 0 }, today).xp, 0);
});

test('chuyển ví: giữ Yên đã nạp, Yên thưởng cũ đổi ×5 sang EXP', () => {
  assert.deepEqual(migrateWallet({ coins: 3000 }, 1000), { coins: 1000, xp: 10000, walletV2: true });
  assert.deepEqual(migrateWallet({ coins: 300, xp: 5 }, 1000), { coins: 300, xp: 5, walletV2: true });
  assert.deepEqual(migrateWallet({ coins: 200, xp: 33 }, -50), { coins: 0, xp: 1033, walletV2: true });
  assert.deepEqual(migrateWallet({}, 0), { coins: 0, xp: 0, walletV2: true });
});

test('gộp XP và EXP: EXP khả dụng cũ cộng vào xp một lần, không thưởng lên cấp cho phần cộng dồn', () => {
  assert.deepEqual(mergeExp({ xp: 933, xpPoints: 0, yenLevel: 4 }), { xp: 933, xpPoints: 0, yenLevel: 4, expMerged: true });
  assert.deepEqual(mergeExp({ xp: 933, xpPoints: 1067 }), { xp: 2000, xpPoints: 0, yenLevel: 6, expMerged: true });
  assert.deepEqual(mergeExp({}), { xp: 0, xpPoints: 0, yenLevel: 1, expMerged: true });
});
