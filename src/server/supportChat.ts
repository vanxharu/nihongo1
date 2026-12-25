import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { firebaseDb } from './firebaseStore';
import { requireAuth, requireAdmin, verifiedToken } from '../middleware/auth';
import { tooFast } from './rateLimit';
import { adminProfile } from './announcements';
import { ensureWebhook } from './topupTelegram';
import { telegramApi, telegramChatIds, telegramConfigured, sendTelegram, userLines, vnNow } from './telegram';

// Chat hỗ trợ: học viên nhắn trong cửa sổ nhỏ trên web → bot Telegram chuyển cho admin.
// Admin bấm "Trả lời" (Reply) vào tin đó trên Telegram → webhook lưu câu trả lời → cửa sổ chat của học viên nhận được.
// Firestore: support_chats/{uid} (tóm tắt, số tin chưa đọc) + support_chats/{uid}/messages/{id}.
// Mỗi tin gửi admin có thẻ #hv_<uid>, nên chỉ cần đọc thẻ trong tin được trả lời là biết gửi về cho ai.

export const MAX_SUPPORT_TEXT = 1000;
const chats = () => firebaseDb().collection('support_chats');
const lastChatDoc = () => firebaseDb().collection('server_settings').doc('telegram-last-chat');
const presenceDoc = () => firebaseDb().collection('server_settings').doc('admin-presence');
const esc = (s: unknown) => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));

export const supportTag = (uid: string) => `#hv_${uid}`;
/** uid học viên từ thẻ #hv_<uid> trong tin bot đã gửi. */
export function uidFromTag(text: unknown): string | null {
  const m = String(text || '').match(/#hv_([A-Za-z0-9]{6,128})\b/);
  return m ? m[1] : null;
}

/** Secret của webhook, suy ra từ bot token (không cần thêm biến môi trường). Telegram gửi lại trong header X-Telegram-Bot-Api-Secret-Token. */
export function webhookSecret(token = process.env.TELEGRAM_BOT_TOKEN || '') {
  return token ? crypto.createHmac('sha256', token).update('nihongo-support-webhook-v1').digest('hex').slice(0, 48) : '';
}
const sameSecret = (given: unknown, expected: string) => {
  const a = Buffer.from(String(given || '')), b = Buffer.from(expected);
  return expected.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
};
const botId = () => String(process.env.TELEGRAM_BOT_TOKEN || '').split(':')[0];

/** Làm sạch tin học viên: bỏ ký tự điều khiển, cắt độ dài. Rỗng → null. */
export function cleanSupportText(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const t = v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\n{4,}/g, '\n\n\n').trim();
  return t ? t.slice(0, MAX_SUPPORT_TEXT) : null;
}

/** Tin gửi admin: thông tin học viên, nội dung, thẻ #hv_ để trả lời. */
export function formatSupportForAdmin(u: any, text: string, page?: string) {
  const info = userLines(u);
  const keep = ['Học viên', 'Email', 'Tên đăng nhập', 'UID', 'Trình độ', 'VIP'];
  const lines = keep.filter(k => info[k] !== undefined && info[k] !== null && info[k] !== '').map(k => `• <b>${esc(k)}:</b> ${esc(info[k])}`);
  if (page) lines.push(`• <b>Trang:</b> ${esc(page)}`);
  return `💬 <b>Tin nhắn hỗ trợ từ học viên</b>\n${lines.join('\n')}\n\n<blockquote>${esc(text)}</blockquote>\n\n${supportTag(u.uid)} · ↩️ <i>Bấm Trả lời (Reply) tin này để nhắn lại học viên</i>\n🕒 ${esc(vnNow())}`; // không cắt: Telegram đếm 4096 ký tự sau khi bỏ thẻ, cắt giữa thẻ thì cả tin bị từ chối
}

type Msg = { id: string; from: 'user' | 'admin'; text: string; at: number };
const toMsg = (d: any): Msg => { const v = d.data(); return { id: d.id, from: v.from === 'admin' ? 'admin' : 'user', text: String(v.text || ''), at: Number(v.at) || 0 }; };

async function listMessages(uid: string, after: number) {
  const col = chats().doc(uid).collection('messages');
  const snap = after > 0 ? await col.where('at', '>', after).orderBy('at').limit(100).get() : await col.orderBy('at', 'desc').limit(60).get();
  const out = snap.docs.map(toMsg);
  return after > 0 ? out : out.reverse();
}

