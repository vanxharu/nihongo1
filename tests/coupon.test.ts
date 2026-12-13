import test from 'node:test';
import assert from 'node:assert/strict';
import { VIP_PLANS } from '../src/data/vip';
import { couponError, couponPrice, bestPlan, parseCouponInput, normalizeCode, couponText, isNewUser, type Coupon } from '../src/data/coupon';

const now = new Date('2026-12-13T12:00:00Z');
const [month, half, year] = VIP_PLANS;
const pct = (percent: number, extra: Partial<Coupon> = {}): Coupon => ({ code: 'X', kind: 'discount', percent, active: true, used: 0, maxUses: null, ...extra });

test('coupon: giá sau mã làm tròn nghìn, không dưới 10.000 ₫', () => {
  assert.equal(couponPrice(year, pct(20)), 319_000);
  assert.equal(couponPrice(month, pct(90)), 10_000);
  assert.equal(couponPrice(half, { code: 'A', kind: 'discount', amountVnd: 30_000 }), 209_000);
  assert.equal(couponPrice(month, { code: 'A', kind: 'discount', amountVnd: 50_000 }), 10_000);
});

test('coupon: không cộng dồn với đợt sale, lấy giá rẻ hơn', () => {
  const sale = { percent: 30, until: '2026-12-20T00:00:00Z' };
  assert.deepEqual(bestPlan(year, sale, pct(20), now), { plan: { ...year, priceVnd: 279_000 }, source: 'sale' });
  assert.deepEqual(bestPlan(year, sale, pct(40), now), { plan: { ...year, priceVnd: 239_000 }, source: 'coupon' });
  assert.equal(bestPlan(year, null, pct(20), now).source, 'coupon');
  assert.equal(bestPlan(year, null, null, now).source, null);
  // Bằng giá sale thì dùng sale, không tốn lượt mã.
  assert.equal(bestPlan(year, sale, pct(30), now).source, 'sale');
  // Mã chỉ cho gói 1 tháng thì gói 1 năm giữ giá thường.
  assert.deepEqual(bestPlan(year, null, pct(50, { plans: ['month'] }), now), { plan: year, source: null });
  // Mã quà tặng không đổi giá.
  assert.equal(bestPlan(year, null, { code: 'G', kind: 'gift', giftYen: 100 }, now).source, null);
});

test('coupon: kiểm hạn, lượt, 1 lần/người, chỉ user mới, gói', () => {
  assert.equal(couponError(pct(10), { now }), null);
  assert.match(couponError(null, { now })!, /không tồn tại/);
  assert.match(couponError(pct(10, { active: false }), { now })!, /không tồn tại/);
  assert.match(couponError(pct(10, { expiresAt: '2026-12-13T11:00:00Z' }), { now })!, /hết hạn/);
  assert.match(couponError(pct(10, { maxUses: 5, used: 5 }), { now })!, /hết lượt/);
  assert.equal(couponError(pct(10, { maxUses: 5, used: 4 }), { now }), null);
  assert.match(couponError(pct(10), { now, redeemed: true })!, /đã dùng/);
  assert.match(couponError(pct(10, { newUsersOnly: true }), { now, user: { isVip: false, vipUntil: '2026-01-01T00:00:00Z' } })!, /chưa từng có VIP/);
  assert.equal(couponError(pct(10, { newUsersOnly: true }), { now, user: { isVip: false } }), null);
  assert.match(couponError(pct(10, { plans: ['month'] }), { now, planId: 'year' })!, /không áp dụng/);
  assert.equal(isNewUser({ isVip: true }), false);
});

test('coupon: admin nhập mã', () => {
  assert.equal(normalizeCode(' tet 2027 '), 'TET2027');
  const ok = parseCouponInput({ code: 'tet2027', kind: 'discount', percent: 20, plans: ['year', 'bogus'], maxUses: '100', expiresAt: '2027-01-01T00:00:00Z', newUsersOnly: true }, now);
  assert.ok('coupon' in ok);
  assert.deepEqual(ok.coupon, { code: 'TET2027', kind: 'discount', percent: 20, plans: ['year'], maxUses: 100, used: 0, expiresAt: '2027-01-01T00:00:00.000Z', newUsersOnly: true, active: true, note: '' });
  assert.ok('error' in parseCouponInput({ code: 'AB', percent: 10 }, now));
  assert.ok('error' in parseCouponInput({ code: 'NH12AB34', percent: 10 }, now)); // trùng dạng mã chuyển khoản
  assert.ok('error' in parseCouponInput({ code: 'SALE', percent: 95 }, now));
  assert.ok('error' in parseCouponInput({ code: 'SALE', percent: 10, expiresAt: '2026-12-01' }, now));
  assert.ok('error' in parseCouponInput({ code: 'GIFT', kind: 'gift' }, now));
  const gift = parseCouponInput({ code: 'GIFT', kind: 'gift', giftYen: 300, giftVipDays: 7 }, now);
  assert.ok('coupon' in gift && gift.coupon.maxUses === null);
  assert.equal(couponText((gift as any).coupon), 'Tặng ¥300 + 7 ngày VIP');
  assert.equal(couponText(pct(20, { plans: ['year'] }), id => id === 'year' ? '1 năm' : id), 'Giảm 20% gói 1 năm');
});
