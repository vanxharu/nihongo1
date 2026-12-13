import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import VipPricing from './VipPricing';
import { Crown, Wallet } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useMoney } from '../../utils/money';
import { toast } from '../ui/Toasts';
import { LIFETIME, vipActive, planPriceYen, PRICE_TOLERANCE, salePlan, type VipSale } from '../../data/vip';

const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');
const card = { background: 'var(--ui-surface)', border: '1px solid var(--ui-line)', color: 'var(--ui-ink)' };
const primary = { background: 'var(--ui-primary)', color: 'var(--ui-on-primary)' };

/** Tab Nâng cấp VIP: chọn gói, mua bằng số dư ví. Ví chưa đủ thì chuyển sang tab Nạp tiền (/nap-tien) với gói đã chọn, tự tạo mã. */
export default function UpgradePage({ onOpenAuth }: { onOpenAuth?: () => void }) {
  const { dbUser, billing } = useAuth();
  const { format, rate } = useMoney();
  const navigate = useNavigate();
  const [sale, setSale] = useState<VipSale>(null);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    fetch('/api/billing/config').then(r => r.json()).then(d => setSale(d.sale || null)).catch(() => {});
  }, []);

  if (!dbUser?.uid) return (
    <div className="max-w-xl mx-auto p-6 text-center space-y-3">
      <Crown className="w-10 h-10 mx-auto text-amber-500" />
      <p className="font-bold">Đăng nhập để nâng cấp VIP.</p>
      <button type="button" onClick={onOpenAuth} className="px-4 py-2 rounded-xl font-bold cursor-pointer" style={primary}>Đăng nhập</button>
    </div>
  );

  const coins = dbUser.coins || 0, active = vipActive(dbUser);
  const buy = async (planId: string, label: string) => {
    setBusy(planId);
    const r = await billing('/api/billing/buy-vip', { plan: planId });
    setBusy('');
    toast(r.success ? `Đã kích hoạt VIP ${label} 👑` : r.error || 'Không mua được gói.');
  };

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
        <Link to="/nap-tien" className="px-3 py-1.5 rounded-xl text-sm font-bold" style={primary}>Nạp tiền</Link>
      </div>

      <section className="space-y-2">
        <h2 className="text-base font-black flex items-center gap-2"><Crown className="w-5 h-5 text-amber-500" /> Gói VIP</h2>
        <VipPricing sale={sale} busy={!!busy} active={active} owned={active && dbUser.vipUntil === LIFETIME}
          canAfford={p => coins >= Math.floor(planPriceYen(salePlan(p, sale), rate) * (1 - PRICE_TOLERANCE))}
          onBuy={p => buy(p.id, p.label)}
          onTopup={p => navigate(`/nap-tien?goi=${p.id}&tao=1`)} />
      </section>
    </div>
  );
}
