import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { SHOP_ITEMS, COSMETIC_SLOTS, MAX_STREAK_FREEZES, HINT_XP, itemYen, hintCost, type CosmeticSlot, type ShopItem, type PayWith } from '../../data/shop';
import { useMoney, setCurrency, compactNumber } from '../../utils/money';
import { toast } from '../ui/Toasts';

export const openShop = () => window.dispatchEvent(new Event('nihongo:open-shop'));

/** Nút số dư gọn (Yên nạp, kèm EXP nếu truyền points): bấm mở cửa hàng. */
export function WalletChip({ yen, points, className = '', compact = false }: { yen: number; points?: number; className?: string; compact?: boolean }) {
  const { format } = useMoney();
  const full = `${format(yen || 0)}${points !== undefined ? ` · ${(points || 0).toLocaleString('vi-VN')} EXP` : ''}`;
  return (
    <button type="button" onClick={openShop} title={`Cửa hàng: ${full}`} aria-label={`Cửa hàng: ${full}`}
      className={`inline-flex items-center gap-1 min-w-0 max-w-full px-2 py-0.5 rounded-full text-[11px] font-bold leading-5 whitespace-nowrap cursor-pointer ${className}`}
      style={{ background: 'var(--ui-success-soft)', color: 'var(--ui-success)' }}>
      <span aria-hidden="true">💴</span><span className="tabular-nums">{format(yen || 0, compact)}</span>
      {points !== undefined && <span className="inline-flex items-center gap-1 whitespace-nowrap" style={{ color: 'var(--ui-info)' }}><span aria-hidden="true">·</span><span aria-hidden="true">✨</span><span className="tabular-nums">{compact ? compactNumber(points || 0) : (points || 0).toLocaleString('vi-VN')}</span> EXP</span>}
    </button>
  );
}

