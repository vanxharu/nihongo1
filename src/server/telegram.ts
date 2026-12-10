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
    'Học viên': u.name, Email: u.email, 'Tên đăng nhập': u.username, 'Mã HV': u.memberCode, UID: u.uid || u.id,
    'Trình độ': u.targetLevel, VIP: u.isVip ? `có, đến ${u.vipUntil === LIFETIME || !u.vipUntil ? 'trọn đời' : new Date(u.vipUntil).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}` : 'không',
    'Ví (¥)': u.coins !== undefined ? Number(u.coins) || 0 : undefined, XP: u.xp, 'Chuỗi': u.streak !== undefined ? `${u.streak} ngày` : undefined,
    'Tổng ngày học': days, 'Ngày tạo TK': u.createdAt ? vnNow(new Date(u.createdAt)) : undefined,
  };
}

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
export async function sendTelegram(text: string): Promise<boolean> {
  if (!telegramConfigured()) return false;
  const chats = String(process.env.TELEGRAM_CHAT_ID).split(',').map(s => s.trim()).filter(Boolean);
  const results = await Promise.all(chats.map(chat_id => tg('sendMessage', { chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true })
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
