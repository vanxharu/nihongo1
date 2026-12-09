import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { SHOP_ITEMS, COSMETIC_SLOTS, MAX_STREAK_FREEZES, HINT_PRICE, CosmeticSlot } from '../../data/shop';
import { useMoney, setCurrency } from '../../utils/money';
import { toast } from '../ui/Toasts';

export const openShop = () => window.dispatchEvent(new Event('nihongo:open-shop'));

/** Nút số dư gọn: bấm mở cửa hàng. */
export function WalletChip({ yen, className = '' }: { yen: number; className?: string }) {
  const { format } = useMoney();
  return (
    <button type="button" onClick={openShop} title="Cửa hàng" className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold cursor-pointer ${className}`}
      style={{ background: 'rgba(52,211,153,0.12)', color: '#6ee7b7' }}>
      💴 {format(yen || 0)}
    </button>
  );
}

/** Nút gợi ý tốn Yên: trừ tiền trên server rồi mới gọi onUse. Khách chưa đăng nhập không thấy nút. */
export function HintButton({ onUse, disabled, label = 'Gợi ý', className = 'inline-flex items-center gap-1 text-slate-400 hover:text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed' }: { onUse: () => void; disabled?: boolean; label?: string; className?: string }) {
  const { dbUser, shop } = useAuth();
  const { format } = useMoney();
  const [busy, setBusy] = useState(false);
  if (!dbUser) return null;
  const poor = (dbUser.coins || 0) < HINT_PRICE;
  return (
    <button type="button" disabled={disabled || busy || poor} title={poor ? `Cần ${format(HINT_PRICE)}` : undefined} className={className}
      onClick={async () => { setBusy(true); const err = await shop('hint'); setBusy(false); if (err) toast(err); else onUse(); }}>
      💡 {label} · {format(HINT_PRICE)}
    </button>
  );
}

/** Cửa hàng Yên: đóng băng chuỗi và đồ trang trí. Mở bằng sự kiện 'nihongo:open-shop'. */
export default function YenShop() {
  const { dbUser, shop } = useAuth();
  const { currency, format } = useMoney();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<CosmeticSlot>('frame');
  const [busy, setBusy] = useState('');
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener('nihongo:open-shop', on);
    return () => window.removeEventListener('nihongo:open-shop', on);
  }, []);
  if (!open) return null;

  const coins = dbUser?.coins || 0, freezes = dbUser?.streakFreezes || 0;
  const owned = dbUser?.ownedItems || [], equipped = dbUser?.equipped || {};
  const run = async (id: string, equip?: string, done?: string) => {
    setBusy(id + (equip ?? ''));
    const err = await shop(id, equip);
    setBusy('');
    toast(err || done || 'Đã mua ✓');
  };
  const freeze = SHOP_ITEMS.find(i => i.kind === 'freeze')!;

  return (
    <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setOpen(false)}>
      <div role="dialog" aria-label="Cửa hàng" onClick={e => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[85vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-4 space-y-3"
        style={{ background: 'var(--ui-surface)', color: 'var(--ui-ink)', border: '1px solid var(--ui-line)' }}>
        <div className="flex items-center gap-2">
          <h2 className="text-base font-black flex-1">Cửa hàng · <span style={{ color: 'var(--ui-success)' }}>{format(coins)}</span></h2>
          <div className="flex rounded-lg overflow-hidden text-[11px] font-bold" style={{ border: '1px solid var(--ui-line)' }}>
            {(['JPY', 'VND'] as const).map(c => (
              <button key={c} type="button" onClick={() => setCurrency(c)} className="px-2 py-1 cursor-pointer"
                style={currency === c ? { background: 'var(--ui-primary)', color: 'var(--ui-on-primary)' } : undefined}>{c === 'JPY' ? '¥' : '₫'}</button>
            ))}
          </div>
          <button type="button" aria-label="Đóng" onClick={() => setOpen(false)} className="p-1 cursor-pointer" style={{ color: 'var(--ui-muted)' }}><X size={18} /></button>
        </div>
        {!dbUser && <p className="text-xs" style={{ color: 'var(--ui-muted)' }}>Đăng nhập để kiếm và tiêu tiền.</p>}
        <p className="text-[11px]" style={{ color: 'var(--ui-muted)' }}>Kiếm tiền: đủ 50 XP/ngày {format(100)} · lên cấp {format(300)} · chuỗi 7 ngày {format(500)} · chuỗi 30 ngày {format(2000)}</p>

        <div className="flex items-center gap-3 p-3 rounded-xl" style={{ background: 'var(--ui-soft)' }}>
          <span className="text-2xl">{freeze.icon}</span>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold">{freeze.name} <span className="font-normal text-xs" style={{ color: 'var(--ui-muted)' }}>{freezes}/{MAX_STREAK_FREEZES}</span></div>
            <div className="text-[11px]" style={{ color: 'var(--ui-muted)' }}>Tự giữ chuỗi khi bạn lỡ 1 ngày.</div>
          </div>
          <button type="button" disabled={!dbUser || !!busy || freezes >= MAX_STREAK_FREEZES || coins < freeze.price} onClick={() => run(freeze.id)}
            className="px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ background: 'var(--ui-primary)', color: 'var(--ui-on-primary)' }}>{format(freeze.price)}</button>
        </div>

        <div className="flex gap-1 p-0.5 rounded-lg text-xs font-bold" style={{ background: 'var(--ui-soft)' }}>
          {COSMETIC_SLOTS.map(s => (
            <button key={s.slot} type="button" onClick={() => setTab(s.slot)} className="flex-1 py-1.5 rounded-md cursor-pointer"
              style={tab === s.slot ? { background: 'var(--ui-surface)', color: 'var(--ui-primary)' } : { color: 'var(--ui-muted)' }}>{s.label}</button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {SHOP_ITEMS.filter(i => i.kind === tab).map(item => {
            const has = owned.includes(item.id), on = equipped[tab] === item.id;
            return (
              <button key={item.id} type="button" disabled={!dbUser || !!busy || (!has && coins < item.price)}
                onClick={() => has ? run(on ? '' : item.id, tab, on ? 'Đã tháo' : 'Đã dùng ✓') : run(item.id)}
                className={`yen-preview-${item.id} p-2 rounded-xl text-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed`}
                style={{ background: 'var(--ui-soft)', border: `2px solid ${on ? 'var(--ui-primary)' : 'transparent'}` }}>
                <div className="text-2xl">{item.icon}</div>
                <div className="text-[11px] font-bold truncate">{item.name}</div>
                <div className="text-[10px]" style={{ color: on ? 'var(--ui-primary)' : 'var(--ui-muted)' }}>{on ? 'Đang dùng' : has ? 'Dùng' : format(item.price)}</div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
