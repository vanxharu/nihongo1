// Tự điền mẫu thông báo và lịch đăng định kỳ (hàm thuần, dùng chung cho trang quản trị, máy chủ và test).
//
// Mẫu viết chỗ cần số liệu thật thành {{khoá|chữ dự phòng}}. Có số liệu → thay bằng số liệu; không có → dùng chữ dự phòng
// (thường là [ngoặc vuông] để admin sửa tay). Khoá có giá trị rỗng thì bỏ cả dòng chứa nó (vd không có mã coupon).

import { VIP_PLANS, activeSale, salePlan, saleUntilText, type VipSale } from './vip';

export type FillVars = Record<string, string>;
const TOKEN = /\{\{(\w+)(?:\|([^}]*))?\}\}/g;

export function fillTokens(text: string, vars: FillVars): string {
  const DROP = '\u0000';
  const out = text.replace(TOKEN, (_m, key: string, fallback?: string) => {
    const v = vars[key];
    if (v === undefined) return fallback ?? `[${key}]`;
    return v === '' ? DROP : v;
  });
  return out.split('\n').filter(line => !line.includes(DROP)).join('\n');
}
export const hasTokens = (text: string) => /\{\{\w+/.test(text);
/** Còn chỗ [ngoặc vuông] chưa điền (đăng tự động thì không đăng bài kiểu này). */
export const unfilled = (text: string) => [...text.matchAll(/\[[^\]\n]{1,40}\]/g)].map(m => m[0]);

// ---- Ô điền chỗ trống: mỗi [ngoặc vuông] thành một ô nhập riêng (số, ngày, giờ, chữ) ----
export type HoleKind = 'number' | 'date' | 'time' | 'datetime' | 'text';
/** Đoán kiểu ô theo chữ trong ngoặc: [30] → số, [ngày…] → lịch, [giờ…] → giờ, [giờ, ngày] → ngày giờ. */
export function holeKind(hole: string): HoleKind {
  const t = hole.replace(/^\[|\]$/g, '').trim().toLowerCase();
  if (/^\d+([.,]\d+)?$/.test(t)) return 'number';
  const day = /ngày/.test(t) && !/lễ/.test(t), hour = /giờ/.test(t);
  if (day && hour) return 'datetime';
  if (day) return 'date';
  if (hour) return 'time';
  return 'text';
}
/** Giá trị từ ô nhập (date: 2026-12-15, time: 23:59, datetime-local) → chữ hiện trong bài. */
export function holeText(kind: HoleKind, raw: string): string {
  const v = raw.trim();
  const dmyOf = (d: string) => `${Number(d.slice(8, 10))}/${Number(d.slice(5, 7))}/${d.slice(0, 4)}`;
  if (kind === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return dmyOf(v);
  if (kind === 'datetime' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return `${v.slice(11, 16)} ${dmyOf(v)}`;
  return v;
}
/** Thay mọi chỗ [hole] trong chữ bằng value. */
export const fillHole = (text: string, hole: string, value: string) => text.split(hole).join(value);

// ---- Ngày tháng theo giờ Việt Nam ----
export const DAY = 86_400_000;
/** Ngày giờ "giả UTC" của giờ Việt Nam: đọc bằng getUTC*. */
export const vnClock = (now: Date) => new Date(now.getTime() + 7 * 3_600_000);
export const ymd = (d: Date) => d.toISOString().slice(0, 10);
export const dm = (day: string) => `${Number(day.slice(8, 10))}/${Number(day.slice(5, 7))}`;
export const dmy = (day: string) => `${dm(day)}/${day.slice(0, 4)}`;
const plus = (day: string, n: number) => ymd(new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY));
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m: 1–12
export const WEEKDAYS = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

/** JLPT tổ chức Chủ nhật đầu tiên của tháng 7 và tháng 12. Trả kỳ thi gần nhất từ hôm nay. */
export function nextJlpt(today: string): string {
  const firstSunday = (y: number, m: number) => { const d = new Date(Date.UTC(y, m - 1, 1)); d.setUTCDate(1 + (7 - d.getUTCDay()) % 7); return ymd(d); };
  const y = Number(today.slice(0, 4));
  return [firstSunday(y, 7), firstSunday(y, 12), firstSunday(y + 1, 7)].find(d => d >= today)!;
}

/** Ngày lễ dương lịch (MM-DD) và Tết Nguyên đán (âm lịch, ghi sẵn từng năm). */
const SOLAR: [string, string, string][] = [
  ['01-01', 'Tết Dương lịch', '明けましておめでとうございます！'],
  ['02-14', 'Lễ Tình nhân', 'ハッピーバレンタイン！'],
  ['03-08', 'Quốc tế Phụ nữ 8/3', 'いつもありがとうございます！'],
  ['04-30', 'ngày Giải phóng miền Nam 30/4', 'よい連休を！'],
  ['05-01', 'Quốc tế Lao động 1/5', 'お疲れさまです！'],
  ['06-01', 'Quốc tế Thiếu nhi 1/6', 'こどもの日おめでとう！'],
  ['09-02', 'Quốc khánh 2/9', 'よい連休を！'],
  ['10-20', 'Phụ nữ Việt Nam 20/10', 'いつもありがとうございます！'],
  ['11-20', 'Nhà giáo Việt Nam 20/11', '先生、ありがとうございます！'],
  ['12-25', 'Giáng sinh', 'メリークリスマス！'],
];
const TET = ['2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03', '2031-01-23'];
export function nextHoliday(today: string): { day: string; name: string; greet: string } {
  const y = Number(today.slice(0, 4));
  const all = [
    ...[y, y + 1].flatMap(yy => SOLAR.map(([md, name, greet]) => ({ day: `${yy}-${md}`, name, greet }))),
    ...TET.map(day => ({ day, name: `Tết Nguyên đán ${day.slice(0, 4)}`, greet: '明けましておめでとうございます！' })),
  ].filter(h => h.day >= today).sort((a, b) => a.day.localeCompare(b.day));
  return all[0];
}

/** Số liệu không cần đọc cơ sở dữ liệu: ngày, lịch thi, ngày lễ, mốc sự kiện 7 ngày. */
export function dateVars(now: Date): FillVars {
  const today = ymd(vnClock(now));
  const jlpt = nextJlpt(today), h = nextHoliday(today);
  const time = vnClock(now).toISOString().slice(11, 16);
  return {
    today: dmy(today), now: `${time}, ${dmy(today)}`, tomorrow: dmy(plus(today, 1)),
    jlpt_date: dmy(jlpt), jlpt_days: String(Math.round((Date.parse(jlpt) - Date.parse(today)) / DAY)),
    holiday: h.name, holiday_greet: h.greet,
    event_start: dm(today), event_end: dmy(plus(today, 6)),
  };
}

// ---- Lịch đăng định kỳ ----
export type ScheduleFreq = 'weekly' | 'monthly';
export type ScheduleRule = {
  freq: ScheduleFreq;
  /** Hàng tuần: thứ (0 = Chủ nhật). Hàng tháng: ngày 1–31 (tháng ngắn hơn thì lấy ngày cuối tháng). */
  at: number;
  hour: number; // giờ Việt Nam 0–23
  /** Đợt giảm giá: hết vào 23:59 của thứ / ngày này (tuần/tháng kế tiếp nếu nhỏ hơn ngày bắt đầu). */
  until?: number;
};
const monthDay = (y: number, m: number, d: number) => Math.min(d, daysInMonth(y, m));

/** Lịch có đến lượt ở giờ hiện tại không; trả ngày (giờ VN) của lượt đó. */
export function dueNow(r: ScheduleRule, now: Date): string | null {
  const vn = vnClock(now);
  if (vn.getUTCHours() !== r.hour) return null;
  if (r.freq === 'weekly') return vn.getUTCDay() === r.at ? ymd(vn) : null;
  return vn.getUTCDate() === monthDay(vn.getUTCFullYear(), vn.getUTCMonth() + 1, r.at) ? ymd(vn) : null;
}

/** Hạn chót (ISO) của đợt giảm giá bắt đầu ngày `start` (giờ VN). */
export function windowEnd(r: ScheduleRule, start: string): string {
  const end = r.until ?? r.at;
  let day: string;
  if (r.freq === 'weekly') {
    const dow = new Date(`${start}T00:00:00Z`).getUTCDay();
    day = plus(start, (end - dow + 7) % 7);
  } else {
    let y = Number(start.slice(0, 4)), m = Number(start.slice(5, 7));
    const sd = Number(start.slice(8, 10));
    if (monthDay(y, m, end) < sd) { m++; if (m > 12) { m = 1; y++; } }
    day = `${y}-${String(m).padStart(2, '0')}-${String(monthDay(y, m, end)).padStart(2, '0')}`;
  }
  return new Date(`${day}T23:59:59+07:00`).toISOString();
}

/** Lượt đăng kế tiếp (ISO) từ thời điểm now. */
export function nextRun(r: ScheduleRule, now: Date): string {
  const base = Math.floor(now.getTime() / 3_600_000) * 3_600_000;
  for (let i = 1; i <= 24 * 32; i++) {
    const t = new Date(base + i * 3_600_000);
    if (dueNow(r, t)) return t.toISOString();
  }
  return '';
}

export function describeRule(r: ScheduleRule): string {
  const when = r.freq === 'weekly' ? `${WEEKDAYS[r.at]} hàng tuần` : `ngày ${r.at} hàng tháng`;
  const end = r.until === undefined ? '' : r.freq === 'weekly' ? ` đến hết ${WEEKDAYS[r.until]}` : ` đến hết ngày ${r.until}`;
  return `${when[0].toUpperCase()}${when.slice(1)}, ${r.hour}h${end}`;
}

export function cleanRule(raw: any, withEnd: boolean): ScheduleRule | null {
  const freq: ScheduleFreq | null = raw?.freq === 'weekly' || raw?.freq === 'monthly' ? raw.freq : null;
  if (!freq) return null;
  const max = freq === 'weekly' ? 6 : 31, min = freq === 'weekly' ? 0 : 1;
  const int = (v: any, lo: number, hi: number) => Number.isInteger(Number(v)) && Number(v) >= lo && Number(v) <= hi ? Number(v) : null;
  const at = int(raw.at, min, max), hour = int(raw.hour, 0, 23), until = withEnd ? int(raw.until, min, max) : null;
  if (at === null || hour === null || (withEnd && until === null)) return null;
  return { freq, at, hour, ...(withEnd && { until: until! }) };
}

const vndText = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} ₫`;
/** Số liệu đợt giảm giá VIP: phần trăm, hạn, bảng giá sau giảm. Không có đợt → rỗng (mẫu dùng chữ dự phòng). */
export function saleFillVars(sale: VipSale | undefined, now = new Date()): FillVars {
  const s = activeSale(sale, now);
  if (!s) return {};
  return {
    percent: String(s.percent), sale_until: saleUntilText(s.until), sale_end_day: dmy(ymd(vnClock(new Date(s.until)))),
    sale_prices: VIP_PLANS.map(p => `- VIP ${p.label}: ${vndText(p.priceVnd)} → **${vndText(salePlan(p, s, now).priceVnd)}**`).join('\n'),
  };
}
