import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPurchase, applyEquip } from '../src/data/shop';
import { coinReward, roadmapReward } from '../src/utils/xpSystem';

test('Yên thưởng theo mốc', () => {
  assert.equal(coinReward({ goal: true, levelUp: false, streak: 0 }), 100);
  assert.equal(coinReward({ goal: false, levelUp: true, streak: 14 }), 800);
  assert.equal(coinReward({ goal: true, levelUp: false, streak: 30 }), 2100);
  assert.equal(coinReward({ goal: false, levelUp: false, streak: 5 }), 0);
  assert.equal(roadmapReward(false), 5);
  assert.equal(roadmapReward(true), 25);
});

test('mua đóng băng: trừ xu, tối đa 2, thiếu xu thì báo lỗi', () => {
  assert.deepEqual(applyPurchase({ coins: 600 }, 'streak_freeze'), { patch: { coins: 100, streakFreezes: 1 } });
  assert.ok('error' in applyPurchase({ coins: 5000, streakFreezes: 2 }, 'streak_freeze'));
  assert.ok('error' in applyPurchase({ coins: 100 }, 'streak_freeze'));
  assert.ok('error' in applyPurchase({ coins: 9999 }, 'khong_co'));
});

test('mua đồ trang trí thì mặc luôn, không mua lại được; chỉ mặc đồ đã có', () => {
  const r = applyPurchase({ coins: 2000, ownedItems: [] }, 'frame_sakura') as any;
  assert.deepEqual(r.patch, { coins: 500, ownedItems: ['frame_sakura'], equipped: { frame: 'frame_sakura' } });
  assert.ok('error' in applyPurchase({ coins: 9999, ownedItems: ['frame_sakura'] }, 'frame_sakura'));
  assert.ok('error' in applyEquip({ ownedItems: [] }, 'frame', 'frame_gold'));
  assert.ok('error' in applyEquip({ ownedItems: ['frame_gold'] }, 'accent', 'frame_gold'));
  assert.deepEqual(applyEquip({ ownedItems: ['frame_gold'], equipped: { frame: 'frame_gold', shiba: 'shiba_hat' } }, 'frame', ''), { patch: { equipped: { shiba: 'shiba_hat' } } });
});

test('hiển thị tiền theo Yên hoặc VND', async () => {
  const { formatMoney } = await import('../src/utils/money');
  assert.equal(formatMoney(1500, 'JPY', 170), '¥1,500');
  assert.equal(formatMoney(50, 'VND', 172.34), '8.600 ₫');
});
