import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Gift, Users, Wallet, Landmark } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from '../ui/Toasts';
import { VIETQR_BANKS } from '../../data/vietqrBanks';
import type { AffiliateSettings, BankInfo } from '../../data/affiliate';
import { vnd } from './payment';

type Payout = { id: string; amountVnd: number; status: 'pending' | 'paid' | 'rejected' | 'cancelled'; bankName: string; bankAccount: string; accountName: string; createdAt: string; decidedAt: string | null; note: string };
type Me = {
  code: string; settings: AffiliateSettings; balanceVnd: number; earnedVnd: number; paidVnd: number; bank: BankInfo | null; referredBy: boolean; refereePercent: number;
  friends: { name: string; at: string; earnedVnd: number }[]; friendCount: number; payingCount: number;
  history: { amountVnd: number; baseVnd: number; fromName: string; at: string }[]; payouts: Payout[];
};
const card = { background: 'var(--ui-surface)', border: '1px solid var(--ui-line)', color: 'var(--ui-ink)' };
const primary = { background: 'var(--ui-primary)', color: 'var(--ui-on-primary)' };
const muted = { color: 'var(--ui-muted)' };
const field = { background: 'var(--ui-soft)', border: '1px solid var(--ui-line)', color: 'var(--ui-ink)' };
const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');
const STATUS: Record<Payout['status'], [string, string]> = { pending: ['Chờ chuyển', '#d97706'], paid: ['Đã chuyển', 'var(--ui-success)'], rejected: ['Từ chối, đã hoàn', '#e11d48'], cancelled: ['Đã huỷ', 'var(--ui-muted)'] };

