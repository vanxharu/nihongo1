import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAdminMessage, userLines, sendTelegram, MailBatch, formatMailReport } from '../src/server/telegram';
import { MAIL_DEFS, OPT_OUT_KEYS } from '../src/data/mailTemplates';

test('admin message escapes user-entered text and drops empty lines', () => {
  const msg = formatAdminMessage('🔑 Đăng nhập', userLines({ name: '<b>hack</b> & co', email: 'a@b.vn', uid: 'u1', isVip: false, coins: 5 }), { IP: '' });
  assert.ok(msg.includes('&lt;b&gt;hack&lt;/b&gt; &amp; co'));
  assert.ok(!msg.includes('<b>hack'));
  assert.ok(!msg.includes('<b>IP:</b>'));
  assert.ok(msg.startsWith('<b>🔑 Đăng nhập</b>'));
});

test('telegram is a no-op without config', async () => {
  delete process.env.TELEGRAM_BOT_TOKEN;
  assert.equal(await sendTelegram('x'), false);
});

test('new study mails exist in 3 languages and respect unsubscribe', () => {
  for (const k of ['streak_up', 'daily_hello'] as const) {
    assert.ok(MAIL_DEFS[k].text.vi.subject && MAIL_DEFS[k].text.en.body && MAIL_DEFS[k].text.ja.title);
    assert.ok(OPT_OUT_KEYS.includes(k));
  }
});

test('mail batch report: one message with counts, failures (with reason) and successes', () => {
  const b = new MailBatch();
  b.add({ name: 'An', email: 'an@x.vn' }, 'Nhắc ôn · bản 2', { ok: true });
  b.add({ name: '<Bình>', email: 'binh@x.vn' }, 'Chuỗi sắp mất (20h)', { ok: false, reason: 'SMTP lỗi: timeout' });
  b.add({ email: 'chi@x.vn' }, 'Nhắc ôn · bản 3', { ok: true });
  const msg = formatMailReport('📬 Mail tự động khung 21h', { 'Đợt': 'Nhắc học buổi tối' }, b);
  assert.ok(msg.includes('<b>Thành công:</b> 2') && msg.includes('<b>Thất bại:</b> 1'));
  assert.ok(msg.includes('&lt;Bình&gt; (binh@x.vn)') && msg.includes('SMTP lỗi: timeout'));
  assert.ok(msg.indexOf('Thất bại (1)') < msg.indexOf('Đã gửi (2)'));
  assert.ok(msg.includes('1. An (an@x.vn)') && msg.includes('chi@x.vn'));
});

test('mail batch report stays under the Telegram limit with long lists', () => {
  const b = new MailBatch();
  for (let i = 0; i < 500; i++) b.add({ name: `Học viên ${i}`, email: `hv${i}@example.com` }, 'Nhắc ôn · bản 1', { ok: i % 10 !== 0, ...(i % 10 === 0 && { reason: 'mẫu mail đang tắt' }) });
  b.unfinished = 3;
  const msg = formatMailReport('📬 Mail', {}, b);
  assert.ok(msg.length <= 4096, String(msg.length));
  assert.ok(msg.includes('<b>Thành công:</b> 450') && msg.includes('<b>Thất bại:</b> 50') && msg.includes('Chưa kịp xử lý'));
  assert.match(msg, /… và \d+ người khác/);
  assert.equal((msg.match(/<b>/g) || []).length, (msg.match(/<\/b>/g) || []).length);
});

test('mail batch report with nothing to send', () => {
  assert.ok(formatMailReport('📬 Mail', {}, new MailBatch()).includes('Không có mail nào cần gửi'));
});