/** Lưu tin admin trả lời và tăng số chưa đọc cho học viên. Trả tên học viên (để báo lại admin), null nếu không có cuộc chat. */
export async function saveAdminReply(uid: string, text: string, by: string) {
  const ref = chats().doc(uid);
  const doc = await ref.get();
  if (!doc.exists) return null;
  const at = Date.now();
  await ref.collection('messages').add({ from: 'admin', text: text.slice(0, 4000), at, by });
  await ref.set({ updatedAt: at, lastFrom: 'admin', lastText: text.slice(0, 200), userUnread: FieldValue.increment(1) }, { merge: true });
  return String(doc.data()?.name || doc.data()?.email || uid);
}

type AdminCard = { seenAt: string | null; avatar: string; frame: string };
let adminCache: { value: AdminCard; readAt: number } = { value: { seenAt: null, avatar: '', frame: '' }, readAt: 0 };
/** Admin vừa hoạt động (mở web, hoặc thao tác với bot Telegram: không có uid). Ghi nhiều nhất 1 lần / phút. */
async function touchAdminSeen(uid?: string) {
  if (tooFast(`admin-seen:${uid || 'telegram'}`, 1)) return;
  await presenceDoc().set({ at: new Date().toISOString(), ...(uid && { uid }) }, { merge: true });
  adminCache.readAt = 0;
}
/** Lần online gần nhất, ảnh và khung avatar của admin. Nhớ 30 giây vì mỗi cửa sổ chat hỏi 4 giây một lần; lỗi thì dùng bản cũ, không làm hỏng chat. */
async function adminCard(): Promise<AdminCard> {
  if (Date.now() - adminCache.readAt > 30_000) {
    adminCache.readAt = Date.now();
    try {
      const p = (await presenceDoc().get()).data();
      const uid = p?.uid || (await firebaseDb().collection('app_users').where('role', '==', 'admin').limit(1).get()).docs[0]?.id;
      const who = uid ? await adminProfile(uid) : null;
      adminCache.value = { seenAt: p?.at || null, avatar: who?.avatar || '', frame: who?.frame || '' };
    } catch (e) { console.warn('[support] admin card', e); }
  }
  return adminCache.value;
}

/** Chat id gần nhất nhắn bot (webhook ghi lại), vì khi đã bật webhook Telegram không cho dùng getUpdates. */
export async function lastWebhookChatId(): Promise<string | null> {
  try { return (await lastChatDoc().get()).data()?.chatId || null; } catch { return null; }
}

