import React, { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from '../ui/Toasts';
import { PokoLetter } from '../announcements/PokoCard';
import { DAILY_TOPICS, DEFAULT_DAILY_SETTINGS, MAX_KEEP_DAYS, MAX_MILESTONES, MAX_PER_DAY, dailyTopic, type DailySettings, type DailyTopicId } from '../../data/dailyPosts';

const btn = 'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40';
const sel = 'px-2 py-1.5 border border-slate-200 rounded-lg text-sm bg-white';
type Preview = { topic: DailyTopicId; title: string; body: string; by: string; linkUrl?: string; linkLabel?: string };

/** Admin: tự đăng bài lên bảng tin mỗi ngày (số bài, giờ đăng, chủ đề, mốc kỳ thi), xem thử / đăng ngay. */
export default function DailyPostsBox({ onPosted }: { onPosted: () => void }) {
  const { billing } = useAuth();
  const [s, setS] = useState<DailySettings>(DEFAULT_DAILY_SETTINGS);
  const [plan, setPlan] = useState<{ hour: number; topic: DailyTopicId }[]>([]);
  const [busy, setBusy] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [ms, setMs] = useState({ date: '', text: '' });

  const load = async () => {
    const r = await billing('/api/admin/daily-posts');
    if (r.success) { setS(r.settings); setPlan(r.plan || []); }
  };
  useEffect(() => { void load(); }, []);
  const save = async (next: DailySettings) => {
    setS(next);
    const r = await billing('/api/admin/daily-posts', next);
    if (r.success) { setS(r.settings); await load(); } else toast(r.error || 'Không lưu được');
  };
  const act = async (action: 'preview' | 'post', topic: DailyTopicId) => {
    setBusy(`${action}-${topic}`);
    try {
      const r = await billing(`/api/admin/daily-posts/${action}`, { topic });
      if (!r.success) return toast(r.error || 'Lỗi');
      setPreview(r.post);
      if (action === 'post') { toast('Đã đăng lên bảng tin'); onPosted(); }
    } finally { setBusy(''); }
  };
  const perDay = s.hours.length;
  const setPerDay = (n: number) => {
    const hours = [...s.hours];
    const spare = [8, 12, 19, 21, 10, 15, 17].filter(h => !hours.includes(h));
    while (hours.length < n) hours.push(spare.shift() ?? 0);
    void save({ ...s, hours: hours.slice(0, n) });
  };
  const setHour = (i: number, h: number) => {
    if (s.hours.some((x, j) => j !== i && x === h)) return toast('Giờ này đã có bài khác');
    void save({ ...s, hours: s.hours.map((x, j) => j === i ? h : x) });
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-black text-slate-800">Tự đăng bài mỗi ngày</h2>
        <button type="button" onClick={() => void save({ ...s, on: !s.on })} className={`${btn} ${s.on ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'}`}>{s.on ? 'Đang bật' : 'Đang tắt, bấm để bật'}</button>
      </div>
      <p className="text-xs text-slate-500">Bài tự đăng không ghim, không bật cửa sổ, không gửi mail. Bài khuyến mãi đang chạy luôn đứng trên cùng bảng tin.</p>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-bold text-slate-700">Số bài mỗi ngày</span>
        <select aria-label="Số bài mỗi ngày" className={sel} value={perDay} onChange={e => setPerDay(Number(e.target.value))}>
          {Array.from({ length: MAX_PER_DAY }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
        <span>lúc</span>
        {s.hours.map((h, i) => (
          <select key={i} aria-label={`Giờ đăng bài ${i + 1}`} className={sel} value={h} onChange={e => setHour(i, Number(e.target.value))}>
            {Array.from({ length: 24 }, (_, x) => <option key={x} value={x}>{x}h</option>)}
          </select>
        ))}
        <span className="text-xs text-slate-500">(giờ Việt Nam)</span>
      </div>

      <div className="space-y-1.5">
        <div className="text-sm font-bold text-slate-700">Chủ đề (xoay vòng mỗi ngày)</div>
        {DAILY_TOPICS.map(t => (
          <div key={t.id} className="flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-2 min-w-0 flex-1">
              <input type="checkbox" checked={s.topics[t.id]} onChange={e => void save({ ...s, topics: { ...s.topics, [t.id]: e.target.checked } })} />
              <span>{t.emoji} <b>{t.name}</b> <span className="text-xs text-slate-500">· {t.id === 'jlpt' ? `${t.hint}, tin mới từ trang JEES và jlpt.jp` : t.hint}</span></span>
            </label>
            <button type="button" disabled={!!busy} onClick={() => void act('preview', t.id)} className={`${btn} bg-slate-100 text-slate-700`}>{busy === `preview-${t.id}` ? 'Đang viết…' : 'Xem thử'}</button>
            <button type="button" disabled={!!busy} onClick={() => void act('post', t.id)} className={`${btn} bg-indigo-50 text-indigo-700`}>{busy === `post-${t.id}` ? 'Đang đăng…' : 'Đăng ngay'}</button>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={s.ai} onChange={e => void save({ ...s, ai: e.target.checked })} />Cho AI viết lại bài cho tự nhiên (lỗi thì đăng bản soạn sẵn)</label>
        <label className="flex items-center gap-2">Tự xoá bài sau
          <select aria-label="Tự xoá sau" className={sel} value={s.keepDays} onChange={e => void save({ ...s, keepDays: Number(e.target.value) })}>
            {Array.from({ length: MAX_KEEP_DAYS + 1 }, (_, i) => <option key={i} value={i}>{i ? `${i} ngày` : 'Không xoá'}</option>)}
          </select>
        </label>
      </div>

      <div className="rounded-xl border border-dashed border-rose-300 p-3 space-y-2">
        <div className="text-sm font-bold text-slate-700">Mốc kỳ thi tự nhập ({s.milestones.length}/{MAX_MILESTONES})</div>
        <p className="text-xs text-slate-500">Ví dụ: ngày mở / hết hạn đăng ký thi ở Việt Nam, ngày tra kết quả. Đúng ngày đó Poko đăng một bài "Tin kỳ thi". Ngoài ra Poko tự đếm ngược tới ngày thi và tự đăng tin mới từ trang JEES (info.jees-jlpt.jp) và jlpt.jp.</p>
        {s.milestones.map((m, i) => (
          <div key={`${m.date}-${i}`} className="flex items-center gap-2 text-sm">
            <span className="font-mono text-xs font-bold text-slate-600">{m.date.split('-').reverse().join('/')}</span>
            <span className="flex-1 min-w-0 truncate">{m.text}</span>
            <button type="button" onClick={() => void save({ ...s, milestones: s.milestones.filter((_, j) => j !== i) })} className={`${btn} bg-rose-50 text-rose-600`}>Xoá</button>
          </div>
        ))}
        {s.milestones.length < MAX_MILESTONES && (
          <div className="flex flex-wrap items-center gap-2">
            <input aria-label="Ngày mốc" type="date" className={sel} value={ms.date} onChange={e => setMs({ ...ms, date: e.target.value })} />
            <input aria-label="Nội dung mốc" className={`${sel} flex-1 min-w-48`} maxLength={160} placeholder="Hôm nay mở đăng ký JLPT tháng 7 tại Hà Nội" value={ms.text} onChange={e => setMs({ ...ms, text: e.target.value })} />
            <button type="button" disabled={!ms.date || !ms.text.trim()} onClick={() => { void save({ ...s, milestones: [...s.milestones, ms] }); setMs({ date: '', text: '' }); }} className={`${btn} bg-rose-600 text-white`}>Thêm mốc</button>
          </div>
        )}
      </div>

      {plan.length > 0 && (
        <div className="text-xs text-slate-600">
          <b className="text-slate-700">Hôm nay {s.on ? 'sẽ đăng' : '(nếu bật)'}:</b> {plan.map(p => `${p.hour}h ${dailyTopic(p.topic)?.name}`).join(' · ')}. Có tin mới từ JEES / jlpt.jp thì tin đó được đăng ở lượt gần nhất.
        </div>
      )}

      {preview && (
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-slate-500 mb-1.5">
            <span>Bài {dailyTopic(preview.topic)?.name} · {preview.by === 'ai' ? 'AI viết' : 'bản soạn sẵn'}</span>
            <button type="button" onClick={() => setPreview(null)} className="ml-auto text-slate-400 cursor-pointer">Đóng</button>
          </div>
          <div className="rounded-[28px] bg-[#fff8ec] p-2 max-w-md">
            {(() => { const t = dailyTopic(preview.topic)!; return (
              <PokoLetter a={{ title: preview.title, body: preview.body, emoji: t.emoji, pose: t.pose, kicker: t.kicker, tone: t.tone, linkUrl: preview.linkUrl ?? t.linkUrl, linkLabel: preview.linkLabel ?? t.linkLabel }} meta="Poko · Vừa xong" />
            ); })()}
          </div>
        </div>
      )}
    </section>
  );
}
