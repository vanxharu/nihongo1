import React, { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from '../ui/Toasts';
import ConfirmModal from '../ConfirmModal';
import {
  type Announcement, type AnnouncementComment, type AnnouncementSettings,
  DEFAULT_ANNOUNCEMENT_SETTINGS, MAX_BODY, MAX_BOOST, MAX_TITLE, POSES, REACTIONS, TONES, poseUrl, reactionTotal, timeAgo, type Pose, type Tone,
} from '../../data/announcements';
import { deleteComment, fetchComments, postComment } from '../announcements/api';
import { PokoLetter } from '../announcements/PokoCard';
import { ANNOUNCEMENT_TEMPLATES, type AnnouncementTemplate } from '../../data/announcementTemplates';

const btn = 'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40';
const input = 'w-full px-3 py-2 border border-slate-200 rounded-lg text-sm';
type Draft = { id?: string; title: string; body: string; emoji: string; pose: Pose; kicker: string; tone: Tone; imageUrl: string; linkUrl: string; linkLabel: string; pinned: boolean; popup: boolean; repopup?: boolean; boostTotal: number };
const EMPTY: Draft = { title: '', body: '', emoji: '📢', pose: 'hero', kicker: 'THÔNG BÁO', tone: 'ink', imageUrl: '', linkUrl: '', linkLabel: '', pinned: false, popup: true, boostTotal: 0 };
const toDraft = (a: Announcement): Draft => ({ id: a.id, title: a.title, body: a.body, emoji: a.emoji || '', pose: a.pose || 'hero', kicker: a.kicker || '', tone: a.tone || 'red', imageUrl: a.imageUrl || '', linkUrl: a.linkUrl || '', linkLabel: a.linkLabel || '', pinned: a.pinned, popup: a.popup, boostTotal: reactionTotal(a.boost || {}) });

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
  const applyTemplate = (t: AnnouncementTemplate) => {
    setTemplateId(t.id);
    setDraft({ ...EMPTY, title: t.title, body: t.body, emoji: t.emoji, pose: t.pose, kicker: t.kicker, tone: t.tone, linkUrl: t.linkUrl || '', linkLabel: t.linkLabel || '', pinned: !!t.pinned, boostTotal: 0 });
  };

  const load = async () => {
    const r = await billing('/api/admin/announcements');
    if (r.success) { setList(r.announcements); setSettings(r.settings); } else toast(r.error || 'Không tải được thông báo.');
  };
  useEffect(() => { void load(); }, []);

  const save = async (d: Draft) => {
    setBusy(true);
    const r = await billing('/api/admin/announcements', d);
    setBusy(false);
    if (!r.success) { toast(r.error || 'Lỗi'); return false; }
    toast(d.id ? 'Đã lưu ✓' : 'Đã đăng thông báo ✓');
    await load();
    return true;
  };
  const remove = async (a: Announcement) => {
    const r = await billing(`/api/admin/announcements/${encodeURIComponent(a.id)}/delete`, {});
    if (r.success) { toast('Đã xoá'); if (draft.id === a.id) setDraft(EMPTY); await load(); } else toast(r.error || 'Lỗi');
  };
  const saveSettings = async (next: AnnouncementSettings) => {
    setSettings(next);
    const r = await billing('/api/admin/announcements-settings', next);
    if (r.success) toast('Đã lưu ✓'); else toast(r.error || 'Lỗi');
  };
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft(d => ({ ...d, [k]: v }));

  return (
    <div className="space-y-4 max-w-5xl">
      <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-black text-slate-800">{draft.id ? 'Sửa thông báo' : 'Đăng thông báo mới'}</h2>
          {draft.id && <button type="button" onClick={() => setDraft(EMPTY)} className={`${btn} bg-slate-100 text-slate-700`}>Huỷ sửa</button>}
        </div>
        {!draft.id && (
          <div>
            <div className="text-xs font-bold text-slate-500 mb-1.5">Chọn mẫu (sửa chữ trong [ngoặc vuông] trước khi đăng)</div>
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
            <input className={input} placeholder="Tiêu đề" maxLength={MAX_TITLE} value={draft.title} onChange={e => set('title', e.target.value)} />
            <textarea className={`${input} min-h-40`} placeholder="Nội dung: dòng trống = đoạn mới, **chữ đậm**, dòng bắt đầu '- ' = gạch đầu dòng, link https:// tự bấm được" maxLength={MAX_BODY} value={draft.body} onChange={e => set('body', e.target.value)} />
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
            <button type="button" disabled={busy || !draft.title.trim() || !draft.body.trim()} onClick={async () => { if (await save(draft)) { setDraft(EMPTY); setTemplateId(''); } }} className={`${btn} bg-indigo-600 text-white`}>
              {busy ? 'Đang lưu…' : draft.id ? 'Lưu thay đổi' : 'Đăng thông báo'}
            </button>
          </div>
          <div className="lg:sticky lg:top-4">
            <div className="text-xs font-bold text-slate-500 mb-1.5">Xem trước</div>
            <div className="rounded-[28px] bg-[#fff8ec] p-2">
              <PokoLetter a={{ ...draft, title: draft.title || 'Tiêu đề thông báo', body: draft.body || 'Nội dung thông báo…', imageUrl: draft.imageUrl || undefined, linkUrl: draft.linkUrl || undefined }} meta="Thông báo mới · Vừa xong" />
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
        <h2 className="font-black text-slate-800">Bình luận</h2>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.commentsEnabled} onChange={e => void saveSettings({ ...settings, commentsEnabled: e.target.checked })} />Cho học viên bình luận</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={settings.notifyComments} onChange={e => void saveSettings({ ...settings, notifyComments: e.target.checked })} />Báo bình luận mới về Telegram</label>
      </section>

      <section className="space-y-2">
        <h2 className="font-black text-slate-800">Đã đăng ({list.length})</h2>
        {list.map(a => (
          <div key={a.id} className="bg-white border border-slate-200 rounded-2xl p-3">
            <div className="flex items-start gap-2">
              <img src={poseUrl(a.pose)} alt="" className="w-12 h-12 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-bold text-slate-800">{a.title} {a.pinned && <span className="text-[10px] font-bold text-amber-600">📌 Ghim</span>} {a.popup && <span className="text-[10px] font-bold text-sky-600">🪟 Cửa sổ</span>}</div>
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
        message={`Xoá "${confirmDelete?.title}" cùng toàn bộ cảm xúc và bình luận. Không hoàn tác được.`}
        onConfirm={() => { const a = confirmDelete; setConfirmDelete(null); if (a) void remove(a); }}
        onClose={() => setConfirmDelete(null)}
        confirmText="Xoá"
        isDanger
      />
    </div>
  );
}
