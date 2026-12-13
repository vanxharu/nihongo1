import test from 'node:test';
import assert from 'node:assert/strict';
import { VIP_PLANS } from '../src/data/vip';
import { bestPlan, type Coupon } from '../src/data/coupon';
import { AFFILIATE_DEFAULTS as S, affiliateSettings, parseAffiliateSettings, inCommissionWindow, commissionFor, refereeDiscount, attachError, parseWithdraw, normalizeRef } from '../src/data/affiliate';

const now = new Date('2026-12-13T12:00:00Z');
const [month, , year] = VIP_PLANS;
const referee = { uid: 'b', referredBy: 'a', referredAt: '2026-06-01T00:00:00Z' };

test('affiliate: hoa hồng 10% trong 12 tháng, làm tròn xuống trăm đồng', () => {
  assert.equal(commissionFor(referee, 150_000, S, now), 15_000);
  assert.equal(commissionFor(referee, 20_500, S, now), 2_000);
  assert.equal(commissionFor({ ...referee, referredAt: '2025-12-13T11:00:00Z' }, 150_000, S, now), 0); // quá 12 tháng
  assert.equal(commissionFor({}, 150_000, S, now), 0); // không ai giới thiệu
  assert.equal(commissionFor(referee, 150_000, { ...S, enabled: false }, now), 0);
  assert.ok(inCommissionWindow('2025-12-14T00:00:00Z', 12, now));
  assert.ok(!inCommissionWindow(undefined, 12, now));
});

test('affiliate: người được mời giảm 10% lần mua VIP đầu, không cộng dồn với sale / mã', () => {
  assert.equal(refereeDiscount(referee, S), 10);
  assert.equal(refereeDiscount({ ...referee, isVip: false, vipUntil: '2026-01-01T00:00:00Z' }, S), 0); // từng có VIP
  assert.equal(refereeDiscount({}, S), 0);
  assert.deepEqual(bestPlan(year, null, null, now, 10), { plan: { ...year, priceVnd: 359_000 }, source: 'referral' });
  const sale = { percent: 30, until: '2026-12-20T00:00:00Z' };
  assert.equal(bestPlan(year, sale, null, now, 10).source, 'sale');
  const c20: Coupon = { code: 'X', kind: 'discount', percent: 20 };
  assert.equal(bestPlan(year, null, c20, now, 10).source, 'coupon');
  // Mã bằng giá ưu đãi giới thiệu thì dùng ưu đãi, không tốn lượt mã.
  assert.equal(bestPlan(year, null, { ...c20, percent: 10 }, now, 10).source, 'referral');
  assert.equal(bestPlan(month, null, null, now, 10).plan.priceVnd, 44_000);
  assert.equal(bestPlan(year, null, null, now, 0).source, null);
});

test('affiliate: chỉ tài khoản mới gắn được link', () => {
  const me = { uid: 'b', createdAt: '2026-12-12T00:00:00Z' };
  assert.equal(attachError(me, { uid: 'a' }, now), null);
  assert.match(attachError(me, null, now)!, /không tồn tại/);
  assert.match(attachError(me, { uid: 'b' }, now)!, /chính mình/);
  assert.match(attachError({ ...me, referredBy: 'x' }, { uid: 'a' }, now)!, /đã có người/);
  assert.match(attachError(me, { uid: 'a', referredBy: 'b' }, now)!, /giới thiệu lại/);
  assert.match(attachError({ ...me, createdAt: '2026-11-01T00:00:00Z' }, { uid: 'a' }, now)!, /7 ngày/);
  assert.match(attachError({ ...me, isVip: true, vipUntil: '2027-01-01T00:00:00Z' }, { uid: 'a' }, now)!, /VIP/);
  assert.equal(normalizeRef(' ab cd12 '), 'ABCD12');
});

test('affiliate: rút tối thiểu 50.000 ₫, không quá số dư, đủ thông tin ngân hàng', () => {
  const bank = { bankName: 'Vietcombank', bankBin: '970436', bankAccount: '0123 456 789', accountName: 'nguyen van a' };
  assert.deepEqual(parseWithdraw({ ...bank, amountVnd: 50_000 }, 60_000, S), { amountVnd: 50_000, bank: { bankName: 'Vietcombank', bankBin: '970436', bankAccount: '0123456789', accountName: 'NGUYEN VAN A' } });
  assert.match((parseWithdraw({ ...bank, amountVnd: 50_000 }, 40_000, S) as any).error, /số dư từ/);
  assert.match((parseWithdraw({ ...bank, amountVnd: 70_000 }, 60_000, S) as any).error, /lớn hơn số dư/);
  assert.match((parseWithdraw({ ...bank, amountVnd: 50_500 }, 60_000, S) as any).error, /chẵn nghìn/);
  assert.match((parseWithdraw({ ...bank, bankAccount: '', amountVnd: 50_000 }, 60_000, S) as any).error, /số tài khoản/);
});

test('affiliate: cấu hình admin', () => {
  assert.deepEqual(affiliateSettings(null), S);
  assert.deepEqual(affiliateSettings({ percent: 999, months: 6 } as any), { ...S, months: 6 });
  assert.deepEqual(parseAffiliateSettings({ enabled: true, percent: 15, months: 6, minWithdrawVnd: 100_000, refereePercent: 0 }), { settings: { enabled: true, percent: 15, months: 6, minWithdrawVnd: 100_000, refereePercent: 0 } });
  assert.ok('error' in parseAffiliateSettings({ percent: 60, months: 12, minWithdrawVnd: 50_000, refereePercent: 10 }));
  assert.ok('error' in parseAffiliateSettings({ percent: 10, months: 12, minWithdrawVnd: 50_500, refereePercent: 10 }));
});
