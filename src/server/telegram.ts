import { LIFETIME } from '../data/vip';

// Báo admin qua Telegram: TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID (sửa trong Quản trị → Cài đặt & API, lưu Firestore).
// Không bao giờ ném lỗi: thiếu cấu hình hoặc Telegram lỗi thì bỏ qua để luồng của học viên không bị chặn.
const esc = (s: unknown) => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]!));
export const vnNow = (d = new Date()) => d.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
export const telegramConfigured = () => Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);

type Lines = Record<string, unknown>;

/** Tin HTML: tiêu đề đậm, rồi từng dòng "Nhãn: giá trị" (bỏ dòng rỗng). Giá trị luôn được escape vì có tên/email do học viên nhập. */
export function formatAdminMessage(title: string, ...blocks: Lines[]) {
  const body = blocks.map(b => Object.entries(b).filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `• <b>${esc(k)}:</b> ${esc(v)}`).join('\n')).filter(Boolean).join('\n\n');
  return `<b>${esc(title)}</b>\n${body}\n\n🕒 ${esc(vnNow())}`.slice(0, 4000);
}

/** Thông tin học viên đính kèm mọi thông báo. */
export function userLines(u: any): Lines {
  if (!u) return {};
  const days = (() => { try { const d = Array.isArray(u.studyDays) ? u.studyDays : JSON.parse(u.studyDays || '[]'); return Array.isArray(d) ? d.length : undefined; } catch { return undefined; } })();
  return {
    'Học viên': u.name, Email: u.email, 'Tên đăng nhập': u.username, UID: u.memberCode,
    'Trình độ': u.targetLevel, VIP: u.isVip ? `có, đến ${u.vipUntil === LIFETIME || !u.vipUntil ? 'trọn đời' : new Date(u.vipUntil).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}` : 'không',
    'Ví (¥)': u.coins !== undefined ? Number(u.coins) || 0 : undefined, EXP: u.xp, 'Chuỗi': u.streak !== undefined ? `${u.streak} ngày` : undefined,
    'Tổng ngày học': days, 'Ngày tạo TK': u.createdAt ? vnNow(new Date(u.createdAt)) : undefined,
  };
}

/** Gọi thẳng Bot API (dùng cho chat hỗ trợ: webhook, phản hồi). null khi chưa có token. */
export const telegramApi = (method: string, body: object) => tg(method, body);
/** Các chat admin (TELEGRAM_CHAT_ID, cách nhau dấu phẩy). */
export const telegramChatIds = () => String(process.env.TELEGRAM_CHAT_ID || '').split(',').map(s => s.trim()).filter(Boolean);

async function tg(method: string, body: object) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return null;
  const r = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(4000),
  });
  return r.json().catch(() => null) as Promise<any>;
}

let lastError = '';
/** Lỗi Telegram gần nhất (vd "Unauthorized" = sai token, "chat not found" = sai chat id) để nút Gửi thử hiện ra. */
export const telegramLastError = () => lastError;

/** Gửi tới mọi chat id (phân cách bằng dấu phẩy). Trả true nếu ít nhất một nơi nhận được. */
export async function sendTelegram(text: string, extra: Record<string, unknown> = {}): Promise<boolean> {
  if (!telegramConfigured()) return false;
  const chats = telegramChatIds();
  const results = await Promise.all(chats.map(chat_id => tg('sendMessage', { chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra })
    .then(j => { if (!j?.ok) { lastError = `${chat_id}: ${j?.description || 'Telegram không trả lời'}`; console.warn('[telegram]', lastError); } return !!j?.ok; })
    .catch(e => { lastError = `${chat_id}: ${String(e?.message || e).slice(0, 120)}`; console.warn('[telegram]', lastError); return false; })));
  return results.some(Boolean);
}

// shortcut: gửi tuần tự từng sự kiện; Telegram giới hạn ~20 tin/phút vào một nhóm, cần gom tin khi có hàng trăm học viên cùng lúc.
export const notifyAdmin = (title: string, ...blocks: Lines[]) => sendTelegram(formatAdminMessage(title, ...blocks));

