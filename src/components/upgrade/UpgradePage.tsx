import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import VipPricing from './VipPricing';
import { Crown, Wallet } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useMoney } from '../../utils/money';
import { toast } from '../ui/Toasts';
import { VIP_PLANS, LIFETIME, TOPUP_MAX_VND, vipActive, planPriceYen, PRICE_TOLERANCE, salePlan, validVipAmount, type VipPlan, type VipPlanId } from '../../data/vip';
import { useBillingConfig, useTopups, PaymentBox, TopupHistory, vnd, type Topup } from './payment';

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

  const sale = config?.sale ?? null;
  const pendingVip = topups.find(t => t.purpose === 'vip' && t.status === 'pending');
  const current: Topup | undefined = topups.find(t => t.id === shownId) || pendingVip;
  // Đang có mã VIP chờ duyệt (vd quay lại trang): mở sẵn khung thanh toán của gói đó.
  useEffect(() => {
    if (!payPlan && pendingVip?.plan) { setPayPlan(pendingVip.plan); setAmount(pendingVip.amountVnd); }
  }, [pendingVip?.id]);

  if (!dbUser?.uid) return (
    <div className="max-w-xl mx-auto p-6 text-center space-y-3">
      <Crown className="w-10 h-10 mx-auto text-amber-500" />
      <p className="font-bold">Đăng nhập để nâng cấp VIP.</p>
      <button type="button" onClick={onOpenAuth} className="px-4 py-2 rounded-xl font-bold cursor-pointer" style={primary}>Đăng nhập</button>
    </div>
  );

  const coins = dbUser.coins || 0, active = vipActive(dbUser);
  const plan = payPlan ? salePlan(VIP_PLANS.find(p => p.id === payPlan)!, sale) : null;
  const buy = async (p: VipPlan) => {
    setBusy(p.id);
    const r = await billing('/api/billing/buy-vip', { plan: p.id });
    setBusy('');
    toast(r.success ? `Đã kích hoạt VIP ${p.label} 👑` : r.error || 'Không mua được gói.');
  };
  /** Tạo (hoặc lấy lại) mã chuyển khoản cho gói; đổi gói / số tiền thì huỷ mã VIP cũ trước. */
  const makeCode = async (planId: VipPlanId, amountVnd: number) => {
    setBusy('pay');
    if (pendingVip && (pendingVip.plan !== planId || pendingVip.amountVnd !== amountVnd)) await cancel(pendingVip, true);
    const t = await create({ purpose: 'vip', plan: planId, amountVnd });
    setBusy('');
    if (t) setShownId(t.id);
  };
  const pay = (p: VipPlan) => {
    const price = salePlan(p, sale).priceVnd;
    setPayPlan(p.id); setAmount(price);
    void makeCode(p.id, price);
    requestAnimationFrame(() => payRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };
  const amountOk = plan ? validVipAmount(amount, plan.priceVnd) : false;
  const codeMatches = current?.status === 'pending' && current.plan === payPlan && current.amountVnd === amount;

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
      </div>

      <section className="space-y-2">
        <h2 className="text-base font-black flex items-center gap-2"><Crown className="w-5 h-5 text-amber-500" /> Gói VIP</h2>
        <VipPricing sale={sale} busy={!!busy} active={active} owned={active && dbUser.vipUntil === LIFETIME} initialPlan={params.get('goi')}
          canAfford={p => coins >= Math.floor(planPriceYen(salePlan(p, sale), rate) * (1 - PRICE_TOLERANCE))}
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
