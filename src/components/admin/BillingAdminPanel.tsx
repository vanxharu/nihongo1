import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from '../ui/Toasts';
import MailTemplatesPanel from './MailTemplatesPanel';
import { salePromoText } from '../../data/vip';

type Topup = { id: string; uid: string; email: string; name: string; amountVnd: number; code: string; status: string; createdAt: string; decidedBy?: string; purpose?: 'vip' | 'yen'; planLabel?: string; planPriceVnd?: number; vipActivated?: boolean; yen?: number; bonusYen?: number; couponCode?: string };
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
  const [promo, setPromo] = useState({ subject: '', content: '', announce: true });
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  // Giảm giá VIP: mặc định 10% đến 23:59 hôm nay (giờ máy admin).
  const endOfToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T23:59`; };
  const [sale, setSale] = useState({ percent: 10, until: endOfToday() });
  const [saleNow, setSaleNow] = useState<{ percent: number; until: string } | null>(null);
  // Bật đợt giảm giá thì tự đăng thông báo mẫu Khuyến mãi VIP (bỏ chọn thì chỉ đổi giá).
  const [saleAnnounce, setSaleAnnounce] = useState(true);
  const loadSale = async () => {
    const r = await billing('/api/admin/vip-sale');
    const now = r.success && r.sale?.percent && new Date(r.sale.until).getTime() > Date.now() ? r.sale : null;
    if (r.success) setSaleNow(now);
    if (now) { const d = new Date(now.until); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); setSale({ percent: now.percent, until: d.toISOString().slice(0, 16) }); }
  };
  useEffect(() => { if (section === 'promo') void loadSale(); }, [section]);
  // Mail khuyến mãi tự động: mở đợt giảm giá, đếm ngược trước giờ kết thúc, mã coupon sắp hết suất.
  const [auto, setAuto] = useState<{ saleStart: boolean; saleHours: string; coupon: boolean; couponLeft: number } | null>(null);
  useEffect(() => {
    if (section !== 'promo') return;
    void billing('/api/admin/promo-mail').then(r => { if (r.success) setAuto({ ...r.settings, saleHours: r.settings.saleHours.join(', ') }); });
  }, [section]);
  const saveAuto = async () => {
    if (!auto) return;
    setBusy('auto');
    const r = await billing('/api/admin/promo-mail', { ...auto, saleHours: auto.saleHours });
    setBusy('');
    if (r.success) setAuto({ ...r.settings, saleHours: r.settings.saleHours.join(', ') });
    toast(r.success ? 'Đã lưu mail khuyến mãi tự động' : r.error || 'Lỗi');
  };
  // Đổi % hoặc hạn giảm giá: tiêu đề và nội dung mail khuyến mãi tự điền lại; admin vẫn sửa tay được sau đó.
  useEffect(() => { const d = new Date(sale.until); if (!isNaN(d.getTime())) setPromo(p => ({ ...p, ...salePromoText(sale.percent, d.toISOString()) })); }, [sale.percent, sale.until]);
  const saveSale = async (off: boolean) => {
    setBusy('sale');
    const r = await billing('/api/admin/vip-sale', off ? { percent: 0 } : { percent: sale.percent, until: new Date(sale.until).toISOString(), announce: saleAnnounce });
    setBusy('');
    toast(r.success ? (off ? 'Đã tắt giảm giá VIP · bài thông báo của đợt tự kết thúc' : `Đã bật giảm ${sale.percent}% VIP${r.announced ? ' · đã đăng thông báo' : ''}`) : r.error || 'Lỗi');
    void loadSale();
  };

  // Bấm nhanh qua các trạng thái: chỉ nhận kết quả của lần tải cuối.
  const loadId = useRef(0);
  const load = async () => {
    const id = ++loadId.current;
    const r = await billing(`/api/admin/topups?status=${status}`);
    if (id !== loadId.current) return;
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
    toast(r.success ? `Đã gửi ${r.sent} mail${test ? ' thử' : ` (đến người thứ ${r.nextOffset ?? r.total}/${r.total})`}${r.announced ? ' · đã đăng lên thông báo' : ''}` : r.error || 'Lỗi gửi mail');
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
            {['pending', 'approved', 'rejected', 'cancelled'].map(s => (
              <button key={s} type="button" onClick={() => setStatus(s)} className={`${btn} ${status === s ? 'bg-slate-800 text-white' : 'bg-slate-100'}`}>{s === 'pending' ? 'Chờ duyệt' : s === 'approved' ? 'Đã duyệt' : s === 'rejected' ? 'Từ chối' : 'Học viên huỷ'}</button>
            ))}
            <button type="button" onClick={load} className="ml-auto underline text-slate-500">Tải lại</button>
          </div>
          <p className="text-[11px] text-slate-500">Mở app ngân hàng, tìm khoản chuyển có đúng <b>nội dung (mã)</b> và <b>số tiền</b>, rồi bấm Duyệt. Ví được cộng và học viên nhận mail. Yêu cầu mục đích VIP: duyệt xong tự mua gói nếu ví đủ.</p>
          {!rows.length && <p className="text-sm text-slate-400 py-4 text-center">Không có yêu cầu.</p>}
          {rows.map(t => (
            <div key={t.id} className="flex flex-wrap items-center gap-2 py-2 border-t border-slate-100 text-sm">
              <span className="font-mono font-bold text-indigo-700">{t.code}</span>
              <span className="font-bold">{vnd(t.amountVnd)}</span>
              <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${t.purpose === 'vip' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>{t.purpose === 'vip' ? `VIP ${t.planLabel || ''}${t.planPriceVnd ? ` (giá ${vnd(t.planPriceVnd)})` : ''}${t.couponCode ? ` · mã ${t.couponCode}` : ''}${t.status === 'approved' ? (t.vipActivated ? ' · đã kích hoạt' : ' · chưa kích hoạt') : ''}` : t.yen ? `Gói ¥${t.yen}${t.bonusYen ? ` + tặng ¥${t.bonusYen}` : ''}` : 'Nạp Yên'}</span>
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
          <div className="font-bold text-sm">Giảm giá VIP</div>
          <p className="text-[11px] text-slate-500">Bật để trang Nâng cấp hiện giá giảm và tính tiền theo giá giảm cho mọi gói, tự hết lúc kết thúc. Mail mở bán và đếm ngược tự gửi theo phần Mail tự động bên dưới; vẫn có thể gửi tay mẫu "Giảm giá VIP" ở tab Mẫu mail.</p>
          <p className="text-xs font-bold" style={{ color: saleNow ? '#b45309' : '#64748b' }}>{saleNow ? `Đang giảm ${saleNow.percent}% đến ${new Date(saleNow.until).toLocaleString('vi-VN')}` : 'Không có đợt giảm giá nào đang chạy.'}</p>
          <div className="flex flex-wrap gap-2 items-center text-sm">
            <label>Giảm <input type="number" min={1} max={90} value={sale.percent} onChange={e => setSale({ ...sale, percent: Number(e.target.value) || 0 })} className="w-16 px-2 py-1 border border-slate-200 rounded-lg" /> %</label>
            <label>đến <input type="datetime-local" value={sale.until} onChange={e => setSale({ ...sale, until: e.target.value })} className="px-2 py-1 border border-slate-200 rounded-lg" /></label>
            <button type="button" disabled={!!busy || !sale.until} onClick={() => saveSale(false)} className={`${btn} bg-amber-500 text-white`}>Bật giảm giá</button>
            {saleNow && <button type="button" disabled={!!busy} onClick={() => saveSale(true)} className={`${btn} bg-slate-100`}>Tắt</button>}
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={saleAnnounce} onChange={e => setSaleAnnounce(e.target.checked)} />Đăng luôn thông báo (mẫu Khuyến mãi VIP: cửa sổ + bảng tin, ghim; hết đợt hoặc bấm Tắt thì bài tự bỏ ghim)</label>
          <hr className="border-slate-100" />
          <div className="font-bold text-sm">Mail tự động</div>
          <p className="text-[11px] text-slate-500">Gửi theo giờ thật của đợt giảm giá và số suất thật của mã, kiểm mỗi giờ. Mỗi học viên nhận mỗi mốc đúng một lần, bỏ qua ai đã huỷ nhận mail và VIP trọn đời. Kết quả từng đợt báo qua Telegram. Sửa nội dung ở tab Mẫu mail (nhóm Khuyến mãi).</p>
          {auto ? (
            <div className="space-y-1.5 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={auto.saleStart} onChange={e => setAuto({ ...auto, saleStart: e.target.checked })} /> Mail khi vừa bật đợt giảm giá</label>
              <label className="flex flex-wrap items-center gap-2">Đếm ngược: gửi khi còn <input value={auto.saleHours} onChange={e => setAuto({ ...auto, saleHours: e.target.value })} placeholder="24, 3" className="w-24 px-2 py-1 border border-slate-200 rounded-lg" /> giờ <span className="text-[11px] text-slate-400">(cách nhau dấu phẩy, để trống = tắt)</span></label>
              <label className="flex flex-wrap items-center gap-2"><input type="checkbox" checked={auto.coupon} onChange={e => setAuto({ ...auto, coupon: e.target.checked })} /> Mail khi mã coupon còn ≤ <input type="number" min={1} value={auto.couponLeft} onChange={e => setAuto({ ...auto, couponLeft: Number(e.target.value) || 1 })} className="w-20 px-2 py-1 border border-slate-200 rounded-lg" /> suất <span className="text-[11px] text-slate-400">(chỉ mã đã bật "Báo hết suất" ở tab Coupon)</span></label>
              <button type="button" disabled={!!busy} onClick={saveAuto} className={`${btn} bg-indigo-600 text-white`}>{busy === 'auto' ? 'Đang lưu…' : 'Lưu mail tự động'}</button>
            </div>
          ) : <p className="text-xs text-slate-400">Đang tải…</p>}
          <hr className="border-slate-100" />
          <p className="text-[11px] text-slate-500">Tiêu đề và nội dung tự điền theo % giảm và hạn ở trên (đổi % hoặc hạn là điền lại), bạn sửa tay thoải mái trước khi gửi. Nội dung điền vào mẫu "Khuyến mãi" (sửa khung, ngôn ngữ, nút bấm ở tab Mẫu mail) qua biến {'{subject}'} và {'{content}'}. Dùng được {'{user}'}, {'{balance}'} ngay trong nội dung mẫu. Mỗi lần bấm gửi tối đa 300 mail; còn nữa thì bấm "Gửi tiếp".</p>
          <input value={promo.subject} onChange={e => setPromo({ ...promo, subject: e.target.value })} placeholder="Tiêu đề, vd: Giảm 30% gói VIP năm" className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" maxLength={150} />
          <textarea value={promo.content} onChange={e => setPromo({ ...promo, content: e.target.value })} placeholder="Nội dung (dòng trống = đoạn mới, **đậm**, - gạch đầu dòng)" rows={7} className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm" maxLength={5000} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={promo.announce} onChange={e => setPromo({ ...promo, announce: e.target.checked })} />Đăng luôn lên Thông báo (cửa sổ khi mở web + bảng tin trang chủ)</label>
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
