import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanAuto, endedTitle, hasAuto, mailPath } from '../src/data/announcementAuto';
import { fillTokens, saleFillVars, unfilled } from '../src/data/announcementFill';
import { ANNOUNCEMENT_TEMPLATES } from '../src/data/announcementTemplates';
import { dueTriggers, DEFAULT_PROMO_SETTINGS } from '../src/server/promoMail';
import { wantsAnnouncementMail } from '../src/server/announcementAuto';
import { renderMail, defaultTemplate, MAIL_DEFS, OPT_OUT_KEYS } from '../src/data/mailTemplates';

const now = new Date('2026-12-14T05:00:00Z');
const inH = (h: number) => new Date(now.getTime() + h * 3_600_000).toISOString();

test('tuỳ chọn tự động: giảm giá cần % 1–90 và hạn trong tương lai; hạn giảm giá cũng là lúc bài tự kết thúc', () => {
  const ok = cleanAuto({ sale: { percent: 30, until: inH(48) }, mail: true }, now);
  assert.ok('value' in ok);
  assert.deepEqual(ok.value, { mail: true, sale: { percent: 30, until: inH(48) }, endsAt: inH(48) });
  assert.match((cleanAuto({ sale: { percent: 95, until: inH(48) } }, now) as any).error, /1 đến 90/);
  assert.match((cleanAuto({ sale: { percent: 30, until: inH(-1) } }, now) as any).error, /tương lai/);
  assert.match((cleanAuto({ sale: { percent: 30, until: '' } }, now) as any).error, /Chọn/);
  assert.match((cleanAuto({ endsAt: inH(24 * 90) }, now) as any).error, /tối đa/);
  const plain = cleanAuto({}, now);
  assert.ok('value' in plain && !hasAuto(plain.value));
  const ends = cleanAuto({ endsAt: inH(5), mail: false }, now);
  assert.ok('value' in ends && ends.value.endsAt === inH(5) && hasAuto(ends.value));
});

test('mẫu Khuyến mãi VIP đăng ngay: điền đủ % và hạn từ đợt sẽ bật, không còn [ngoặc vuông]', () => {
  const t = ANNOUNCEMENT_TEMPLATES.find(x => x.id === 'sale')!;
  const vars = { ...saleFillVars({ percent: 30, until: '2026-12-16T16:59:00Z' }, now), coupon: '', coupon_offer: '' };
  const title = fillTokens(t.title, vars), body = fillTokens(t.body, vars);
  assert.equal(title, 'Giảm 30% tất cả gói VIP, chỉ đến 16/12/2026!');
  assert.deepEqual(unfilled(`${title}\n${body}`), []);
  assert.ok(t.sale && t.mail);
  assert.ok(ANNOUNCEMENT_TEMPLATES.find(x => x.id === 'maintenance')!.mail);
  assert.ok(ANNOUNCEMENT_TEMPLATES.find(x => x.id === 'event')!.ends);
});

test('đợt giảm giá đi kèm bài: tắt mail thì không gửi mở bán / đếm ngược; bắt gửi thì gửi dù cài đặt chung tắt', () => {
  const sale = { percent: 30, until: inH(48) };
  assert.equal(dueTriggers(DEFAULT_PROMO_SETTINGS, sale, [], {}, now)[0].key, 'sale_start');
  assert.equal(dueTriggers(DEFAULT_PROMO_SETTINGS, { ...sale, mail: false }, [], {}, now).length, 0);
  const off = { ...DEFAULT_PROMO_SETTINGS, saleStart: false };
  assert.equal(dueTriggers(off, sale, [], {}, now).length, 0);
  assert.equal(dueTriggers(off, { ...sale, mail: true }, [], {}, now)[0].key, 'sale_start');
});

test('mail "Thông báo mới": bỏ qua người huỷ nhận / đã nhận; nút theo link trong app; tôn trọng huỷ nhận', () => {
  assert.ok(wantsAnnouncementMail({ email: 'a@x.vn' }, 'p1'));
  assert.ok(!wantsAnnouncementMail({ email: 'a@x.vn', emailOptOut: true }, 'p1'));
  assert.ok(!wantsAnnouncementMail({ email: 'a@x.vn', promoLog: { ann_p1: '2026-12-14' } }, 'p1'));
  assert.ok(wantsAnnouncementMail({ email: 'a@x.vn', promoLog: { ann_p0: '2026-12-14' } }, 'p1'));
  assert.ok(!wantsAnnouncementMail({}, 'p1'));
  assert.equal(mailPath('/nang-cap'), '/nang-cap');
  assert.equal(mailPath('https://x.vn'), '/');
  assert.equal(mailPath('//evil.com'), '/');
  assert.ok(OPT_OUT_KEYS.includes('announcement'));
  const m = renderMail(defaultTemplate('announcement'), MAIL_DEFS.announcement, { user: 'Lan', subject: 'App bảo trì lúc 22h', content: 'Poko nghỉ **1 tiếng**.', button: 'Xem chi tiết' }, { appUrl: 'https://app.vn', path: '/' });
  assert.equal(m.subject, 'App bảo trì lúc 22h');
  assert.match(m.html, /<b>1 tiếng<\/b>/);
  assert.match(m.html, /Xem chi tiết/);
  assert.match(m.html, /THÔNG BÁO/);
});

test('bài tự kết thúc: thêm nhãn một lần, bảo trì ghi "Đã xong"', () => {
  assert.equal(endedTitle('Giảm 30%', 'sale'), '(Đã kết thúc) Giảm 30%');
  assert.equal(endedTitle('(Đã kết thúc) Giảm 30%', 'sale'), '(Đã kết thúc) Giảm 30%');
  assert.equal(endedTitle('App bảo trì', 'maintenance'), '(Đã xong) App bảo trì');
});

test('ô điền chỗ trống: đoán kiểu theo chữ trong ngoặc, đổi ngày giờ sang kiểu Việt Nam, thay mọi chỗ', async () => {
  const { holeKind, holeText, fillHole } = await import('../src/data/announcementFill');
  assert.equal(holeKind('[30]'), 'number');
  assert.equal(holeKind('[ngày]'), 'date');
  assert.equal(holeKind('[ngày kết thúc]'), 'date');
  assert.equal(holeKind('[giờ bắt đầu]'), 'time');
  assert.equal(holeKind('[giờ, ngày]'), 'datetime');
  assert.equal(holeKind('[ngày lễ]'), 'text');
  assert.equal(holeKind('[tên lỗi]'), 'text');
  assert.equal(holeText('date', '2026-12-15'), '15/12/2026');
  assert.equal(holeText('datetime', '2026-12-15T23:59'), '23:59 15/12/2026');
  assert.equal(holeText('time', '22:00'), '22:00');
  assert.equal(fillHole('Giảm [30]% … **giảm [30]%**', '[30]', '25'), 'Giảm 25% … **giảm 25%**');
});

test('mẫu nào tự làm gì khi đăng: mail cho tin quan trọng, tự kết thúc cho tin có hạn', () => {
  const by = (id: string) => ANNOUNCEMENT_TEMPLATES.find(x => x.id === id)!;
  for (const id of ['sale', 'maintenance', 'event', 'feature', 'jlpt']) assert.ok(by(id).mail, id);
  for (const id of ['tip', 'fixed', 'honor', 'feedback', 'holiday']) assert.ok(!by(id).mail, id);
  for (const id of ['maintenance', 'event', 'jlpt', 'holiday']) assert.ok(by(id).ends, id);
});
