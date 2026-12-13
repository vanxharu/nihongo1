import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGift, cleanGift, giftLines, giftAnnouncement, MAX_GIFT_FREEZES } from '../src/data/gifts';
import { LIFETIME } from '../src/data/vip';
import { MAX_HINTS } from '../src/data/shop';
import { MAIL_DEFS, SEND_NOW_KEYS, OPT_OUT_KEYS, defaultTemplate, renderMail } from '../src/data/mailTemplates';
import { parseAnnouncementInput } from '../src/server/announcements';

const now = new Date('2026-12-13T12:00:00Z');

test('gift: bỏ số rỗng / âm, kẹp giới hạn, không có gì thì lỗi', () => {
  assert.deepEqual(cleanGift({ yen: '200', exp: -5, vipDays: 0, hints: 1000, items: ['frame_sakura', 'frame_sakura', 'nope', 'streak_freeze'] }),
    { gift: { yen: 200, hints: MAX_HINTS, items: ['frame_sakura'] } });
  assert.deepEqual(cleanGift({ vipDays: 30, vipLifetime: true }), { gift: { vipLifetime: true } });
  assert.ok('error' in cleanGift({}));
  assert.ok('error' in cleanGift({ yen: 0, items: [] }));
});

test('gift: cộng Yên, EXP khả dụng, ngày VIP nối tiếp hạn cũ', () => {
  const u = { coins: 50, xpPoints: 10, isVip: true, vipUntil: '2026-12-20T00:00:00.000Z' };
  const { patch, received } = applyGift(u, { yen: 100, exp: 500, vipDays: 10 }, now);
  assert.equal(patch.coins, 150);
  assert.equal(patch.xpPoints, 510);
  assert.equal(patch.vipUntil, '2026-12-30T00:00:00.000Z');
  assert.equal(patch.isVip, true);
  assert.deepEqual(received, { yen: 100, exp: 500, vipDays: 10 });
});

test('gift: VIP hết hạn thì tính từ hôm nay; trọn đời thì không cộng thêm', () => {
  assert.equal(applyGift({ isVip: false, vipUntil: '2026-01-01T00:00:00.000Z' }, { vipDays: 7 }, now).patch.vipUntil, '2026-12-20T12:00:00.000Z');
  const life = applyGift({ isVip: true, vipUntil: LIFETIME }, { vipDays: 7 }, now);
  assert.deepEqual(life, { patch: {}, received: {} });
  assert.equal(applyGift({}, { vipLifetime: true }, now).patch.vipUntil, LIFETIME);
});

test('gift: Gợi ý / Đóng băng không vượt trần, đồ đã có thì bỏ qua', () => {
  const r = applyGift({ hints: MAX_HINTS - 2, streakFreezes: MAX_GIFT_FREEZES - 1, ownedItems: ['frame_sakura'] }, { hints: 5, freezes: 3, items: ['frame_sakura', 'shiba_hat'] }, now);
  assert.equal(r.patch.hints, MAX_HINTS);
  assert.equal(r.patch.streakFreezes, MAX_GIFT_FREEZES);
  assert.deepEqual(r.patch.ownedItems, ['frame_sakura', 'shiba_hat']);
  assert.deepEqual(r.received, { hints: 2, freezes: 1, items: ['shiba_hat'] });
  assert.deepEqual(applyGift({ ownedItems: ['frame_sakura'] }, { items: ['frame_sakura'] }, now).received, {});
});

test('gift: mỗi món một dòng, bài bảng tin hợp lệ', () => {
  const g = { yen: 1200, vipDays: 7, items: ['frame_sakura'] };
  assert.deepEqual(giftLines(g), ['¥1.200 vào ví', '7 ngày VIP', '🌸 Khung Sakura']);
  const ann = giftAnnouncement(g, 'Chúc mừng năm mới!');
  assert.ok(ann.body.includes('- 7 ngày VIP') && ann.body.includes('Chúc mừng năm mới!'));
  assert.ok('value' in parseAnnouncementInput(ann));
});

test('gift: mail báo quà là mail tài khoản (luôn gửi), không nằm trong Gửi ngay', () => {
  assert.ok(!OPT_OUT_KEYS.includes('gift'));
  assert.ok(!SEND_NOW_KEYS.includes('gift'));
  const mail = renderMail(defaultTemplate('gift'), MAIL_DEFS.gift, { user: 'Lan', gifts: '- ¥200 vào ví\n- 7 ngày VIP', message: '', balance: '30.000 ₫' }, { appUrl: 'https://x.test' });
  assert.ok(mail.subject.includes('Lan'));
  assert.ok(/<li>¥200 vào ví<\/li><li>7 ngày VIP<\/li>/.test(mail.html));
  assert.ok(!mail.html.includes('<p style="margin:0 0 14px;line-height:1.65"></p>'), 'lời nhắn rỗng không để lại đoạn trống');
  assert.ok(mail.html.includes('/mail/poko/yatta.png'));
});
