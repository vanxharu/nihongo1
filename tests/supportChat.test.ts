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

test('only activity from an admin chat marks the admin online', async () => {
  const { deps: d } = deps();
  let seen = 0;
  const withSeen = { ...d, seen: async () => { seen++; } };
  await handleTelegramUpdate({ message: { message_id: 1, chat: { id: 111, type: 'private' }, text: 'x' } }, withSeen);
  await handleTelegramUpdate({ callback_query: { id: 'x', data: 'tp:a:T1', message: { chat: { id: 111 } } } }, withSeen);
  assert.equal(seen, 0);
  await handleTelegramUpdate({ message: { message_id: 2, chat: { id: 999, type: 'private' }, text: 'x', reply_to_message: botMsg('#hv_uidAAA111') } }, withSeen);
  await handleTelegramUpdate({ callback_query: { id: 'y', data: 'tp:a:T1', message: { chat: { id: 999 } } } }, withSeen);
  assert.equal(seen, 2);
  const failing = { ...d, seen: async () => { throw new Error('db'); } };
  assert.equal(await handleTelegramUpdate({ message: { message_id: 3, chat: { id: 999, type: 'private' }, text: 'x', reply_to_message: botMsg('#hv_uidAAA111') } }, failing), 'delivered');
});

test('remembers the chat id when none is configured yet', async () => {
  const saved = process.env.TELEGRAM_CHAT_ID;
  delete process.env.TELEGRAM_CHAT_ID;
  const { log, deps: d } = deps();
  assert.equal(await handleTelegramUpdate({ message: { message_id: 1, chat: { id: 42, type: 'private' }, text: '/start' } }, d), 'not-admin');
  assert.deepEqual(log.remembered, ['42']);
  process.env.TELEGRAM_CHAT_ID = saved;
});

// ---- Duyệt nạp tiền bằng nút trong Telegram ----
import { parseTopupCallback, handleTopupCallback, topupButtons, type TopupCallbackDeps } from '../src/server/topupTelegram';

const topupDeps = (decideResult: any = { mailed: true, vipActivated: true }, status: any = null) => {
  const log: any = { decided: [], answers: [], markups: [], edits: [] };
  return { log, deps: <TopupCallbackDeps>{
    decide: async (id, approve, by) => { log.decided.push({ id, approve, by }); return decideResult; },
    status: async () => status,
    answer: async (_id, text, alert) => { log.answers.push({ text, alert: !!alert }); },
    editMarkup: async (_c, _m, markup) => { log.markups.push(markup); },
    editText: async (_c, _m, text, entities) => { log.edits.push({ text, entities }); },
  } };
};
const cq = (data: string, chat = 999) => ({ id: 'cb1', data, from: { first_name: 'Văn' }, message: { message_id: 5, chat: { id: chat }, text: '💸 Yêu cầu nạp tiền mới', entities: [{ type: 'bold', offset: 0, length: 5 }] } });

test('topup callback data round-trips within 64 bytes', () => {
  const kb = topupButtons('AbCdEfGhIjKlMnOpQrSt');
  for (const b of kb.inline_keyboard[0]) assert.ok(Buffer.byteLength(b.callback_data) <= 64);
  assert.deepEqual(parseTopupCallback('tp:a:AbC123'), { step: 'ask', approve: true, id: 'AbC123' });
  assert.deepEqual(parseTopupCallback('tp:R:AbC123'), { step: 'do', approve: false, id: 'AbC123' });
  assert.equal(parseTopupCallback('tp:x:1'), null);
  assert.equal(parseTopupCallback('hello'), null);
});

test('first tap only asks for confirmation, nothing is credited', async () => {
  const { log, deps: d } = topupDeps();
  assert.equal(await handleTopupCallback(cq('tp:a:T1'), d), 'asked');
  assert.equal(log.decided.length, 0);
  assert.match(log.markups[0].inline_keyboard[0][0].callback_data, /^tp:A:T1$/);
});

