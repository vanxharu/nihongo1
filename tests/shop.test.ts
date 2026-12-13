import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPurchase, applyEquip } from '../src/data/shop';
import * as shopModule from '../src/data/shop';
import * as hintModule from '../src/utils/hint';
import { pointReward, roadmapReward, answerXp } from '../src/utils/xpSystem';

test('EXP mỗi câu đúng theo level, combo mỗi 5 câu', () => {
  assert.equal(answerXp(1), 10);
  assert.equal(answerXp(4), 10);
  assert.equal(answerXp(5), 10);
  assert.equal(answerXp(6), 12);
  assert.equal(answerXp(11), 14);
  assert.equal(answerXp(40), 20);
  assert.equal(answerXp(1, 5), 15);
  assert.equal(answerXp(1, 10), 15);
  assert.equal(answerXp(1, 4), 10);
});

test('thưởng EXP khả dụng theo mốc', () => {
  assert.equal(pointReward({ goal: true, levelFrom: 1, levelTo: 1, streak: 0 }), 50);
  assert.equal(pointReward({ goal: false, levelFrom: 1, levelTo: 3, streak: 14 }), 40 + 60 + 200);
  assert.equal(pointReward({ goal: true, levelFrom: 2, levelTo: 2, streak: 30 }), 1050);
  assert.equal(pointReward({ goal: false, levelFrom: 2, levelTo: 2, streak: 5 }), 0);
  assert.equal(roadmapReward(false), 25);
  assert.equal(roadmapReward(true), 125);
});

test('đóng băng chuỗi chỉ mua bằng Yên (5.000₫ theo tỉ giá), tối đa 2', () => {
  // 5000 ₫ / 170 ≈ ¥29
  assert.deepEqual(applyPurchase({ coins: 100 }, 'streak_freeze', 'yen', 170), { patch: { coins: 71, streakFreezes: 1 } });
  assert.ok('error' in applyPurchase({ coins: 5000, streakFreezes: 2 }, 'streak_freeze', 'yen', 170));
  assert.ok('error' in applyPurchase({ coins: 10 }, 'streak_freeze', 'yen', 170));
  assert.ok('error' in applyPurchase({ xpPoints: 99999 }, 'streak_freeze', 'xp'));
  assert.ok('error' in applyPurchase({ coins: 9999 }, 'khong_co', 'yen'));
});

test('đồ trang trí: mua bằng EXP hoặc Yên, mặc luôn, không mua lại; tổng xp không bị đụng', () => {
  const byXp = applyPurchase({ xpPoints: 2000, xp: 9000, ownedItems: [] } as any, 'frame_sakura', 'xp') as any;
  assert.deepEqual(byXp.patch, { xpPoints: 500, ownedItems: ['frame_sakura'], equipped: { frame: 'frame_sakura' } });
  const byYen = applyPurchase({ coins: 100, ownedItems: [] }, 'frame_sakura', 'yen', 170) as any;
  assert.deepEqual(byYen.patch, { coins: 100 - 47, ownedItems: ['frame_sakura'], equipped: { frame: 'frame_sakura' } });
  assert.ok('error' in applyPurchase({ xpPoints: 100 }, 'frame_sakura', 'xp'));
  assert.ok('error' in applyPurchase({ xpPoints: 9999, ownedItems: ['frame_sakura'] }, 'frame_sakura', 'xp'));
  assert.ok('error' in applyEquip({ ownedItems: [] }, 'frame', 'frame_gold'));
  assert.ok('error' in applyEquip({ ownedItems: ['frame_gold'] }, 'accent', 'frame_gold'));
  assert.deepEqual(applyEquip({ ownedItems: ['frame_gold'], equipped: { frame: 'frame_gold', shiba: 'shiba_hat' } }, 'frame', ''), { patch: { equipped: { shiba: 'shiba_hat' } } });
});

test('gợi ý: 50 EXP một lần, gói 5 lượt bằng Yên, dùng lượt trong gói', () => {
  assert.deepEqual(applyPurchase({ xpPoints: 60 }, 'hint', 'xp'), { patch: { xpPoints: 10 } });
  assert.ok('error' in applyPurchase({ xpPoints: 40 }, 'hint', 'xp'));
  assert.ok('error' in applyPurchase({ coins: 999 }, 'hint', 'yen'));
  // 2000 ₫ / 170 ≈ ¥12
  assert.deepEqual(applyPurchase({ coins: 20, hints: 1 }, 'hint_pack', 'yen', 170), { patch: { coins: 8, hints: 6 } });
  assert.deepEqual(applyPurchase({ hints: 2 }, 'hint_use'), { patch: { hints: 1 } });
  assert.ok('error' in applyPurchase({ hints: 0 }, 'hint_use'));
});

test('nút Gợi ý tự trả: lượt trong gói, rồi EXP; không bao giờ trừ Yên, không âm', () => {
  const { hintCost } = shopModule;
  assert.deepEqual(applyPurchase({ hints: 3, xpPoints: 500, coins: 50 }, 'hint_auto', 'xp', 170), { patch: { hints: 2 } });
  assert.deepEqual(applyPurchase({ hints: 0, xpPoints: 70, coins: 50 }, 'hint_auto', 'yen', 170), { patch: { xpPoints: 20 } });
  assert.ok('error' in applyPurchase({ xpPoints: 49, coins: 999 }, 'hint_auto', 'yen', 170));
  assert.equal(hintCost({ hints: 1 }).pay, 'credit');
  assert.deepEqual(hintCost({ xpPoints: 50 }), { pay: 'xp', amount: 50, label: '50 EXP' });
  assert.equal(hintCost({ xpPoints: 10, coins: 999 }).pay, null);
});

test('Gợi ý loại đáp án sai: còn lại đáp án đúng và 1 đáp án sai', () => {
  const { hintEliminate } = hintModule;
  for (let r = 0; r < 1; r += 0.1) {
    const gone = hintEliminate(4, 2, [], () => r);
    assert.equal(gone.length, 2);
    assert.ok(!gone.includes(2));
  }
  assert.deepEqual(hintEliminate(3, 0, [], () => 0), [1]);
  assert.deepEqual(hintEliminate(2, 0, []), []);
  assert.deepEqual(hintEliminate(4, 0, [1], () => 0), [1, 2]);
});

test('hiển thị tiền theo Yên hoặc VND', async () => {
  const { formatMoney } = await import('../src/utils/money');
  assert.equal(formatMoney(1500, 'JPY', 170), '¥1,500');
  assert.equal(formatMoney(50, 'VND', 172.34), '8.600 ₫');
});
