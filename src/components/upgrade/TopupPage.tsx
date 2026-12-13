import React, { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { Crown, Wallet, ShoppingBag } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useMoney } from '../../utils/money';
import { openShop } from '../shop/YenShop';
import { useBillingConfig, useTopups, PaymentBox, TopupHistory, vnd, yen, type Topup } from './payment';

const card = { background: 'var(--ui-surface)', border: '1px solid var(--ui-line)', color: 'var(--ui-ink)' };
const primary = { background: 'var(--ui-primary)', color: 'var(--ui-on-primary)' };
const muted = { color: 'var(--ui-muted)' };

/**
 * Tab Nạp tiền (/nap-tien): chỉ để nạp Yên. Chọn một gói là có ngay mã QR; gói lớn tặng thêm Yên.
 * Mua VIP nằm ở tab Nâng cấp VIP (thanh toán QR ngay tại đó).
 */
export default function TopupPage({ onOpenAuth }: { onOpenAuth?: () => void }) {
  const { dbUser } = useAuth();
  const { format } = useMoney();
  const [params] = useSearchParams();
  const config = useBillingConfig();
  const { topups, create, cancel } = useTopups();
  const [busy, setBusy] = useState(0);
  const [shownId, setShownId] = useState<string | null>(null);

  // Link cũ "nạp để mua VIP" giờ chuyển về tab VIP.
  if (params.get('goi')) return <Navigate to={`/nang-cap?goi=${encodeURIComponent(params.get('goi')!)}`} replace />;

  if (!dbUser?.uid) return (
    <div className="max-w-xl mx-auto p-6 text-center space-y-3">
      <Wallet className="w-10 h-10 mx-auto" style={{ color: 'var(--ui-success)' }} />
      <p className="font-bold">Đăng nhập để nạp Yên.</p>
      <button type="button" onClick={onOpenAuth} className="px-4 py-2 rounded-xl font-bold cursor-pointer" style={primary}>Đăng nhập</button>
    </div>
  );

  const yenTopups = topups.filter(t => t.purpose !== 'vip');
  const current: Topup | undefined = topups.find(t => t.id === shownId) || yenTopups.find(t => t.status === 'pending');
  const pick = async (packYen: number) => {
    if (current?.status === 'pending' && current.yen === packYen) return;
    setBusy(packYen);
    if (current?.status === 'pending' && current.purpose !== 'vip') await cancel(current, true); // đổi gói: bỏ mã cũ để khỏi chuyển nhầm
    const t = await create({ purpose: 'yen', yen: packYen });
    setBusy(0);
    if (t) setShownId(t.id);
  };

  return (
    <div className="max-w-3xl mx-auto p-4 space-y-4">
      <div className="rounded-2xl p-4 flex flex-wrap items-center gap-3" style={card}>
        <Wallet className="w-6 h-6" style={{ color: 'var(--ui-success)' }} />
        <div className="flex-1 min-w-0">
          <div className="text-xs" style={muted}>Số dư ví</div>
          <div className="text-xl font-black">{format(dbUser.coins || 0)}</div>
        </div>
        <button type="button" onClick={openShop} className="text-sm font-bold inline-flex items-center gap-1 cursor-pointer" style={{ color: 'var(--ui-primary)' }}><ShoppingBag className="w-4 h-4" /> Cửa hàng</button>
        <Link to="/nang-cap" className="text-sm font-bold inline-flex items-center gap-1" style={{ color: '#d97706' }}><Crown className="w-4 h-4" /> Mua VIP</Link>
      </div>

      <section className="rounded-2xl p-4 space-y-3" style={card}>
        <h2 className="text-base font-black">Nạp Yên</h2>
        <p className="text-xs" style={muted}>Yên trong ví dùng để mua <b>đóng băng chuỗi</b>, <b>gợi ý</b> khi làm bài và <b>đồ trang trí</b> (khung, hiệu ứng) trong cửa hàng. Yên chỉ có khi nạp tiền. Đồ trang trí và gợi ý cũng mua được bằng EXP kiếm từ học bài.</p>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2" role="radiogroup" aria-label="Gói Yên">
          {(config?.yenPacks || []).map(p => {
            const on = current?.status === 'pending' && current.yen === p.yen;
            return (
              <button key={p.yen} type="button" role="radio" aria-checked={on} disabled={!!busy || !config?.bank} onClick={() => pick(p.yen)}
                className="relative p-3 rounded-xl text-left cursor-pointer disabled:cursor-wait"
                style={{ background: 'var(--ui-soft)', border: `2px solid ${on ? 'var(--ui-primary)' : 'transparent'}`, opacity: busy && busy !== p.yen ? .6 : 1 }}>
                {p.bonus > 0 && <span className="absolute -top-2 right-2 px-1.5 py-0.5 rounded-full text-[10px] font-black" style={{ background: '#fef3c7', color: '#92400e' }}>+{Math.round(p.bonus / p.yen * 100)}%</span>}
                <div className="text-lg font-black">{yen(p.yen)}</div>
                {p.bonus > 0 ? <div className="text-[11px] font-bold" style={{ color: 'var(--ui-success)' }}>Tặng {yen(p.bonus)}</div> : <div className="text-[11px]">&nbsp;</div>}
                <div className="text-sm font-bold mt-1">{vnd(p.priceVnd)}</div>
                {busy === p.yen && <div className="text-[11px]" style={muted}>Đang tạo mã…</div>}
              </button>
            );
          })}
        </div>
        {config && !config.yenPacks.length && <p className="text-xs" style={muted}>Chưa tải được bảng giá, thử tải lại trang.</p>}
        {config && !config.bank && <p className="text-xs text-rose-500">Admin chưa cài tài khoản nhận tiền.</p>}
        <p className="text-[11px]" style={muted}>Giá tiền Việt theo tỉ giá Yên hôm nay. Bấm một gói là có mã QR ngay bên dưới.</p>

        {current && config && (current.status === 'pending' || current.status === 'approved') &&
          <PaymentBox topup={current} bank={config.bank} busy={!!busy} onCancel={current.status === 'pending' ? () => { void cancel(current); setShownId(null); } : undefined} />}

        <TopupHistory topups={topups} onPick={t => setShownId(t.id)} />
      </section>
    </div>
  );
}
