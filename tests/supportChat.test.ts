import test from 'node:test';
import assert from 'node:assert/strict';
import { type TelegramDeps, uidFromTag, supportTag, cleanSupportText, formatSupportForAdmin, webhookSecret, handleTelegramUpdate } from '../src/server/supportChat';

process.env.TELEGRAM_BOT_TOKEN = '12345:ABC';
process.env.TELEGRAM_CHAT_ID = '999,-100777';

const deps = () => {
  const log: any = { saved: [], replies: [], reacts: [], remembered: [] };
  return { log, deps: <TelegramDeps>{
    saveAdminReply: async (uid: string, text: string, by: string) => { log.saved.push({ uid, text, by }); return uid === 'missingUid1' ? null : 'Lan'; },
    reply: async (chat: any, text: string) => { log.replies.push({ chat, text }); return { ok: true }; },
    react: async (chat: any, id: number) => { log.reacts.push({ chat, id }); return { ok: true }; },
    rememberChat: async (id: string) => { log.remembered.push(id); },
  } };
};
const botMsg = (text: string, fromId = 12345) => ({ message_id: 1, from: { id: fromId, is_bot: true }, text });

test('tag round-trips and ignores junk', () => {
  assert.equal(uidFromTag(`hi\n${supportTag('AbC123xyz')} · reply`), 'AbC123xyz');
  assert.equal(uidFromTag('no tag'), null);
  assert.equal(uidFromTag('#hv_ab'), null);
});

test('cleanSupportText trims, strips control chars, caps length', () => {
  assert.equal(cleanSupportText('  hi\u0007 there \r\n'), 'hi there');
  assert.equal(cleanSupportText('   '), null);
  assert.equal(cleanSupportText(42), null);
  assert.equal(cleanSupportText('a'.repeat(5000))!.length, 1000);
});

test('admin message escapes learner text and carries the tag', () => {
  const t = formatSupportForAdmin({ uid: 'uidAAA111', name: '<b>Lan</b>', email: 'l@x.vn' }, 'a < b & c', '/bunpo');
  assert.match(t, /&lt;b&gt;Lan/);
  assert.match(t, /a &lt; b &amp; c/);
  assert.match(t, /#hv_uidAAA111/);
  assert.match(t, /\/bunpo/);
});

test('webhook secret is stable, token-derived and header-safe', () => {
  assert.equal(webhookSecret('t1'), webhookSecret('t1'));
  assert.notEqual(webhookSecret('t1'), webhookSecret('t2'));
  assert.match(webhookSecret('t1'), /^[a-f0-9]{48}$/);
  assert.equal(webhookSecret(''), '');
});

test('admin reply to a bot message is delivered to the tagged learner', async () => {
  const { log, deps: d } = deps();
  const r = await handleTelegramUpdate({ message: { message_id: 9, chat: { id: 999, type: 'private' }, from: { first_name: 'Văn' }, text: ' Chào bạn ', reply_to_message: botMsg('... #hv_uidAAA111 ...') } }, d);
  assert.equal(r, 'delivered');
  assert.deepEqual(log.saved, [{ uid: 'uidAAA111', text: 'Chào bạn', by: 'Văn' }]);
  assert.deepEqual(log.reacts, [{ chat: '999', id: 9 }]);
});

test('works from the admin group too', async () => {
  const { log, deps: d } = deps();
  assert.equal(await handleTelegramUpdate({ message: { message_id: 2, chat: { id: -100777, type: 'supergroup' }, text: 'ok', reply_to_message: botMsg('#hv_uidAAA111') } }, d), 'delivered');
  assert.equal(log.saved.length, 1);
});

test('strangers, non-bot replies and non-text are not delivered', async () => {
  const { log, deps: d } = deps();
  assert.equal(await handleTelegramUpdate({ message: { message_id: 3, chat: { id: 111, type: 'private' }, text: 'x', reply_to_message: botMsg('#hv_uidAAA111') } }, d), 'not-admin');
  assert.equal(await handleTelegramUpdate({ message: { message_id: 4, chat: { id: 999, type: 'private' }, text: 'x', reply_to_message: botMsg('#hv_uidAAA111', 555) } }, d), 'no-target');
  assert.equal(await handleTelegramUpdate({ message: { message_id: 5, chat: { id: 999, type: 'private' }, sticker: {}, reply_to_message: botMsg('#hv_uidAAA111') } }, d), 'not-text');
  assert.equal(await handleTelegramUpdate({ message: { message_id: 6, chat: { id: 999, type: 'private' }, text: 'x', reply_to_message: botMsg('#hv_missingUid1') } }, d), 'missing');
  assert.equal(await handleTelegramUpdate({}, d), 'ignored');
  assert.equal(log.saved.length, 1); // only the "missing" lookup reached storage
  assert.equal(log.remembered.length, 0);
});

test('remembers the chat id when none is configured yet', async () => {
  const saved = process.env.TELEGRAM_CHAT_ID;
  delete process.env.TELEGRAM_CHAT_ID;
  const { log, deps: d } = deps();
  assert.equal(await handleTelegramUpdate({ message: { message_id: 1, chat: { id: 42, type: 'private' }, text: '/start' } }, d), 'not-admin');
  assert.deepEqual(log.remembered, ['42']);
  process.env.TELEGRAM_CHAT_ID = saved;
});
