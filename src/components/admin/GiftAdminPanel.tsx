import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from '../ui/Toasts';
import ConfirmModal from '../ConfirmModal';
import { GIFTABLE_ITEMS, GIFT_LIMITS, MAX_GIFT_MESSAGE, cleanGift, giftLines, type Gift } from '../../data/gifts';

type Pick = { uid: string; email?: string; name?: string; username?: string; memberCode?: string; isVip?: boolean };
type Job = { id: string; target: 'one' | 'all'; recipient?: string; text: string; message?: string; by: string; createdAt: string; status: 'running' | 'done'; total?: number; given?: number; mailed?: number; mailFailed?: number; email?: boolean; announce?: boolean; announcementId?: string; running?: boolean };
type Run = { id: string; status: 'running' | 'done' | 'busy'; total: number; given: number; mailed: number; mailFailed: number; unfinished: number };

const btn = 'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40';
const input = 'px-2 py-1 border border-slate-200 rounded-lg text-sm';
const when = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const NUMS: { key: 'yen' | 'exp' | 'vipDays' | 'hints' | 'freezes'; label: string; icon: string }[] = [
  { key: 'yen', label: 'Yên vào ví', icon: '💴' }, { key: 'exp', label: 'EXP', icon: '⭐' }, { key: 'vipDays', label: 'Ngày VIP', icon: '👑' },
  { key: 'hints', label: 'Lượt Gợi ý', icon: '💡' }, { key: 'freezes', label: 'Đóng băng chuỗi', icon: '🧊' },
];
const blank = { yen: '', exp: '', vipDays: '', hints: '', freezes: '', vipLifetime: false, items: [] as string[] };

