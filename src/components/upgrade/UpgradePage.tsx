import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import VipPricing from './VipPricing';
import { Crown, Wallet, Ticket, X, Users } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useMoney } from '../../utils/money';
import { toast } from '../ui/Toasts';
import { VIP_PLANS, LIFETIME, TOPUP_MAX_VND, vipActive, planPriceYen, PRICE_TOLERANCE, validVipAmount, type VipPlan, type VipPlanId } from '../../data/vip';
import { bestPlan } from '../../data/coupon';
import { fetchActivityFeed } from '../ActivityToasts';
import { useBillingConfig, useTopups, PaymentBox, TopupHistory, vnd, type Topup } from './payment';

type Applied = { code: string; text: string; prices: Partial<Record<VipPlanId, { priceVnd: number; source: 'coupon' | 'sale' | 'referral' | null }>> };
const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');
const card = { background: 'var(--ui-surface)', border: '1px solid var(--ui-line)', color: 'var(--ui-ink)' };
const primary = { background: 'var(--ui-primary)', color: 'var(--ui-on-primary)' };
const muted = { color: 'var(--ui-muted)' };

/**
 * Tab Nâng cấp VIP: chọn gói rồi mua bằng số dư ví, hoặc thanh toán chuyển khoản ngay tại đây (QR hiện dưới bảng giá).
 * Số tiền chuyển khoản sửa được, tối thiểu bằng giá gói; phần dư vào ví Yên. Admin duyệt xong gói tự kích hoạt.
 */
