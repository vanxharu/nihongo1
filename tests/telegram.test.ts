import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAdminMessage, userLines, sendTelegram } from '../src/server/telegram';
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
