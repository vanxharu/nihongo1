import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyReport } from '../src/server/dailyReport';
import { extendVip, isLifetimeVip, settleVipTopup, LIFETIME, VIP_PLANS } from '../src/data/vip';

test('báo cáo ngày: đếm theo ngày Việt Nam, chỉ cộng tiền đã duyệt của hôm qua', () => {
  const now = new Date('2026-12-24T01:00:00Z'); // 8h VN 24/12
  const users = [
    { createdAt: '2026-12-22T17:30:00Z', studyDays: '["2026-12-23"]' }, // 0h30 VN ngày 23
    { createdAt: '2026-12-23T17:30:00Z', studyDays: ['2026-12-22', '2026-12-24'], isVip: true, vipUntil: '2026-12-26T00:00:00Z' }, // tạo sáng 24
    { studyDays: 'hỏng', isVip: true }, { isVip: true, vipUntil: '2026-12-01T00:00:00Z' },
  ];
  const decided = [
    { status: 'approved', amountVnd: 49000, decidedAt: '2026-12-23T10:00:00Z' }, { status: 'approved', amountVnd: 1, decidedAt: '2026-12-23T18:00:00Z' },
    { status: 'rejected', amountVnd: 2, decidedAt: '2026-12-23T10:00:00Z' },
  ];
  assert.deepEqual(Object.values(dailyReport('2026-12-23', users, decided, [], now)), [1, '1 (hôm trước 1)', 4, '49.000₫ (1 lượt)', 'không có', 2, 1]);
});

test('VIP cũ không có ngày hạn là trọn đời: mua thêm không bị đổi thành có hạn, không mất tiền', () => {
  const old = { isVip: true, vipUntil: null };
  assert.ok(isLifetimeVip(old)); assert.ok(!isLifetimeVip({ isVip: false, vipUntil: null }));
  assert.equal(extendVip(old, 30), LIFETIME);
  assert.equal(settleVipTopup({ ...old, coins: 0 }, 1000, VIP_PLANS[0], 170).charge, null);
});