const HINT_CONFIRM_KEY = 'nihongo_hint_paid_ok_v1';
const newRequestId = () => (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`).replace(/[^\w-]/g, '').slice(0, 64);

/**
 * Nút Gợi ý khi làm bài: dùng lượt trong gói; hết lượt thì tự trừ 50 EXP (Gợi ý không trừ Yên).
 * Lần đầu phải trả EXP sẽ hỏi xác nhận một lần (bấm thêm lần nữa), sau đó trừ luôn. Máy chủ trừ trước rồi mới gọi onUse,
 * mỗi lần bấm có mã riêng nên gửi lại khi rớt mạng không bị trừ hai lần. Khách chưa đăng nhập không thấy nút.
 */
export function HintButton({ onUse, disabled, label = 'Gợi ý', className = 'inline-flex items-center gap-1 text-slate-400 hover:text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed' }: { onUse: () => void; disabled?: boolean; label?: string; className?: string }) {
  const { dbUser, shop } = useAuth();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => { if (!confirming) return; const t = setTimeout(() => setConfirming(false), 5000); return () => clearTimeout(t); }, [confirming]);
  if (!dbUser) return null;
  const cost = hintCost(dbUser);
  const text = confirming ? `Bấm lần nữa để trừ ${cost.label}` : `${label} · ${cost.label}`;
  return (
    <button type="button" disabled={disabled || busy} aria-live="polite"
      title={cost.pay === 'credit' ? 'Dùng 1 lượt Gợi ý trong gói' : cost.pay ? `Hết lượt trong gói: trừ ${cost.label} cho 1 lần Gợi ý` : `Cần ${cost.label}: làm thêm bài để kiếm EXP, hoặc mua gói Gợi ý`}
      className={className} style={confirming ? { outline: '2px solid #f59e0b', outlineOffset: 2 } : undefined}
      onClick={async () => {
        if (cost.pay === null) { toast(`Cần ${cost.label} cho 1 lần Gợi ý (đang có ${(dbUser.xp || 0).toLocaleString('vi-VN')} EXP). Làm thêm bài để kiếm EXP, hoặc mua gói Gợi ý.`); openShop(); return; }
        let asked = false; try { asked = localStorage.getItem(HINT_CONFIRM_KEY) === '1'; } catch { /* trình duyệt chặn bộ nhớ */ }
        if (cost.pay !== 'credit' && !asked && !confirming) { setConfirming(true); return; }
        if (confirming) { try { localStorage.setItem(HINT_CONFIRM_KEY, '1'); } catch { /* bỏ qua */ } }
        setConfirming(false); setBusy(true);
        const id = newRequestId();
        let err = await shop('hint_auto', undefined, 'xp', id);
        if (err === 'Mất kết nối, thử lại sau.') err = await shop('hint_auto', undefined, 'xp', id); // cùng mã: không trừ hai lần
        setBusy(false);
        if (err) { toast(err); return; }
        if (cost.pay !== 'credit') toast(`💡 Đã trừ ${cost.label}`);
        onUse();
      }}>
      💡 {busy ? 'Đang mở gợi ý…' : text}
    </button>
  );
}

/** Cửa hàng: đồ mua bằng Yên nạp (giá ₫ quy ra Yên theo tỉ giá); gợi ý lẻ trả bằng EXP. Mở bằng sự kiện 'nihongo:open-shop'. */
export default function YenShop() {
  const { dbUser, shop } = useAuth();
  const { currency, format, rate } = useMoney();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<CosmeticSlot>('frame');
  const [busy, setBusy] = useState('');
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener('nihongo:open-shop', on);
    return () => window.removeEventListener('nihongo:open-shop', on);
  }, []);
  if (!open) return null;

  const coins = dbUser?.coins || 0, points = dbUser?.xp || 0, freezes = dbUser?.streakFreezes || 0, hints = dbUser?.hints || 0;
  const owned = dbUser?.ownedItems || [], equipped = dbUser?.equipped || {};
  const run = async (id: string, equip?: string, done?: string, pay?: PayWith) => {
    setBusy(id + (equip ?? '') + (pay ?? ''));
    const err = await shop(id, equip, pay);
    setBusy('');
    toast(err || done || 'Đã mua ✓');
  };
  const byId = (id: string) => SHOP_ITEMS.find(i => i.id === id)!;
  const yenOf = (item: ShopItem) => itemYen(item, rate);
  /** Hai nút giá: EXP và Yên (món nào không bán theo cách đó thì không có nút). */
  const PriceButtons = ({ item, blocked }: { item: ShopItem; blocked?: boolean }) => (
    <div className="flex gap-1 justify-center flex-wrap">
      {item.xp !== null && <button type="button" disabled={!dbUser || !!busy || blocked || points < item.xp} onClick={e => { e.stopPropagation(); run(item.id, undefined, undefined, 'xp'); }}
        className="px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed" style={{ background: '#6366f1', color: '#fff' }}>✨ {item.xp.toLocaleString('vi-VN')}</button>}
      {item.vnd !== null && <button type="button" disabled={!dbUser || !!busy || blocked || coins < (yenOf(item) ?? Infinity)} onClick={e => { e.stopPropagation(); run(item.id, undefined, undefined, 'yen'); }}
        title={`${item.vnd.toLocaleString('vi-VN')} ₫`}
        className="px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed" style={{ background: 'var(--ui-primary)', color: 'var(--ui-on-primary)' }}>💴 {format(yenOf(item)!)}</button>}
    </div>
  );
  const freeze = byId('streak_freeze'), pack = byId('hint_pack');

  return (
    <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setOpen(false)}>
      <div role="dialog" aria-label="Cửa hàng" onClick={e => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[85vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl p-4 space-y-3"
        style={{ background: 'var(--ui-surface)', color: 'var(--ui-ink)', border: '1px solid var(--ui-line)' }}>
        <div className="flex items-center gap-2">
          <h2 className="text-base font-black flex-1">Cửa hàng</h2>
          <div className="flex rounded-lg overflow-hidden text-[11px] font-bold" style={{ border: '1px solid var(--ui-line)' }}>
            {(['JPY', 'VND'] as const).map(c => (
              <button key={c} type="button" onClick={() => setCurrency(c)} className="px-2 py-1 cursor-pointer"
                style={currency === c ? { background: 'var(--ui-primary)', color: 'var(--ui-on-primary)' } : undefined}>{c === 'JPY' ? '¥' : '₫'}</button>
            ))}
          </div>
          <button type="button" aria-label="Đóng" onClick={() => setOpen(false)} className="p-1 cursor-pointer" style={{ color: 'var(--ui-muted)' }}><X size={18} /></button>
        </div>
        <div className="grid grid-cols-2 gap-2 text-center">
          <div className="p-2 rounded-xl" style={{ background: 'var(--ui-soft)' }}>
            <div className="text-[10px] font-bold" style={{ color: 'var(--ui-muted)' }}>EXP</div>
            <div className="text-sm font-black" style={{ color: '#6366f1' }}>✨ {points.toLocaleString('vi-VN')}</div>
          </div>
          <div className="p-2 rounded-xl" style={{ background: 'var(--ui-soft)' }}>
            <div className="text-[10px] font-bold" style={{ color: 'var(--ui-muted)' }}>Ví Yên (nạp)</div>
            <div className="text-sm font-black" style={{ color: 'var(--ui-success)' }}>💴 {format(coins)}</div>
          </div>
        </div>
        {!dbUser && <p className="text-xs" style={{ color: 'var(--ui-muted)' }}>Đăng nhập để dùng cửa hàng.</p>}
        <p className="text-[11px]" style={{ color: 'var(--ui-muted)' }}>Kiếm EXP: mỗi câu trắc nghiệm đúng +10 (level càng cao càng nhiều, tối đa +20) · combo 5 câu +5 · lên cấp +20 × cấp mới. Gợi ý lẻ trừ thẳng vào EXP nên level có thể giảm. Đồ trong cửa hàng mua bằng Yên, Yên chỉ có khi nạp tiền.</p>

        {[{ item: freeze, sub: `Tự giữ chuỗi khi bạn lỡ 1 ngày. Đang có ${freezes}/${MAX_STREAK_FREEZES}.`, blocked: freezes >= MAX_STREAK_FREEZES },
          { item: pack, sub: `Dùng cho nút 💡 trong bài tập. Đang có ${hints} lượt (hết lượt thì nút 💡 tự trừ ${HINT_XP} EXP mỗi lần).` }].map(({ item, sub, blocked }) => (
          <div key={item.id} className="flex items-center gap-3 p-3 rounded-xl" style={{ background: 'var(--ui-soft)' }}>
            <span className="text-2xl">{item.icon}</span>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold">{item.name}</div>
              <div className="text-[11px]" style={{ color: 'var(--ui-muted)' }}>{sub}</div>
            </div>
            <PriceButtons item={item} blocked={blocked} />
          </div>
        ))}

        <div className="flex gap-1 p-0.5 rounded-lg text-xs font-bold" style={{ background: 'var(--ui-soft)' }}>
          {COSMETIC_SLOTS.map(s => (
            <button key={s.slot} type="button" onClick={() => setTab(s.slot)} className="flex-1 py-1.5 rounded-md cursor-pointer"
              style={tab === s.slot ? { background: 'var(--ui-surface)', color: 'var(--ui-primary)' } : { color: 'var(--ui-muted)' }}>{s.label}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {SHOP_ITEMS.filter(i => i.kind === tab).map(item => {
            const has = owned.includes(item.id), on = equipped[tab] === item.id;
            // Khung thưởng bảng xếp hạng: không bán, chưa có thì hiện khóa kèm cách nhận.
            if (item.reward && !has) return (
              <div key={item.id} className={`yen-preview-${item.id} p-2 rounded-xl text-center space-y-1 opacity-60`} style={{ background: 'var(--ui-soft)', border: '2px solid transparent' }} title={`Không bán: dành cho ${item.reward} trên bảng xếp hạng`}>
                <div className="text-2xl">{item.icon}</div>
                <div className="text-[11px] font-bold truncate">{item.name}</div>
                <div className="px-2 py-1 text-[11px] font-bold" style={{ color: 'var(--ui-muted)' }}>🔒 {item.reward}</div>
              </div>
            );
            return (
              <div key={item.id} className={`yen-preview-${item.id} p-2 rounded-xl text-center space-y-1`}
                style={{ background: 'var(--ui-soft)', border: `2px solid ${on ? 'var(--ui-primary)' : 'transparent'}` }}>
                <div className="text-2xl">{item.icon}</div>
                <div className="text-[11px] font-bold truncate">{item.name}</div>
                {has
                  ? <button type="button" disabled={!!busy} onClick={() => run(on ? '' : item.id, tab, on ? 'Đã tháo' : 'Đã dùng ✓')}
                      className="px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer disabled:opacity-40" style={{ color: on ? 'var(--ui-primary)' : 'var(--ui-ink)', border: '1px solid var(--ui-line)' }}>{on ? 'Đang dùng · Tháo' : 'Dùng'}</button>
                  : <PriceButtons item={item} />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
