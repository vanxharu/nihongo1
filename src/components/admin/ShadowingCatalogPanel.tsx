import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Loader2, Pencil, Trash2 } from 'lucide-react';
import { SHADOWING_VIDEOS } from '../../data/shadowingVideos';
import { CATALOG_CATEGORIES, CATALOG_LEVELS, CATEGORY_LABELS, mergeCatalog, type CatalogEntry } from '../../utils/shadowingCatalog';
import { parseShadowingSubtitles, readShadowingResponse, type ShadowingCue } from '../../utils/shadowing';
import type { YouTubeListeningVideo } from '../../types';

type Inspected = {
  videoId: string; status: 'ready' | 'no-captions' | 'blocked' | 'duplicate'; reason?: string;
  title?: string; channel?: string; thumbnail?: string; cues?: ShadowingCue[]; durationSeconds?: number;
};
type Draft = Inspected & { checking?: boolean; captionSource?: string; form: { title: string; source: string; level: string; category: string; description: string }; srt: string; prepare: boolean; progress: string; saved?: boolean; error?: string };

const input = 'w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-800 focus:border-indigo-400 focus:outline-none';
const btn = 'inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold disabled:opacity-40';
const json = (body: unknown) => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const STATUS: Record<Inspected['status'], [string, string]> = {
  ready: ['Sẵn sàng', 'bg-emerald-100 text-emerald-700'], 'no-captions': ['Thiếu phụ đề', 'bg-amber-100 text-amber-700'],
  blocked: ['Không nhúng được', 'bg-rose-100 text-rose-700'], duplicate: ['Đã có', 'bg-slate-100 text-slate-600'],
};

async function call(url: string, init?: RequestInit) {
  const r = await fetch(url, init);
  const d = await readShadowingResponse(r);
  if (!r.ok) throw new Error(d.error || `Lỗi ${r.status}`);
  return d;
}

