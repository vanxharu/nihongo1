// Việc tự động khi admin đăng thông báo (dùng chung client + server):
// - Mẫu Khuyến mãi VIP: bật giảm giá VIP thật theo % và hạn đã nhập; hết hạn thì giá tự về cũ, bài tự bỏ ghim, tắt cửa sổ.
// - Gửi mail cho học viên (khuyến mãi: mail mở bán + đếm ngược của hệ thống mail khuyến mãi; mẫu khác: mail "Thông báo mới").
// - Tự kết thúc bài lúc nào đó (sự kiện, bảo trì): bỏ ghim, tắt cửa sổ, thêm "(Đã kết thúc)".
// - Mẫu Bảo trì: bật chế độ bảo trì thật trong khung giờ đã chọn; bài tự xong khi hết bảo trì.
// - Mẫu Sự kiện / thử thách: tạo thử thách thật (mục tiêu, thời gian, khung thưởng); bài tự kết thúc khi hết thử thách.
import { cleanMaintenance } from './maintenance';
import { cleanChallenge, type ChallengeInput } from './challenges';

export type AutoValue = {
  sale?: { percent: number; until: string }; mail: boolean; endsAt?: string;
  maintenance?: { startsAt: string; endsAt: string; message: string };
  challenge?: ChallengeInput;
};

/** Hạn xa nhất của đợt giảm giá / mốc tự kết thúc. */
export const MAX_AUTO_DAYS = 62;
const DAY = 86_400_000;

/** Đọc tuỳ chọn tự động admin gửi lên. Lỗi → chuỗi báo lỗi. */
export function cleanAuto(raw: any, now = new Date()): { error: string } | { value: AutoValue } {
  const out: AutoValue = { mail: raw?.mail === true };
  const future = (v: unknown, what: string): string | { error: string } => {
    const t = Date.parse(String(v || ''));
    if (!Number.isFinite(t)) return { error: `Chọn ${what}.` };
    if (t <= now.getTime() + 5 * 60_000) return { error: `${what[0].toUpperCase()}${what.slice(1)} phải ở tương lai.` };
    if (t > now.getTime() + MAX_AUTO_DAYS * DAY) return { error: `${what[0].toUpperCase()}${what.slice(1)} tối đa ${MAX_AUTO_DAYS} ngày tới.` };
    return new Date(t).toISOString();
  };
  if (raw?.sale) {
    const percent = Math.round(Number(raw.sale.percent));
    if (!(percent >= 1 && percent <= 90)) return { error: 'Giảm giá từ 1 đến 90%.' };
    const until = future(raw.sale.until, 'giờ kết thúc giảm giá');
    if (typeof until !== 'string') return until;
    out.sale = { percent, until };
    out.endsAt = until;
  } else if (raw?.maintenance) {
    const m = cleanMaintenance(raw.maintenance, now);
    if ('error' in m) return m;
    out.maintenance = m.value;
    out.endsAt = m.value.endsAt;
  } else if (raw?.challenge) {
    const c = cleanChallenge(raw.challenge, now);
    if ('error' in c) return c;
    out.challenge = c.value;
    out.endsAt = c.value.endsAt;
  } else if (raw?.endsAt) {
    const ends = future(raw.endsAt, 'giờ tự kết thúc');
    if (typeof ends !== 'string') return ends;
    out.endsAt = ends;
  }
  return { value: out };
}

export const hasAuto = (a: AutoValue) => !!(a.sale || a.mail || a.endsAt || a.maintenance || a.challenge);

/** Tiêu đề bài khi tự kết thúc. */
export function endedTitle(title: string, templateId?: string) {
  const tag = templateId === 'maintenance' ? '(Đã xong)' : '(Đã kết thúc)';
  return title.startsWith(tag) ? title : `${tag} ${title}`.slice(0, 120);
}

/** Link nút trong mail: chỉ đường dẫn trong app ("/…"), link ngoài thì mở trang chủ. */
export const mailPath = (linkUrl?: string) => linkUrl && /^\/(?!\/)/.test(linkUrl) ? linkUrl : '/';