export default function UpgradePage({ onOpenAuth }: { onOpenAuth?: () => void }) {
  const { dbUser, billing } = useAuth();
  const { format, rate } = useMoney();
  const [params] = useSearchParams();
  const config = useBillingConfig();
  const { topups, create, cancel } = useTopups();
  const [busy, setBusy] = useState('');
  const [payPlan, setPayPlan] = useState<VipPlanId | null>(null);
  const [amount, setAmount] = useState(0);
  const [shownId, setShownId] = useState<string | null>(null);
  const payRef = useRef<HTMLElement>(null);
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
  const current: Topup | undefined = topups.find(t => t.id === shownId) || pendingVip;
  // Đang có mã VIP chờ duyệt (vd quay lại trang): mở sẵn khung thanh toán của gói đó.
  useEffect(() => {
    if (!payPlan && pendingVip?.plan) { setPayPlan(pendingVip.plan); setAmount(pendingVip.amountVnd); }
    if (pendingVip?.couponCode && !coupon) { setCouponInput(pendingVip.couponCode); void applyCoupon(pendingVip.couponCode, true); }
  }, [pendingVip?.id]);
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
  const basePlan = payPlan ? VIP_PLANS.find(p => p.id === payPlan)! : null;
  const plan = basePlan ? { ...basePlan, priceVnd: priceFor(basePlan) } : null;
  const buy = async (p: VipPlan) => {
    setBusy(p.id);
    const r = await billing('/api/billing/buy-vip', { plan: p.id, coupon: couponFor(p.id) });
    setBusy('');
    toast(r.success ? `Đã kích hoạt VIP ${p.label} 👑` : r.error || 'Không mua được gói.');
    if (r.success && r.coupon) { setCoupon(null); setCouponInput(''); }
  };
  /** Tạo (hoặc lấy lại) mã chuyển khoản cho gói; đổi gói / số tiền thì huỷ mã VIP cũ trước. */
  const makeCode = async (planId: VipPlanId, amountVnd: number) => {
    setBusy('pay');
    const code = couponFor(planId);
    if (pendingVip && (pendingVip.plan !== planId || pendingVip.amountVnd !== amountVnd || (pendingVip.couponCode || undefined) !== code)) await cancel(pendingVip, true);
    const t = await create({ purpose: 'vip', plan: planId, amountVnd, coupon: code });
    setBusy('');
    if (t) setShownId(t.id);
  };
  const pay = (p: VipPlan) => {
    const price = priceFor(p);
    setPayPlan(p.id); setAmount(price);
    void makeCode(p.id, price);
    requestAnimationFrame(() => payRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const amountOk = plan ? validVipAmount(amount, plan.priceVnd) : false;
  const codeMatches = current?.status === 'pending' && current.plan === payPlan && current.amountVnd === amount && (current.couponCode || undefined) === (payPlan ? couponFor(payPlan) : undefined);
  const couponPlan = coupon && VIP_PLANS.find(p => coupon.prices[p.id]?.source === 'coupon');

  return (
    <div className="max-w-3xl mx-auto p-4 space-y-4">
      <div className="rounded-2xl p-4 flex flex-wrap items-center gap-3" style={card}>
        <Wallet className="w-6 h-6" style={{ color: 'var(--ui-success)' }} />
        <div className="flex-1 min-w-0">
          <div className="text-xs" style={muted}>Số dư ví</div>
          <div className="text-xl font-black">{format(coins)}</div>
        </div>
        <div className="text-sm font-bold" style={{ color: active ? '#d97706' : 'var(--ui-muted)' }}>
          {active ? <>👑 VIP {dbUser.vipUntil === LIFETIME ? 'trọn đời' : dbUser.vipUntil ? `đến ${day(dbUser.vipUntil)}` : ''}</> : 'Tài khoản thường'}
        </div>
        <Link to="/nap-tien" className="px-3 py-1.5 rounded-xl text-sm font-bold" style={{ background: 'var(--ui-soft)' }}>Nạp Yên</Link>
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
                className="flex-1 min-w-[8rem] px-3 py-2 rounded-lg text-sm font-bold uppercase" style={{ background: 'var(--ui-soft)', border: '1px solid var(--ui-line)', color: 'var(--ui-ink)' }} />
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

      {plan && (
        <section ref={payRef} className="rounded-2xl p-4 space-y-3 scroll-mt-4" style={card}>
          <h2 className="text-base font-black">Thanh toán VIP {plan.label}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="vip-amount" className="text-xs font-bold" style={muted}>Số tiền chuyển</label>
            <input id="vip-amount" type="number" inputMode="numeric" min={plan.priceVnd} max={TOPUP_MAX_VND} step={1000} value={amount || ''}
              onChange={e => setAmount(Math.max(0, Math.round(Number(e.target.value) || 0)))}
              className="w-40 px-3 py-2 rounded-lg text-sm font-bold" style={{ background: 'var(--ui-soft)', border: '1px solid var(--ui-line)', color: 'var(--ui-ink)' }} />
            {!codeMatches && amountOk && <button type="button" disabled={!!busy} onClick={() => makeCode(plan.id, amount)} className="px-3 py-2 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40" style={primary}>{busy === 'pay' ? 'Đang tạo mã…' : 'Cập nhật mã QR'}</button>}
          </div>
          <p className="text-xs" style={{ color: amountOk ? 'var(--ui-muted)' : '#e11d48' }}>
            {payPlan && couponFor(payPlan) && amountOk && `Đã áp mã ${couponFor(payPlan)}. `}
            {!amountOk ? `Tối thiểu ${vnd(plan.priceVnd)} (giá gói), chẵn nghìn.`
              : amount > plan.priceVnd ? `Giá gói ${vnd(plan.priceVnd)}. Phần dư ${vnd(amount - plan.priceVnd)} vào ví Yên.`
              : `Giá gói ${vnd(plan.priceVnd)}. Muốn nạp thêm vào ví Yên thì tăng số tiền.`}
          </p>
          {busy === 'pay' && !current && <p className="text-xs" style={muted}>Đang tạo mã…</p>}
          {current && config && (current.status === 'pending' || current.status === 'approved') && (
            <PaymentBox topup={current} bank={config.bank} busy={!!busy}
              onCancel={current.status === 'pending' ? () => { void cancel(current); setShownId(null); setPayPlan(null); } : undefined} />
          )}
          <p className="text-[11px]" style={muted}>Admin xác nhận chuyển khoản xong, gói VIP tự kích hoạt và bạn nhận mail. Không cần bấm mua lại.</p>
        </section>
      )}

      <TopupHistory topups={topups} onPick={t => { setShownId(t.id); if (t.purpose === 'vip' && t.plan) { setPayPlan(t.plan); setAmount(t.amountVnd); } }} />
    </div>
  );
}
