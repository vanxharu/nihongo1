import React, { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from '../ui/Toasts';
import { VIP_PLANS, type VipPlanId } from '../../data/vip';
import type { Coupon } from '../../data/coupon';

type Row = Coupon & { text: string };
type Redemption = { uid: string; email: string; name: string; at: string; kind: string; plan?: string; priceVnd?: number; listVnd?: number; wallet?: boolean; giftYen?: number; giftVipDays?: number };
const btn = 'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40';
const input = 'px-2 py-1 border border-slate-200 rounded-lg text-sm';
const vnd = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;
const when = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
const blank = { code: '', kind: 'discount' as 'discount' | 'gift', off: 'percent' as 'percent' | 'amount', percent: 20, amountVnd: 10_000, plans: [] as VipPlanId[], giftYen: 100, giftVipDays: 0, maxUses: '', expiresAt: '', newUsersOnly: false, announce: false, note: '' };

/** Admin: tạo mã giảm giá VIP / mã quà tặng, bật tắt, xem ai đã dùng. */
export default function CouponAdminPanel() {
  const { billing } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [uses, setUses] = useState<Redemption[]>([]);
  const load = async () => { const r = await billing('/api/admin/coupons'); if (r.success) setRows(r.coupons); else toast(r.error || 'Lỗi'); };
  useEffect(() => { void load(); }, []);

  const create = async () => {
    setBusy('create');
    const f = form;
    const body = {
      code: f.code, kind: f.kind, note: f.note, newUsersOnly: f.newUsersOnly, announce: f.announce && f.maxUses !== '',
      maxUses: f.maxUses === '' ? null : Number(f.maxUses),
      expiresAt: f.expiresAt ? new Date(f.expiresAt).toISOString() : null,
      ...(f.kind === 'discount' ? { ...(f.off === 'percent' ? { percent: f.percent } : { amountVnd: f.amountVnd }), plans: f.plans } : { giftYen: f.giftYen, giftVipDays: f.giftVipDays }),
    };
    const r = await billing('/api/admin/coupons', body);
    setBusy('');
    toast(r.success ? `Đã tạo mã ${r.coupon.code}` : r.error || 'Lỗi');
    if (r.success) { setForm(blank); void load(); }
  };
  const update = async (c: Row, patch: Record<string, unknown>) => {
    setBusy(c.code);
    const r = await billing(`/api/admin/coupons/${encodeURIComponent(c.code)}`, patch);
    setBusy('');
    if (!r.success) toast(r.error || 'Lỗi');
    void load();
  };
  const showUses = async (code: string) => {
    if (open === code) return setOpen(null);
    setOpen(code); setUses([]);
    const r = await billing(`/api/admin/coupons/${encodeURIComponent(code)}/redemptions`);
    if (r.success) setUses(r.redemptions);
  };
  const set = (patch: Partial<typeof blank>) => setForm(f => ({ ...f, ...patch }));
  const status = (c: Row) => c.active === false ? ['Đã tắt', 'bg-slate-100 text-slate-500']
    : c.expiresAt && new Date(c.expiresAt).getTime() <= Date.now() ? ['Hết hạn', 'bg-slate-100 text-slate-500']
    : c.maxUses != null && (c.used || 0) >= c.maxUses ? ['Hết lượt', 'bg-slate-100 text-slate-500'] : ['Đang chạy', 'bg-emerald-100 text-emerald-800'];

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-xl border border-slate-100 p-3 space-y-2 text-sm">
        <div className="font-bold">Tạo mã mới</div>
        <p className="text-[11px] text-slate-500">Học viên nhập mã ở tab Nâng cấp VIP (hoặc mở link <code>/nang-cap?ma=MÃ</code>). Mỗi tài khoản dùng mỗi mã 1 lần. Mã giảm giá không cộng dồn với đợt Giảm giá VIP: hệ thống lấy giá rẻ hơn. Trả bằng chuyển khoản thì lượt được tính khi bạn duyệt.</p>
        <div className="flex flex-wrap items-center gap-2">
          <label>Mã <input value={form.code} onChange={e => set({ code: e.target.value.toUpperCase().replace(/\s+/g, '') })} maxLength={24} placeholder="TET2027" className={`${input} w-32 font-mono uppercase`} /></label>
          <button type="button" onClick={() => set({ code: randomCode() })} className={`${btn} bg-slate-100`}>Tạo ngẫu nhiên</button>
          <span className="flex gap-1">
            {(['discount', 'gift'] as const).map(k => <button key={k} type="button" onClick={() => set({ kind: k })} className={`${btn} ${form.kind === k ? 'bg-indigo-600 text-white' : 'bg-slate-100'}`}>{k === 'discount' ? 'Giảm giá VIP' : 'Quà tặng'}</button>)}
          </span>
        </div>
        {form.kind === 'discount' ? (
          <div className="flex flex-wrap items-center gap-2">
            <select value={form.off} onChange={e => set({ off: e.target.value as 'percent' | 'amount' })} className={input}><option value="percent">Giảm %</option><option value="amount">Giảm số tiền</option></select>
            {form.off === 'percent'
              ? <label><input type="number" min={1} max={90} value={form.percent} onChange={e => set({ percent: Number(e.target.value) || 0 })} className={`${input} w-16`} /> %</label>
              : <label><input type="number" min={1000} step={1000} value={form.amountVnd} onChange={e => set({ amountVnd: Number(e.target.value) || 0 })} className={`${input} w-28`} /> ₫</label>}
            <span className="text-xs text-slate-500">Áp cho:</span>
            {VIP_PLANS.map(p => (
              <label key={p.id} className="text-xs flex items-center gap-1"><input type="checkbox" checked={form.plans.includes(p.id)} onChange={e => set({ plans: e.target.checked ? [...form.plans, p.id] : form.plans.filter(x => x !== p.id) })} />{p.label}</label>
            ))}
            <span className="text-[11px] text-slate-400">(không tick = mọi gói)</span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <label>Tặng ¥ <input type="number" min={0} value={form.giftYen} onChange={e => set({ giftYen: Number(e.target.value) || 0 })} className={`${input} w-24`} /></label>
            <label>+ ngày VIP <input type="number" min={0} value={form.giftVipDays} onChange={e => set({ giftVipDays: Number(e.target.value) || 0 })} className={`${input} w-20`} /></label>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <label>Tổng lượt <input type="number" min={1} value={form.maxUses} onChange={e => set({ maxUses: e.target.value })} placeholder="không giới hạn" className={`${input} w-32`} /></label>
          <label>Hết hạn <input type="datetime-local" value={form.expiresAt} onChange={e => set({ expiresAt: e.target.value })} className={input} /></label>
          <label className="flex items-center gap-1"><input type="checkbox" checked={form.newUsersOnly} onChange={e => set({ newUsersOnly: e.target.checked })} /> Chỉ tài khoản chưa từng có VIP</label>
          <label className="flex items-center gap-1" title="Cần đặt Tổng lượt. Ngưỡng 'còn ≤ N suất' chỉnh ở Gửi khuyến mãi → Mail tự động."><input type="checkbox" checked={form.announce} disabled={form.maxUses === ''} onChange={e => set({ announce: e.target.checked })} /> Mail cho học viên khi sắp hết suất</label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input value={form.note} onChange={e => set({ note: e.target.value })} maxLength={200} placeholder="Ghi chú (chỉ admin thấy), vd: phát trên group Facebook" className={`${input} flex-1 min-w-[12rem]`} />
          <button type="button" disabled={!!busy || form.code.length < 3} onClick={create} className={`${btn} bg-emerald-600 text-white`}>{busy === 'create' ? 'Đang tạo…' : 'Tạo mã'}</button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-100 p-3 space-y-1">
        <div className="flex items-center text-sm font-bold">Danh sách mã ({rows.length})<button type="button" onClick={load} className="ml-auto text-xs underline text-slate-500 font-normal">Tải lại</button></div>
        {!rows.length && <p className="text-sm text-slate-400 py-4 text-center">Chưa có mã nào.</p>}
        {rows.map(c => {
          const [label, cls] = status(c);
          return (
            <div key={c.code} className="py-2 border-t border-slate-100 text-sm space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => { void navigator.clipboard?.writeText(c.code); toast('Đã chép mã'); }} className="font-mono font-bold text-indigo-700 cursor-pointer">{c.code}</button>
                <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${cls}`}>{label}</span>
                <span>{c.text}</span>
                {c.newUsersOnly && <span className="text-[11px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">User mới</span>}
                <span className="text-xs text-slate-500">Đã dùng {c.used || 0}{c.maxUses != null ? `/${c.maxUses}` : ''}{c.expiresAt ? ` · hạn ${when(c.expiresAt)}` : ''}</span>
                <span className="ml-auto flex gap-2">
                  <button type="button" onClick={() => showUses(c.code)} className={`${btn} bg-slate-100`}>{open === c.code ? 'Ẩn' : 'Ai đã dùng'}</button>
                  {c.maxUses != null && <button type="button" disabled={busy === c.code} onClick={() => update(c, { announce: !c.announce })} title="Gửi mail tự động cho học viên khi mã còn ít suất" className={`${btn} ${c.announce ? 'bg-amber-100 text-amber-800' : 'bg-slate-100'}`}>{c.announce ? '📣 Báo hết suất: bật' : 'Báo hết suất: tắt'}</button>}
                  <button type="button" disabled={busy === c.code} onClick={() => update(c, { active: c.active === false })} className={`${btn} ${c.active === false ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>{c.active === false ? 'Bật lại' : 'Tắt'}</button>
                </span>
              </div>
              {c.note && <div className="text-[11px] text-slate-400">{c.note}</div>}
              {open === c.code && (
                <div className="ml-2 text-xs space-y-0.5">
                  {!uses.length && <p className="text-slate-400">Chưa ai dùng.</p>}
                  {uses.map(u => (
                    <div key={u.uid} className="flex flex-wrap gap-2">
                      <span className="text-slate-400">{when(u.at)}</span><span className="font-bold">{u.name || u.email}</span><span className="text-slate-500">{u.email}</span>
                      <span>{u.kind === 'gift' ? [u.giftYen ? `¥${u.giftYen}` : '', u.giftVipDays ? `${u.giftVipDays} ngày VIP` : ''].filter(Boolean).join(' + ')
                        : `VIP ${VIP_PLANS.find(p => p.id === u.plan)?.label || u.plan || ''}${u.priceVnd ? ` giá ${vnd(u.priceVnd)}` : ''}${u.listVnd ? ` (gốc ${vnd(u.listVnd)})` : ''}${u.wallet ? ' · trả bằng ví' : ' · chuyển khoản'}`}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
