import React, { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { VIP_PLANS, FREE_QUESTIONS_PER_DAY, hasVipAccess } from '../../data/vip';
import { vnDate } from '../../utils/streak';

const vnd = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;
const card = { background: 'var(--ui-surface)', border: '1px solid var(--ui-line)', color: 'var(--ui-ink)' };

/** Ô khoá cho tính năng chỉ dành cho VIP (admin luôn qua). */
export function VipGate({ feature, children }: { feature: string; children: React.ReactNode }) {
  const { user, dbUser } = useAuth();
  if (hasVipAccess(dbUser)) return <>{children}</>;
  if (user && !dbUser?.uid) return <ProfilePending />;
  return <VipLockCard title={`${feature} dành cho VIP`} />;
}

/** Đã đăng nhập nhưng hồ sơ chưa tải xong (mạng chậm): không báo nhầm là khách hay chưa có VIP. */
export function ProfilePending() {
  const { syncProfile } = useAuth();
  const [busy, setBusy] = useState(false);
  return (
    <div role="status" className="max-w-md mx-auto mt-10 p-6 rounded-2xl text-center space-y-3" style={card}>
      <p className="font-bold">Đang tải hồ sơ của bạn…</p>
      <p className="text-sm" style={{ color: 'var(--ui-muted)' }}>Mạng đang chậm. Nếu chờ lâu, hãy bấm thử lại.</p>
      <button type="button" disabled={busy} onClick={() => { setBusy(true); void syncProfile().catch(() => {}).finally(() => setBusy(false)); }}
        className="px-4 py-2 rounded-xl font-bold disabled:opacity-50" style={{ background: 'var(--ui-primary)', color: 'var(--ui-on-primary)' }}>{busy ? 'Đang tải…' : 'Thử lại'}</button>
    </div>
  );
}

/** Thẻ mời nâng cấp khi user thường hết lượt miễn phí trong ngày. */
export const VipLimitCard = ({ feature }: { feature: string }) =>
  <VipLockCard title={`Hết ${FREE_QUESTIONS_PER_DAY} câu ${feature} miễn phí hôm nay`} />;

/**
 * Đếm câu miễn phí mỗi ngày của một tính năng cho user thường (VIP, admin không giới hạn).
 * shortcut: đếm ở localStorage nên đổi máy / xoá dữ liệu trình duyệt là đếm lại; chuyển lên server nếu bị lạm dụng.
 * countOnShow: câu được đếm ngay lúc hiện ra, nên câu cuối cùng vẫn phải cho làm.
 */
export function useFreeDaily(feature: string, countOnShow = false) {
  const { dbUser } = useAuth();
  const vip = hasVipAccess(dbUser);
  const storeKey = `free_daily_${feature}_${dbUser?.uid || 'guest'}_${vnDate()}`;
  const [, refresh] = useState(0);
  // Đọc lại mỗi lần vẽ: hồ sơ tải xong hoặc sang ngày mới là storeKey đổi.
  const used = Number(localStorage.getItem(storeKey)) || 0;
  const use = useCallback(() => {
    if (vip) return;
    const n = (Number(localStorage.getItem(storeKey)) || 0) + 1;
    localStorage.setItem(storeKey, String(n));
    refresh(n);
  }, [vip, storeKey]);
  return { locked: !vip && (countOnShow ? used > FREE_QUESTIONS_PER_DAY : used >= FREE_QUESTIONS_PER_DAY), use };
}

function VipLockCard({ title }: { title: string }) {
  return (
    <div className="max-w-md mx-auto mt-10 p-6 rounded-2xl text-center space-y-3" style={card}>
      <Crown className="w-10 h-10 mx-auto text-amber-500" />
      <h2 className="text-lg font-black">{title}</h2>
      <p className="text-sm" style={{ color: 'var(--ui-muted)' }}>Nâng cấp từ {vnd(VIP_PLANS[0].priceVnd)}/tháng để mở Đề thi JLPT, Kaiwa AI, Shadowing và học, dùng AI không giới hạn.</p>
      <Link to="/nang-cap" className="inline-block px-4 py-2 rounded-xl font-bold" style={{ background: 'var(--ui-primary)', color: 'var(--ui-on-primary)' }}>Xem gói VIP</Link>
    </div>
  );
}
