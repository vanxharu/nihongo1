import { firebaseDb } from './firebaseStore';
import { formatAdminMessage, sendTelegram, telegramConfigured } from './telegram';
import { vnDate, addDays } from '../utils/streak';
import { isLifetimeVip, vipActive } from '../data/vip';

// Báo cáo ngày cho admin: mỗi sáng một tin Telegram về hôm qua (giờ chỉnh ở Mẫu mail → Giờ gửi tự động).
const vnd = (n: number) => `${n.toLocaleString('vi-VN')}₫`;
const parseDays = (v: unknown): string[] => { try { const d = Array.isArray(v) ? v : JSON.parse(String(v || '[]')); return Array.isArray(d) ? d : []; } catch { return []; } };
const dayOf = (iso: unknown) => { const t = Date.parse(String(iso || '')); return Number.isFinite(t) ? vnDate(new Date(t)) : ''; };

/** `users` là mọi học viên; `decided` là các lượt nạp đã xử lý từ đầu hôm qua; `pending` là các lượt đang chờ. */
export function dailyReport(day: string, users: any[], decided: any[], pending: any[], now = new Date()) {
  const paid = decided.filter(t => t.status === 'approved' && dayOf(t.decidedAt) === day);
  const sum = (list: any[]) => list.reduce((n, t) => n + (Number(t.amountVnd) || 0), 0);
  const active = (d: string) => users.filter(u => parseDays(u.studyDays).includes(d)).length;
  const today = active(day), before = active(addDays(day, -1));
  const vip = users.filter(u => vipActive(u, now));
  const ending = vip.filter(u => !isLifetimeVip(u) && Date.parse(u.vipUntil) - now.getTime() < 3 * 86_400_000);
  return {
    'Học viên mới': users.filter(u => dayOf(u.createdAt) === day).length,
    'Học viên hoạt động': `${today} (hôm trước ${before})`,
    'Tổng học viên': users.length,
    'Tiền nạp đã duyệt': `${vnd(sum(paid))} (${paid.length} lượt)`,
    'Đang chờ duyệt': pending.length ? `${pending.length} lượt, ${vnd(sum(pending))}` : 'không có',
    'Đang là VIP': vip.length,
    'VIP hết hạn trong 3 ngày tới': ending.length,
  };
}

/** Tin báo cáo của một ngày (hôm nay = số liệu tới lúc này). */
export async function dailyReportText(day: string, now = new Date()): Promise<string> {
  const db = firebaseDb(), topups = db.collection('topup_requests');
  const [users, decided, pending] = await Promise.all([
    db.collection('app_users').select('createdAt', 'studyDays', 'isVip', 'vipUntil').get(),
    topups.where('decidedAt', '>=', new Date(`${day}T00:00:00+07:00`).toISOString()).get(),
    topups.where('status', '==', 'pending').get(),
  ]);
  const rows = (s: { docs: { data(): any }[] }) => s.docs.map(d => d.data());
  return formatAdminMessage(`📊 Báo cáo ngày ${day.split('-').reverse().join('/')}`, dailyReport(day, rows(users), rows(decided), rows(pending), now));
}

/** Gửi báo cáo của hôm qua. Telegram chập chờn thì gửi lại đúng một lần. */
export async function sendDailyReport(now = new Date()): Promise<boolean> {
  if (!telegramConfigured()) return false;
  const text = await dailyReportText(addDays(vnDate(now), -1), now);
  return await sendTelegram(text) || sendTelegram(text);
}
