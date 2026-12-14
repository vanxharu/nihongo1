import React, { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from '../ui/Toasts';
import { MaintenanceFields, ChallengeFields, MAINT0, CHAL0, maintBody, chalBody, type MaintForm, type ChalForm } from './ModeFields';
import { type Maintenance, type MaintenanceState, vnWhen } from '../../data/maintenance';
import { type Challenge, type ChallengeState, cleanChallenge, frameName, goalText } from '../../data/challenges';

const btn = 'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40';
const card = 'bg-white border border-slate-200 rounded-2xl p-4 space-y-3 text-slate-800';
const STATE_LABEL: Record<ChallengeState, { text: string; cls: string }> = {
  upcoming: { text: 'Sắp bắt đầu', cls: 'bg-sky-100 text-sky-700' },
  active: { text: 'Đang chạy', cls: 'bg-emerald-100 text-emerald-700' },
  ended: { text: 'Đã kết thúc', cls: 'bg-slate-100 text-slate-500' },
};

/** Hai ô tick dùng chung: tự đăng bài từ mẫu và gửi mail. */
function AnnounceBox({ name, announce, mail, onChange }: { name: string; announce: boolean; mail: boolean; onChange: (v: { announce: boolean; mail: boolean }) => void }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      <label className="flex items-center gap-2"><input type="checkbox" checked={announce} onChange={e => onChange({ announce: e.target.checked, mail: e.target.checked && mail })} />Đăng thông báo từ mẫu "{name}" (ghim + cửa sổ, tự kết thúc khi hết giờ)</label>
      <label className={`flex items-center gap-2 ${announce ? '' : 'opacity-40'}`}><input type="checkbox" disabled={!announce} checked={mail} onChange={e => onChange({ announce, mail: e.target.checked })} />Gửi mail cho học viên</label>
    </div>
  );
}

