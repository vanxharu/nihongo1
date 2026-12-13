import React, { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from '../ui/Toasts';
import { DEFAULT_ACTIVITY_SETTINGS, type ActivitySettings } from '../../data/activity';

const btn = 'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40';
const input = 'px-2 py-1 border border-slate-200 rounded-lg text-sm w-28';

/** Admin: số học viên VIP hiển thị trên tab Nâng cấp (số thật + phần cộng thêm), bật/tắt thông báo nổi. */
export default function ActivityAdminPanel() {
  const { billing } = useAuth();
  const [s, setS] = useState<ActivitySettings>(DEFAULT_ACTIVITY_SETTINGS);
  const [real, setReal] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void billing('/api/admin/activity').then(r => { if (r.success) { setS(r.settings); setReal(r.realCount); } else toast(r.error || 'Lỗi'); }); }, []);

  const save = async () => {
    setBusy(true);
    const r = await billing('/api/admin/activity', s);
    setBusy(false);
    if (r.success) { setS(r.settings); setReal(r.realCount); toast('Đã lưu ✓'); } else toast(r.error || 'Lỗi');
  };
  const shown = Math.max(0, (real ?? 0) + (Number(s.vipCountOffset) || 0));
  const check = (key: 'showVipCount' | 'vipToasts' | 'levelToasts' | 'rankToasts' | 'overtakeAlerts', label: string) => (
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={s[key]} onChange={e => setS({ ...s, [key]: e.target.checked })} />{label}</label>
  );

  return (
    <div className="space-y-4 max-w-2xl">
      <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <h2 className="font-black text-slate-800">Số học viên VIP</h2>
        <p className="text-sm text-slate-600">Số VIP thật (đang còn hạn): <b>{real ?? '…'}</b></p>
        <label className="flex flex-wrap items-center gap-2 text-sm">Cộng thêm khi hiển thị
          <input type="number" className={input} value={s.vipCountOffset} onChange={e => setS({ ...s, vipCountOffset: Math.round(Number(e.target.value) || 0) })} />
          <span className="text-slate-500">(số âm để trừ)</span>
        </label>
        <p className="text-sm">Học viên sẽ thấy: <b>"Đã có {shown.toLocaleString('vi-VN')} học viên nâng cấp VIP"</b></p>
        {check('showVipCount', 'Hiện dòng này trên tab Nâng cấp VIP')}
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <h2 className="font-black text-slate-800">Thông báo nổi</h2>
        <p className="text-xs text-slate-500">Tên được che bớt (vd "Minh T***"). Học viên tắt "Hiện tên tôi trong thông báo" thì hiện "Một học viên".</p>
        {check('vipToasts', 'Báo khi có người nâng cấp VIP')}
        {check('levelToasts', 'Báo khi có người lên cấp')}
        <label className="flex flex-wrap items-center gap-2 text-sm">Chỉ báo từ cấp
          <input type="number" min={1} className={input} value={s.levelMin} onChange={e => setS({ ...s, levelMin: Math.max(1, Math.round(Number(e.target.value) || 1)) })} />
          <span className="text-slate-500">trở lên</span>
        </label>
        {check('rankToasts', 'Báo khi có người lên top 1-3 bảng xếp hạng tuần')}
        {check('overtakeAlerts', 'Báo riêng cho học viên khi bị người khác vượt trên bảng tuần')}
      </section>

      <button type="button" disabled={busy} onClick={save} className={`${btn} bg-indigo-600 text-white`}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
    </div>
  );
}
