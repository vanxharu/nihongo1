import { firebaseDb } from './firebaseStore';
import { dailyReportText } from './dailyReport';
import { formatAdminMessage, telegramApi, userLines } from './telegram';
import { topupButtons } from './topupTelegram';
import { vnDate } from '../utils/streak';

// Lệnh admin gõ cho bot Telegram (chỉ các chat trong TELEGRAM_CHAT_ID, handleTelegramUpdate đã kiểm).
export const COMMANDS = [
  { command: 'homnay', description: 'Số liệu hôm nay tới lúc này' },
  { command: 'cho', description: 'Nạp tiền và rút hoa hồng đang chờ xử lý' },
  { command: 'tim', description: 'Tìm học viên: /tim email, tên đăng nhập hoặc UID' },
];
type Out = { text: string; markup?: object }[];
const LIMIT = 10;
const vnd = (n: unknown) => `${(Number(n) || 0).toLocaleString('vi-VN')} ₫`;
const byDate = (docs: any[]) => docs.map(d => d.data()).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
const at = (iso: unknown) => new Date(String(iso)).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });

/** "/tim@PokoBot  a@b.vn " → { name: 'tim', arg: 'a@b.vn' } */
export function parseCommand(text: string): { name: string; arg: string } | null {
  const m = text.trim().match(/^\/([a-z]+)(?:@\w+)?(?:\s+([\s\S]+))?$/i);
  return m ? { name: m[1].toLowerCase(), arg: (m[2] || '').trim().slice(0, 254) } : null;
}
/** Tìm theo trường nào: email có @, UID là 12 chữ số, còn lại là tên đăng nhập. */
export function findBy(arg: string): [field: 'email' | 'memberCode' | 'username', value: string] {
  if (arg.includes('@')) return ['email', arg.toLowerCase()];
  const digits = arg.replace(/\s/g, '');
  return /^\d{12}$/.test(digits) ? ['memberCode', digits] : ['username', arg.toLowerCase()];
}

async function waiting(): Promise<Out> {
  const db = firebaseDb();
  const [t, p] = await Promise.all(['topup_requests', 'affiliate_payouts'].map(c => db.collection(c).where('status', '==', 'pending').get()));
  const topups = byDate(t.docs), payouts = byDate(p.docs);
  if (!topups.length && !payouts.length) return [{ text: '✅ Không có yêu cầu nào đang chờ.' }];
  const more = topups.length - LIMIT;
  return [
    // Cũ nhất trước, mỗi yêu cầu một tin để bấm Duyệt / Từ chối như tin gốc.
    ...topups.slice(0, LIMIT).map(x => ({
      text: formatAdminMessage('💸 Nạp tiền đang chờ duyệt', { 'Số tiền': vnd(x.amountVnd), 'Mục đích': x.purpose === 'vip' ? `Nâng VIP ${x.planLabel || x.plan}` : `Gói ¥${x.yen}`, 'Mã chuyển khoản': x.code, 'Học viên': x.name, Email: x.email, 'Gửi lúc': at(x.createdAt) }),
      markup: topupButtons(x.id),
    })),
    ...(more > 0 ? [{ text: `… và ${more} yêu cầu nạp tiền nữa, xem ở Quản trị → Nạp tiền.` }] : []),
    ...(payouts.length ? [{ text: formatAdminMessage(`💵 ${payouts.length} yêu cầu rút hoa hồng đang chờ`, Object.fromEntries(payouts.slice(0, LIMIT).map((x, i) => [`${i + 1}. ${x.name}`, `${vnd(x.amountVnd)} → ${x.bankName} ${x.bankAccount} (${x.accountName})`])), { 'Xử lý ở': 'Quản trị → Affiliate' }) }] : []),
  ];
}

async function find(arg: string): Promise<Out> {
  if (!arg) return [{ text: 'Gõ kèm email, tên đăng nhập hoặc UID, ví dụ: <code>/tim lan@gmail.com</code>' }];
  const [field, value] = findBy(arg);
  const docs = (await firebaseDb().collection('app_users').where(field, '==', value).limit(3).get()).docs;
  if (!docs.length) return [{ text: '🔍 Không thấy học viên nào khớp hoàn toàn.' }];
  return docs.map(d => { const u = d.data(); return { text: formatAdminMessage('🔍 Học viên', userLines(u), { 'Mở app gần nhất': u.lastSeenAt ? at(u.lastSeenAt) : 'chưa ghi nhận', 'Thiết bị': u.lastLoginDevice }) }; });
}

export async function runAdminCommand(text: string, chatId: string): Promise<Out> {
  const c = parseCommand(text);
  if (c?.name === 'homnay') return [{ text: await dailyReportText(vnDate()) }];
  if (c?.name === 'cho') return waiting();
  if (c?.name === 'tim') return find(c.arg);
  if (c?.name !== 'start' && c?.name !== 'help') return []; // trong nhóm, lệnh lạ có thể dành cho bot khác
  // Hiện lệnh trong nút Menu của đúng chat admin này, học viên lạ mở bot không thấy.
  await telegramApi('setMyCommands', { commands: COMMANDS, scope: { type: 'chat', chat_id: chatId } }).catch(() => null);
  return [{ text: `<b>Lệnh cho admin</b>\n${COMMANDS.map(x => `/${x.command} · ${x.description}`).join('\n')}\n\n↩️ Trả lời (Reply) tin nhắn hỗ trợ để nhắn lại học viên.` }];
}