/** Chat id của người vừa nhắn bot gần nhất (admin nhắn /start cho bot rồi bấm "Gửi thử"). */
export async function latestChatId(): Promise<string | null> {
  const j = await tg('getUpdates', { limit: 20 }).catch(e => ({ description: String(e?.message || e) }));
  if (!j?.ok) lastError = j?.description || 'Telegram không trả lời';
  const ups: any[] = Array.isArray(j?.result) ? j.result : [];
  for (let i = ups.length - 1; i >= 0; i--) {
    const chat = (ups[i].message || ups[i].channel_post || ups[i].my_chat_member)?.chat;
    if (chat?.id) return String(chat.id);
  }
  return null;
}

// ---- Báo cáo gửi mail theo đợt: một tin duy nhất cho cả đợt (thay vì một tin mỗi mail) ----
export type MailOutcome = { ok: boolean; name?: string; email?: string; mail: string; reason?: string };

/** Gom kết quả từng mail trong một đợt gửi (cron 21h, Gửi ngay, khuyến mãi…). */
export class MailBatch {
  items: MailOutcome[] = [];
  unfinished = 0;
  add(u: { name?: string; email?: string; username?: string } | undefined, mail: string, r: { ok: boolean; reason?: string }) {
    this.items.push({ ok: r.ok, name: u?.name || u?.username, email: u?.email, mail, ...(r.reason && { reason: r.reason }) });
    return r.ok;
  }
  get sent() { return this.items.filter(i => i.ok).length; }
  get failed() { return this.items.length - this.sent; }
}

const who = (i: MailOutcome) => `${esc(i.name || i.email || 'không tên')}${i.name && i.email ? ` (${esc(i.email)})` : ''}`;

/**
 * Tin tóm tắt một đợt: số thành công / thất bại, rồi danh sách thất bại (kèm lý do) và thành công.
 * Telegram giới hạn 4096 ký tự: danh sách dài bị cắt gọn "… và N người khác", thất bại luôn được ưu tiên hiện trước.
 */
export function formatMailReport(title: string, info: Lines, batch: MailBatch, limit = 3900) {
  const failed = batch.items.filter(i => !i.ok), sent = batch.items.filter(i => i.ok);
  const infoLines = Object.entries(info).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `• <b>${esc(k)}:</b> ${esc(v)}`);
  const head = [`<b>${esc(title)}</b>`, ...infoLines, '',
    `✅ <b>Thành công:</b> ${sent.length}`, `❌ <b>Thất bại:</b> ${failed.length}`,
    ...(batch.unfinished ? [`⏳ <b>Chưa kịp xử lý (hết thời gian):</b> ${batch.unfinished}`] : []),
  ].join('\n');
  const foot = `\n\n🕒 ${esc(vnNow())}`;
  if (!batch.items.length) return `${head}\n\nKhông có mail nào cần gửi.${foot}`;
  let budget = limit - head.length - foot.length;
  const section = (label: string, list: MailOutcome[], line: (i: MailOutcome) => string) => {
    if (!list.length) return '';
    const header = `\n\n<b>${label} (${list.length}):</b>`;
    const out: string[] = [];
    let used = header.length;
    for (let n = 0; n < list.length; n++) {
      const l = `\n${n + 1}. ${line(list[n])}`, more = `\n… và ${list.length - n} người khác`;
      // Chừa chỗ cho dòng "… và N người khác" nếu sau dòng này vẫn còn người.
      if (used + l.length + (n < list.length - 1 ? more.length : 0) > budget) { out.push(more); used += more.length; break; }
      out.push(l); used += l.length;
    }
    if (used > budget) return '';
    budget -= used;
    return header + out.join('');
  };
  const failText = section('❌ Thất bại', failed, i => `${who(i)} · ${esc(i.mail)}${i.reason ? ` · <i>${esc(i.reason)}</i>` : ''}`);
  const okText = section('✅ Đã gửi', sent, i => `${who(i)} · ${esc(i.mail)}`);
  return `${head}${failText}${okText}${foot}`;
}

export const notifyMailBatch = (title: string, info: Lines, batch: MailBatch) => sendTelegram(formatMailReport(title, info, batch));
