import { telegramApi, telegramChatIds, vnNow } from './telegram';

// Duyệt / từ chối yêu cầu nạp tiền ngay trong Telegram.
// Tin "Yêu cầu nạp tiền mới" có 2 nút. Bấm một nút → hỏi xác nhận (tránh bấm nhầm) → bấm xác nhận mới thực sự duyệt / từ chối,
// qua đúng hàm decideTopup như trong Quản trị (cộng ví, kích hoạt VIP, mã giảm giá, hoa hồng, mail, thông báo).
// Chỉ chat trong TELEGRAM_CHAT_ID được bấm. decideTopup chạy trong transaction và chỉ nhận yêu cầu đang "pending", nên bấm hai lần / hai admin cùng bấm không cộng trùng.

type Button = { text: string; callback_data: string };
export type Keyboard = { inline_keyboard: Button[][] };

/** callback_data: tp:<a|r|A|R|b>:<id>. a/r = hỏi xác nhận duyệt/từ chối, A/R = làm thật, b = quay lại. Giới hạn 64 byte. */
export const topupButtons = (id: string): Keyboard => ({ inline_keyboard: [[
  { text: '✅ Duyệt', callback_data: `tp:a:${id}` }, { text: '❌ Từ chối', callback_data: `tp:r:${id}` },
]] });
const confirmButtons = (id: string, approve: boolean): Keyboard => ({ inline_keyboard: [[
  approve ? { text: '✅ Đã nhận tiền, duyệt', callback_data: `tp:A:${id}` } : { text: '❌ Chắc chắn từ chối', callback_data: `tp:R:${id}` },
  { text: '↩️ Quay lại', callback_data: `tp:b:${id}` },
]] });

export function parseTopupCallback(data: unknown): { step: 'ask' | 'do' | 'back'; approve: boolean; id: string } | null {
  const m = String(data || '').match(/^tp:([arARb]):([A-Za-z0-9_-]{1,40})$/);
  if (!m) return null;
  const k = m[1];
  return { step: k === 'b' ? 'back' : k === k.toUpperCase() ? 'do' : 'ask', approve: k.toLowerCase() === 'a', id: m[2] };
}

export type TopupCallbackDeps = {
  decide: (id: string, approve: boolean, by: string) => Promise<{ error: string } | { mailed: boolean; vipActivated: boolean }>;
  /** Trạng thái hiện tại (khi yêu cầu đã được xử lý ở nơi khác). */
  status: (id: string) => Promise<{ status: string; decidedBy?: string; decidedAt?: string } | null>;
  answer: (callbackId: string, text: string, alert?: boolean) => Promise<unknown>;
  editMarkup: (chatId: string, messageId: number, markup: Keyboard) => Promise<unknown>;
  editText: (chatId: string, messageId: number, text: string, entities: unknown) => Promise<unknown>;
};
export const liveTopupDeps = (decide: TopupCallbackDeps['decide'], status: TopupCallbackDeps['status']): TopupCallbackDeps => ({
  decide, status,
  answer: (callback_query_id, text, show_alert) => telegramApi('answerCallbackQuery', { callback_query_id, text: text.slice(0, 190), show_alert: !!show_alert }),
  editMarkup: (chat_id, message_id, reply_markup) => telegramApi('editMessageReplyMarkup', { chat_id, message_id, reply_markup }),
  // Giữ nguyên định dạng tin cũ (entities), chỉ nối thêm dòng kết quả ở cuối và bỏ nút.
  editText: (chat_id, message_id, text, entities) => telegramApi('editMessageText', { chat_id, message_id, text: text.slice(0, 4096), ...(Array.isArray(entities) && { entities }), reply_markup: { inline_keyboard: [] }, link_preview_options: { is_disabled: true } }),
});

const STATUS_TEXT: Record<string, string> = { approved: '✅ ĐÃ DUYỆT', rejected: '❌ ĐÃ TỪ CHỐI', cancelled: '🚫 HỌC VIÊN ĐÃ HUỶ' };
const resultLine = (status: string, by?: string, at?: string) => `\n\n${STATUS_TEXT[status] || status}${by ? ` · ${by}` : ''} · ${vnNow(at ? new Date(at) : new Date())}`;

