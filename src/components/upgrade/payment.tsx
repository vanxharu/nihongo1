import React, { useEffect, useRef, useState } from 'react';
import { Copy, Download, X, Loader2, CheckCircle2, ChevronDown } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from '../ui/Toasts';
import { findBank } from '../../data/vietqrBanks';
import type { VipPlanId, TopupPurpose, VipSale } from '../../data/vip';

// Dùng chung cho tab Nâng cấp VIP và tab Nạp tiền: tải cấu hình thanh toán, danh sách yêu cầu nạp (tự cập nhật), khung QR, lịch sử.
export type Topup = {
  id: string; amountVnd: number; code: string; status: 'pending' | 'approved' | 'rejected' | 'cancelled'; createdAt: string; qr?: string | null;
  purpose?: TopupPurpose; plan?: VipPlanId; planLabel?: string; planPriceVnd?: number; vipActivated?: boolean; yen?: number; bonusYen?: number; couponCode?: string; listVnd?: number;
};
export type Bank = { bankId: string; account: string; accountName: string } | null;
export type BillingConfig = { bank: Bank; sale: VipSale; rate: number; yenPacks: { yen: number; bonus: number; priceVnd: number }[] };

export const vnd = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;
export const yen = (n: number) => `¥${n.toLocaleString('ja-JP')}`;
const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');
const soft = { background: 'var(--ui-soft)' };
const muted = { color: 'var(--ui-muted)' };
const POLL_MS = 5000;

export const purposeText = (t: Topup) => t.purpose === 'vip' ? `VIP ${t.planLabel || ''}${t.couponCode ? ` · mã ${t.couponCode}` : ''}`.trim() : t.yen ? `${yen(t.yen)}${t.bonusYen ? ` + ${yen(t.bonusYen)}` : ''}` : 'Nạp Yên';
const STATUS: Record<Topup['status'], [string, string]> = { approved: ['Đã cộng', 'var(--ui-success)'], rejected: ['Từ chối', '#e11d48'], cancelled: ['Đã huỷ', 'var(--ui-muted)'], pending: ['Chờ duyệt', '#d97706'] };

export function useBillingConfig() {
  const [config, setConfig] = useState<BillingConfig | null>(null);
  useEffect(() => {
    fetch('/api/billing/config').then(r => r.json()).then(d => setConfig({ bank: d.bank || null, sale: d.sale || null, rate: Number(d.rate) || 170, yenPacks: d.yenPacks || [] }))
      .catch(() => setConfig({ bank: null, sale: null, rate: 170, yenPacks: [] }));
  }, []);
  return config;
}

/**
 * Yêu cầu nạp của học viên. Khi còn mã chờ duyệt thì hỏi lại server mỗi 5 giây (chỉ lúc tab đang mở),
 * số dư / VIP trong app tự cập nhật theo, và báo khi một mã vừa được duyệt.
 */
export function useTopups() {
  const { dbUser, billing } = useAuth();
  const [topups, setTopups] = useState<Topup[]>([]);
  const prev = useRef<Record<string, string>>({});
  const load = async () => {
    const r = await billing('/api/billing/topups');
    if (!r.success) return;
    for (const t of r.topups as Topup[]) {
      if (prev.current[t.id] === 'pending' && t.status === 'approved') toast(t.vipActivated ? `Đã kích hoạt VIP ${t.planLabel || ''} 👑` : `Đã cộng tiền vào ví (${purposeText(t)}) 🎉`);
      if (prev.current[t.id] === 'pending' && t.status === 'rejected') toast(`Mã ${t.code} chưa được duyệt. Kiểm tra mail để biết thêm.`);
    }
    prev.current = Object.fromEntries((r.topups as Topup[]).map(t => [t.id, t.status]));
    setTopups(r.topups);
  };
  useEffect(() => { if (dbUser?.uid) void load(); }, [dbUser?.uid]);
  const waiting = topups.some(t => t.status === 'pending');
  useEffect(() => {
    if (!waiting) return;
    const id = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, POLL_MS);
    return () => window.clearInterval(id);
  }, [waiting]);
  const create = async (body: { purpose: TopupPurpose; plan?: VipPlanId; amountVnd?: number; yen?: number; coupon?: string }) => {
    const r = await billing('/api/billing/topup', body);
    if (!r.success) toast(r.error || 'Không tạo được mã.');
    void load();
    return r.success ? r.topup as Topup : null;
  };
  const cancel = async (t: Topup, quiet = false) => {
    const r = await billing(`/api/billing/topups/${t.id}/cancel`, {});
    if (!quiet) toast(r.success ? 'Đã huỷ mã chuyển khoản' : r.error || 'Không huỷ được.');
    void load();
    return !!r.success;
  };
  return { topups, load, create, cancel };
}

