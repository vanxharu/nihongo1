import test from 'node:test';
import assert from 'node:assert/strict';
import { dueTriggers, wantsPromo, cleanPromoSettings, timeLeftText, DEFAULT_PROMO_SETTINGS } from '../src/server/promoMail';
import { renderMail, defaultTemplate, MAIL_DEFS } from '../src/data/mailTemplates';

const now = new Date('2026-12-13T10:00:00Z');
const sale = (hours: number) => ({ percent: 20, until: new Date(now.getTime() + hours * 3_600_000).toISOString() });

test('đợt giảm giá: mở bán trước, rồi đúng mốc đếm ngược gần nhất, không gửi lại', () => {
  const s = DEFAULT_PROMO_SETTINGS, sv = sale(48);
  const at = (hoursLeft: number) => new Date(Date.parse(sv.until) - hoursLeft * 3_600_000);
  const [start] = dueTriggers(s, sv, [], {}, at(48));
  assert.equal(start.key, 'sale_start');
  assert.deepEqual(start.done, []); // còn 48 giờ: chưa tới mốc nào
  const id = start.id;
  assert.equal(dueTriggers(s, sv, [], { [id]: 1 }, at(48)).length, 0); // đã gửi mở bán, chưa tới mốc 24h
  const t24 = dueTriggers(s, sv, [], { [id]: 1 }, at(20));
  assert.equal(t24[0].key, 'sale_ending');
  assert.deepEqual(t24[0].vars.time_left, { vi: '20 giờ', en: '20 hours', ja: '20時間' });
  // Còn 2 giờ: chỉ gửi mốc 3h, tính luôn mốc 24h là xong (không gửi bù mốc đã lỡ).
  const t3 = dueTriggers(s, sv, [], { [id]: 1 }, at(2));
  assert.equal(t3.length, 1);
  assert.match(t3[0].id, /_h3$/);
  assert.equal(t3[0].done.length, 2);
  assert.equal(dueTriggers(s, sv, [], { [id]: 1, [t3[0].id]: 1 }, at(2)).length, 0);
  // Bật đợt khi chỉ còn 2 giờ: mail mở bán thay luôn cho các mốc đếm ngược.
  assert.equal(dueTriggers(s, sv, [], {}, at(2))[0].done.length, 2);
  // Còn dưới 30 phút hoặc đã hết đợt: không gửi.
  assert.equal(dueTriggers(s, sv, [], {}, at(0.2)).length, 0);
  assert.equal(dueTriggers(s, sv, [], {}, at(-1)).length, 0);
  assert.equal(dueTriggers({ ...s, saleStart: false, saleHours: [] }, sv, [], {}, at(2)).length, 0);
});

test('coupon: chỉ mã bật báo, có giới hạn lượt, còn ≤ ngưỡng và > 0', () => {
  const c = (code: string, used: number, extra = {}) => ({ code, kind: 'discount' as const, percent: 10, maxUses: 50, used, announce: true, ...extra });
  const list = [c('A', 45), c('B', 30), c('C', 50), c('D', 45, { announce: false }), c('E', 45, { maxUses: null }), c('F', 45, { expiresAt: '2026-12-01T00:00:00Z' }), c('G-1', 49, { newUsersOnly: true })];
  const t = dueTriggers(DEFAULT_PROMO_SETTINGS, null, list, {}, now);
  assert.deepEqual(t.map(x => x.coupon), ['A', 'G-1']);
  assert.equal(t[0].vars.left, 5);
  assert.equal(t[1].id, 'coupon_G_1_low');
  assert.equal(dueTriggers(DEFAULT_PROMO_SETTINGS, null, list, { coupon_A_low: 1 }, now).length, 1);
  assert.equal(dueTriggers({ ...DEFAULT_PROMO_SETTINGS, coupon: false }, null, list, {}, now).length, 0);
  // Người nhận: bỏ ai đã huỷ nhận, đã nhận đợt, đã dùng mã; mã user mới chỉ gửi người chưa từng VIP.
  assert.ok(wantsPromo(t[0], { email: 'a@b.vn' }));
  assert.ok(!wantsPromo(t[0], { email: 'a@b.vn', emailOptOut: true }));
  assert.ok(!wantsPromo(t[0], { email: 'a@b.vn', promoLog: { coupon_A_low: 'x' } }));
  assert.ok(!wantsPromo(t[0], { email: 'a@b.vn' }, true));
  assert.ok(!wantsPromo(t[1], { email: 'a@b.vn', vipUntil: '2026-01-01T00:00:00Z' }));
  assert.ok(!wantsPromo({ id: 's', key: 'sale_start' }, { email: 'a@b.vn', vipUntil: '9999-12-31T00:00:00.000Z' }));
});

test('cài đặt mail tự động và nội dung mail', () => {
  assert.deepEqual(cleanPromoSettings({}), DEFAULT_PROMO_SETTINGS);
  assert.deepEqual(cleanPromoSettings({ saleHours: '3, 24, x, 3', couponLeft: 0, coupon: false }).saleHours, [24, 3]);
  assert.deepEqual(cleanPromoSettings({ saleHours: '' }).saleHours, []);
  assert.equal(timeLeftText(40 * 60_000).vi, '40 phút');
  const r = renderMail(defaultTemplate('coupon_low'), MAIL_DEFS.coupon_low, { user: 'A', coupon: 'TET', offer: 'Giảm 20% mọi gói VIP', left: 5, coupon_until: '23:59 31/12/2026' }, { appUrl: 'https://a.vn', unsubscribeUrl: 'https://a.vn/u' });
  assert.equal(r.subject, '🎟️ Mã TET chỉ còn 5 suất');
  assert.ok(r.html.includes('Huỷ nhận') && r.html.includes('https://a.vn/mail/poko/eh.png'));
  const e = renderMail(defaultTemplate('sale_ending'), MAIL_DEFS.sale_ending, { user: 'A', percent: '20', time_left: { vi: '3 giờ', en: '3 hours', ja: '3時間' }, sale_until: '23:59 13/12/2026', prices: '- x', balance: '0 ₫' }, { appUrl: 'https://a.vn' });
  assert.equal(e.subject, '⏳ Còn 3 giờ: giảm 20% VIP sắp đóng');
});
