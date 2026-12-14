import React, { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from '../ui/Toasts';
import ConfirmModal from '../ConfirmModal';
import DailyPostsBox from './DailyPostsBox';
import { dailyTopic } from '../../data/dailyPosts';
import {
  type Announcement, type AnnouncementComment, type AnnouncementSettings,
  DEFAULT_ANNOUNCEMENT_SETTINGS, MAX_BODY, MAX_BOOST, MAX_TITLE, POSES, REACTIONS, TONES, poseUrl, reactionTotal, timeAgo, type Pose, type Tone,
} from '../../data/announcements';
import { deleteComment, fetchComments, postComment } from '../announcements/api';
import { PokoLetter } from '../announcements/PokoCard';
import { ANNOUNCEMENT_TEMPLATES, type AnnouncementTemplate } from '../../data/announcementTemplates';
import { MaintenanceFields, ChallengeFields, MAINT0, CHAL0, maintBody, chalBody, isoOfLocal, type MaintForm, type ChalForm } from './ModeFields';
import { maintFillVars } from '../../data/maintenance';
import { challengeFillVars, cleanChallenge, goalText } from '../../data/challenges';
import { fillTokens, fillHole, holeKind, holeText, nextRun, saleFillVars, unfilled, type HoleKind, windowEnd, vnClock, ymd, WEEKDAYS, type FillVars, type ScheduleFreq, type ScheduleRule } from '../../data/announcementFill';

const btn = 'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40';
const input = 'w-full px-3 py-2 border border-slate-200 rounded-lg text-sm';
type Draft = { id?: string; title: string; body: string; emoji: string; pose: Pose; kicker: string; tone: Tone; imageUrl: string; linkUrl: string; linkLabel: string; pinned: boolean; popup: boolean; repopup?: boolean; boostTotal: number };
const EMPTY: Draft = { title: '', body: '', emoji: '📢', pose: 'hero', kicker: 'THÔNG BÁO', tone: 'ink', imageUrl: '', linkUrl: '', linkLabel: '', pinned: false, popup: true, boostTotal: 0 };
const toDraft = (a: Announcement): Draft => ({ id: a.id, title: a.title, body: a.body, emoji: a.emoji || '', pose: a.pose || 'hero', kicker: a.kicker || '', tone: a.tone || 'red', imageUrl: a.imageUrl || '', linkUrl: a.linkUrl || '', linkLabel: a.linkLabel || '', pinned: a.pinned, popup: a.popup, boostTotal: reactionTotal(a.boost || {}) });

type Board = 'week' | 'month';
type Sched = { freq: 'none' | ScheduleFreq; at: number; hour: number; until: number; percent: number };
type ScheduleRow = { id: string; name: string; when: string; next: string; on: boolean; percent?: number; board?: Board; templateId: string; lastRun?: string;
  preview: { title: string; body: string; missing: string[] } };
const SCHED0: Sched = { freq: 'none', at: 1, hour: 9, until: 0, percent: 20 };
// Việc tự động khi đăng: bật giảm giá VIP thật (mẫu khuyến mãi), bật bảo trì thật (mẫu bảo trì), tạo thử thách thật (mẫu sự kiện),
// gửi mail cho học viên, tự kết thúc bài.
type Auto = { sale: boolean; percent: number; until: string; mail: boolean; ends: boolean; endsAt: string; maint: boolean; maintForm: MaintForm; chal: boolean; chalForm: ChalForm };
/** Giờ máy admin dạng ô datetime-local, `days` ngày nữa lúc 23:59. */
const endOfDay = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(23, 59, 0, 0); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const AUTO0: Auto = { sale: false, percent: 30, until: endOfDay(3), mail: false, ends: false, endsAt: endOfDay(1), maint: false, maintForm: MAINT0(), chal: false, chalForm: CHAL0() };
const isoOf = (local: string) => { const t = new Date(local).getTime(); return Number.isFinite(t) ? new Date(t).toISOString() : ''; };
const vnTime = (iso: string) => iso ? new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', weekday: 'short', day: '2-digit', month: '2-digit' }) : '—';

/** Lịch đăng định kỳ của mẫu đang chọn: hàng tuần / hàng tháng, kèm đợt giảm giá VIP với mẫu khuyến mãi. */
function ScheduleBox({ sched, setSched, sale }: { sched: Sched; setSched: (s: Sched) => void; sale: boolean }) {
  const set = (p: Partial<Sched>) => setSched({ ...sched, ...p });
  const dayOptions = sched.freq === 'weekly' ? WEEKDAYS.map((w, i) => [i, w] as const) : Array.from({ length: 31 }, (_, i) => [i + 1, `Ngày ${i + 1}`] as const);
  const sel = 'px-2 py-1.5 border border-slate-200 rounded-lg text-sm bg-white';
  return (
    <div className="rounded-xl border border-dashed border-indigo-300 p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-bold text-slate-700">Lặp lại</span>
        {(['none', 'weekly', 'monthly'] as const).map(f => (
          <button key={f} type="button" onClick={() => set({ freq: f, at: f === 'weekly' ? 1 : 1, until: f === 'weekly' ? 0 : 1 })}
            className={`${btn} ${sched.freq === f ? 'bg-indigo-600 text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>
            {f === 'none' ? 'Không (đăng 1 lần)' : f === 'weekly' ? 'Hàng tuần' : 'Hàng tháng'}
          </button>
        ))}
      </div>
      {sched.freq !== 'none' && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span>{sale ? 'Mở đợt' : 'Đăng vào'}</span>
          <select aria-label="Ngày đăng" className={sel} value={sched.at} onChange={e => set({ at: Number(e.target.value) })}>{dayOptions.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <span>lúc</span>
          <select aria-label="Giờ đăng" className={sel} value={sched.hour} onChange={e => set({ hour: Number(e.target.value) })}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h}h</option>)}</select>
          {sale && <>
            <span>đến hết</span>
            <select aria-label="Ngày kết thúc" className={sel} value={sched.until} onChange={e => set({ until: Number(e.target.value) })}>{dayOptions.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <span className="whitespace-nowrap">, giảm <input aria-label="Phần trăm giảm" type="number" min={1} max={90} className={`${sel} w-16`} value={sched.percent} onChange={e => set({ percent: Math.max(1, Math.min(90, Math.round(Number(e.target.value) || 0))) })} /> % mọi gói VIP</span>
          </>}
        </div>
      )}
      {sched.freq !== 'none' && <p className="text-xs text-slate-500">
        {sale
          ? 'Tới giờ: tự bật giảm giá VIP, đăng bài này (cửa sổ + bảng tin) và gửi mail mở bán, mail đếm ngược. Hết đợt: tự bỏ ghim, tắt cửa sổ, giá về như cũ.'
          : 'Tới giờ Poko tự điền số liệu mới nhất (top học viên, ngày, giá…) rồi đăng. Nếu còn chỗ [ngoặc vuông] chưa điền được thì không đăng và báo Telegram.'}
        {' '}Giờ Việt Nam; tháng không có ngày đã chọn thì lấy ngày cuối tháng.
      </p>}
    </div>
  );
}

/** Mỗi chỗ [ngoặc vuông] còn trong tiêu đề / nội dung thành một ô nhập: điền một lần là thay ở mọi chỗ (cả xem trước). */
function HolesBox({ holes, onFill }: { holes: string[]; onFill: (hole: string, value: string) => void }) {
  const [vals, setVals] = useState<Record<string, string>>({});
  if (!holes.length) return null;
  const field = 'px-2 py-1.5 border border-slate-200 rounded-lg text-sm bg-white';
  const type: Record<HoleKind, string> = { number: 'number', date: 'date', time: 'time', datetime: 'datetime-local', text: 'text' };
  const commit = (h: string, raw = vals[h] || '') => {
    const v = holeText(holeKind(h), raw);
    if (!v) return;
    onFill(h, v);
    setVals(x => { const { [h]: _drop, ...rest } = x; return rest; });
  };
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50/60 p-3 space-y-2">
      <div className="text-xs font-bold text-amber-700">Điền nhanh chỗ trống ({holes.length}): nhập ở đây là tự thay vào tiêu đề, nội dung và xem trước</div>
      <div className="grid sm:grid-cols-2 gap-2">
        {holes.map(h => {
          const k = holeKind(h), pick = k === 'date' || k === 'time' || k === 'datetime';
          return (
            <label key={h} className="flex items-center gap-2 text-sm">
              <span className="shrink-0 min-w-24 font-mono text-xs font-bold text-slate-600">{h}</span>
              <input aria-label={h} type={type[k]} className={`${field} flex-1 min-w-0`} placeholder={k === 'text' ? 'Gõ rồi Enter' : k === 'number' ? h.slice(1, -1) : ''}
                value={vals[h] || ''}
                onChange={e => { const v = e.target.value; setVals(x => ({ ...x, [h]: v })); if (pick && v) commit(h, v); }}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commit(h); } }}
                onBlur={() => commit(h)} />
            </label>
          );
        })}
      </div>
      <p className="text-[11px] text-slate-500">Chọn ngày / giờ là điền ngay; ô chữ và ô số thì gõ xong bấm Enter hoặc bấm ra ngoài. Muốn viết khác vẫn sửa tay trong nội dung được.</p>
    </div>
  );
}

/** Việc tự động khi bấm đăng (hoặc mỗi lần lịch định kỳ đăng). */
function AutoBox({ auto, setAuto, sale, maint, chal, once, running }: { auto: Auto; setAuto: (a: Auto) => void; sale: boolean; maint: boolean; chal: boolean; once: boolean; running?: string }) {
  const set = (p: Partial<Auto>) => setAuto({ ...auto, ...p });
  const field = 'px-2 py-1 border border-slate-200 rounded-lg text-sm bg-white';
  const saleOn = sale && once && auto.sale;
  const maintOn = maint && once && auto.maint, chalOn = chal && once && auto.chal;
  return (
    <div className="rounded-xl border border-dashed border-emerald-400 p-3 space-y-2 text-sm">
      <div className="font-bold text-slate-700">{once ? 'Khi đăng, Poko tự làm luôn' : 'Mỗi lần lịch đăng, Poko tự làm luôn'}</div>
      {sale && once && <>
        <label className="flex flex-wrap items-center gap-2">
          <input type="checkbox" checked={auto.sale} onChange={e => set({ sale: e.target.checked })} />
          <span>Bật giảm giá VIP thật: giảm</span>
          <input aria-label="Phần trăm giảm" type="number" min={1} max={90} disabled={!auto.sale} className={`${field} w-16`} value={auto.percent} onChange={e => set({ percent: Math.max(1, Math.min(90, Math.round(Number(e.target.value) || 0))) })} />
          <span>% mọi gói, đến</span>
          <input aria-label="Giờ kết thúc giảm giá" type="datetime-local" disabled={!auto.sale} className={field} value={auto.until} onChange={e => set({ until: e.target.value })} />
        </label>
        {auto.sale && <p className="text-xs text-slate-500 pl-6">Trang Nâng cấp tính giá giảm ngay khi đăng. Hết giờ: giá tự về như cũ, bài tự bỏ ghim và tắt cửa sổ. Xoá bài này là tắt luôn đợt giảm giá.</p>}
        {auto.sale && running && <p className="text-xs font-bold text-amber-600 pl-6">{running}: đăng bài này sẽ thay đợt đó (bài của đợt cũ tự kết thúc).</p>}
      </>}
      {maint && once && <>
        <label className="flex flex-wrap items-center gap-2">
          <input type="checkbox" checked={auto.maint} onChange={e => set({ maint: e.target.checked })} />
          <span>Bật chế độ bảo trì thật</span>
          <span className="text-xs text-slate-500">(học viên thấy màn hình bảo trì có Poko trong khung giờ này, admin vẫn vào được)</span>
        </label>
        {auto.maint && <div className="pl-6 space-y-1">
          <MaintenanceFields value={auto.maintForm} onChange={maintForm => set({ maintForm })} />
          <p className="text-xs text-slate-500">Hết giờ app tự mở lại, bài tự ghi "(Đã xong)". Xoá bài này là huỷ luôn lịch bảo trì. Lịch bảo trì cũ (nếu có) sẽ bị thay.</p>
        </div>}
      </>}
      {chal && once && <>
        <label className="flex flex-wrap items-center gap-2">
          <input type="checkbox" checked={auto.chal} onChange={e => set({ chal: e.target.checked })} />
          <span>Tạo thử thách thật</span>
          <span className="text-xs text-slate-500">(học viên thấy tiến độ ở trang chủ, hoàn thành nhận khung + huy hiệu)</span>
        </label>
        {auto.chal && <div className="pl-6 space-y-1">
          <ChallengeFields value={auto.chalForm} onChange={chalForm => set({ chalForm })} />
          <p className="text-xs text-slate-500">Hết hạn bài tự kết thúc. Kết thúc sớm hoặc xem số người hoàn thành ở Quản trị → Bảo trì & thử thách.</p>
        </div>}
      </>}
      <label className="flex flex-wrap items-center gap-2">
        <input type="checkbox" checked={auto.mail} onChange={e => set({ mail: e.target.checked })} />
        <span>Gửi mail cho học viên</span>
        <span className="text-xs text-slate-500">{sale && (saleOn || !once) ? '(mail mở bán gửi ngay, mail đếm ngược trước giờ kết thúc, theo mẫu ở Mẫu mail → Khuyến mãi)' : '(tiêu đề + nội dung bài này, nút dẫn tới link nút; sửa khung ở Mẫu mail → Thông báo)'}</span>
      </label>
      {once && !saleOn && !maintOn && !chalOn && (
        <label className="flex flex-wrap items-center gap-2">
          <input type="checkbox" checked={auto.ends} onChange={e => set({ ends: e.target.checked })} />
          <span>Tự kết thúc lúc</span>
          <input aria-label="Giờ tự kết thúc" type="datetime-local" disabled={!auto.ends} className={field} value={auto.endsAt} onChange={e => set({ endsAt: e.target.value })} />
          <span className="text-xs text-slate-500">(bỏ ghim, tắt cửa sổ, thêm "Đã kết thúc")</span>
        </label>
      )}
      <p className="text-xs text-slate-500">Mail bỏ qua người đã huỷ nhận mail, mỗi người nhận một lần; nhiều học viên thì phần còn lại gửi tiếp mỗi giờ. Kết quả báo Telegram.</p>
    </div>
  );
}

function Comments({ a, onCount }: { a: Announcement; onCount: (n: number) => void }) {
  const [list, setList] = useState<AnnouncementComment[] | null>(null);
  const [reply, setReply] = useState('');
  useEffect(() => { void fetchComments(a.id).then(r => setList(r.comments || [])); }, [a.id]);
  const remove = async (c: AnnouncementComment) => {
    const r = await deleteComment(a.id, c.id);
    if (!r.success) return toast(r.error || 'Lỗi');
    setList(l => (l || []).filter(x => x.id !== c.id)); onCount(Math.max(0, a.commentCount - 1));
  };
  const send = async () => {
    const r = await postComment(a.id, reply);
    if (!r.success || !r.comment) return toast(r.error || 'Lỗi');
    setReply(''); setList(l => [...(l || []), r.comment!]); onCount(a.commentCount + 1);
  };
  if (!list) return <p className="text-xs text-slate-400 py-2">Đang tải…</p>;
  return (
    <div className="mt-2 border-t border-slate-100 pt-2 space-y-1.5">
      {!list.length && <p className="text-xs text-slate-400">Chưa có bình luận.</p>}
      {list.map(c => (
        <div key={c.id} className="flex items-start gap-2 text-sm">
          <div className="flex-1 min-w-0"><b className={c.isAdmin ? 'text-indigo-600' : ''}>{c.name}</b> <span className="text-[11px] text-slate-400">{timeAgo(c.at)}</span>
            <div className="whitespace-pre-line break-words text-slate-700">{c.text}</div></div>
          <button type="button" onClick={() => void remove(c)} className={`${btn} text-rose-600 hover:bg-rose-50`}>Xoá</button>
        </div>
      ))}
      <div className="flex gap-2 pt-1">
        <input className={input} placeholder="Trả lời với tư cách admin…" value={reply} onChange={e => setReply(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && reply.trim()) void send(); }} />
        <button type="button" disabled={!reply.trim()} onClick={() => void send()} className={`${btn} bg-indigo-600 text-white`}>Gửi</button>
      </div>
    </div>
  );
}

/** Admin: soạn / sửa / ghim / xoá thông báo, xem cảm xúc, kiểm duyệt bình luận. */
export default function AnnouncementAdminPanel() {
  const { billing } = useAuth();
  const [list, setList] = useState<Announcement[]>([]);
  const [settings, setSettings] = useState<AnnouncementSettings>(DEFAULT_ANNOUNCEMENT_SETTINGS);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [openComments, setOpenComments] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Announcement | null>(null);
  const [templateId, setTemplateId] = useState('');
  // Số liệu thật để điền mẫu ({{khoá}}), theo bảng xếp hạng tuần / tháng.
  const [vars, setVars] = useState<Partial<Record<Board, FillVars>>>({});
  const [board, setBoard] = useState<Board>('week');
  // Chữ gốc của mẫu (còn {{khoá}}) và bản đã điền gần nhất: chưa sửa tay thì lịch định kỳ lưu chữ gốc để mỗi lần đăng điền số liệu mới.
  const [raw, setRaw] = useState<{ title: string; body: string } | null>(null);
  const [filled, setFilled] = useState<{ title: string; body: string } | null>(null);
  const [sched, setSched] = useState<Sched>(SCHED0);
  const [auto, setAuto] = useState<Auto>(AUTO0);
  const [schedules, setSchedules] = useState<ScheduleRow[]>([]);
  const template = ANNOUNCEMENT_TEMPLATES.find(t => t.id === templateId);
  // Mẫu khuyến mãi: xem trước bằng đợt giảm giá sẽ bật (đăng ngay: % và hạn đã nhập; đặt lịch: đợt của lần chạy tới).
  // Mẫu bảo trì / sự kiện đăng ngay có tick chế độ thật: điền giờ bảo trì, mục tiêu và thưởng thử thách.
  const schedSale = (t = template, sc = sched, au = auto): FillVars => {
    if (sc.freq === 'none' && t?.maintenance && au.maint) { const b = maintBody(au.maintForm); return maintFillVars({ startsAt: b.startsAt || new Date().toISOString(), endsAt: b.endsAt }); }
    if (sc.freq === 'none' && t?.challenge && au.chal) { const b = chalBody(au.chalForm); return b.endsAt ? challengeFillVars({ ...b, startsAt: b.startsAt || new Date().toISOString() }) : {}; }
    if (!t?.sale) return {};
    if (sc.freq === 'none') {
      const until = isoOf(au.until);
      return au.sale && until ? saleFillVars({ percent: au.percent, until }, new Date()) : {};
    }
    const rule: ScheduleRule = { freq: sc.freq, at: sc.at, hour: sc.hour, until: sc.until };
    const next = nextRun(rule, new Date());
    return next ? saleFillVars({ percent: sc.percent, until: windowEnd(rule, ymd(vnClock(new Date(next)))) }, new Date(next)) : {};
  };
  const fill = (r: { title: string; body: string }, b: Board, v = vars, extra: FillVars = schedSale()) => {
    const all = { ...(v[b] || {}), ...extra };
    return { title: fillTokens(r.title, all), body: fillTokens(r.body, all) };
  };
  // Mốc tự kết thúc mặc định: sự kiện 7 ngày, nhắc thi JLPT hết ngày thi, bảo trì / ngày lễ hết ngày mai.
  const endsInDays = (id: string) => {
    const m = id === 'jlpt' && /^(\d+)\/(\d+)\/(\d{4})$/.exec(vars.week?.jlpt_date || '');
    if (m) return Math.max(1, Math.round((new Date(+m[3], +m[2] - 1, +m[1]).getTime() - new Date().setHours(0, 0, 0, 0)) / 86_400_000));
    return id === 'event' ? 6 : 1;
  };
  const applyTemplate = (t: AnnouncementTemplate) => {
    setTemplateId(t.id);
    const au: Auto = { ...AUTO0, sale: !!t.sale, percent: Number(vars.week?.percent) || 30, until: endOfDay(3), mail: !!t.mail, ends: !!t.ends, endsAt: endOfDay(endsInDays(t.id)),
      maint: !!t.maintenance, maintForm: MAINT0(), chal: !!t.challenge, chalForm: CHAL0() };
    const r = { title: t.title, body: t.body }, f = fill(r, board, vars, schedSale(t, sched, au));
    setAuto(au); setRaw(r); setFilled(f);
    setSched(s => ({ ...s, percent: Number(vars.week?.percent) || s.percent }));
    setDraft({ ...EMPTY, ...f, emoji: t.emoji, pose: t.pose, kicker: t.kicker, tone: t.tone, linkUrl: t.linkUrl || '', linkLabel: t.linkLabel || '', pinned: !!t.pinned, boostTotal: 0 });
  };
  // Số liệu về sau khi đã chọn mẫu, hoặc đổi top tuần/tháng: điền lại nếu admin chưa sửa tay.
  const refill = (b: Board, extra?: FillVars) => {
    if (!raw || !filled) return;
    const f = fill(raw, b, vars, extra);
    setDraft(d => ({ ...d, title: d.title === filled.title ? f.title : d.title, body: d.body === filled.body ? f.body : d.body }));
    setFilled(f);
  };
  const loadVars = async () => {
    const [w, m] = await Promise.all([billing('/api/admin/announcements/vars?board=week'), billing('/api/admin/announcements/vars?board=month')]);
    setVars({ ...(w.success && { week: w.vars }), ...(m.success && { month: m.vars }) });
  };
  const loadSchedules = async () => {
    const r = await billing('/api/admin/announcement-schedules');
    if (r.success) setSchedules(r.schedules);
  };
  const resetComposer = () => { setDraft(EMPTY); setTemplateId(''); setRaw(null); setFilled(null); setSched(SCHED0); setAuto(AUTO0); };
  const saveSchedule = async () => {
    const edited = (k: 'title' | 'body') => !raw || !filled || draft[k] !== filled[k];
    const post = { ...draft, title: edited('title') ? draft.title : raw!.title, body: edited('body') ? draft.body : raw!.body };
    const sale = !!template?.sale;
    setBusy(true);
    const r = await billing('/api/admin/announcement-schedules', {
      templateId, board, post, percent: sale ? sched.percent : 0, mail: auto.mail,
      rule: { freq: sched.freq, at: sched.at, hour: sched.hour, ...(sale && { until: sched.until }) },
    });
    setBusy(false);
    if (!r.success) return toast(r.error || 'Lỗi');
    toast('Đã lưu lịch đăng ✓');
    resetComposer();
    await loadSchedules();
  };

  const load = async () => {
    const r = await billing('/api/admin/announcements');
    if (r.success) { setList(r.announcements); setSettings(r.settings); } else toast(r.error || 'Không tải được thông báo.');
  };
  useEffect(() => { void load(); void loadSchedules(); void loadVars(); }, []);
  useEffect(() => { refill(board); }, [vars]);

  // Việc tự động sẽ gửi lên khi đăng bài mới (không đặt lịch).
  const saleOn = !!template?.sale && auto.sale;
  const maintOn = !!template?.maintenance && auto.maint && sched.freq === 'none';
  const chalOn = !!template?.challenge && auto.chal && sched.freq === 'none';
  const timedOn = saleOn || maintOn || chalOn;
  const autoBody = () => ({
    ...(saleOn && { sale: { percent: auto.percent, until: isoOf(auto.until) } }),
    ...(maintOn && { maintenance: maintBody(auto.maintForm) }),
    ...(chalOn && { challenge: chalBody(auto.chalForm) }),
    mail: auto.mail, ...(!timedOn && auto.ends && { endsAt: isoOf(auto.endsAt) }),
  });
  const autoSummary = () => [
    saleOn && `bật giảm ${auto.percent}% VIP đến ${vnTime(isoOf(auto.until))}`,
    maintOn && `bật bảo trì ${auto.maintForm.startsAt ? `từ ${vnTime(isoOfLocal(auto.maintForm.startsAt))}` : 'ngay'} đến ${vnTime(isoOfLocal(auto.maintForm.endsAt))}`,
    chalOn && `tạo thử thách "${goalText(auto.chalForm)}" đến ${vnTime(isoOfLocal(auto.chalForm.endsAt))}`,
    auto.mail && 'gửi mail cho học viên',
    !timedOn && auto.ends && `tự kết thúc lúc ${vnTime(isoOf(auto.endsAt))}`,
  ].filter(Boolean) as string[];
  const save = async (d: Draft) => {
    const fresh = !d.id, todo = fresh ? autoSummary() : [];
    if (fresh && chalOn) { const c = cleanChallenge(chalBody(auto.chalForm)); if ('error' in c) { toast(c.error); return false; } }
    if (todo.length && !window.confirm(`Đăng thông báo và ${todo.join(', ')}?`)) return false;
    setBusy(true);
    const r = await billing('/api/admin/announcements', fresh ? { ...d, templateId, auto: autoBody() } : d);
    setBusy(false);
    if (!r.success) { toast(r.error || 'Lỗi'); return false; }
    const done = r.auto ? [
      r.auto.sale && `đã bật giảm ${r.auto.sale.percent}% VIP`,
      r.auto.mail === 'sale' ? 'mail mở bán đã gửi' : r.auto.mail && `đã gửi ${r.auto.mail.sent}/${r.auto.mail.total} mail${r.auto.mail.pending ? ' (còn lại gửi tiếp)' : ''}`,
      r.auto.maintenance && `đã hẹn bảo trì ${vnTime(r.auto.maintenance.startsAt)} – ${vnTime(r.auto.maintenance.endsAt)}`,
      r.auto.challenge && `đã tạo thử thách "${r.auto.challenge.title}"`,
      r.auto.endsAt && `tự kết thúc ${vnTime(r.auto.endsAt)}`,
    ].filter(Boolean).join(' · ') : '';
    toast(d.id ? 'Đã lưu ✓' : `Đã đăng thông báo ✓${done ? ` · ${done}` : ''}`);
    if (r.autoError) toast(r.autoError);
    if (r.auto?.sale) void loadVars();
    await load();
    return true;
  };
  const remove = async (a: Announcement) => {
    const r = await billing(`/api/admin/announcements/${encodeURIComponent(a.id)}/delete`, {});
    if (r.success) { toast(r.saleOff ? 'Đã xoá · đã tắt đợt giảm giá VIP đi kèm' : r.maintenanceOff ? 'Đã xoá · đã huỷ lịch bảo trì đi kèm' : r.challengeKept ? 'Đã xoá bài · thử thách vẫn chạy (kết thúc ở Bảo trì & thử thách)' : 'Đã xoá'); if (r.saleOff) void loadVars(); if (draft.id === a.id) setDraft(EMPTY); await load(); } else toast(r.error || 'Lỗi');
  };
  const saveSettings = async (next: AnnouncementSettings) => {
    setSettings(next);
    const r = await billing('/api/admin/announcements-settings', next);
    if (r.success) toast('Đã lưu ✓'); else toast(r.error || 'Lỗi');
  };
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft(d => ({ ...d, [k]: v }));
  // Điền một chỗ [ngoặc vuông]: thay ở bài đang soạn và cả chữ gốc của mẫu (lịch định kỳ vẫn tự điền số liệu mới mỗi lần đăng).
  const fillAllHoles = (hole: string, value: string) => {
    const f = <T extends { title: string; body: string }>(x: T): T => ({ ...x, title: fillHole(x.title, hole, value), body: fillHole(x.body, hole, value) });
    setDraft(d => f(d)); setRaw(r => r && f(r)); setFilled(x => x && f(x));
  };

  return (
    <div className="space-y-4 max-w-5xl">
      <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-black text-slate-800">{draft.id ? 'Sửa thông báo' : 'Đăng thông báo mới'}</h2>
          {draft.id && <button type="button" onClick={() => setDraft(EMPTY)} className={`${btn} bg-slate-100 text-slate-700`}>Huỷ sửa</button>}
        </div>
        {!draft.id && (
          <div>
            <div className="text-xs font-bold text-slate-500 mb-1.5">Chọn mẫu: số liệu thật (top học viên, ngày, giá, mã giảm giá…) tự điền; chữ còn trong [ngoặc vuông] thì sửa tay</div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {ANNOUNCEMENT_TEMPLATES.map(t => (
                <button key={t.id} type="button" onClick={() => applyTemplate(t)}
                  className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-[11px] font-bold cursor-pointer hover:border-indigo-400 ${templateId === t.id ? 'border-indigo-500 ring-2 ring-indigo-400/40' : 'border-slate-200'}`}>
                  <img src={poseUrl(t.pose)} alt="" className="w-12 h-12" loading="lazy" />
                  <span className="text-center leading-tight">{t.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="grid lg:grid-cols-[1fr_340px] gap-4 items-start">
          <div className="space-y-3 min-w-0">
            {template?.board && (
              <div className="flex items-center gap-2 text-sm">
                <span className="text-xs font-bold text-slate-500">Lấy top 3 từ</span>
                {(['week', 'month'] as const).map(b => (
                  <button key={b} type="button" onClick={() => { setBoard(b); refill(b); }} className={`${btn} ${board === b ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'}`}>{b === 'week' ? 'Bảng tuần' : 'Bảng tháng'}</button>
                ))}
              </div>
            )}
            <input className={input} placeholder="Tiêu đề" maxLength={MAX_TITLE} value={draft.title} onChange={e => set('title', e.target.value)} />
            <textarea className={`${input} min-h-40`} placeholder="Nội dung: dòng trống = đoạn mới, **chữ đậm**, dòng bắt đầu '- ' = gạch đầu dòng, link https:// tự bấm được" maxLength={MAX_BODY} value={draft.body} onChange={e => set('body', e.target.value)} />
            <HolesBox holes={[...new Set(unfilled(`${draft.title}\n${draft.body}`))]} onFill={fillAllHoles} />
            <div className="flex flex-wrap gap-2 items-center">
              <input className={`${input} !w-44`} placeholder="Nhãn, vd: ƯU ĐÃI" maxLength={24} value={draft.kicker} onChange={e => set('kicker', e.target.value.toUpperCase())} />
              {(Object.keys(TONES) as Tone[]).map(t => (
                <button key={t} type="button" aria-label={`Màu nhãn ${t}`} onClick={() => set('tone', t)}
                  className={`w-7 h-7 rounded-full border-2 cursor-pointer ${draft.tone === t ? 'border-indigo-500 scale-110' : 'border-slate-300'}`} style={{ background: TONES[t].bg }} />
              ))}
            </div>
            <div>
              <div className="text-xs font-bold text-slate-500 mb-1">Sticker Poko</div>
              <div className="flex flex-wrap gap-1">
                {POSES.map(p => (
                  <button key={p} type="button" aria-label={p} onClick={() => set('pose', p)}
                    className={`rounded-lg border-2 p-0.5 cursor-pointer ${draft.pose === p ? 'border-indigo-500' : 'border-transparent'}`}>
                    <img src={poseUrl(p)} alt="" className="w-10 h-10" loading="lazy" />
                  </button>
                ))}
              </div>
            </div>
            <input className={input} placeholder="Ảnh thay sticker (không bắt buộc) — https://… hoặc /assets/…" value={draft.imageUrl} onChange={e => set('imageUrl', e.target.value)} />
            <div className="flex gap-2">
              <input className={input} placeholder="Link nút (không bắt buộc) — /nang-cap hoặc https://…" value={draft.linkUrl} onChange={e => set('linkUrl', e.target.value)} />
              <input className={`${input} !w-40`} placeholder="Chữ trên nút" value={draft.linkLabel} onChange={e => set('linkLabel', e.target.value)} />
            </div>
            <label className="flex flex-wrap items-center gap-2 text-sm">Cảm xúc ảo cộng thêm
              <input type="number" min={0} max={MAX_BOOST} className={`${input} !w-28`} value={draft.boostTotal} onChange={e => set('boostTotal', Math.max(0, Math.min(MAX_BOOST, Math.round(Number(e.target.value) || 0))))} />
              <span className="text-xs text-slate-500">tự chia ra Thích, Yêu thích, Haha… cho tự nhiên; học viên chỉ thấy tổng</span>
            </label>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={draft.popup} onChange={e => set('popup', e.target.checked)} />Hiện cửa sổ khi học viên mở web</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={draft.pinned} onChange={e => set('pinned', e.target.checked)} />Ghim lên đầu bảng tin</label>
              {draft.id && draft.popup && <label className="flex items-center gap-2"><input type="checkbox" checked={!!draft.repopup} onChange={e => set('repopup', e.target.checked)} />Hiện lại cửa sổ cho cả người đã xem</label>}
            </div>
            <p className="text-xs text-slate-500">Cửa sổ chỉ hiện một lần cho mỗi học viên, và chỉ với thông báo trong 14 ngày gần nhất. Mọi thông báo đều nằm ở mục Bảng tin trang chủ.</p>
            {!draft.id && templateId && <ScheduleBox sched={sched} setSched={sc => { setSched(sc); refill(board, schedSale(template, sc)); }} sale={!!template?.sale} />}
            {!draft.id && <AutoBox auto={auto} sale={!!template?.sale} maint={!!template?.maintenance} chal={!!template?.challenge} once={sched.freq === 'none'}
              running={vars.week?.percent ? `Đang có đợt giảm ${vars.week.percent}% đến ${vars.week.sale_until}` : undefined}
              setAuto={au => { setAuto(au); refill(board, schedSale(template, sched, au)); }} />}

            {sched.freq !== 'none' && !draft.id
              ? <button type="button" disabled={busy || !draft.title.trim() || !draft.body.trim()} onClick={() => void saveSchedule()} className={`${btn} bg-indigo-600 text-white`}>{busy ? 'Đang lưu…' : 'Lưu lịch đăng tự động'}</button>
              : <button type="button" disabled={busy || !draft.title.trim() || !draft.body.trim()} onClick={async () => { if (await save(draft)) resetComposer(); }} className={`${btn} bg-indigo-600 text-white`}>
                  {busy ? 'Đang đăng…' : draft.id ? 'Lưu thay đổi' : autoSummary().length ? `Đăng thông báo + ${autoSummary().length} việc tự động` : 'Đăng thông báo'}
                </button>}
          </div>
          <div className="lg:sticky lg:top-4">
            <div className="text-xs font-bold text-slate-500 mb-1.5">Xem trước</div>
            <div className="rounded-[28px] bg-[#fff8ec] p-2">
              <PokoLetter a={{ ...draft, title: draft.title || 'Tiêu đề thông báo', body: draft.body || 'Nội dung thông báo…', imageUrl: draft.imageUrl || undefined, linkUrl: draft.linkUrl || undefined }} meta="Thông báo mới · Vừa xong" />
            </div>
          </div>
        </div>
      </section>

      {schedules.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
          <h2 className="font-black text-slate-800">Lịch đăng tự động ({schedules.length})</h2>
          {schedules.map(s => (
            <div key={s.id} className={`rounded-xl border p-3 ${s.on ? 'border-slate-200' : 'border-slate-100 opacity-60'}`}>
              <div className="flex flex-wrap items-center gap-2">
                <b className="text-slate-800">{s.name}</b>
                <span className="text-xs text-slate-500">{s.when}{s.percent ? ` · giảm ${s.percent}% VIP` : ''}{s.board === 'month' && s.templateId === 'honor' ? ' · top tháng' : ''}</span>
                <span className="text-xs text-indigo-600 font-bold">{s.on ? `Lần tới: ${vnTime(s.next)}` : 'Đang tắt'}</span>
                <div className="ml-auto flex gap-1.5">
                  <button type="button" onClick={async () => { const r = await billing(`/api/admin/announcement-schedules/${encodeURIComponent(s.id)}/toggle`, { on: !s.on }); if (r.success) await loadSchedules(); else toast(r.error || 'Lỗi'); }} className={`${btn} bg-slate-100 text-slate-700`}>{s.on ? 'Tắt' : 'Bật'}</button>
                  <button type="button" onClick={async () => { const r = await billing(`/api/admin/announcement-schedules/${encodeURIComponent(s.id)}/delete`, {}); if (r.success) { toast('Đã xoá lịch'); await loadSchedules(); } else toast(r.error || 'Lỗi'); }} className={`${btn} bg-rose-50 text-rose-600`}>Xoá</button>
                </div>
              </div>
              <div className="mt-1.5 text-xs text-slate-500"><b className="text-slate-700">Nếu đăng lúc đó:</b> {s.preview.title}</div>
              <div className="max-h-36 overflow-hidden text-xs text-slate-500 whitespace-pre-line">{s.preview.body.replace(/\*\*/g, '')}</div>
              {s.preview.missing.length > 0 && <div className="text-xs font-bold text-amber-600 mt-1">Chưa điền được {s.preview.missing.join(', ')}: tới giờ sẽ không đăng.</div>}
            </div>
          ))}
        </section>
      )}

      <DailyPostsBox onPosted={() => void load()} />

      <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
        <h2 className="font-black text-slate-800">Cài đặt bảng tin</h2>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.commentsEnabled} onChange={e => void saveSettings({ ...settings, commentsEnabled: e.target.checked })} />Cho học viên bình luận</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.notifyComments} onChange={e => void saveSettings({ ...settings, notifyComments: e.target.checked })} />Báo bình luận mới về Telegram</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.autoHonor !== false} onChange={e => void saveSettings({ ...settings, autoHonor: e.target.checked })} />Chốt top tuần / tháng xong thì tự đăng bài Vinh danh (bỏ qua bảng đã có lịch Vinh danh)</label>
      </section>

      <section className="space-y-2">
        <h2 className="font-black text-slate-800">Đã đăng ({list.length})</h2>
        {list.map(a => (
          <div key={a.id} className="bg-white border border-slate-200 rounded-2xl p-3">
            <div className="flex items-start gap-2">
              <img src={poseUrl(a.pose)} alt="" className="w-12 h-12 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-bold text-slate-800">{a.title} {a.pinned && <span className="text-[10px] font-bold text-amber-600">📌 Ghim</span>} {a.popup && <span className="text-[10px] font-bold text-sky-600">🪟 Cửa sổ</span>} {a.daily && <span className="text-[10px] font-bold text-violet-600">🗞️ Tự đăng · {dailyTopic(a.daily.topic)?.name || a.daily.topic}</span>}</div>
                {a.auto && (a.auto.sale || a.auto.mail || a.auto.endsAt) && (
                  <div className="flex flex-wrap gap-1.5 mt-0.5 text-[10px] font-bold">
                    {a.auto.sale && <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-600">🏷️ Giảm {a.auto.sale.percent}% VIP đến {vnTime(a.auto.sale.until)}</span>}
                    {a.auto.mail && <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">✉️ {a.auto.mail === 'sale' ? 'Mail theo đợt giảm giá' : a.auto.mail === 'running' ? `Đang gửi mail (${a.auto.mailSent || 0} đã gửi)` : `Đã gửi ${a.auto.mailSent || 0} mail`}</span>}
                    {a.auto.endsAt && <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">{a.auto.ended ? '🏁 Đã kết thúc' : `⏰ Tự kết thúc ${vnTime(a.auto.endsAt)}`}</span>}
                  </div>
                )}
                <div className="text-xs text-slate-500 line-clamp-2 whitespace-pre-line">{a.body}</div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {timeAgo(a.createdAt)} · {reactionTotal(a.reactions)} cảm xúc thật{a.boost && reactionTotal(a.boost) ? ` (+${reactionTotal(a.boost)} ảo)` : ''} {REACTIONS.filter(r => a.reactions[r.id]).map(r => `${r.emoji} ${a.reactions[r.id]}`).join(' ')} · {a.commentCount} bình luận
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              <button type="button" onClick={() => { setDraft(toDraft(a)); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className={`${btn} bg-slate-100 text-slate-700`}>Sửa</button>
              <button type="button" disabled={busy} onClick={() => void save({ ...toDraft(a), pinned: !a.pinned })} className={`${btn} bg-amber-50 text-amber-700`}>{a.pinned ? 'Bỏ ghim' : 'Ghim'}</button>
              <button type="button" onClick={() => setOpenComments(id => id === a.id ? null : a.id)} className={`${btn} bg-sky-50 text-sky-700`}>Bình luận ({a.commentCount})</button>
              <button type="button" onClick={() => setConfirmDelete(a)} className={`${btn} bg-rose-50 text-rose-600`}>Xoá</button>
            </div>
            {openComments === a.id && <Comments a={a} onCount={n => setList(l => l.map(x => x.id === a.id ? { ...x, commentCount: n } : x))} />}
          </div>
        ))}
      </section>

      <ConfirmModal
        isOpen={!!confirmDelete}
        title="Xoá thông báo?"
        message={`Xoá "${confirmDelete?.title}" cùng toàn bộ cảm xúc và bình luận.${confirmDelete?.auto?.sale && !confirmDelete.auto.ended ? ' Đợt giảm giá VIP đi kèm cũng tắt luôn.' : ''} Không hoàn tác được.`}
        onConfirm={() => { const a = confirmDelete; setConfirmDelete(null); if (a) void remove(a); }}
        onClose={() => setConfirmDelete(null)}
        confirmText="Xoá"
        isDanger
      />
    </div>
  );
}