/** Admin: add YouTube videos to the shared Shadowing library and manage it. */
export default function ShadowingCatalogPanel() {
  const [links, setLinks] = useState('');
  const [checking, setChecking] = useState(false);
  const [notes, setNotes] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [entries, setEntries] = useState<CatalogEntry[]>([]);
  const [listError, setListError] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState('');

  const load = () => call('/api/admin/shadowing/catalog').then(d => { setEntries(d.entries || []); setListError(''); }).catch(e => setListError(e.message));
  useEffect(() => { void load(); }, []);
  const videos = mergeCatalog(SHADOWING_VIDEOS, entries);
  const builtin = new Set(SHADOWING_VIDEOS.map(v => v.youtube_video_id));

  async function inspect() {
    setChecking(true); setNotes([]); setDrafts([]);
    try {
      const { videoIds, notes } = await call('/api/admin/shadowing/resolve', { method: 'POST', ...json({ links }) });
      setNotes(notes || []);
      const toDraft = (item: Inspected): Draft => ({ ...item, srt: '', prepare: true, progress: '',
        form: { title: item.title || '', source: item.channel || '', level: 'N4', category: 'Listening Practice', description: '' } });
      setDrafts((videoIds as string[]).map(videoId => ({ ...toDraft({ videoId, status: 'duplicate' }), checking: true })));
      // One video per request, three at a time: caption fetches are slow and must stay under the server time limit.
      const queue = [...videoIds as string[]];
      await Promise.all(Array.from({ length: 3 }, async () => {
        for (let id = queue.shift(); id; id = queue.shift()) {
          const videoId = id;
          let item: Inspected;
          try { item = await call('/api/admin/shadowing/inspect', { method: 'POST', ...json({ videoId }) }); }
          catch (e) { item = { videoId, status: 'blocked', reason: e instanceof Error ? e.message : 'Không kiểm tra được.' }; }
          setDrafts(list => list.map(d => d.videoId === videoId ? toDraft(item) : d));
        }
      }));
    } catch (e) { setNotes([e instanceof Error ? e.message : 'Chưa kiểm tra được link.']); }
    finally { setChecking(false); }
  }
  const patchDraft = (id: string, change: Partial<Draft> | ((d: Draft) => Partial<Draft>)) =>
    setDrafts(list => list.map(d => d.videoId === id ? { ...d, ...(typeof change === 'function' ? change(d) : change) } : d));

  async function save(d: Draft) {
    let cues = d.cues;
    if (!cues?.length) {
      let parsed: ShadowingCue[] = [];
      try { parsed = parseShadowingSubtitles(d.srt); } catch (e) { patchDraft(d.videoId, { error: e instanceof Error ? e.message : 'Phụ đề chưa hợp lệ.' }); return; }
      if (!parsed.length || parsed.some(c => c.start === null || c.end === null)) { patchDraft(d.videoId, { error: 'Cần dán hoặc tải phụ đề SRT/VTT có mốc thời gian.' }); return; }
      cues = parsed;
    }
    if (!d.form.title.trim()) { patchDraft(d.videoId, { error: 'Nhập tên video.' }); return; }
    patchDraft(d.videoId, { error: '', progress: 'Đang lưu…' });
    try {
      const next = [...cues];
      if (d.prepare) for (let i = 0; i < next.length; i += 25) {
        patchDraft(d.videoId, { progress: `Furigana + dịch: ${i}/${next.length} câu…` });
        const r = await call('/api/shadowing/prepare', { method: 'POST', ...json({ cues: next.slice(i, i + 25) }), signal: AbortSignal.timeout(90000) });
        next.splice(i, r.cues.length, ...r.cues);
      }
      patchDraft(d.videoId, { progress: 'Đang lưu vào thư viện…' });
      await call('/api/admin/shadowing/catalog', { method: 'POST', ...json({ videoId: d.videoId, channel: d.channel, ...d.form, cues: next }) });
      patchDraft(d.videoId, { saved: true, progress: `Đã thêm ${next.length} câu vào thư viện.` });
      void load();
    } catch (e) { patchDraft(d.videoId, { progress: '', error: e instanceof Error ? e.message : 'Chưa lưu được.' }); }
  }

  async function update(id: string, body: Record<string, unknown>) {
    setBusy(id);
    try { await call(`/api/admin/shadowing/catalog/${id}`, { method: 'PATCH', ...json(body) }); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : 'Chưa cập nhật được.'); }
    finally { setBusy(''); }
  }
  async function move(index: number, by: -1 | 1) {
    const a = videos[index], b = videos[index + by];
    if (!a || !b) return;
    const oa = a.order ?? index, ob = b.order ?? index + by;
    setBusy(a.youtube_video_id);
    try {
      await call(`/api/admin/shadowing/catalog/${a.youtube_video_id}`, { method: 'PATCH', ...json({ order: oa === ob ? ob + by : ob }) });
      await call(`/api/admin/shadowing/catalog/${b.youtube_video_id}`, { method: 'PATCH', ...json({ order: oa }) });
      await load();
    } catch (e) { alert(e instanceof Error ? e.message : 'Chưa đổi được thứ tự.'); }
    finally { setBusy(''); }
  }
  async function remove(v: YouTubeListeningVideo) {
    if (!confirm(`Xoá "${v.title}" và phụ đề của nó khỏi thư viện? Không hoàn tác được.`)) return;
    setBusy(v.youtube_video_id);
    try { await call(`/api/admin/shadowing/catalog/${v.youtube_video_id}`, { method: 'DELETE' }); await load(); }
    catch (e) { alert(e instanceof Error ? e.message : 'Chưa xoá được.'); }
    finally { setBusy(''); }
  }

  const ready = drafts.filter(d => (d.status === 'ready' || d.status === 'no-captions') && !d.saved);
  return <div className="space-y-6">
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-sm font-bold text-slate-900">Thêm video YouTube vào Shadowing</h2>
      <p className="mt-1 text-xs text-slate-500">Dán một hoặc nhiều link video, hoặc link playlist (tối đa 20 video mỗi lượt). App kiểm tra video có nhúng được, có phụ đề tiếng Nhật và chưa có trong thư viện.</p>
      <textarea className={`${input} mt-3 min-h-24 font-mono text-xs`} value={links} onChange={e => setLinks(e.target.value)} placeholder={'https://www.youtube.com/watch?v=…\nhttps://youtu.be/…\nhttps://www.youtube.com/playlist?list=…'} aria-label="Link YouTube" />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button className={`${btn} bg-indigo-600 text-white`} disabled={checking || !links.trim()} onClick={inspect}>{checking && <Loader2 className="h-3.5 w-3.5 animate-spin" />}{checking ? 'Đang kiểm tra…' : 'Kiểm tra link'}</button>
        {ready.length > 1 && <button className={`${btn} bg-emerald-600 text-white`} onClick={async () => { for (const d of ready) await save(d); }}>Lưu tất cả ({ready.length})</button>}
      </div>
      {notes.map(n => <p key={n} className="mt-2 text-xs text-amber-700">{n}</p>)}
      <div className="mt-4 space-y-3">{drafts.map(d => {
        const [label, tone] = d.checking ? ['Đang kiểm tra…', 'bg-indigo-100 text-indigo-700'] : STATUS[d.status];
        const editable = !d.checking && (d.status === 'ready' || d.status === 'no-captions') && !d.saved;
        const set = (k: keyof Draft['form']) => (e: { target: { value: string } }) => patchDraft(d.videoId, x => ({ form: { ...x.form, [k]: e.target.value } }));
        return <article key={d.videoId} className="flex flex-col gap-3 rounded-lg border border-slate-200 p-3 sm:flex-row">
          <img src={d.thumbnail || `https://i.ytimg.com/vi/${d.videoId}/mqdefault.jpg`} alt="" className="aspect-video w-full self-start rounded-md object-cover sm:w-44" referrerPolicy="no-referrer" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2"><span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${tone}`}>{label}</span><code className="text-[11px] text-slate-500">{d.videoId}</code>{d.cues && <span className="text-[11px] text-slate-500">{d.cues.length} câu phụ đề</span>}{d.channel && <span className="text-[11px] text-slate-500">· {d.channel}</span>}</div>
            {d.reason && !d.checking && <p className="text-xs text-slate-600">{d.reason}</p>}
            {!!d.cues?.length && <p lang="ja" className="truncate text-xs text-slate-600" title="Kiểm tra phụ đề là tiếng Nhật gốc, không phải bản dịch tự động">「{d.cues.slice(0, 2).map(c => c.text).join(' ')}」{d.captionSource === 'native-provider' ? ' · nguồn: dịch vụ phụ đề' : ''}</p>}
            {editable && <>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="text-[11px] font-semibold text-slate-600">Tên video<input className={input} value={d.form.title} onChange={set('title')} /></label>
                <label className="text-[11px] font-semibold text-slate-600">Chủ đề (nhóm trên kệ)<input className={input} value={d.form.source} onChange={set('source')} placeholder="VD: Hội thoại đời sống" /></label>
                <label className="text-[11px] font-semibold text-slate-600">Cấp độ<select className={input} value={d.form.level} onChange={set('level')}>{CATALOG_LEVELS.map(l => <option key={l}>{l}</option>)}</select></label>
                <label className="text-[11px] font-semibold text-slate-600">Loại<select className={input} value={d.form.category} onChange={set('category')}>{CATALOG_CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}</select></label>
              </div>
              <label className="block text-[11px] font-semibold text-slate-600">Mô tả ngắn<textarea className={input} value={d.form.description} onChange={set('description')} /></label>
              {!d.cues?.length && <div className="space-y-1"><input type="file" accept=".srt,.vtt,text/plain" aria-label="File phụ đề" className="text-xs" onChange={async e => { const f = e.target.files?.[0]; if (f && f.size <= 2_000_000) { const text = await f.text(); patchDraft(d.videoId, { srt: text }); } }} /><textarea className={`${input} min-h-20 font-mono text-xs`} value={d.srt} onChange={e => patchDraft(d.videoId, { srt: e.target.value })} placeholder="Dán nội dung SRT/VTT tiếng Nhật…" aria-label="Phụ đề SRT/VTT" /></div>}
              <label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={d.prepare} onChange={e => patchDraft(d.videoId, { prepare: e.target.checked })} /> Tạo furigana và bản dịch tiếng Việt trước khi lưu</label>
              <button className={`${btn} bg-emerald-600 text-white`} disabled={!!d.progress && !d.error} onClick={() => save(d)}>Lưu vào thư viện</button>
            </>}
            {d.progress && <p role="status" className="text-xs text-indigo-700">{d.progress}</p>}
            {d.error && <p role="alert" className="text-xs text-rose-600">{d.error}</p>}
          </div>
        </article>;
      })}</div>
    </section>

    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between"><h2 className="text-sm font-bold text-slate-900">Thư viện Shadowing ({videos.length} video)</h2><button className={`${btn} bg-slate-100 text-slate-700`} onClick={() => void load()}>Tải lại</button></div>
      {listError && <p className="mt-2 text-xs text-rose-600">{listError} — đang hiện danh sách có sẵn trong app.</p>}
      <ul className="mt-3 divide-y divide-slate-100">{videos.map((v, i) => {
        const id = v.youtube_video_id, hidden = v.status === 'hidden', added = !builtin.has(id);
        return <li key={id} className={`py-2 ${hidden ? 'opacity-50' : ''}`}>
          <div className="flex items-center gap-3">
            <img src={`https://i.ytimg.com/vi/${id}/default.jpg`} alt="" className="h-10 w-16 shrink-0 rounded object-cover" referrerPolicy="no-referrer" />
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-slate-800">{v.title}</p><p className="truncate text-[11px] text-slate-500">{v.level} · {v.source}{v.duration ? ` · ${v.duration}` : ''}{v.cueCount ? ` · ${v.cueCount} câu` : ''}{added ? ' · thêm qua quản trị' : ' · có sẵn'}{hidden ? ' · đang ẩn' : ''}</p></div>
            <select aria-label="Cấp độ" className="rounded border border-slate-200 px-1 py-1 text-xs" value={v.level} disabled={busy === id} onChange={e => update(id, { level: e.target.value })}>{CATALOG_LEVELS.map(l => <option key={l}>{l}</option>)}</select>
            <button title="Lên" aria-label="Chuyển lên" className="p-1 text-slate-500 disabled:opacity-30" disabled={!!busy || i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></button>
            <button title="Xuống" aria-label="Chuyển xuống" className="p-1 text-slate-500 disabled:opacity-30" disabled={!!busy || i === videos.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></button>
            <button title={hidden ? 'Hiện' : 'Ẩn'} aria-label={hidden ? 'Hiện video' : 'Ẩn video'} className="p-1 text-slate-500" disabled={busy === id} onClick={() => update(id, { status: hidden ? 'active' : 'hidden' })}>{hidden ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
            <button title="Sửa thông tin" aria-label="Sửa thông tin" className="p-1 text-slate-500" onClick={() => setEditing(editing === id ? null : id)}><Pencil className="h-4 w-4" /></button>
            {added && <button title="Xoá" aria-label="Xoá video" className="p-1 text-rose-500" disabled={busy === id} onClick={() => remove(v)}><Trash2 className="h-4 w-4" /></button>}
          </div>
          {editing === id && <EditRow video={v} added={added} onSave={async body => { await update(id, body); setEditing(null); }} />}
        </li>;
      })}</ul>
    </section>
  </div>;
}

function EditRow({ video, added, onSave }: { video: YouTubeListeningVideo; added: boolean; onSave: (body: Record<string, string>) => Promise<void> }) {
  const [f, setF] = useState({ title: video.title, source: video.source, category: video.category, description: video.description });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF(x => ({ ...x, [k]: e.target.value }));
  return <div className="mt-2 grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-2">
    <label className="text-[11px] font-semibold text-slate-600">Tên video<input className={input} value={f.title} onChange={set('title')} /></label>
    <label className="text-[11px] font-semibold text-slate-600">Chủ đề<input className={input} value={f.source} onChange={set('source')} /></label>
    <label className="text-[11px] font-semibold text-slate-600">Loại<select className={input} value={f.category} onChange={set('category')}>{CATALOG_CATEGORIES.map(c => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}</select></label>
    <label className="text-[11px] font-semibold text-slate-600 sm:col-span-2">Mô tả<textarea className={input} value={f.description} onChange={set('description')} /></label>
    <div className="flex flex-wrap gap-2 sm:col-span-2">
      <button className={`${btn} bg-indigo-600 text-white`} onClick={() => onSave(f)}>Lưu thông tin</button>
      {added && <a className={`${btn} bg-slate-200 text-slate-700`} href={`/shadowing?v=${video.youtube_video_id}&edit=1&catalog=1`} target="_blank" rel="noreferrer">Sửa phụ đề</a>}
    </div>
  </div>;
}