test('confirm approves through decideTopup and edits the message, keeping formatting', async () => {
  const { log, deps: d } = topupDeps();
  assert.equal(await handleTopupCallback(cq('tp:A:T1'), d), 'approved');
  assert.deepEqual(log.decided, [{ id: 'T1', approve: true, by: 'Telegram: Văn' }]);
  assert.match(log.edits[0].text, /ĐÃ DUYỆT · Telegram: Văn .*VIP đã kích hoạt/s);
  assert.equal(log.edits[0].entities.length, 1);
});

test('only admin chats may press, and a second press reports the existing result', async () => {
  const a = topupDeps();
  assert.equal(await handleTopupCallback(cq('tp:A:T1', 12345), a.deps), 'not-admin');
  assert.equal(a.log.decided.length, 0);
  const b = topupDeps({ error: 'Yêu cầu này đã được xử lý.' }, { status: 'approved', decidedBy: 'admin@x.vn', decidedAt: '2026-12-13T07:00:00Z' });
  assert.equal(await handleTopupCallback(cq('tp:R:T1'), b.deps), 'error');
  assert.match(b.log.edits[0].text, /ĐÃ DUYỆT · admin@x\.vn/);
  assert.deepEqual(b.log.answers[0], { text: 'Yêu cầu này đã được xử lý.', alert: true });
});

test('webhook routes button presses to the callback handler', async () => {
  const { deps: d } = deps();
  const seen: any[] = [];
  assert.equal(await handleTelegramUpdate({ callback_query: { id: 'x', data: 'tp:a:T1' } }, { ...d, callback: async c => { seen.push(c); return 'ok'; } }), 'ok');
  assert.equal(seen.length, 1);
});

// ---- Tự đăng ký webhook khi chưa có / hỏng ----
import { webhookFix } from '../src/server/topupTelegram';

test('webhook is registered when missing or broken elsewhere, and left alone when healthy', () => {
  const url = 'https://web.vn/api/telegram/webhook', both = ['message', 'callback_query'];
  assert.deepEqual(webhookFix({ url: '' }, url), { url, allowed_updates: both });
  assert.equal(webhookFix({ url: '' }, 'http://localhost:3000/api/telegram/webhook'), null);
  const old = 'https://old.vn/api/telegram/webhook';
  assert.equal(webhookFix({ url: old, allowed_updates: both, pending_update_count: 0 }, url), null);
  assert.deepEqual(webhookFix({ url: old, allowed_updates: both, pending_update_count: 2, last_error_message: '404 Not Found' }, url), { url, allowed_updates: both });
  assert.deepEqual(webhookFix({ url, allowed_updates: ['message'] }, url), { url, allowed_updates: both });
});

// ---- Lệnh /homnay, /cho, /tim ----
import { parseCommand, findBy, runAdminCommand } from '../src/server/telegramCommands';

test('admin commands: parsed with bot name, routed only for admin chats, failures answered', async () => {
  assert.deepEqual(parseCommand('/tim@PokoBot  Lan@Gmail.com '), { name: 'tim', arg: 'Lan@Gmail.com' });
  assert.equal(parseCommand('hello'), null);
  assert.deepEqual([findBy('Lan@Gmail.com'), findBy('1234 5678 9012'), findBy('Lan_01')], [['email', 'lan@gmail.com'], ['memberCode', '123456789012'], ['username', 'lan_01']]);
  const { log, deps: d } = deps(), seen: string[] = [];
  const msg = (text: string, id: number) => ({ message: { message_id: 1, chat: { id, type: 'private' }, text } });
  const withCommand = { ...d, command: async (t: string) => { seen.push(t); return [{ text: 'ok' }]; } };
  assert.equal(await handleTelegramUpdate(msg('/cho', 111), withCommand), 'not-admin');
  assert.equal(await handleTelegramUpdate(msg('/cho', 999), withCommand), 'command');
  assert.deepEqual(seen, ['/cho']);
  await handleTelegramUpdate(msg('/cho', 999), { ...d, command: async () => { throw new Error('db'); } });
  assert.match(log.replies.at(-1).text, /Chưa đọc được/);
  assert.deepEqual(await runAdminCommand('/lenhla', '999'), []);
});