/** Admin: tặng quà (Yên, EXP, VIP, Gợi ý, Đóng băng, đồ trang trí) cho một học viên hoặc tất cả. */
export default function GiftAdminPanel() {
  const { billing } = useAuth();
  const [params] = useSearchParams();
  const [target, setTarget] = useState<'one' | 'all'>('one');
  const [people, setPeople] = useState<Pick[]>([]);
  const [q, setQ] = useState('');
  const [uid, setUid] = useState(params.get('uid') || '');
  const [form, setForm] = useState(blank);
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState(true);
  const [announce, setAnnounce] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [progress, setProgress] = useState<Run | null>(null);
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);

  const loadJobs = async () => { const r = await billing('/api/admin/gifts'); if (r.success) setJobs(r.gifts); };
  useEffect(() => {
    void billing('/api/admin/gifts/users').then(r => { if (r.success) setPeople(r.users); else toast(r.error || 'Không tải được học viên'); });
    void loadJobs();
  }, []);

  const gift: Gift | null = useMemo(() => {
    const r = cleanGift({ ...Object.fromEntries(NUMS.map(n => [n.key, Number(form[n.key]) || 0])), vipLifetime: form.vipLifetime, items: form.items });
    return 'gift' in r ? r.gift : null;
  }, [form]);
  const person = people.find(p => p.uid === uid);
  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return people.filter(p => [p.email, p.name, p.username, p.memberCode, p.uid].some(v => String(v || '').toLowerCase().includes(s))).slice(0, 8);
  }, [q, people]);
  const label = (p: Pick) => `${p.name || p.username || 'Học viên'}${p.email ? ` · ${p.email}` : ''}`;

  // Đợt tặng tất cả quá 50 giây: gọi chạy tiếp tới khi xong (đóng trang thì cron mỗi giờ chạy tiếp).
  const follow = async (run: Run) => {
    let r = run;
    setProgress(r);
    while (live.current && r.status !== 'done') {
      await new Promise(ok => setTimeout(ok, r.status === 'busy' ? 15_000 : 1_000));
      const next = await billing(`/api/admin/gifts/${encodeURIComponent(r.id)}/continue`, {});
      if (!next.success) { toast(next.error || 'Chạy tiếp lỗi, cron mỗi giờ sẽ chạy tiếp.'); break; }
      r = next; setProgress(r);
    }
    void loadJobs();
    return r;
  };

  const send = async () => {
    setConfirm(false);
    if (!gift) return;
    setBusy(true);
    const r = await billing('/api/admin/gifts', { target, uid: target === 'one' ? uid : undefined, gift, message, email, announce });
    if (!r.success) { setBusy(false); toast(r.error || 'Không tặng được'); return; }
    const done = await follow(r);
    setBusy(false);
    if (done.status === 'done') {
      toast(target === 'one' ? `Đã tặng quà${email ? ', đã gửi mail' : ''}` : `Đã tặng ${done.given} học viên${email ? `, gửi ${done.mailed} mail` : ''}`);
      setForm(blank); setMessage('');
    }
  };

  const setNum = (k: typeof NUMS[number]['key'], v: string) => setForm(f => ({ ...f, [k]: v.replace(/[^\d]/g, '') }));
  const canSend = !!gift && (target === 'all' || !!person) && !busy;

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-xl border border-slate-100 p-3 space-y-3 text-sm">
        <div className="font-bold">Tặng quà cho học viên</div>
        <div className="flex gap-1">
          {(['one', 'all'] as const).map(t => <button key={t} type="button" onClick={() => setTarget(t)} className={`${btn} ${target === t ? 'bg-indigo-600 text-white' : 'bg-slate-100'}`}>{t === 'one' ? 'Một học viên' : `Tất cả học viên (${people.length})`}</button>)}
        </div>

        {target === 'one' ? (
          <div className="space-y-1">
            {person
              ? <div className="flex items-center gap-2"><span className="font-semibold">🎯 {label(person)}</span>{person.memberCode && <span className="text-xs text-slate-400">UID {person.memberCode}</span>}<button type="button" onClick={() => { setUid(''); setQ(''); }} className={`${btn} bg-slate-100`}>Đổi</button></div>
              : <>
                <input value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm theo email, tên, tên đăng nhập hoặc UID" className={`${input} w-full`} />
                {matches.map(p => <button key={p.uid} type="button" onClick={() => { setUid(p.uid); setQ(''); }} className="block w-full text-left px-2 py-1 rounded hover:bg-slate-50 cursor-pointer">{label(p)}{p.isVip ? ' 👑' : ''}</button>)}
                {q && !matches.length && <p className="text-xs text-slate-400">Không tìm thấy.</p>}
              </>}
            <p className="text-[11px] text-slate-500">Học viên nhận mail riêng và thấy cửa sổ "Bạn vừa nhận quà" ở lần mở app kế tiếp.</p>
          </div>
        ) : (
          <p className="text-[11px] text-slate-500">Mọi học viên đang có tài khoản đều nhận quà. Mail gửi dần (mỗi lượt khoảng 50 giây, trang này tự chạy tiếp; đóng trang thì hệ thống chạy tiếp mỗi giờ). Mỗi người chỉ nhận một lần dù chạy lại.</p>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {NUMS.map(n => (
            <label key={n.key} className="flex flex-col gap-0.5 text-xs text-slate-600">
              <span>{n.icon} {n.label}</span>
              <input inputMode="numeric" value={form[n.key]} disabled={n.key === 'vipDays' && form.vipLifetime} onChange={e => setNum(n.key, e.target.value)} placeholder={`tối đa ${GIFT_LIMITS[n.key].toLocaleString('vi-VN')}`} className={input} />
            </label>
          ))}
        </div>
        <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={form.vipLifetime} onChange={e => setForm(f => ({ ...f, vipLifetime: e.target.checked }))} /> Tặng VIP trọn đời (thay cho số ngày)</label>
        <div>
          <div className="text-xs text-slate-600 mb-1">Đồ trang trí (ai đã có thì bỏ qua món đó)</div>
          <div className="flex flex-wrap gap-1">
            {GIFTABLE_ITEMS.map(i => {
              const on = form.items.includes(i.id);
              return <button key={i.id} type="button" onClick={() => setForm(f => ({ ...f, items: on ? f.items.filter(x => x !== i.id) : [...f.items, i.id] }))} className={`${btn} ${on ? 'bg-amber-500 text-white' : 'bg-slate-100'}`}>{i.icon} {i.name}</button>;
            })}
          </div>
        </div>
        <textarea value={message} onChange={e => setMessage(e.target.value.slice(0, MAX_GIFT_MESSAGE))} rows={2} placeholder="Lời nhắn (không bắt buộc), vd: Chúc mừng năm mới, cảm ơn bạn đã học cùng Poko!" className={`${input} w-full`} />
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-1"><input type="checkbox" checked={email} onChange={e => setEmail(e.target.checked)} /> Gửi mail báo quà</label>
          {target === 'all' && <label className="flex items-center gap-1"><input type="checkbox" checked={announce} onChange={e => setAnnounce(e.target.checked)} /> Đăng lên bảng tin trang chủ (hiện cửa sổ khi mở web)</label>}
        </div>
        {gift && <div className="rounded-lg bg-amber-50 border border-amber-100 p-2 text-xs"><b>Sẽ tặng:</b> {giftLines(gift).join(' · ')}</div>}
        {progress && progress.status !== 'done' && <div className="text-xs text-indigo-700">⏳ Đang tặng: {progress.given}/{progress.total} người đã nhận{email ? `, ${progress.mailed} mail đã gửi` : ''}, còn {progress.unfinished}…</div>}
        <button type="button" disabled={!canSend} onClick={() => setConfirm(true)} className={`${btn} bg-emerald-600 text-white`}>{busy ? 'Đang tặng…' : '🎁 Tặng quà'}</button>
      </div>

      <div className="bg-white rounded-xl border border-slate-100 p-3 space-y-1">
        <div className="flex items-center text-sm font-bold">Lịch sử tặng quà<button type="button" onClick={loadJobs} className="ml-auto text-xs underline text-slate-500 font-normal">Tải lại</button></div>
        {!jobs.length && <p className="text-sm text-slate-400 py-4 text-center">Chưa tặng quà lần nào.</p>}
        {jobs.map(j => (
          <div key={j.id} className="py-2 border-t border-slate-100 text-sm space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-400">{when(j.createdAt)}</span>
              <span className="font-bold">{j.target === 'all' ? 'Tất cả học viên' : j.recipient}</span>
              <span>{j.text}</span>
              <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded ${j.status === 'done' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{j.status === 'done' ? 'Xong' : j.running ? 'Đang chạy' : 'Chưa xong'}</span>
              {j.status !== 'done' && !j.running && !busy && <button type="button" onClick={async () => { setBusy(true); await follow({ id: j.id, status: 'running', total: j.total || 0, given: j.given || 0, mailed: j.mailed || 0, mailFailed: j.mailFailed || 0, unfinished: 0 }); setBusy(false); }} className={`${btn} bg-indigo-100 text-indigo-700`}>Chạy tiếp</button>}
            </div>
            <div className="text-xs text-slate-500">
              {j.given || 0}{j.target === 'all' ? `/${j.total || 0}` : ''} người nhận · {j.email === false ? 'không gửi mail' : `${j.mailed || 0} mail đã gửi${j.mailFailed ? `, ${j.mailFailed} lỗi` : ''}`}
              {j.target === 'all' && (j.announce ? (j.announcementId ? ' · đã đăng bảng tin' : ' · chưa đăng bảng tin') : ' · không đăng bảng tin')} · bởi {j.by}
            </div>
            {j.message && <div className="text-xs text-slate-400 italic">💌 {j.message}</div>}
          </div>
        ))}
      </div>

      <ConfirmModal
        isOpen={confirm}
        title={target === 'all' ? `Tặng quà cho tất cả ${people.length} học viên?` : 'Tặng quà cho học viên này?'}
        message={[target === 'one' && person ? label(person) : '', gift ? `Quà: ${giftLines(gift).join(', ')}` : '', email ? 'Gửi mail báo quà' : '', target === 'all' && announce ? 'Đăng bài lên bảng tin' : '', 'Quà cộng thẳng vào tài khoản, không tự thu hồi được.'].filter(Boolean).join('. ')}
        confirmText="Tặng quà"
        onConfirm={send}
        onClose={() => setConfirm(false)}
      />
    </div>
  );
}