function CopyRow({ label, value, shown, big }: { label: string; value: string; shown?: React.ReactNode; big?: boolean }) {
  return (
    <div className="flex items-center gap-2 py-1">
      <span className="text-xs w-24 shrink-0" style={muted}>{label}</span>
      <span className={`flex-1 min-w-0 truncate font-bold ${big ? 'text-base font-black' : 'text-sm'}`} style={big ? { color: 'var(--ui-primary)' } : undefined}>{shown ?? value}</span>
      <button type="button" aria-label={`Chép ${label.toLowerCase()}`} onClick={() => { void navigator.clipboard?.writeText(value); toast(`Đã chép ${label.toLowerCase()}`); }}
        className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer" style={{ background: 'var(--ui-surface)', border: '1px solid var(--ui-line)' }}>
        <Copy className="w-3.5 h-3.5" /> Chép
      </button>
    </div>
  );
}

/** Khung chuyển khoản: QR (lưu được về máy), nút chép từng dòng, trạng thái tự cập nhật, huỷ mã. */
export function PaymentBox({ topup, bank, onCancel, busy }: { topup: Topup; bank: Bank; onCancel?: () => void; busy?: boolean }) {
  if (!bank) return <p className="text-xs text-rose-500">Admin chưa cài tài khoản nhận tiền.</p>;
  const b = findBank(bank.bankId);
  const done = topup.status === 'approved';
  return (
    <div className="rounded-xl p-3 space-y-3" style={soft}>
      <div className="flex items-center gap-2 text-sm font-bold" role="status" aria-live="polite">
        {done
          ? <><CheckCircle2 className="w-5 h-5" style={{ color: 'var(--ui-success)' }} /> {topup.vipActivated ? `Đã kích hoạt VIP ${topup.planLabel || ''} 👑` : 'Đã cộng tiền vào ví 🎉'}</>
          : <><Loader2 className="w-4 h-4 animate-spin" style={{ color: '#d97706' }} /> Đang chờ xác nhận chuyển khoản. Trang tự cập nhật, bạn không cần tải lại.</>}
      </div>
      {!done && (
        <div className="flex flex-col sm:flex-row gap-4 items-center">
          {topup.qr && (
            <div className="flex flex-col items-center gap-2 shrink-0">
              <img src={topup.qr} alt="Mã VietQR chuyển khoản" width={200} height={200} className="rounded-lg bg-white" />
              <a href={`/api/billing/qr?amount=${topup.amountVnd}&code=${topup.code}`} download={`QR-${topup.code}.png`}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold" style={{ background: 'var(--ui-primary)', color: 'var(--ui-on-primary)' }}>
                <Download className="w-3.5 h-3.5" /> Lưu ảnh QR
              </a>
            </div>
          )}
          <div className="flex-1 w-full min-w-0">
            <div className="flex items-center gap-2 py-1">
              <span className="text-xs w-24 shrink-0" style={muted}>Ngân hàng</span>
              <span className="inline-flex items-center gap-1.5 text-sm font-bold">{b ? <><img src={b.logo} alt="" className="h-5 w-12 object-contain bg-white rounded" />{b.name}</> : <span className="uppercase">{bank.bankId}</span>}</span>
            </div>
            <CopyRow label="Số tài khoản" value={bank.account} />
            {bank.accountName && <div className="flex items-center gap-2 py-1"><span className="text-xs w-24 shrink-0" style={muted}>Chủ tài khoản</span><span className="text-sm font-bold">{bank.accountName}</span></div>}
            <CopyRow label="Số tiền" value={String(topup.amountVnd)} shown={vnd(topup.amountVnd)} />
            <CopyRow label="Nội dung" value={topup.code} big />
            <p className="text-[11px] pt-1" style={muted}>Quét QR bằng app ngân hàng hoặc chép từng dòng. Ghi đúng nội dung để được cộng nhanh.</p>
            {onCancel && <button type="button" disabled={busy} onClick={onCancel} className="mt-1 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40" style={{ color: '#e11d48' }}><X className="w-3.5 h-3.5" /> Huỷ mã này</button>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Lịch sử nạp, thu gọn mặc định. */
export function TopupHistory({ topups, onPick }: { topups: Topup[]; onPick?: (t: Topup) => void }) {
  if (!topups.length) return null;
  return (
    <details className="group text-xs rounded-xl px-3 py-2" style={soft}>
      <summary className="cursor-pointer font-bold flex items-center gap-1 list-none">
        <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" /> Lịch sử nạp ({topups.length})
      </summary>
      <div className="mt-2 space-y-1">
        {topups.map(t => (
          <button key={t.id} type="button" onClick={() => onPick?.(t)} className="w-full flex justify-between gap-2 py-1 border-b cursor-pointer text-left" style={{ borderColor: 'var(--ui-line)' }}>
            <span>{day(t.createdAt)} · {t.code} · {purposeText(t)}</span>
            <span>{vnd(t.amountVnd)} · <b style={{ color: STATUS[t.status]?.[1] }}>{t.status === 'approved' && t.vipActivated ? 'Đã kích hoạt VIP' : STATUS[t.status]?.[0] || t.status}</b></span>
          </button>
        ))}
      </div>
    </details>
  );
}
