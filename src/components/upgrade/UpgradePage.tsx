import React, { useEffect, useRef, useState } from 'react';
import VipPricing from './VipPricing';
import { Crown, Wallet, Copy } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useMoney } from '../../utils/money';
import { toast } from '../ui/Toasts';
import { TOPUP_PRESETS, TOPUP_MIN_VND, LIFETIME, vipActive, planPriceYen, PRICE_TOLERANCE, salePlan, type VipSale } from '../../data/vip';
import { findBank } from '../../data/vietqrBanks';

type Topup = { id: string; amountVnd: number; code: string; status: 'pending' | 'approved' | 'rejected'; createdAt: string; qr?: string | null };
type Bank = { bankId: string; account: string; accountName: string } | null;
const vnd = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;
const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');
const card = { background: 'var(--ui-surface)', border: '1px solid var(--ui-line)', color: 'var(--ui-ink)' };
const primary = { background: 'var(--ui-primary)', color: 'var(--ui-on-primary)' };

/** Tab Nâng cấp: nạp tiền vào ví (chuyển khoản VietQR, admin duyệt) rồi mua gói VIP bằng số dư. */
export default function UpgradePage({ onOpenAuth }: { onOpenAuth?: () => void }) {
  const { dbUser, billing } = useAuth();
  const { format, rate } = useMoney();
  const [bank, setBank] = useState<Bank>(null);
  const [sale, setSale] = useState<VipSale>(null);
  const [topups, setTopups] = useState<Topup[]>([]);
  const [amount, setAmount] = useState(50_000);
  const [busy, setBusy] = useState('');
  const [current, setCurrent] = useState<Topup | null>(null);
  const topupRef = useRef<HTMLElement>(null);

  const load = async () => {
    const r = await billing('/api/billing/topups');
    if (r.success) { setTopups(r.topups); setCurrent(c => c && r.topups.find((t: Topup) => t.id === c.id) || r.topups.find((t: Topup) => t.status === 'pending') || null); }
  };
  useEffect(() => {
    fetch('/api/billing/config').then(r => r.json()).then(d => { setBank(d.bank || null); setSale(d.sale || null); }).catch(() => {});
    if (dbUser?.uid) void load();
  }, [dbUser?.uid]);

  if (!dbUser?.uid) return (
    <div className="max-w-xl mx-auto p-6 text-center space-y-3">
      <Crown className="w-10 h-10 mx-auto text-amber-500" />
      <p className="font-bold">Đăng nhập để nạp tiền và nâng cấp VIP.</p>
      <button type="button" onClick={onOpenAuth} className="px-4 py-2 rounded-xl font-bold cursor-pointer" style={primary}>Đăng nhập</button>
    </div>
  );

  const coins = dbUser.coins || 0, active = vipActive(dbUser);
  const createTopup = async () => {
    setBusy('topup');
    const r = await billing('/api/billing/topup', { amountVnd: amount });
    setBusy('');
    if (!r.success) return toast(r.error || 'Không tạo được yêu cầu.');
    setCurrent(r.topup); void load();
  };
  const buy = async (planId: string, label: string) => {
    setBusy(planId);
    const r = await billing('/api/billing/buy-vip', { plan: planId });
    setBusy('');
    toast(r.success ? `Đã kích hoạt VIP ${label} 👑` : r.error || 'Không mua được gói.');
  };
  const copy = (text: string) => { void navigator.clipboard?.writeText(text); toast('Đã chép'); };

  return (
    <div className="max-w-3xl mx-auto p-4 space-y-4">
      <div className="rounded-2xl p-4 flex flex-wrap items-center gap-3" style={card}>
        <Wallet className="w-6 h-6" style={{ color: 'var(--ui-success)' }} />
        <div className="flex-1 min-w-0">
          <div className="text-xs" style={{ color: 'var(--ui-muted)' }}>Số dư ví</div>
          <div className="text-xl font-black">{format(coins)}</div>
        </div>
        <div className="text-sm font-bold" style={{ color: active ? '#d97706' : 'var(--ui-muted)' }}>
          {active ? <>👑 VIP {dbUser.vipUntil === LIFETIME ? 'trọn đời' : dbUser.vipUntil ? `đến ${day(dbUser.vipUntil)}` : ''}</> : 'Tài khoản thường'}
        </div>
      </div>

      {/* Gói VIP */}
      <section className="space-y-2">
        <h2 className="text-base font-black flex items-center gap-2"><Crown className="w-5 h-5 text-amber-500" /> Gói VIP</h2>
        <VipPricing sale={sale} busy={!!busy} active={active} owned={active && dbUser.vipUntil === LIFETIME}
          canAfford={p => coins >= Math.floor(planPriceYen(salePlan(p, sale), rate) * (1 - PRICE_TOLERANCE))}
          onBuy={p => buy(p.id, p.label)}
          onTopup={p => { setAmount(Math.max(TOPUP_MIN_VND, Math.ceil((salePlan(p, sale).priceVnd - coins * rate) / 10_000) * 10_000)); topupRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} />
      </section>

      {/* Nạp tiền */}
      <section ref={topupRef} className="rounded-2xl p-4 space-y-3 scroll-mt-4" style={card}>
        <h2 className="text-base font-black">Nạp tiền vào ví</h2>
        <p className="text-xs" style={{ color: 'var(--ui-muted)' }}>Nạp 10.000 ₫ được 10.000 ₫ trong ví, dùng để mua VIP hoặc đồ trong cửa hàng Yên. Tiền vào ví sau khi admin xác nhận chuyển khoản.</p>
        <div className="flex flex-wrap gap-2">
          {TOPUP_PRESETS.map(v => (
            <button key={v} type="button" onClick={() => setAmount(v)} className="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer"
              style={amount === v ? primary : { background: 'var(--ui-soft)' }}>{vnd(v)}</button>
          ))}
          <input type="number" min={TOPUP_MIN_VND} step={1000} value={amount} onChange={e => setAmount(Number(e.target.value) || 0)} aria-label="Số tiền nạp"
            className="w-32 px-2 py-1.5 rounded-lg text-xs" style={{ background: 'var(--ui-soft)', border: '1px solid var(--ui-line)', color: 'var(--ui-ink)' }} />
        </div>
        {!bank && <p className="text-xs text-rose-500">Admin chưa cài tài khoản nhận tiền.</p>}
        <button type="button" disabled={!bank || !!busy || amount < TOPUP_MIN_VND || amount % 1000 !== 0} onClick={createTopup}
          className="px-4 py-2 rounded-xl text-sm font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed" style={primary}>Tạo mã chuyển khoản {vnd(amount)}</button>

        {current?.status === 'pending' && bank && (
          <div className="flex flex-col sm:flex-row gap-4 items-center p-3 rounded-xl" style={{ background: 'var(--ui-soft)' }}>
            {current.qr && <img src={current.qr} alt="Mã VietQR chuyển khoản" width={220} height={220} className="rounded-lg bg-white" />}
            <dl className="text-sm space-y-1.5 flex-1">
              <div><dt className="inline" style={{ color: 'var(--ui-muted)' }}>Ngân hàng: </dt><dd className="inline-flex items-center gap-1.5 align-middle font-bold">{findBank(bank.bankId) ? <><img src={findBank(bank.bankId)!.logo} alt="" className="h-5 w-12 object-contain bg-white rounded" />{findBank(bank.bankId)!.name}</> : <span className="uppercase">{bank.bankId}</span>}</dd></div>
              <div><dt className="inline" style={{ color: 'var(--ui-muted)' }}>Số tài khoản: </dt><dd className="inline font-bold">{bank.account}</dd> <button type="button" aria-label="Chép số tài khoản" onClick={() => copy(bank.account)}><Copy className="inline w-3.5 h-3.5" /></button></div>
              {bank.accountName && <div><dt className="inline" style={{ color: 'var(--ui-muted)' }}>Chủ tài khoản: </dt><dd className="inline font-bold">{bank.accountName}</dd></div>}
              <div><dt className="inline" style={{ color: 'var(--ui-muted)' }}>Số tiền: </dt><dd className="inline font-bold">{vnd(current.amountVnd)}</dd></div>
              <div><dt className="inline" style={{ color: 'var(--ui-muted)' }}>Nội dung: </dt><dd className="inline font-black text-base" style={{ color: 'var(--ui-primary)' }}>{current.code}</dd> <button type="button" aria-label="Chép nội dung" onClick={() => copy(current.code)}><Copy className="inline w-3.5 h-3.5" /></button></div>
              <p className="text-xs pt-1" style={{ color: 'var(--ui-muted)' }}>Ghi đúng nội dung để admin nhận ra. Bạn sẽ nhận mail khi tiền vào ví.</p>
            </dl>
          </div>
        )}

        {topups.length > 0 && (
          <div className="text-xs space-y-1">
            <div className="font-bold">Lịch sử nạp</div>
            {topups.map(t => (
              <button key={t.id} type="button" onClick={() => setCurrent(t)} className="w-full flex justify-between py-1 border-b cursor-pointer text-left" style={{ borderColor: 'var(--ui-line)' }}>
                <span>{day(t.createdAt)} · {t.code}</span>
                <span>{vnd(t.amountVnd)} · <b style={{ color: t.status === 'approved' ? 'var(--ui-success)' : t.status === 'rejected' ? '#e11d48' : '#d97706' }}>{t.status === 'approved' ? 'Đã cộng' : t.status === 'rejected' ? 'Từ chối' : 'Chờ duyệt'}</b></span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
