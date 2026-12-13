// Chương trình giới thiệu (affiliate): dùng chung cho client (hiển thị) và server (tính hoa hồng, kiểm tra rút tiền).
// Mọi học viên có link /?ref=MÃ. Người được mời giảm refereePercent% lần mua VIP đầu; người giới thiệu nhận percent%
// mọi khoản chuyển khoản được admin duyệt của người được mời trong `months` tháng kể từ lúc đăng ký, tính bằng ₫,
// đủ minWithdrawVnd thì gửi yêu cầu rút về ngân hàng (admin chuyển tay rồi duyệt).
import { isNewUser } from './coupon';

export type AffiliateSettings = {
  enabled: boolean;
  /** % hoa hồng trên mỗi khoản nạp/mua VIP được duyệt của người được mời. */
  percent: number;
  /** Số tháng hưởng hoa hồng, tính từ lúc người được mời gắn link. */
  months: number;
  /** Số dư tối thiểu để gửi yêu cầu rút (₫). */
  minWithdrawVnd: number;
  /** % giảm lần mua VIP đầu cho người được mời (0 = không giảm). */
  refereePercent: number;
};
export const AFFILIATE_DEFAULTS: AffiliateSettings = { enabled: true, percent: 10, months: 12, minWithdrawVnd: 50_000, refereePercent: 10 };
/** Chỉ tài khoản tạo trong vòng chừng này ngày mới gắn được link giới thiệu. */
export const ATTACH_WINDOW_DAYS = 7;
export const REF_CODE_RE = /^[A-Z0-9]{4,12}$/;
export const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DAY = 86_400_000;

/** Chuẩn hoá mã giới thiệu từ link hoặc ô nhập. */
export const normalizeRef = (raw: unknown) => String(raw ?? '').replace(/\s+/g, '').toUpperCase().slice(0, 16);

/** Gộp cấu hình đã lưu với mặc định, bỏ giá trị sai. */
export function affiliateSettings(raw: Partial<AffiliateSettings> | null | undefined): AffiliateSettings {
  const s = { ...AFFILIATE_DEFAULTS };
  if (!raw) return s;
  const int = (v: unknown, min: number, max: number, d: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= min && n <= max ? n : d; };
  s.enabled = raw.enabled !== false;
  s.percent = int(raw.percent, 0, 50, s.percent);
  s.months = int(raw.months, 1, 120, s.months);
  s.minWithdrawVnd = int(raw.minWithdrawVnd, 10_000, 10_000_000, s.minWithdrawVnd);
  s.refereePercent = int(raw.refereePercent, 0, 50, s.refereePercent);
  return s;
}

/** Kiểm dữ liệu admin gửi lên; trả cấu hình hoặc lỗi. */
export function parseAffiliateSettings(b: any): { settings: AffiliateSettings } | { error: string } {
  const int = (v: unknown) => Math.round(Number(v));
  const percent = int(b?.percent), months = int(b?.months), minWithdrawVnd = int(b?.minWithdrawVnd), refereePercent = int(b?.refereePercent);
  if (!(percent >= 0 && percent <= 50)) return { error: 'Hoa hồng từ 0% đến 50%.' };
  if (!(months >= 1 && months <= 120)) return { error: 'Thời hạn hưởng từ 1 đến 120 tháng.' };
  if (!(minWithdrawVnd >= 10_000 && minWithdrawVnd <= 10_000_000) || minWithdrawVnd % 1000) return { error: 'Mức rút tối thiểu chẵn nghìn, từ 10.000 ₫.' };
  if (!(refereePercent >= 0 && refereePercent <= 50)) return { error: 'Giảm cho người được mời từ 0% đến 50%.' };
  return { settings: { enabled: b?.enabled !== false, percent, months, minWithdrawVnd, refereePercent } };
}

type RefUser = { referredBy?: string | null; referredAt?: string | null; isVip?: boolean | null; vipUntil?: string | null };

