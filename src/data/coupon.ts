// Mã coupon: dùng chung cho client (hiển thị) và server (kiểm tra, tính giá).
// Hai loại: "discount" giảm giá khi mua VIP (QR hoặc ví), "gift" nhập là nhận ngay Yên và/hoặc ngày VIP.
import { TOPUP_MIN_VND, activeSale, salePlan, type VipPlan, type VipPlanId, type VipSale } from './vip';

export type CouponKind = 'discount' | 'gift';
export type Coupon = {
  code: string;
  kind: CouponKind;
  /** discount: giảm percent% (1–90) hoặc amountVnd ₫. */
  percent?: number;
  amountVnd?: number;
  /** discount: chỉ áp cho các gói này (trống = mọi gói). */
  plans?: VipPlanId[];
  /** gift: số Yên và/hoặc ngày VIP tặng. */
  giftYen?: number;
  giftVipDays?: number;
  /** Tổng lượt dùng tối đa (null = không giới hạn). Mỗi tài khoản luôn chỉ dùng 1 lần. */
  maxUses?: number | null;
  used?: number;
  expiresAt?: string | null;
  /** Chỉ tài khoản chưa từng có VIP. */
  newUsersOnly?: boolean;
  /** Gửi mail tự động cho học viên khi mã sắp hết suất (cần maxUses). */
  announce?: boolean;
  active?: boolean;
  note?: string;
  createdAt?: string;
  createdBy?: string;
};

export const COUPON_CODE_RE = /^[A-Z0-9_-]{3,24}$/;
/** Chuẩn hoá mã người dùng nhập: bỏ khoảng trắng, viết hoa. */
export const normalizeCode = (raw: unknown) => String(raw ?? '').replace(/\s+/g, '').toUpperCase().slice(0, 32);

/** Tài khoản "mới" = chưa từng có VIP (chưa có hạn VIP lần nào). */
export const isNewUser = (u: { isVip?: boolean | null; vipUntil?: string | null } | null | undefined) => !u?.isVip && !u?.vipUntil;

/** Lý do mã không dùng được (null = dùng được). planId chỉ kiểm khi là mã giảm giá. */
export function couponError(c: Coupon | null | undefined, opts: { user?: { isVip?: boolean | null; vipUntil?: string | null } | null; redeemed?: boolean; planId?: VipPlanId; now?: Date } = {}): string | null {
  const now = opts.now ?? new Date();
  if (!c || c.active === false) return 'Mã không tồn tại hoặc đã tắt.';
  if (c.expiresAt && new Date(c.expiresAt).getTime() <= now.getTime()) return 'Mã đã hết hạn.';
  if (c.maxUses != null && (Number(c.used) || 0) >= c.maxUses) return 'Mã đã hết lượt dùng.';
  if (opts.redeemed) return 'Bạn đã dùng mã này rồi.';
  if (c.newUsersOnly && !isNewUser(opts.user)) return 'Mã chỉ dành cho tài khoản chưa từng có VIP.';
  if (c.kind === 'discount' && opts.planId && c.plans?.length && !c.plans.includes(opts.planId)) return 'Mã không áp dụng cho gói này.';
  return null;
}

/** Giá gói sau mã giảm giá: làm tròn nghìn đồng, không thấp hơn TOPUP_MIN_VND (giá gốc thấp hơn thì giữ nguyên). */
export function couponPrice(plan: VipPlan, c: Coupon): number {
  let p = plan.priceVnd;
  if (c.percent) p = plan.priceVnd * (100 - c.percent) / 100;
  else if (c.amountVnd) p = plan.priceVnd - c.amountVnd;
  return Math.min(plan.priceVnd, Math.max(TOPUP_MIN_VND, Math.round(p / 1000) * 1000));
}

/**
 * Giá tốt nhất cho gói: không cộng dồn mã, đợt giảm giá và ưu đãi người được giới thiệu; lấy mức rẻ hơn.
 * Trả gói với giá cuối và nguồn giảm. Bằng giá nhau thì ưu tiên sale (không tốn gì), rồi ưu đãi giới thiệu, rồi mã (không tốn lượt mã).
 * referralPercent: % giảm lần mua VIP đầu của người được mời (0 = không có).
 */
