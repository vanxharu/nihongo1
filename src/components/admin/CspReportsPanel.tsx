import { useEffect, useState } from 'react';

type Row = { directive: string; blocked: string; page: string; count: number; lastSeen: string };

/** Admin: CSP violations collected while the policy is report-only (grouped by directive, blocked origin, page). */
export default function CspReportsPanel() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    fetch('/api/admin/csp-reports').then(r => r.json().then(d => r.ok ? setRows(d.reports || []) : setError(d.error || `Lỗi ${r.status}`))).catch(() => setError('Chưa tải được báo cáo CSP.'));
  }, []);
  return <section className="mt-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
    <h2 className="text-sm font-bold text-slate-900">Vi phạm CSP (chế độ chỉ ghi nhận)</h2>
    <p className="mt-1 text-xs text-slate-500">Trình duyệt báo lại các nguồn mà chính sách bảo mật nội dung sẽ chặn nếu bật chế độ chặn thật. Danh sách rỗng sau thời gian dùng đủ tính năng là điều kiện để bật chặn.</p>
    {error && <p role="alert" className="mt-2 text-xs text-rose-600">{error}</p>}
    {rows && !rows.length && <p className="mt-3 text-xs text-emerald-700">Chưa có vi phạm nào.</p>}
    {!!rows?.length && <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-xs">
      <thead className="text-slate-500"><tr><th className="py-1 pr-3">Chỉ thị</th><th className="pr-3">Nguồn bị chặn</th><th className="pr-3">Trang</th><th className="pr-3">Số lần</th><th>Lần cuối</th></tr></thead>
      <tbody>{rows.map(r => <tr key={`${r.directive}|${r.blocked}|${r.page}`} className="border-t border-slate-100"><td className="py-1 pr-3 font-mono">{r.directive}</td><td className="pr-3 font-mono break-all">{r.blocked}</td><td className="pr-3">{r.page}</td><td className="pr-3">{r.count}</td><td>{new Date(r.lastSeen).toLocaleString('vi-VN')}</td></tr>)}</tbody>
    </table></div>}
  </section>;
}