/** Xử lý một update Telegram. Tách riêng để test. */
export type TelegramDeps = {
  saveAdminReply: (uid: string, text: string, by: string) => Promise<string | null>;
  reply: (chatId: string | number, text: string, replyTo?: number, markup?: object) => Promise<any>;
  react: (chatId: string | number, messageId: number) => Promise<any>;
  rememberChat: (chatId: string) => Promise<unknown>;
  /** Admin vừa thao tác trên Telegram: tính là đang online. */
  seen?: () => Promise<unknown>;
  /** Bấm nút trong tin bot (vd Duyệt / Từ chối nạp tiền). */
  callback?: (cq: any) => Promise<string>;
  /** Lệnh /… của admin (xem telegramCommands.ts). */
  command?: (text: string, chatId: string) => Promise<{ text: string; markup?: object }[]>;
};
const liveDeps: TelegramDeps = {
  saveAdminReply,
  reply: (chat_id, text, reply_to, reply_markup) => telegramApi('sendMessage', { chat_id, text, parse_mode: 'HTML', ...(reply_markup && { reply_markup }), ...(reply_to && { reply_parameters: { message_id: reply_to, allow_sending_without_reply: true } }) }),
  react: (chat_id, message_id) => telegramApi('setMessageReaction', { chat_id, message_id, reaction: [{ type: 'emoji', emoji: '👍' }] }),
  rememberChat: chatId => lastChatDoc().set({ chatId, at: Date.now() }),
  seen: () => touchAdminSeen(),
  callback: async cq => {
    const [{ handleTopupCallback, liveTopupDeps }, { decideTopup, topupStatus }] = await Promise.all([import('./topupTelegram'), import('./billing')]);
    return handleTopupCallback(cq, liveTopupDeps(decideTopup, topupStatus));
  },
  command: async (text, chatId) => (await import('./telegramCommands')).runAdminCommand(text, chatId),
};
export async function handleTelegramUpdate(update: any, deps: TelegramDeps = liveDeps) {
  const from = (update?.message || update?.callback_query?.message)?.chat?.id;
  if (from && telegramChatIds().includes(String(from))) await deps.seen?.().catch(() => {});
  if (update?.callback_query) return deps.callback ? deps.callback(update.callback_query) : 'ignored';
  const m = update?.message;
  if (!m?.chat?.id) return 'ignored';
  const chatId = String(m.chat.id);
  const allowed = telegramChatIds();
  if (!allowed.includes(chatId)) {
    // Chưa cấu hình chat id: ghi lại để nút "Gửi thử Telegram" tự lấy. Chat lạ thì bỏ qua (bot không nói chuyện với người ngoài).
    if (!allowed.length) await deps.rememberChat(chatId).catch(() => {});
    return 'not-admin';
  }
  const replied = m.reply_to_message;
  const uid = replied && String(replied.from?.id || '') === botId() ? uidFromTag(replied.text || replied.caption) : null;
  if (!uid && typeof m.text === 'string' && m.text.startsWith('/') && deps.command) {
    const out = await deps.command(m.text, chatId).catch(e => { console.error('[telegram command]', e); return [{ text: '⚠️ Chưa đọc được dữ liệu, thử lại sau ít phút.' }]; });
    for (const o of out) await deps.reply(chatId, o.text, undefined, 'markup' in o ? o.markup : undefined).catch(() => {});
    return out.length ? 'command' : 'ignored';
  }
  if (!uid) {
    if (m.chat.type === 'private' && typeof m.text === 'string' && !m.text.startsWith('/')) await deps.reply(chatId, '↩️ Muốn nhắn học viên: bấm <b>Trả lời (Reply)</b> vào tin nhắn hỗ trợ của họ rồi gõ câu trả lời.', m.message_id).catch(() => {});
    return 'no-target';
  }
  const text = typeof m.text === 'string' ? m.text.trim() : '';
  if (!text) { await deps.reply(chatId, '⚠️ Hiện chỉ gửi được tin chữ cho học viên.', m.message_id).catch(() => {}); return 'not-text'; }
  const by = [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ') || m.from?.username || 'admin';
  const name = await deps.saveAdminReply(uid, text, by);
  if (!name) { await deps.reply(chatId, '⚠️ Không tìm thấy cuộc trò chuyện của học viên này.', m.message_id).catch(() => {}); return 'missing'; }
  const r = await deps.react(chatId, m.message_id).catch(() => null);
  if (!r?.ok) await deps.reply(chatId, `✅ Đã gửi cho ${esc(name)} ${supportTag(uid)}`, m.message_id).catch(() => {});
  return 'delivered';
}

export const webhookUrl = (req: Request) => `${baseUrl(req)}/api/telegram/webhook`;
const baseUrl = (req: Request) => {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  return host ? `${proto}://${host}` : '';
};

export function registerSupportChat(app: Express) {
  // Khách vẫn gọi được: biết chat có bật không để hiện nút. Đã đăng nhập: tin nhắn + số chưa đọc.
  // ?admin=1: máy khách tự nhận là admin (chỉ để khỏi đọc hồ sơ của mọi học viên); vai trò vẫn được kiểm tra ở đây trước khi ghi "online".
  // ?after=<ms> chỉ lấy tin mới; ?peek=1 chỉ lấy số chưa đọc; ?read=1 đánh dấu đã đọc (cửa sổ đang mở).
  app.get('/api/support/messages', async (req: Request, res: Response) => {
    res.set('Cache-Control', 'no-store');
    const enabled = telegramConfigured();
    const tok = await verifiedToken(req);
    if (!tok) return res.json({ enabled, guest: true, messages: [], unread: 0, admin: await adminCard() });
    try {
      if (req.query.admin && (await firebaseDb().collection('app_users').doc(tok.uid).get()).data()?.role === 'admin') await touchAdminSeen(tok.uid).catch(e => console.warn('[support] presence', e));
      const ref = chats().doc(tok.uid);
      if (req.query.peek) return res.json({ enabled, unread: Number((await ref.get()).data()?.userUnread) || 0 });
      const messages = await listMessages(tok.uid, Number(req.query.after) || 0);
      if (req.query.read) { const d = await ref.get(); if (d.exists && d.data()?.userUnread) await ref.set({ userUnread: 0 }, { merge: true }); }
      res.json({ enabled, messages, unread: 0, admin: await adminCard() });
    } catch (e) { console.error('[support]', e); res.status(500).json({ error: 'Không tải được tin nhắn. Vui lòng thử lại.' }); }
  });

  app.post('/api/support/messages', requireAuth, async (req: any, res: Response) => {
    const u = req.dbUser;
    const text = cleanSupportText(req.body?.text);
    if (!text) return res.status(400).json({ error: 'Tin nhắn trống.' });
    if (!telegramConfigured()) return res.status(503).json({ error: 'Chat với admin đang tạm tắt. Vui lòng thử lại sau.' });
    if (tooFast(`support:${u.uid}`, 8)) return res.status(429).json({ error: 'Bạn gửi hơi nhanh, đợi một chút rồi gửi tiếp nhé.' });
    const page = typeof req.body?.page === 'string' ? req.body.page.slice(0, 200) : undefined;
    try {
      const ref = chats().doc(u.uid);
      const at = Date.now();
      const doc = await ref.collection('messages').add({ from: 'user', text, at });
      await ref.set({ uid: u.uid, name: u.name || u.username || '', email: u.email || '', updatedAt: at, lastFrom: 'user', lastText: text.slice(0, 200) }, { merge: true });
      await ensureWebhook(webhookUrl(req), webhookSecret());
      // force_reply: Telegram tự mở sẵn ô Trả lời vào đúng tin này.
      const sent = await sendTelegram(formatSupportForAdmin(u, text, page), { reply_markup: { force_reply: true } });
      if (!sent) console.warn('[support] Telegram không nhận tin của', u.uid);
      res.json({ message: { id: doc.id, from: 'user', text, at }, delivered: sent });
    } catch (e) { console.error('[support]', e); res.status(500).json({ error: 'Không gửi được tin nhắn. Vui lòng thử lại.' }); }
  });

  // Telegram gọi vào đây (đã đăng ký bằng nút trong Quản trị). Luôn trả 200 để Telegram không gửi lại mãi.
  app.post('/api/telegram/webhook', async (req: Request, res: Response) => {
    if (!sameSecret(req.headers['x-telegram-bot-api-secret-token'], webhookSecret())) return res.status(401).json({ ok: false });
    try { await handleTelegramUpdate(req.body); } catch (e) { console.error('[telegram-webhook]', e); }
    res.json({ ok: true });
  });

  // Admin: xem trạng thái / đăng ký webhook cho đúng tên miền đang mở trang admin.
  app.get('/api/admin/telegram/webhook', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    const j = await telegramApi('getWebhookInfo', {}).catch(() => null);
    const expected = webhookUrl(req);
    const info = j?.result || {};
    res.set('Cache-Control', 'no-store').json({ ok: !!j?.ok, url: info.url || '', expected, active: !!info.url && info.url === expected, pending: info.pending_update_count || 0, lastError: info.last_error_message || '' });
  });
  app.post('/api/admin/telegram/webhook', requireAuth, requireAdmin, async (req: Request, res: Response) => {
    if (!process.env.TELEGRAM_BOT_TOKEN) return res.json({ success: false, error: 'Chưa có Bot token.' });
    const url = webhookUrl(req);
    if (!/^https:\/\//.test(url)) return res.json({ success: false, error: `Telegram chỉ nhận webhook https (đang là ${url}). Mở trang admin trên tên miền thật rồi bấm lại.` });
    const j = await telegramApi('setWebhook', { url, secret_token: webhookSecret(), allowed_updates: ['message', 'callback_query'], drop_pending_updates: false }).catch((e: any) => ({ ok: false, description: String(e?.message || e) }));
    if (!j?.ok) return res.json({ success: false, error: `Telegram báo lỗi: ${j?.description || 'không trả lời'}` });
    res.json({ success: true, url });
  });
}
