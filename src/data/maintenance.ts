// Chế độ bảo trì (dùng chung client + server).
// Admin bật ở Quản trị → Bảo trì & thử thách, hoặc đăng mẫu thông báo "Bảo trì hệ thống" có tick "Bật chế độ bảo trì thật".
// Trong khoảng [startsAt, endsAt) học viên chỉ thấy màn hình bảo trì có Poko; admin vẫn dùng app bình thường.
// Hết giờ là tự mở lại (tính theo giờ, không chờ cron); cron chỉ dọn trạng thái và báo Telegram.
import type { FillVars } from './announcementFill';
import { dm, dmy, vnClock, ymd } from './announcementFill';

export type Maintenance = {
  on: boolean; startsAt: string; endsAt: string;
  /** Lời nhắn thêm trên màn hình bảo trì. */
  message?: string;
  /** Bài thông báo đi kèm (xoá bài = huỷ bảo trì; tắt bảo trì = bài tự kết thúc). */
  announcementId?: string;
  by?: string; updatedAt?: string;
};
export type MaintenanceState = 'off' | 'scheduled' | 'active';

/** Bảo trì dài nhất. */
export const MAX_MAINT_HOURS = 72;
/** Hẹn trước xa nhất. */
export const MAX_MAINT_AHEAD_DAYS = 62;
export const MAX_MAINT_MESSAGE = 200;

export function maintenanceState(m: Pick<Maintenance, 'on' | 'startsAt' | 'endsAt'> | null | undefined, now = new Date()): MaintenanceState {
  if (!m?.on) return 'off';
  const s = Date.parse(m.startsAt), e = Date.parse(m.endsAt), t = now.getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e) || t >= e) return 'off';
  return t >= s ? 'active' : 'scheduled';
}

/** Kiểm tra giờ admin nhập. Bắt đầu bỏ trống hoặc đã qua = bắt đầu ngay. */
export function cleanMaintenance(raw: any, now = new Date()): { error: string } | { value: { startsAt: string; endsAt: string; message: string } } {
  const t = now.getTime();
  const s0 = raw?.startsAt ? Date.parse(String(raw.startsAt)) : t;
  if (!Number.isFinite(s0)) return { error: 'Giờ bắt đầu bảo trì không hợp lệ.' };
  const s = Math.max(s0, t);
  if (s > t + MAX_MAINT_AHEAD_DAYS * 86_400_000) return { error: `Chỉ hẹn bảo trì trong ${MAX_MAINT_AHEAD_DAYS} ngày tới.` };
  const e = Date.parse(String(raw?.endsAt || ''));
  if (!Number.isFinite(e)) return { error: 'Chọn giờ kết thúc bảo trì.' };
  if (e < s + 5 * 60_000) return { error: 'Giờ kết thúc bảo trì phải sau giờ bắt đầu ít nhất 5 phút.' };
  if (e > s + MAX_MAINT_HOURS * 3_600_000) return { error: `Bảo trì tối đa ${MAX_MAINT_HOURS} giờ.` };
  const message = typeof raw?.message === 'string' ? raw.message.trim().slice(0, MAX_MAINT_MESSAGE) : '';
  return { value: { startsAt: new Date(s).toISOString(), endsAt: new Date(e).toISOString(), message } };
}

/** "23:00" theo giờ Việt Nam. */
export const vnHM = (iso: string) => vnClock(new Date(iso)).toISOString().slice(11, 16);
const vnDay = (iso: string) => ymd(vnClock(new Date(iso)));

/** Số liệu điền mẫu thông báo Bảo trì: giờ bắt đầu, giờ kết thúc (kèm ngày nếu khác ngày), ngày bảo trì. */
export function maintFillVars(m: { startsAt: string; endsAt: string } | null | undefined): FillVars {
  if (!m || !Number.isFinite(Date.parse(m.startsAt)) || !Number.isFinite(Date.parse(m.endsAt))) return {};
  const sd = vnDay(m.startsAt), ed = vnDay(m.endsAt);
  return { maint_start: vnHM(m.startsAt), maint_end: sd === ed ? vnHM(m.endsAt) : `${vnHM(m.endsAt)} ngày ${dm(ed)}`, maint_day: dmy(sd) };
}

/** "01:00 ngày 16/12" (bỏ ngày nếu là hôm nay). */
export function vnWhen(iso: string, now = new Date()) {
  const day = vnDay(iso);
  return day === vnDay(now.toISOString()) ? vnHM(iso) : `${vnHM(iso)} ngày ${dm(day)}`;
}

/** "1 giờ 20 phút", "15 phút", "dưới 1 phút". */
export function durationText(ms: number) {
  const min = Math.ceil(Math.max(0, ms) / 60_000);
  if (min < 1) return 'dưới 1 phút';
  const d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60;
  return [d && `${d} ngày`, h && `${h} giờ`, !d && m && `${m} phút`].filter(Boolean).join(' ');
}
