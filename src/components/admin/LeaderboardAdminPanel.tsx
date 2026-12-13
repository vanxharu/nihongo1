import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from '../ui/Toasts';
import { lastSeenText } from '../../data/leaderboard';

type Row = { uid: string; name: string; email: string; xp: number; weekXp: number; monthXp: number; streak: number; lastSeenAt: string | null; hidden: boolean };
type SortKey = 'weekXp' | 'monthXp' | 'xp' | 'streak' | 'lastSeenAt';
const btn = 'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40';
const input = 'px-2 py-1 border border-slate-200 rounded-lg text-sm w-28';
const blank = { weekXp: '', monthXp: '', xp: '', lastSeenAt: '', hide: '' as '' | 'hide' | 'show' };

/** Admin: xem toàn bộ dữ liệu xếp hạng, chọn nhiều học viên và sửa EXP tuần/tháng/tổng, giờ online, ẩn/hiện cùng lúc. */
export default function LeaderboardAdminPanel() {
  const { billing } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [period, setPeriod] = useState({ week: '', month: '' });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('weekXp');
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const r = await billing('/api/admin/leaderboard');
    if (r.success) { setRows(r.users); setPeriod({ week: r.week, month: r.month }); } else toast(r.error || 'Lỗi');
  };
  useEffect(() => { void load(); }, []);

  const shown = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('vi');
    return rows
      .filter(r => !q || `${r.name} ${r.email}`.toLocaleLowerCase('vi').includes(q))
      .sort((a, b) => sort === 'lastSeenAt' ? String(b.lastSeenAt || '').localeCompare(String(a.lastSeenAt || '')) : b[sort] - a[sort]);
  }, [rows, query, sort]);
  const allPicked = shown.length > 0 && shown.every(r => picked.has(r.uid));
  const toggle = (uid: string) => setPicked(p => { const n = new Set(p); n.has(uid) ? n.delete(uid) : n.add(uid); return n; });
  const toggleAll = () => setPicked(p => { const n = new Set(p); shown.forEach(r => allPicked ? n.delete(r.uid) : n.add(r.uid)); return n; });

  const apply = async () => {
    const set: Record<string, unknown> = {};
    for (const k of ['weekXp', 'monthXp', 'xp'] as const) if (form[k] !== '') set[k] = Number(form[k]);
    if (form.lastSeenAt) set.lastSeenAt = new Date(form.lastSeenAt).toISOString();
    if (form.hide) set.hideFromLeaderboard = form.hide === 'hide';
    if (!Object.keys(set).length) return toast('Nhập ít nhất một giá trị để sửa.');
    setBusy(true);
    const r = await billing('/api/admin/leaderboard/bulk', { uids: [...picked], set });
    setBusy(false);
    toast(r.success ? `Đã cập nhật ${r.updated} học viên` : r.error || 'Lỗi');
    if (r.success) { setForm(blank); void load(); }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-black">Bảng xếp hạng</h2>
          <p className="text-xs text-slate-500">Tuần {period.week} · Tháng {period.month}. Thưởng top được phát tự động khi kỳ kết thúc. Streak không sửa ở đây vì nó luôn tính lại từ ngày học.</p>
        </div>
        <div className="flex gap-2 items-center">
          <input className={input + ' w-48'} placeholder="Tìm tên / email" value={query} onChange={e => setQuery(e.target.value)} />
          <select className={input} value={sort} onChange={e => setSort(e.target.value as SortKey)} aria-label="Sắp xếp">
            <option value="weekXp">EXP tuần</option><option value="monthXp">EXP tháng</option><option value="xp">Tổng EXP</option><option value="streak">Streak</option><option value="lastSeenAt">Online gần nhất</option>
          </select>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 p-3 flex flex-wrap items-end gap-3 text-xs">
        <b className="self-center">Đã chọn {picked.size}:</b>
        <label className="flex flex-col gap-1">EXP tuần<input className={input} type="number" min={0} value={form.weekXp} onChange={e => setForm({ ...form, weekXp: e.target.value })} /></label>
        <label className="flex flex-col gap-1">EXP tháng<input className={input} type="number" min={0} value={form.monthXp} onChange={e => setForm({ ...form, monthXp: e.target.value })} /></label>
        <label className="flex flex-col gap-1">Tổng EXP<input className={input} type="number" min={0} value={form.xp} onChange={e => setForm({ ...form, xp: e.target.value })} /></label>
        <label className="flex flex-col gap-1">Online gần nhất<input className={input + ' w-48'} type="datetime-local" value={form.lastSeenAt} onChange={e => setForm({ ...form, lastSeenAt: e.target.value })} /></label>
        <label className="flex flex-col gap-1">Hiển thị
          <select className={input} value={form.hide} onChange={e => setForm({ ...form, hide: e.target.value as typeof form.hide })}>
            <option value="">Giữ nguyên</option><option value="hide">Ẩn khỏi bảng</option><option value="show">Hiện trên bảng</option>
          </select>
        </label>
        <button type="button" className={btn + ' bg-amber-500 text-white'} disabled={busy || !picked.size} onClick={apply}>Áp dụng cho {picked.size} người</button>
        <span className="text-slate-400">Ô để trống thì giữ nguyên.</span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="p-2"><input type="checkbox" checked={allPicked} onChange={toggleAll} aria-label="Chọn tất cả" /></th>
              <th className="p-2 text-left">Học viên</th><th className="p-2 text-right">EXP tuần</th><th className="p-2 text-right">EXP tháng</th>
              <th className="p-2 text-right">Tổng EXP</th><th className="p-2 text-right">Streak</th><th className="p-2 text-left">Online gần nhất</th><th className="p-2">Bảng</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(r => (
              <tr key={r.uid} className="border-t border-slate-100">
                <td className="p-2 text-center"><input type="checkbox" checked={picked.has(r.uid)} onChange={() => toggle(r.uid)} aria-label={`Chọn ${r.name}`} /></td>
                <td className="p-2"><div className="font-semibold">{r.name}</div><div className="text-[11px] text-slate-400">{r.email}</div></td>
                <td className="p-2 text-right tabular-nums">{r.weekXp.toLocaleString('vi-VN')}</td>
                <td className="p-2 text-right tabular-nums">{r.monthXp.toLocaleString('vi-VN')}</td>
                <td className="p-2 text-right tabular-nums">{r.xp.toLocaleString('vi-VN')}</td>
                <td className="p-2 text-right tabular-nums">{r.streak}</td>
                <td className="p-2 text-xs">{lastSeenText(r.lastSeenAt)}</td>
                <td className="p-2 text-center text-xs">{r.hidden ? 'Ẩn' : 'Hiện'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
