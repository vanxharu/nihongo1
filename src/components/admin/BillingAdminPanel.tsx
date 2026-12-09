import React, { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from '../ui/Toasts';
import MailTemplatesPanel from './MailTemplatesPanel';

type Topup = { id: string; uid: string; email: string; name: string; amountVnd: number; code: string; status: string; createdAt: string; decidedBy?: string };
const vnd = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;
const btn = 'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40';

/** Admin: duyệt nạp tiền, gửi mail khuyến mãi, sửa mẫu mail. */
type Section = 'topups' | 'templates' | 'promo';
export default function BillingAdminPanel({ section: fixed }: { section?: Section }) {
  const { billing } = useAuth();
  const [section, setSection] = useState<Section>(fixed ?? 'topups');
  const [status, setStatus] = useState('pending');
  const [rows, setRows] = useState<Topup[]>([]);
  const [busy, setBusy] = useState('');
  const [promo, setPromo] = useState({ subject: '', content: '' });
  const [nextOffset, setNextOffset] = useState<number | null>(null);

  const load = async () => {
    const r = await billing(`/api/admin/topups?status=${status}`);
    if (r.success) setRows(r.topups); else toast(r.error || 'Không tải được.');
  };
  useEffect(() => { if (section === 'topups') void load(); }, [status, section]);

  const decide = async (t: Topup, approve: boolean) => {
    if (!window.confirm(`${approve ? 'Duyệt cộng' : 'Từ chối'} ${vnd(t.amountVnd)} cho ${t.email} (mã ${t.code})?`)) return;
    setBusy(t.id);
    const r = await billing(`/api/admin/topups/${t.id}/decide`, { approve });
    setBusy('');
    toast(r.success ? `${approve ? 'Đã cộng tiền' : 'Đã từ chối'}${r.mailed ? ' · đã gửi mail' : ' · chưa gửi được mail'}` : r.error || 'Lỗi');
    void load();
  };
  const sendPromo = async (test: boolean, offset = 0) => {
    if (!test && !offset && !window.confirm('Gửi mail khuyến mãi cho tất cả học viên chưa huỷ nhận mail?')) return;
    setBusy('promo');
    const r = await billing('/api/admin/email/promo', { ...promo, test, offset });
    setBusy('');
    if (!test) setNextOffset(r.success ? r.nextOffset ?? null : offset || null);
    toast(r.success ? `Đã gửi ${r.sent} mail${test ? ' thử' : ` (đến người thứ ${r.nextOffset ?? r.total}/${r.total})`}` : r.error || 'Lỗi gửi mail');
  };

  const tab = (id: typeof section, label: string) => (
    <button type="button" onClick={() => setSection(id)} className={`${btn} ${section === id ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{label}</button>
  );
  return (
    <div className="space-y-3">
      {!fixed && <div className="flex gap-2 flex-wrap">{tab('topups', 'Nạp tiền')}{tab('templates', 'Mẫu mail')}{tab('promo', 'Gửi khuyến mãi')}</div>}

      {section === 'topups' && (
        <div className="bg-white rounded-xl border border-slate-100 p-3 space-y-2">
          <div className="flex gap-2 items-center text-xs">
            {['pending', 'approved', 'rejected'].map(s => (
              <button key={s} type="button" onClick={() => setStatus(s)} className={`${btn} ${status === s ? 'bg-slate-800 text-white' : 'bg-slate-100'}`}>{s === 'pending' ? 'Chờ duyệt' : s === 'approved' ? 'Đã duyệt' : 'Từ chối'}</button>
            ))}
            <button type="button" onClick={load} className="ml-auto underline text-slate-500">Tải lại</button>
          </div>
          <p className="text-[11px] text-slate-500">Mở app ngân hàng, tìm khoản chuyển có đúng <b>nội dung (mã)</b> và <b>số tiền</b>, rồi bấm Duyệt. Ví được cộng và học viên nhận mail.</p>
          {!rows.length && <p className="text-sm text-slate-400 py-4 text-center">Không có yêu cầu.</p>}
          {rows.map(t => (
            <div key={t.id} className="flex flex-wrap items-center gap-2 py-2 border-t border-slate-100 text-sm">
              <span className="font-mono font-bold text-indigo-700">{t.code}</span>
              <span className="font-bold">{vnd(t.amountVnd)}</span>
              <span className="text-slate-600 truncate max-w-[220px]">{t.name} · {t.email}</span>
              <span className="text-xs text-slate-400">{new Date(t.createdAt).toLocaleString('vi-VN')}</span>
              {t.decidedBy && <span className="text-xs text-slate-400">bởi {t.decidedBy}</span>}
              {t.status === 'pending' && <span className="ml-auto flex gap-2">
                <button type="button" disabled={!!busy} onClick={() => decide(t, true)} className={`${btn} bg-emerald-600 text-white`}>Duyệt</button>
                <button type="button" disabled={!!busy} onClick={() => decide(t, false)} className={`${btn} bg-rose-100 text-rose-700`}>Từ chối</button>
              </span>}
            </div>
          ))}
        </div>
      )}

      {section === 'templates' && <MailTemplatesPanel />}

      {section === 'promo' && (
        <div className="bg-white rounded-xl border border-slate-100 p-3 space-y-2">
          <p className="text-[11px] text-slate-500">Nội dung điền vào mẫu "Khuyến mãi" (sửa khung, ngôn ngữ, nút bấm ở tab Mẫu mail) qua biến {'{subject}'} và {'{content}'}. Dùng được {'{user}'}, {'{balance}'} ngay trong nội dung mẫu. Mỗi lần bấm gửi tối đa 300 mail; còn nữa thì bấm "Gửi tiếp".</p>
          <input value={promo.subject} onChange={e => setPromo({ ...promo, subject: e.target.value })} placeholder="Tiêu đề, vd: Giảm 30% gói VIP năm" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" maxLength={150} />
          <textarea value={promo.content} onChange={e => setPromo({ ...promo, content: e.target.value })} placeholder="Nội dung (dòng trống = đoạn mới, **đậm**, - gạch đầu dòng)" rows={7} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" maxLength={5000} />
          <div className="flex gap-2">
            <button type="button" disabled={!!busy || !promo.subject || !promo.content} onClick={() => sendPromo(true)} className={`${btn} bg-slate-100`}>Gửi thử cho tôi</button>
            <button type="button" disabled={!!busy || !promo.subject || !promo.content} onClick={() => sendPromo(false)} className={`${btn} bg-indigo-600 text-white`}>Gửi tất cả học viên</button>
            {nextOffset !== null && <button type="button" disabled={!!busy} onClick={() => sendPromo(false, nextOffset)} className={`${btn} bg-amber-500 text-white`}>Gửi tiếp từ người thứ {nextOffset + 1}</button>}
          </div>
        </div>
      )}
    </div>
  );
}