/** Xử lý một lần bấm nút. Trả kết quả ngắn để test. */
export async function handleTopupCallback(cq: any, deps: TopupCallbackDeps): Promise<string> {
  const parsed = parseTopupCallback(cq?.data);
  if (!parsed) return 'not-topup';
  const msg = cq.message, chatId = String(msg?.chat?.id || '');
  if (!msg || !telegramChatIds().includes(chatId)) { await deps.answer(cq.id, 'Bạn không có quyền duyệt nạp tiền.', true).catch(() => {}); return 'not-admin'; }
  const { step, approve, id } = parsed;
  if (step === 'ask') {
    await deps.editMarkup(chatId, msg.message_id, confirmButtons(id, approve)).catch(() => {});
    await deps.answer(cq.id, approve ? 'Đã kiểm tra tài khoản nhận đúng số tiền và nội dung? Bấm xác nhận.' : 'Bấm xác nhận để từ chối.').catch(() => {});
    return 'asked';
  }
  if (step === 'back') {
    await deps.editMarkup(chatId, msg.message_id, topupButtons(id)).catch(() => {});
    await deps.answer(cq.id, '').catch(() => {});
    return 'back';
  }
  const by = `Telegram: ${[cq.from?.first_name, cq.from?.last_name].filter(Boolean).join(' ') || cq.from?.username || 'admin'}`;
  const r = await deps.decide(id, approve, by);
  const original = String(msg.text || '');
  if ('error' in r) {
    // Đã xử lý ở nơi khác (Quản trị, admin khác, học viên huỷ): cập nhật tin cho khớp thực tế.
    const cur = await deps.status(id).catch(() => null);
    if (cur && cur.status !== 'pending') await deps.editText(chatId, msg.message_id, original + resultLine(cur.status, cur.decidedBy, cur.decidedAt), msg.entities).catch(() => {});
    await deps.answer(cq.id, r.error, true).catch(() => {});
    return 'error';
  }
  const extra = approve && r.vipActivated ? ' · VIP đã kích hoạt' : '';
  await deps.editText(chatId, msg.message_id, original + resultLine(approve ? 'approved' : 'rejected', by) + extra, msg.entities).catch(() => {});
  await deps.answer(cq.id, approve ? `Đã duyệt${extra}` : 'Đã từ chối').catch(() => {});
  return approve ? 'approved' : 'rejected';
}

/** Tham số setWebhook cần gửi để sửa webhook, null nếu đang ổn. Webhook chạy tốt ở tên miền khác thì giữ nguyên. */
export function webhookFix(info: any, url: string): { url: string; allowed_updates: string[] } | null {
  const broken = !info?.url || (info.url !== url && info.last_error_message && info.pending_update_count > 0);
  if (broken) return url.startsWith('https://') ? { url, allowed_updates: ['message', 'callback_query'] } : null;
  const allowed: string[] | undefined = info.allowed_updates;
  if (!allowed || allowed.includes('callback_query')) return null;
  return { url: info.url, allowed_updates: [...allowed, 'callback_query'] };
}

let checked = false;
/**
 * Admin trả lời / bấm nút trên Telegram chỉ về được web khi webhook đã đăng ký.
 * Kiểm một lần mỗi tiến trình; chưa có, hỏng hoặc thiếu "callback_query" thì tự đăng ký. Bản preview không được giành webhook của web thật.
 */
export async function ensureWebhook(url: string, secret: string) {
  if (checked || (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production')) return;
  checked = true;
  try {
    const info = await telegramApi('getWebhookInfo', {});
    if (!info?.ok) { checked = false; return; }
    const fix = webhookFix(info.result, url);
    if (!fix) return;
    const r = await telegramApi('setWebhook', { ...fix, secret_token: secret, drop_pending_updates: false });
    if (!r?.ok) { checked = false; console.warn('[telegram-webhook]', r?.description); }
  } catch { checked = false; }
}