export function bestPlan(base: VipPlan, sale: VipSale | undefined, c: Coupon | null | undefined, now = new Date(), referralPercent = 0): { plan: VipPlan; source: 'coupon' | 'sale' | 'referral' | null } {
  const s = activeSale(sale, now);
  const salePrice = salePlan(base, s, now).priceVnd;
  const usable = c && c.kind === 'discount' && !(c.plans?.length && !c.plans.includes(base.id));
  const cp = usable ? couponPrice(base, c) : Infinity;
  const rp = referralPercent > 0 ? couponPrice(base, { code: 'REF', kind: 'discount', percent: referralPercent }) : Infinity;
  if (cp < salePrice && cp < rp) return { plan: { ...base, priceVnd: cp }, source: 'coupon' };
  if (rp < salePrice) return { plan: { ...base, priceVnd: rp }, source: 'referral' };
  return { plan: { ...base, priceVnd: salePrice }, source: s && salePrice < base.priceVnd ? 'sale' : null };
}

/** Mô tả ngắn cho người dùng / admin, vd "Giảm 20% gói 1 năm" hoặc "Tặng ¥300 + 7 ngày VIP". */
export function couponText(c: Coupon, planLabel: (id: VipPlanId) => string = id => id): string {
  if (c.kind === 'gift') return 'Tặng ' + [c.giftYen ? `¥${c.giftYen.toLocaleString('ja-JP')}` : '', c.giftVipDays ? `${c.giftVipDays} ngày VIP` : ''].filter(Boolean).join(' + ');
  const off = c.percent ? `${c.percent}%` : `${(c.amountVnd || 0).toLocaleString('vi-VN')} ₫`;
  return `Giảm ${off} ${c.plans?.length ? 'gói ' + c.plans.map(planLabel).join(', ') : 'mọi gói VIP'}`;
}

/** Kiểm dữ liệu admin gửi lên khi tạo mã; trả mã đã chuẩn hoá hoặc lỗi. */
export function parseCouponInput(b: any, now = new Date()): { coupon: Coupon } | { error: string } {
  const code = normalizeCode(b?.code);
  if (!COUPON_CODE_RE.test(code)) return { error: 'Mã gồm 3–24 ký tự chữ, số, "-" hoặc "_".' };
  if (/^NH[0-9A-F]{6}$/.test(code)) return { error: 'Mã trùng dạng mã chuyển khoản (NHxxxxxx), hãy đặt tên khác.' };
  const kind: CouponKind = b?.kind === 'gift' ? 'gift' : 'discount';
  const int = (v: unknown) => Math.round(Number(v) || 0);
  const maxUses = b?.maxUses === null || b?.maxUses === '' || b?.maxUses === undefined ? null : int(b.maxUses);
  if (maxUses !== null && (maxUses < 1 || maxUses > 1_000_000)) return { error: 'Tổng lượt dùng từ 1 trở lên (để trống = không giới hạn).' };
  let expiresAt: string | null = null;
  if (b?.expiresAt) {
    const d = new Date(String(b.expiresAt));
    if (!Number.isFinite(d.getTime()) || d.getTime() <= now.getTime()) return { error: 'Hạn dùng phải ở tương lai.' };
    expiresAt = d.toISOString();
  }
  const c: Coupon = { code, kind, maxUses, used: 0, expiresAt, newUsersOnly: b?.newUsersOnly === true, ...(b?.announce === true && { announce: true }), active: true, note: String(b?.note || '').trim().slice(0, 200) };
  if (kind === 'discount') {
    const percent = int(b?.percent), amountVnd = int(b?.amountVnd);
    if (percent) { if (percent < 1 || percent > 90) return { error: 'Giảm từ 1% đến 90%.' }; c.percent = percent; }
    else if (amountVnd) { if (amountVnd < 1000 || amountVnd % 1000 || amountVnd > 1_000_000) return { error: 'Số tiền giảm chẵn nghìn, từ 1.000 ₫.' }; c.amountVnd = amountVnd; }
    else return { error: 'Cần % giảm hoặc số tiền giảm.' };
    const plans = Array.isArray(b?.plans) ? b.plans.filter((p: unknown) => ['month', 'half', 'year', 'lifetime'].includes(String(p))) : [];
    if (plans.length) c.plans = plans;
  } else {
    const giftYen = int(b?.giftYen), giftVipDays = int(b?.giftVipDays);
    if (giftYen < 0 || giftYen > 100_000 || giftVipDays < 0 || giftVipDays > 3650) return { error: 'Quà tặng không hợp lệ (tối đa ¥100.000 và 3650 ngày VIP).' };
    if (!giftYen && !giftVipDays) return { error: 'Cần số Yên hoặc số ngày VIP tặng.' };
    if (giftYen) c.giftYen = giftYen;
    if (giftVipDays) c.giftVipDays = giftVipDays;
  }
  return { coupon: c };
}