/** Còn trong thời hạn hưởng hoa hồng không (cộng `months` tháng lịch vào ngày gắn link). */
export function inCommissionWindow(referredAt: string | null | undefined, months: number, now = new Date()): boolean {
  const start = referredAt ? new Date(referredAt) : null;
  if (!start || !Number.isFinite(start.getTime())) return false;
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + months);
  return now.getTime() < end.getTime();
}

/** Hoa hồng (₫, làm tròn xuống trăm đồng) cho một khoản chuyển khoản của người được mời, 0 nếu không đủ điều kiện. */
export function commissionFor(u: RefUser | null | undefined, amountVnd: number, s: AffiliateSettings, now = new Date()): number {
  if (!s.enabled || !s.percent || !u?.referredBy || !inCommissionWindow(u.referredAt, s.months, now)) return 0;
  return Math.max(0, Math.floor((Number(amountVnd) || 0) * s.percent / 100 / 100) * 100);
}

/** % giảm lần mua VIP đầu cho người được mời: chỉ khi có người giới thiệu và chưa từng có VIP. */
export const refereeDiscount = (u: RefUser | null | undefined, s: AffiliateSettings) =>
  s.enabled && s.refereePercent > 0 && u?.referredBy && isNewUser(u) ? s.refereePercent : 0;

/** Lý do không gắn được link (null = gắn được). */
export function attachError(me: RefUser & { uid: string; createdAt?: string | null }, referrer: { uid: string; referredBy?: string | null } | null, now = new Date()): string | null {
  if (!referrer) return 'Mã giới thiệu không tồn tại.';
  if (referrer.uid === me.uid) return 'Không thể tự giới thiệu chính mình.';
  if (me.referredBy) return 'Tài khoản đã có người giới thiệu.';
  if (referrer.referredBy === me.uid) return 'Người này được bạn giới thiệu nên không thể giới thiệu lại bạn.';
  const created = me.createdAt ? new Date(me.createdAt).getTime() : NaN;
  if (!Number.isFinite(created) || now.getTime() - created > ATTACH_WINDOW_DAYS * DAY) return `Link giới thiệu chỉ áp dụng cho tài khoản mới tạo trong ${ATTACH_WINDOW_DAYS} ngày.`;
  if (!isNewUser(me)) return 'Link giới thiệu chỉ áp dụng cho tài khoản chưa từng có VIP.';
  return null;
}

/** bankBin: mã BIN VietQR (khi chọn từ danh sách) để admin quét QR chuyển cho nhanh. */
export type BankInfo = { bankName: string; bankBin?: string; bankAccount: string; accountName: string };
/** Kiểm yêu cầu rút: số tiền chẵn nghìn, từ mức tối thiểu đến số dư; đủ thông tin ngân hàng. */
export function parseWithdraw(b: any, balanceVnd: number, s: AffiliateSettings): { amountVnd: number; bank: BankInfo } | { error: string } {
  const bank: BankInfo = {
    bankName: String(b?.bankName || '').trim().slice(0, 60),
    bankAccount: String(b?.bankAccount || '').replace(/\s+/g, '').slice(0, 30),
    accountName: String(b?.accountName || '').trim().toUpperCase().slice(0, 60),
  };
  if (/^\d{6}$/.test(String(b?.bankBin || ''))) bank.bankBin = String(b.bankBin);
  if (!bank.bankName || !/^[0-9A-Za-z]{4,30}$/.test(bank.bankAccount) || !bank.accountName) return { error: 'Cần tên ngân hàng, số tài khoản và tên chủ tài khoản.' };
  const amountVnd = Math.round(Number(b?.amountVnd) || 0);
  if (balanceVnd < s.minWithdrawVnd) return { error: `Cần số dư từ ${s.minWithdrawVnd.toLocaleString('vi-VN')} ₫ mới rút được.` };
  if (amountVnd < s.minWithdrawVnd || amountVnd % 1000) return { error: `Số tiền rút chẵn nghìn, từ ${s.minWithdrawVnd.toLocaleString('vi-VN')} ₫.` };
  if (amountVnd > balanceVnd) return { error: 'Số tiền rút lớn hơn số dư hoa hồng.' };
  return { amountVnd, bank };
}
