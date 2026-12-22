import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import VipPricing from './VipPricing';
import { Crown, Wallet, Ticket, X, Users } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { ProfilePending } from './VipGate';
import { useMoney } from '../../utils/money';
import { toast } from '../ui/Toasts';
import { VIP_PLANS, LIFETIME, vipActive, planPriceYen, PRICE_TOLERANCE, type VipPlan, type VipPlanId } from '../../data/vip';
import { bestPlan } from '../../data/coupon';
import { fetchActivityFeed } from '../ActivityToasts';
import { useBillingConfig, useTopups } from './payment';

type Applied = { code: string; text: string; prices: Partial<Record<VipPlanId, { priceVnd: number; source: 'coupon' | 'sale' | 'referral' | null }>> };
const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');
const card = { background: 'var(--ui-surface)', border: '1px solid var(--ui-line)', color: 'var(--ui-ink)' };
const primary = { background: 'var(--ui-primary)', color: 'var(--ui-on-primary)' };
const muted = { color: 'var(--ui-muted)' };

/**
 * Tab Nâng cấp VIP: chọn gói rồi mua bằng số dư ví, hoặc bấm thanh toán để sang tab Nạp tiền
 * (tự điền gói + mã giảm giá, tạo mã chuyển khoản, số tiền sửa được). Admin duyệt xong gói tự kích hoạt.
 */
