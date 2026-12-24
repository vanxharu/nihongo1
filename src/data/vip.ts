// Gói VIP và ví: dùng chung cho client (hiển thị) và server (tính tiền, gia hạn).
export type VipPlanId = 'month' | 'half' | 'year' | 'lifetime';
export type VipPlan = { id: VipPlanId; label: string; priceVnd: number; days: number | 'lifetime' };
export const VIP_PLANS: VipPlan[] = [
  { id: 'month', label: '1 tháng', priceVnd: 49_000, days: 30 },
  { id: 'half', label: '6 tháng', priceVnd: 239_000, days: 182 },
  { id: 'year', label: '1 năm', priceVnd: 399_000, days: 365 },
  { id: 'lifetime', label: 'Trọn đời', priceVnd: 999_000, days: 'lifetime' },
];
export const VIP_PERKS = ['AI không giới hạn (user thường 10 lượt/ngày)', 'Đề thi JLPT', 'Kaiwa AI', 'Shadowing', 'Luyện dịch, Nghe chép, Kính ngữ không giới hạn (user thường 10 câu/ngày)'];
export const FREE_AI_PER_DAY = 10;
export const FREE_QUESTIONS_PER_DAY = 10;
export const LIFETIME = '9999-12-31T00:00:00.000Z';
export const TOPUP_MIN_VND = 10_000, TOPUP_MAX_VND = 10_000_000;
export const TOPUP_PRESETS = [49_000, 100_000, 239_000, 399_000, 999_000];
// shortcut: ví lưu bằng Yên theo tỉ giá ngày; tỉ giá lệch giữa lúc nạp và lúc mua nên cho thiếu tối đa 3% giá gói. Bỏ khi ví chuyển sang lưu VND.
export const PRICE_TOLERANCE = 0.03;

type VipUser = { isVip?: boolean | null; vipUntil?: string | null; role?: string };
const DAY = 86_400_000;

/** VIP còn hiệu lực: isVip bật và chưa quá hạn (VIP cũ không có ngày hạn = vĩnh viễn). */
export function vipActive(u: VipUser | null | undefined, now = new Date()): boolean {
  if (!u?.isVip) return false;
  return !u.vipUntil || new Date(u.vipUntil).getTime() > now.getTime();
}
/** VIP không bao giờ hết: trọn đời, hoặc VIP cũ admin bật từ trước khi có ngày hạn. */
export const isLifetimeVip = (u: VipUser | null | undefined) => !!u?.isVip && (!u.vipUntil || u.vipUntil === LIFETIME);
/** Admin luôn dùng được mọi chức năng. */
export const hasVipAccess = (u: VipUser | null | undefined, now = new Date()) => u?.role === 'admin' || vipActive(u, now);

/** Ngày hết hạn mới khi cộng thêm ngày: cộng nối tiếp nếu còn hạn, tính từ hôm nay nếu đã hết. */
export function extendVip(u: VipUser, days: number | 'lifetime', now = new Date()): string {
  if (days === 'lifetime' || u.vipUntil === LIFETIME || isLifetimeVip(u)) return LIFETIME;
  const current = u.isVip && u.vipUntil ? new Date(u.vipUntil).getTime() : NaN;
  const base = Number.isFinite(current) && current > now.getTime() ? current : now.getTime();
  return new Date(base + days * DAY).toISOString();
}

export const yenFromVnd = (vnd: number, rate: number) => Math.round(vnd / rate);
export const planPriceYen = (plan: VipPlan, rate: number) => yenFromVnd(plan.priceVnd, rate);
/** Số Yên trừ khi mua gói, hoặc null nếu không đủ tiền (cho thiếu tới PRICE_TOLERANCE do lệch tỉ giá). */
export function chargeForPlan(balanceYen: number, plan: VipPlan, rate: number): number | null {
  const price = planPriceYen(plan, rate);
  if (balanceYen >= price) return price;
  return balanceYen >= Math.floor(price * (1 - PRICE_TOLERANCE)) ? balanceYen : null;
}
export const daysLeft = (untilIso: string, now = new Date()) => Math.ceil((new Date(untilIso).getTime() - now.getTime()) / DAY);

/** Đợt giảm giá VIP (admin bật, lưu Firestore server_settings/vip-sale): giảm percent% cho mọi gói đến thời điểm until. */
export type VipSale = {
  percent: number; until: string;
  /** false = đợt này không gửi mail mở bán / đếm ngược; true = gửi mail mở bán dù cài đặt chung đang tắt. */
  mail?: boolean;
  /** Bài thông báo đi kèm đợt (tắt đợt thì bài tự kết thúc; xoá bài thì tắt đợt). */
  announcementId?: string;
} | null;
export const activeSale = (s: VipSale | undefined, now = new Date()): VipSale =>
  s && Number.isInteger(s.percent) && s.percent > 0 && s.percent < 100 && new Date(s.until).getTime() > now.getTime() ? s : null;