/** Quản trị → Bảo trì & thử thách: bật/hẹn bảo trì, tạo / kết thúc thử thách. Cả hai đều tự đăng thông báo từ mẫu nếu tick. */
export default function MaintenanceChallengeAdminPanel() {
  const { billing } = useAuth();
  const [busy, setBusy] = useState(false);
  const [maint, setMaint] = useState<{ m: Maintenance | null; state: MaintenanceState } | null>(null);
  const [maintForm, setMaintForm] = useState<MaintForm>(MAINT0());
  const [maintPost, setMaintPost] = useState({ announce: true, mail: true });
  const [list, setList] = useState<(Challenge & { state: ChallengeState })[]>([]);
  const [chalForm, setChalForm] = useState<ChalForm>(CHAL0());
  const [chalPost, setChalPost] = useState({ announce: true, mail: true });

  const loadMaint = async () => { const r = await billing('/api/admin/maintenance'); if (r.success) setMaint({ m: r.maintenance, state: r.state }); };
  const loadList = async () => { const r = await billing('/api/admin/challenges'); if (r.success) setList(r.challenges); };
  useEffect(() => { void loadMaint(); void loadList(); }, []);

  const saveMaint = async () => {
    const b = maintBody(maintForm);
    const when = b.startsAt ? `từ ${vnWhen(b.startsAt)}` : 'ngay bây giờ';
    if (!window.confirm(`Bảo trì ${when} đến ${b.endsAt ? vnWhen(b.endsAt) : '?'}? Học viên sẽ chỉ thấy màn hình bảo trì trong lúc này.${maintPost.announce ? ` Đăng thông báo${maintPost.mail ? ' + gửi mail' : ''}.` : ''}`)) return;
    setBusy(true);
    const r = await billing('/api/admin/maintenance', { ...b, ...maintPost });
    setBusy(false);
    if (!r.success) return toast(r.error || 'Lỗi');
    toast(`Đã ${r.state === 'active' ? 'bật' : 'hẹn'} bảo trì ✓${r.announcementId ? ' · đã đăng thông báo' : ''}`);
    if (r.warn) toast(r.warn);
    await loadMaint();
  };
  const stopMaint = async () => {
    if (!window.confirm('Tắt bảo trì ngay? App mở lại cho mọi học viên, bài thông báo đi kèm tự ghi "(Đã xong)".')) return;
    setBusy(true);
    const r = await billing('/api/admin/maintenance', { on: false });
    setBusy(false);
    toast(r.success ? 'Đã tắt bảo trì ✓' : r.error || 'Lỗi');
    await loadMaint();
  };
  const createChal = async () => {
    const b = chalBody(chalForm), c = cleanChallenge(b);
    if ('error' in c) return toast(c.error);
    if (!window.confirm(`Tạo thử thách "${c.value.title}": ${goalText(c.value)} từ ${vnWhen(c.value.startsAt)} đến ${vnWhen(c.value.endsAt)}, thưởng khung "${frameName(c.value.frame)}"?${chalPost.announce ? ` Đăng thông báo${chalPost.mail ? ' + gửi mail' : ''}.` : ''}`)) return;
    setBusy(true);
    const r = await billing('/api/admin/challenges', { ...b, ...chalPost });
    setBusy(false);
    if (!r.success) return toast(r.error || 'Lỗi');
    toast(`Đã tạo thử thách ✓${r.challenge?.announcementId ? ' · đã đăng thông báo' : ''}`);
    if (r.warn) toast(r.warn);
    setChalForm(CHAL0());
    await loadList();
  };
  const endChal = async (c: Challenge & { state: ChallengeState }) => {
    if (!window.confirm(c.state === 'upcoming' ? `Huỷ thử thách "${c.title}" (chưa bắt đầu)?` : `Kết thúc sớm thử thách "${c.title}"? Ai đã hoàn thành vẫn giữ thưởng.`)) return;
    const r = await billing(`/api/admin/challenges/${encodeURIComponent(c.id)}/end`, {});
    toast(r.success ? (r.result === 'deleted' ? 'Đã huỷ ✓' : 'Đã kết thúc ✓') : r.error || 'Lỗi');
    await loadList();
  };

  const m = maint?.m, state = maint?.state || 'off';
  return (
    <div className="space-y-4 max-w-4xl">
      <section className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-black">🛠️ Chế độ bảo trì</h2>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${state === 'active' ? 'bg-amber-100 text-amber-700' : state === 'scheduled' ? 'bg-sky-100 text-sky-700' : 'bg-slate-100 text-slate-500'}`}>
            {state === 'active' ? 'Đang bảo trì' : state === 'scheduled' ? 'Đã hẹn' : 'Đang tắt'}
          </span>
        </div>
        {m && state !== 'off' && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-sm">
            <span>{state === 'active' ? 'Học viên đang thấy màn hình bảo trì' : 'Sẽ bảo trì'} từ <b>{vnWhen(m.startsAt)}</b> đến <b>{vnWhen(m.endsAt)}</b>{m.announcementId ? ' · có bài thông báo đi kèm' : ''}</span>
            <button type="button" disabled={busy} onClick={() => void stopMaint()} className={`${btn} bg-rose-600 text-white`}>{state === 'active' ? 'Tắt bảo trì ngay' : 'Huỷ lịch bảo trì'}</button>
          </div>
        )}
        <p className="text-xs text-slate-500">Trong giờ bảo trì học viên chỉ thấy màn hình Poko đang bảo trì (có đếm ngược), admin vẫn dùng app bình thường. Hết giờ app tự mở lại. Trước giờ bảo trì 24 tiếng, app hiện dải báo nhỏ.</p>
        <MaintenanceFields value={maintForm} onChange={setMaintForm} />
        <AnnounceBox name="Bảo trì hệ thống" {...maintPost} onChange={setMaintPost} />
        <button type="button" disabled={busy || !maintForm.endsAt} onClick={() => void saveMaint()} className={`${btn} bg-indigo-600 text-white`}>
          {busy ? 'Đang lưu…' : state === 'off' ? (maintForm.startsAt ? 'Hẹn bảo trì' : 'Bật bảo trì ngay') : 'Thay lịch bảo trì'}
        </button>
      </section>

      <section className={card}>
        <h2 className="font-black">🏆 Thử thách</h2>
        {list.length ? (
          <ul className="divide-y divide-slate-100">
            {list.map(c => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="text-lg">{c.emoji}</span>
                <span className="min-w-0 flex-1">
                  <b>{c.title}</b> <span className={`ml-1 rounded-full px-2 py-px text-[11px] font-bold ${STATE_LABEL[c.state].cls}`}>{STATE_LABEL[c.state].text}</span>
                  <span className="block text-xs text-slate-500">{goalText(c)} · {vnWhen(c.startsAt)} → {vnWhen(c.endsAt)} · khung "{frameName(c.frame)}" · <b>{c.done || 0}</b> người hoàn thành{c.announcementId ? ' · có bài thông báo' : ''}</span>
                </span>
                {c.state !== 'ended' && <button type="button" onClick={() => void endChal(c)} className={`${btn} text-rose-600 hover:bg-rose-50`}>{c.state === 'upcoming' ? 'Huỷ' : 'Kết thúc sớm'}</button>}
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-slate-500">Chưa có thử thách nào trong 30 ngày qua.</p>}
        <div className="rounded-xl border border-dashed border-slate-300 p-3 space-y-2">
          <div className="text-sm font-bold">Tạo thử thách mới</div>
          <ChallengeFields value={chalForm} onChange={setChalForm} />
          <p className="text-xs text-slate-500">EXP chỉ tính phần học được trong lúc thử thách chạy; ngày học và số đề tính theo ngày giờ Việt Nam. Học viên xem tiến độ ở trang chủ, đủ mục tiêu là tự nhận khung (tự đeo nếu chưa đeo khung nào) + huy hiệu trong hồ sơ.</p>
          <AnnounceBox name="Sự kiện / thử thách" {...chalPost} onChange={setChalPost} />
          <button type="button" disabled={busy || !chalForm.endsAt} onClick={() => void createChal()} className={`${btn} bg-indigo-600 text-white`}>{busy ? 'Đang tạo…' : 'Tạo thử thách'}</button>
        </div>
      </section>
    </div>
  );
}
