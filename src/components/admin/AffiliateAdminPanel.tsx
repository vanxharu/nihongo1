import React, { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from '../ui/Toasts';
import type { AffiliateSettings } from '../../data/affiliate';

type Status = 'pending' | 'paid' | 'rejected' | 'cancelled';
type Payout = { id: string; uid: string; name: string; email: string; amountVnd: number; bankName: string; bankBin?: string; bankAccount: string; accountName: string; status: Status; createdAt: string; decidedAt?: string; decidedBy?: string; note?: string };
type Affiliate = { uid: string; name?: string; email?: string; refCode?: string; affBalanceVnd?: number; affEarnedVnd?: number; affPaidVnd?: number };
const btn = 'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40';
const input = 'px-2 py-1 border border-slate-200 rounded-lg text-sm';
const vnd = (n = 0) => `${n.toLocaleString('vi-VN')} ₫`;
const when = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const LABEL: Record<Status, string> = { pending: 'Chờ chuyển', paid: 'Đã trả', rejected: 'Từ chối', cancelled: 'Học viên huỷ' };
/** QR VietQR để admin quét bằng app ngân hàng (chỉ khi học viên chọn ngân hàng từ danh sách). */
const payQr = (p: Payout) => p.bankBin ? `https://img.vietqr.io/image/${p.bankBin}-${encodeURIComponent(p.bankAccount)}-compact2.png?amount=${p.amountVnd}&addInfo=${encodeURIComponent('NihonGo hoa hong')}&accountName=${encodeURIComponent(p.accountName)}` : null;

/** Admin: cấu hình chương trình giới thiệu, duyệt yêu cầu rút hoa hồng, xem người giới thiệu nhiều nhất. */
export default function AffiliateAdminPanel() {
  const { billing } = useAuth();
  const [status, setStatus] = useState<Status>('pending');
  const [settings, setSettings] = useState<AffiliateSettings | null>(null);
  const [rows, setRows] = useState<Payout[]>([]);
  const [top, setTop] = useState<Affiliate[]>([]);
  const [busy, setBusy] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [qr, setQr] = useState<string | null>(null);
  const load = async (st = status) => {
    const r = await billing(`/api/admin/affiliate?status=${st}`);
    if (!r.success) return toast(r.error || 'Lỗi');
    setSettings(s => s || r.settings); setRows(r.payouts); setTop(r.affiliates);
  };
  useEffect(() => { void load(status); }, [status]);

  const save = async () => {
    if (!settings) return;
    setBusy('settings');
    const r = await billing('/api/admin/affiliate/settings', settings);
    setBusy('');
    toast(r.success ? 'Đã lưu cấu hình' : r.error || 'Lỗi');
    if (r.success) setSettings(r.settings);
  };
  const decide = async (p: Payout, approve: boolean) => {
    setBusy(p.id);
    const r = await billing(`/api/admin/affiliate/payouts/${encodeURIComponent(p.id)}/decide`, { approve, note: notes[p.id] || '' });
    setBusy('');
    toast(r.success ? (approve ? 'Đã đánh dấu đã trả' : 'Đã từ chối, hoàn số dư cho học viên') : r.error || 'Lỗi');
    void load();
  };
  const set = (patch: Partial<AffiliateSettings>) => setSettings(s => s && { ...s, ...patch });
  const num = (k: keyof AffiliateSettings) => (e: React.ChangeEvent<HTMLInputElement>) => set({ [k]: Number(e.target.value) || 0 } as Partial<AffiliateSettings>);

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-xl border border-slate-100 p-3 space-y-2 text-sm">
        <div className="font-bold">Cấu hình giới thiệu bạn bè</div>
        <p className="text-[11px] text-slate-500">Mọi học viên có link <code>/?ref=MÃ</code> ở tab Giới thiệu bạn bè. Chỉ tài khoản mới (tạo trong 7 ngày, chưa từng có VIP hay thanh toán) gắn được link. Hoa hồng cộng khi bạn duyệt một khoản chuyển khoản của người được mời (nạp Yên hoặc mua VIP), tính trên số tiền thật đã chuyển; mua VIP bằng ví Yên không tính thêm. Ưu đãi người được mời không cộng dồn với sale hay mã giảm giá: hệ thống lấy giá rẻ nhất.</p>
        {settings ? (
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-1"><input type="checkbox" checked={settings.enabled} onChange={e => set({ enabled: e.target.checked })} /> Đang chạy</label>
            <label>Hoa hồng <input type="number" min={0} max={50} value={settings.percent} onChange={num('percent')} className={`${input} w-16`} /> %</label>
            <label>trong <input type="number" min={1} max={120} value={settings.months} onChange={num('months')} className={`${input} w-16`} /> tháng</label>
            <label>Rút tối thiểu <input type="number" min={10000} step={1000} value={settings.minWithdrawVnd} onChange={num('minWithdrawVnd')} className={`${input} w-28`} /> ₫</label>
            <label>Người được mời giảm <input type="number" min={0} max={50} value={settings.refereePercent} onChange={num('refereePercent')} className={`${input} w-16`} /> % VIP lần đầu</label>
            <button type="button" disabled={!!busy} onClick={save} className={`${btn} bg-emerald-600 text-white`}>{busy === 'settings' ? 'Đang lưu…' : 'Lưu'}</button>
          </div>
        ) : <p className="text-slate-400">Đang tải…</p>}
      </div>

      <div className="bg-white rounded-xl border border-slate-100 p-3 space-y-1">
        <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
          Yêu cầu rút hoa hồng
          <span className="flex gap-1 font-normal">
            {(Object.keys(LABEL) as Status[]).map(s => <button key={s} type="button" onClick={() => setStatus(s)} className={`${btn} ${status === s ? 'bg-indigo-600 text-white' : 'bg-slate-100'}`}>{LABEL[s]}</button>)}
          </span>
          <button type="button" onClick={() => load()} className="ml-auto text-xs underline text-slate-500 font-normal">Tải lại</button>
        </div>
        {!rows.length && <p className="text-sm text-slate-400 py-4 text-center">Không có yêu cầu.</p>}
        {rows.map(p => (
          <div key={p.id} className="py-2 border-t border-slate-100 text-sm space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <b className="text-base">{vnd(p.amountVnd)}</b>
              <span className="font-bold">{p.name}</span><span className="text-xs text-slate-500">{p.email}</span>
              <span className="text-xs text-slate-400">{when(p.createdAt)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span>{p.bankName}</span>
              <button type="button" onClick={() => { void navigator.clipboard?.writeText(p.bankAccount); toast('Đã chép số tài khoản'); }} className="font-mono font-bold text-indigo-700 cursor-pointer">{p.bankAccount}</button>
              <span className="font-bold">{p.accountName}</span>
              {status === 'pending' && payQr(p) && <button type="button" onClick={() => setQr(qr === p.id ? null : p.id)} className={`${btn} bg-slate-100`}>{qr === p.id ? 'Ẩn QR' : 'QR chuyển khoản'}</button>}
            </div>
            {qr === p.id && payQr(p) && <img src={payQr(p)!} alt="QR chuyển khoản" className="w-48 h-48 object-contain border border-slate-100 rounded-lg" />}
            {status === 'pending' ? (
              <div className="flex flex-wrap items-center gap-2">
                <input value={notes[p.id] || ''} onChange={e => setNotes(n => ({ ...n, [p.id]: e.target.value }))} maxLength={200} placeholder="Ghi chú cho học viên (không bắt buộc)" className={`${input} flex-1 min-w-[12rem]`} />
                <button type="button" disabled={busy === p.id} onClick={() => decide(p, true)} className={`${btn} bg-emerald-600 text-white`}>Đã chuyển khoản</button>
                <button type="button" disabled={busy === p.id} onClick={() => decide(p, false)} className={`${btn} bg-rose-100 text-rose-700`}>Từ chối</button>
              </div>
            ) : <div className="text-[11px] text-slate-400">{p.decidedAt && when(p.decidedAt)} · {p.decidedBy}{p.note ? ` · ${p.note}` : ''}</div>}
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-100 p-3 space-y-1">
        <div className="text-sm font-bold">Người giới thiệu có hoa hồng ({top.length})</div>
        {!top.length && <p className="text-sm text-slate-400 py-4 text-center">Chưa có ai nhận hoa hồng.</p>}
        {top.length > 0 && (
          <table className="w-full text-xs">
            <thead><tr className="text-left text-slate-500"><th className="py-1">Học viên</th><th>Mã</th><th className="text-right">Tổng nhận</th><th className="text-right">Đã rút</th><th className="text-right">Số dư</th></tr></thead>
            <tbody>
              {top.map(a => <tr key={a.uid} className="border-t border-slate-100"><td className="py-1"><b>{a.name}</b> <span className="text-slate-400">{a.email}</span></td><td className="font-mono">{a.refCode}</td><td className="text-right">{vnd(a.affEarnedVnd)}</td><td className="text-right">{vnd(a.affPaidVnd)}</td><td className="text-right font-bold">{vnd(a.affBalanceVnd)}</td></tr>)}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
