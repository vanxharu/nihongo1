import React from 'react';
import { Link } from 'react-router-dom';
import { Crown } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { VIP_PLANS, VIP_PERKS, hasVipAccess } from '../../data/vip';

const vnd = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;
const card = { background: 'var(--ui-surface)', border: '1px solid var(--ui-line)', color: 'var(--ui-ink)' };

/** Ô khoá cho tính năng chỉ dành cho VIP (admin luôn qua). */
export function VipGate({ feature, children }: { feature: string; children: React.ReactNode }) {
  const { dbUser } = useAuth();
  if (hasVipAccess(dbUser)) return <>{children}</>;
  return (
    <div className="max-w-md mx-auto mt-10 p-6 rounded-2xl text-center space-y-3" style={card}>
      <Crown className="w-10 h-10 mx-auto text-amber-500" />
      <h2 className="text-lg font-black">{feature} dành cho VIP</h2>
      <p className="text-sm" style={{ color: 'var(--ui-muted)' }}>Nâng cấp từ {vnd(VIP_PLANS[0].priceVnd)}/tháng để mở {VIP_PERKS.slice(1).join(', ')} và dùng AI không giới hạn.</p>
      <Link to="/nang-cap" className="inline-block px-4 py-2 rounded-xl font-bold" style={{ background: 'var(--ui-primary)', color: 'var(--ui-on-primary)' }}>Xem gói VIP</Link>
    </div>
  );
}