/** Gói sau giảm giá (làm tròn nghìn đồng); hết đợt thì trả nguyên giá. */
export function salePlan(plan: VipPlan, sale: VipSale | undefined, now = new Date()): VipPlan {
  const s = activeSale(sale, now);
  return s ? { ...plan, priceVnd: Math.round(plan.priceVnd * (100 - s.percent) / 100 / 1000) * 1000 } : plan;
}
/** Hạn đợt giảm giá theo giờ Việt Nam, vd "23:59 10/12/2026". */
export const saleUntilText = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }).replace(',', '');

/** Tiêu đề + nội dung mail khuyến mãi tự điền theo đợt giảm giá (admin vẫn sửa lại được). */
export function salePromoText(percent: number, untilIso: string, now = new Date()): { subject: string; content: string } {
  const until = new Date(untilIso);
  if (!(percent > 0 && percent < 100) || isNaN(until.getTime())) return { subject: '', content: '' };
  const sale = { percent: Math.round(percent), until: until.toISOString() };
  const vnd = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;
  const when = saleUntilText(sale.until);
  const rows = VIP_PLANS.map(p => `- VIP ${p.label}: ${vnd(p.priceVnd)} → **${vnd(salePlan(p, sale, now).priceVnd)}**`).join('\n');
  return {
    subject: `🎉 Giảm ${sale.percent}% gói VIP, chỉ đến ${when}`,
    content: `Poko vừa mở đợt **giảm ${sale.percent}%** cho tất cả gói VIP. Ưu đãi kết thúc lúc **${when}** (giờ Việt Nam).\n\n${rows}\n\nVIP mở khoá AI không giới hạn, đề thi JLPT, Kaiwa AI, Shadowing và luyện dịch không giới hạn.\n\nSố dư ví hiện tại của bạn: **{balance}**. Nâng cấp ngay trước khi hết hạn nhé!`,
  };
}

// ---- Nạp tiền: hai mục đích ----
/** 'vip' = nạp để mua một gói VIP (admin duyệt xong tự kích hoạt gói); 'yen' = nạp Yên vào ví để dùng trên web. */
export type TopupPurpose = 'vip' | 'yen';
/** Gói Yên bán trong tab Nạp tiền: giá ₫ theo tỉ giá lúc tạo mã; gói từ ¥600 tặng thêm 5–15%. */
export type YenPack = { yen: number; bonus: number };
export const YEN_PACKS: YenPack[] = [
  { yen: 100, bonus: 0 },
  { yen: 300, bonus: 0 },
  { yen: 600, bonus: 30 },    // +5%
  { yen: 1_200, bonus: 120 }, // +10%
  { yen: 3_000, bonus: 450 }, // +15%
];
export const findYenPack = (yen: unknown) => YEN_PACKS.find(p => p.yen === Number(yen));
/** Giá gói Yên bằng ₫: làm tròn lên nghìn đồng, tối thiểu TOPUP_MIN_VND. */
export const yenPackPriceVnd = (yen: number, rate: number) => Math.max(TOPUP_MIN_VND, Math.ceil(yen * rate / 1000) * 1000);
/** Nạp để mua VIP: số tiền hợp lệ khi chẵn nghìn, không thấp hơn giá gói và không quá TOPUP_MAX_VND; phần dư vào ví Yên. */
export const validVipAmount = (amountVnd: number, priceVnd: number) => Number.isInteger(amountVnd) && amountVnd % 1000 === 0 && amountVnd >= priceVnd && amountVnd <= TOPUP_MAX_VND;
/**
 * Duyệt khoản nạp mục đích VIP: cộng creditYen vào ví rồi mua gói (giá priceVnd chốt lúc tạo mã) nếu đủ tiền.
 * Trả số dư mới và, nếu mua được, số Yên đã trừ cùng ngày hết hạn VIP mới. VIP trọn đời thì chỉ cộng ví.
 */
export function settleVipTopup(u: VipUser & { coins?: number }, creditYen: number, plan: VipPlan, rate: number, now = new Date()):
  { coins: number; charge: number | null; vipUntil?: string } {
  const coins = (Number(u.coins) || 0) + creditYen;
  if (isLifetimeVip(u)) return { coins, charge: null };
  const charge = chargeForPlan(coins, plan, rate);
  if (charge === null) return { coins, charge: null };
  return { coins: coins - charge, charge, vipUntil: extendVip(u, plan.days, now) };
}