export default function UpgradePage({ onOpenAuth }: { onOpenAuth?: () => void }) {
  const { user, dbUser, billing } = useAuth();
  const { format, rate } = useMoney();
  const [params] = useSearchParams();
  const config = useBillingConfig();
  const { topups } = useTopups();
  const navigate = useNavigate();
  const [busy, setBusy] = useState('');
  // Mã coupon: giảm giá (áp vào bảng giá, không cộng dồn với đợt sale) hoặc quà tặng (nhận ngay). ?ma=CODE trên link tự điền mã.
  const [couponInput, setCouponInput] = useState(() => params.get('ma') || '');
  const [coupon, setCoupon] = useState<Applied | null>(null);
  // Được bạn giới thiệu và chưa từng có VIP: giảm % lần mua VIP đầu (server tính lại khi thanh toán).
  const [refPct, setRefPct] = useState(0);
  useEffect(() => { if (dbUser?.uid) void billing('/api/affiliate/discount').then(r => setRefPct(r.success ? Number(r.percent) || 0 : 0)); else setRefPct(0); }, [dbUser?.uid, dbUser?.isVip]);
  // Số học viên VIP hiển thị (số thật + phần admin chỉnh), admin có thể ẩn.
  const [vipCount, setVipCount] = useState<number | null>(null);
  useEffect(() => { void fetchActivityFeed().then(f => setVipCount(f?.showVipCount && f.vipCount > 0 ? f.vipCount : null)); }, []);

  const sale = config?.sale ?? null;
  const pendingVip = topups.find(t => t.purpose === 'vip' && t.status === 'pending');
  // Mở trang bằng link có mã: tự kiểm tra mã (mã quà tặng thì chỉ điền sẵn, người dùng bấm nhận).
  useEffect(() => { if (dbUser?.uid && params.get('ma')) void applyCoupon(params.get('ma')!, true); }, [dbUser?.uid]);

  async function applyCoupon(raw: string, quiet = false) {
    const code = raw.replace(/\s+/g, '').toUpperCase();
    if (!code) return;
    setBusy('coupon');
    const r = await billing(`/api/billing/coupon?code=${encodeURIComponent(code)}`);
    if (!r.success) { setBusy(''); if (!quiet) toast(r.error || 'Mã không hợp lệ.'); return; }
    if (r.coupon.kind === 'gift') {
      if (quiet) { setBusy(''); return; }
      const g = await billing('/api/billing/coupon/redeem', { code });
      setBusy('');
      toast(g.success ? `Đã nhận quà: ${g.text} 🎁` : g.error || 'Không dùng được mã.');
      if (g.success) setCouponInput('');
      return;
    }
    setBusy('');
    setCoupon({ code, text: r.coupon.text, prices: r.prices });
    if (!quiet) toast(`Đã áp dụng mã ${code}`);
  }

  if (user && !dbUser?.uid) return <ProfilePending />;
  if (!dbUser?.uid) return (
    <div className="max-w-xl mx-auto p-6 text-center space-y-3">
      <Crown className="w-10 h-10 mx-auto text-amber-500" />
      <p className="font-bold">Đăng nhập để nâng cấp VIP.</p>
      <button type="button" onClick={onOpenAuth} className="px-4 py-2 rounded-xl font-bold cursor-pointer" style={primary}>Đăng nhập</button>
    </div>
  );

  const coins = dbUser.coins || 0, active = vipActive(dbUser);
  const priceFor = (p: VipPlan) => coupon?.prices[p.id]?.priceVnd ?? bestPlan(p, sale, null, new Date(), refPct).plan.priceVnd;
  /** Mã gửi kèm khi mua gói: chỉ khi mã rẻ hơn đợt sale (không thì không tốn lượt mã). */
  const couponFor = (id: VipPlanId) => coupon?.prices[id]?.source === 'coupon' ? coupon.code : undefined;
  const buy = async (p: VipPlan) => {
    setBusy(p.id);
    const r = await billing('/api/billing/buy-vip', { plan: p.id, coupon: couponFor(p.id) });
    setBusy('');
    toast(r.success ? `Đã kích hoạt VIP ${p.label} 👑` : r.error || 'Không mua được gói.');
    if (r.success && r.coupon) { setCoupon(null); setCouponInput(''); }
  };
  /** Thanh toán chuyển khoản: sang tab Nạp tiền, ở đó tự tạo mã đúng giá gói (kèm mã giảm giá nếu có). */
  const pay = (p: VipPlan) => {
    const code = couponFor(p.id);
    navigate(`/nap-tien?goi=${p.id}${code ? `&ma=${encodeURIComponent(code)}` : ''}`);
  };
  const couponPlan = coupon && VIP_PLANS.find(p => coupon.prices[p.id]?.source === 'coupon');

  return (
    <div className="max-w-3xl mx-auto p-4 space-y-4">
      <div className="rounded-2xl p-4 flex flex-wrap items-center gap-3" style={card}>
        <Wallet className="w-6 h-6" style={{ color: 'var(--ui-success)' }} />
        <div className="flex-1 !min-w-max">
          <div className="text-xs" style={muted}>Số dư ví</div>
          <div className="text-xl font-black">{format(coins)}</div>
        </div>
        <div className="text-sm font-bold" style={{ color: active ? '#d97706' : 'var(--ui-muted)' }}>
          {active ? <>👑 VIP {dbUser.vipUntil === LIFETIME ? 'trọn đời' : dbUser.vipUntil ? `đến ${day(dbUser.vipUntil)}` : ''}</> : 'Tài khoản thường'}
        </div>
        <Link to="/nap-tien" className="px-3 py-1.5 rounded-xl text-sm font-bold" style={{ background: 'var(--ui-soft)' }}>Nạp tiền</Link>
        <Link to="/gioi-thieu" className="px-3 py-1.5 rounded-xl text-sm font-bold" style={{ background: 'var(--ui-soft)' }}>🤝 Giới thiệu bạn bè</Link>
      </div>

      <form className="rounded-2xl p-3 flex flex-wrap items-center gap-2" style={card} onSubmit={e => { e.preventDefault(); void applyCoupon(couponInput); }}>
        <Ticket className="w-5 h-5 shrink-0" style={{ color: 'var(--ui-primary)' }} />
        <label htmlFor="coupon" className="text-sm font-bold">Mã giảm giá / quà tặng</label>
        {coupon
          ? <span className="flex-1 min-w-0 flex items-center gap-2 text-sm"><b>{coupon.code}</b><span className="truncate" style={muted}>{coupon.text}</span>
              <button type="button" aria-label="Bỏ mã" onClick={() => { setCoupon(null); setCouponInput(''); }} className="ml-auto p-1 rounded-lg cursor-pointer" style={{ background: 'var(--ui-soft)' }}><X className="w-4 h-4" /></button></span>
          : <>
              <input id="coupon" value={couponInput} onChange={e => setCouponInput(e.target.value.toUpperCase())} placeholder="Nhập mã" autoComplete="off" maxLength={24}
                className="flex-1 !min-w-[8rem] px-3 py-2 rounded-lg text-sm font-bold uppercase" style={{ background: 'var(--ui-soft)', border: '1px solid var(--ui-line)', color: 'var(--ui-ink)' }} />
              <button type="submit" disabled={!!busy || !couponInput.trim()} className="px-3 py-2 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40" style={primary}>{busy === 'coupon' ? 'Đang kiểm tra…' : 'Áp dụng'}</button>
            </>}
      </form>

      <section className="space-y-2">
        <h2 className="text-base font-black flex items-center gap-2"><Crown className="w-5 h-5 text-amber-500" /> Gói VIP</h2>
        {vipCount !== null && <p className="text-sm font-bold flex items-center gap-1.5" style={{ color: '#d97706' }}><Users className="w-4 h-4" /> Đã có {vipCount.toLocaleString('vi-VN')} học viên nâng cấp VIP</p>}
        <VipPricing sale={sale} busy={!!busy} active={active} owned={active && dbUser.vipUntil === LIFETIME} initialPlan={params.get('goi')}
          prices={coupon || refPct ? Object.fromEntries(VIP_PLANS.map(p => [p.id, priceFor(p)])) : undefined}
          couponNote={coupon ? (couponPlan ? `Mã ${coupon.code}: ${coupon.text}` : `Mã ${coupon.code} không rẻ hơn giá hiện tại nên chưa áp dụng`) : refPct ? `Bạn được bạn bè giới thiệu: giảm ${refPct}% lần mua VIP đầu` : undefined}
          canAfford={p => coins >= Math.floor(planPriceYen({ ...p, priceVnd: priceFor(p) }, rate) * (1 - PRICE_TOLERANCE))}
          onBuy={buy} onPay={pay} />
      </section>

      {pendingVip && (
        <Link to="/nap-tien" className="block rounded-2xl p-3 text-sm font-bold" style={{ ...card, color: '#d97706' }}>
          ⏳ Bạn có mã chuyển khoản VIP {pendingVip.planLabel} ({pendingVip.code}) đang chờ. Mở tab Nạp tiền để xem QR →
        </Link>
      )}
    </div>
  );
}