/** Tab Giới thiệu bạn bè (/gioi-thieu): link giới thiệu, hoa hồng, rút về ngân hàng. */
export default function AffiliatePage({ onOpenAuth }: { onOpenAuth?: () => void }) {
  const { dbUser, billing } = useAuth();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [form, setForm] = useState({ bankBin: '', bankName: '', bankAccount: '', accountName: '', amountVnd: 0 });
  const load = async () => {
    const r = await billing('/api/affiliate/me');
    if (!r.success) return setError(r.error || 'Không tải được.');
    setMe(r); setError('');
    setForm(f => ({ ...f, ...(r.bank && !f.bankAccount && { bankBin: r.bank.bankBin || '', bankName: r.bank.bankName, bankAccount: r.bank.bankAccount, accountName: r.bank.accountName }), amountVnd: Math.floor(r.balanceVnd / 1000) * 1000 }));
  };
  useEffect(() => { if (dbUser?.uid) void load(); }, [dbUser?.uid]);

  if (!dbUser?.uid) return (
    <div className="max-w-xl mx-auto p-6 text-center space-y-3">
      <Gift className="w-10 h-10 mx-auto" style={{ color: 'var(--ui-primary)' }} />
      <p className="font-bold">Đăng nhập để lấy link giới thiệu và nhận hoa hồng.</p>
      <button type="button" onClick={onOpenAuth} className="px-4 py-2 rounded-xl font-bold cursor-pointer" style={primary}>Đăng nhập</button>
    </div>
  );
  if (!me) return <div className="max-w-3xl mx-auto p-6 text-center text-sm" style={muted}>{error || 'Đang tải…'}</div>;

  const s = me.settings;
  const link = `${window.location.origin}/?ref=${me.code}`;
  const copy = async (text: string) => { try { await navigator.clipboard.writeText(text); toast('Đã sao chép'); } catch { toast(text); } };
  const share = async () => {
    const text = `Học tiếng Nhật trên NihonGo! Đăng ký qua link này${s.refereePercent ? ` để được giảm ${s.refereePercent}% lần mua VIP đầu` : ''}:`;
    if (navigator.share) { try { await navigator.share({ title: 'NihonGo!', text, url: link }); return; } catch { /* huỷ chia sẻ */ } }
    void copy(`${text} ${link}`);
  };
  const pending = me.payouts.find(p => p.status === 'pending');
  const canWithdraw = s.enabled && !pending && me.balanceVnd >= s.minWithdrawVnd;
  const withdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('withdraw');
    const r = await billing('/api/affiliate/withdraw', form);
    setBusy('');
    toast(r.success ? 'Đã gửi yêu cầu rút. Admin chuyển khoản xong sẽ cập nhật ở đây.' : r.error || 'Không gửi được.');
    if (r.success) void load();
  };
  const cancel = async (p: Payout) => {
    setBusy(p.id);
    const r = await billing(`/api/affiliate/payouts/${encodeURIComponent(p.id)}/cancel`, {});
    setBusy('');
    if (!r.success) toast(r.error || 'Không huỷ được.');
    void load();
  };
  const set = (patch: Partial<typeof form>) => setForm(f => ({ ...f, ...patch }));

  return (
    <div className="max-w-3xl mx-auto p-4 space-y-4">
      <section className="rounded-2xl p-4 space-y-3" style={card}>
        <h1 className="text-lg font-black flex items-center gap-2"><Gift className="w-5 h-5" style={{ color: 'var(--ui-primary)' }} /> Giới thiệu bạn bè</h1>
        {!s.enabled && <p className="text-sm font-bold" style={{ color: '#d97706' }}>Chương trình đang tạm dừng: chưa cộng hoa hồng mới. Số dư hiện có vẫn rút được khi chương trình chạy lại.</p>}
        <ul className="text-sm space-y-1" style={muted}>
          <li>• Bạn nhận <b style={{ color: 'var(--ui-ink)' }}>{s.percent}%</b> mọi khoản bạn bè nạp tiền hoặc mua VIP bằng chuyển khoản trong <b style={{ color: 'var(--ui-ink)' }}>{s.months} tháng</b> kể từ khi họ đăng ký.</li>
          {s.refereePercent > 0 && <li>• Bạn bè được giảm <b style={{ color: 'var(--ui-ink)' }}>{s.refereePercent}%</b> lần mua VIP đầu tiên.</li>}
          <li>• Hoa hồng tính bằng ₫, đủ <b style={{ color: 'var(--ui-ink)' }}>{vnd(s.minWithdrawVnd)}</b> là rút về tài khoản ngân hàng.</li>
          <li>• Chỉ áp dụng cho tài khoản mới đăng ký qua link của bạn (mở link rồi đăng ký / đăng nhập trong 7 ngày đầu).</li>
        </ul>
        <div className="flex flex-wrap items-center gap-2">
          <code className="flex-1 min-w-0 truncate px-3 py-2 rounded-lg text-sm font-bold" style={field}>{link}</code>
          <button type="button" onClick={() => copy(link)} className="px-3 py-2 rounded-lg text-xs font-bold cursor-pointer inline-flex items-center gap-1" style={primary}><Copy className="w-4 h-4" /> Sao chép</button>
          <button type="button" onClick={share} className="px-3 py-2 rounded-lg text-xs font-bold cursor-pointer" style={{ background: 'var(--ui-soft)' }}>Chia sẻ</button>
        </div>
        <p className="text-xs" style={muted}>Mã giới thiệu: <b>{me.code}</b>. Dùng được với mọi trang, vd <code>/nang-cap?ref={me.code}</code>.</p>
        {me.refereePercent > 0 && <p className="text-xs font-bold" style={{ color: 'var(--ui-success)' }}>Bạn được bạn bè giới thiệu: giảm {me.refereePercent}% lần mua VIP đầu. <Link to="/nang-cap" className="underline">Xem gói VIP</Link></p>}
      </section>

      <section className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {[['Số dư hoa hồng', vnd(me.balanceVnd), Wallet], ['Tổng đã nhận', vnd(me.earnedVnd), Gift], ['Đã rút', vnd(me.paidVnd), Landmark], ['Bạn đã mời', `${me.friendCount} (${me.payingCount} đã thanh toán)`, Users]].map(([label, value, Icon]: any) => (
          <div key={label} className="rounded-2xl p-3" style={card}>
            <div className="text-xs flex items-center gap-1" style={muted}><Icon className="w-3.5 h-3.5" /> {label}</div>
            <div className="text-base font-black mt-1">{value}</div>
          </div>
        ))}
      </section>

      <section className="rounded-2xl p-4 space-y-3" style={card}>
        <h2 className="text-base font-black flex items-center gap-2"><Landmark className="w-5 h-5" /> Rút về ngân hàng</h2>
        {pending ? <p className="text-sm">Đang chờ admin chuyển <b>{vnd(pending.amountVnd)}</b> vào {pending.bankName} {pending.bankAccount}.{' '}
            <button type="button" disabled={!!busy} onClick={() => cancel(pending)} className="underline cursor-pointer disabled:opacity-40">Huỷ yêu cầu</button></p>
          : me.balanceVnd < s.minWithdrawVnd ? <p className="text-sm" style={muted}>Cần thêm {vnd(s.minWithdrawVnd - me.balanceVnd)} nữa để rút (tối thiểu {vnd(s.minWithdrawVnd)}).</p>
          : null}
        {canWithdraw && (
          <form onSubmit={withdraw} className="grid sm:grid-cols-2 gap-2">
            <select value={form.bankBin} onChange={e => { const b = VIETQR_BANKS.find(x => x.bin === e.target.value); set({ bankBin: e.target.value, bankName: b?.name || form.bankName }); }} required
              className="px-3 py-2 rounded-lg text-sm" style={field} aria-label="Ngân hàng">
              <option value="">Chọn ngân hàng</option>
              {VIETQR_BANKS.map(b => <option key={b.bin} value={b.bin}>{b.name}</option>)}
            </select>
            <input value={form.bankAccount} onChange={e => set({ bankAccount: e.target.value.replace(/\s+/g, '') })} placeholder="Số tài khoản" inputMode="numeric" required className="px-3 py-2 rounded-lg text-sm" style={field} />
            <input value={form.accountName} onChange={e => set({ accountName: e.target.value.toUpperCase() })} placeholder="Tên chủ tài khoản (không dấu)" required className="px-3 py-2 rounded-lg text-sm uppercase" style={field} />
            <input type="number" min={s.minWithdrawVnd} max={me.balanceVnd} step={1000} value={form.amountVnd || ''} onChange={e => set({ amountVnd: Math.round(Number(e.target.value) || 0) })} aria-label="Số tiền rút" className="px-3 py-2 rounded-lg text-sm font-bold" style={field} />
            <button type="submit" disabled={!!busy} className="sm:col-span-2 py-2 rounded-lg text-sm font-bold cursor-pointer disabled:opacity-40" style={primary}>{busy === 'withdraw' ? 'Đang gửi…' : `Rút ${vnd(form.amountVnd || 0)}`}</button>
          </form>
        )}
        {me.payouts.length > 0 && (
          <ul className="text-sm divide-y" style={{ borderColor: 'var(--ui-line)' }}>
            {me.payouts.map(p => (
              <li key={p.id} className="py-2 flex flex-wrap gap-x-3 items-center">
                <b>{vnd(p.amountVnd)}</b><span style={muted}>{p.bankName} {p.bankAccount}</span><span style={muted}>{day(p.createdAt)}</span>
                <span className="ml-auto font-bold" style={{ color: STATUS[p.status][1] }}>{STATUS[p.status][0]}</span>
                {p.note && <span className="w-full text-xs" style={muted}>Ghi chú: {p.note}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl p-4 space-y-2" style={card}>
        <h2 className="text-base font-black">Hoa hồng gần đây</h2>
        {me.history.length ? (
          <ul className="text-sm divide-y" style={{ borderColor: 'var(--ui-line)' }}>
            {me.history.map((h, i) => <li key={i} className="py-2 flex gap-3"><b style={{ color: 'var(--ui-success)' }}>+{vnd(h.amountVnd)}</b><span style={muted}>{h.fromName} thanh toán {vnd(h.baseVnd)}</span><span className="ml-auto" style={muted}>{day(h.at)}</span></li>)}
          </ul>
        ) : <p className="text-sm" style={muted}>Chưa có. Gửi link cho bạn bè để bắt đầu nhé.</p>}
        {me.friends.length > 0 && <>
          <h3 className="text-sm font-black pt-2">Bạn đã mời</h3>
          <ul className="text-sm divide-y" style={{ borderColor: 'var(--ui-line)' }}>
            {me.friends.map((f, i) => <li key={i} className="py-1.5 flex gap-3"><span>{f.name}</span><span style={muted}>{day(f.at)}</span><span className="ml-auto" style={muted}>{f.earnedVnd ? `+${vnd(f.earnedVnd)}` : 'chưa thanh toán'}</span></li>)}
          </ul>
        </>}
      </section>
    </div>
  );
}
