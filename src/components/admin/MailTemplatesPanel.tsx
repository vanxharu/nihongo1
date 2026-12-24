import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from '../ui/Toasts';
import AdminDialog from '../AdminDialog';
import { MAIL_DEFS, MAIL_KEYS, MAIL_VARS, LANGS, OPT_OUT_KEYS, SEND_NOW_KEYS, SAMPLE_WORD, renderMail, type MailKey, type MailTemplate, type Lang, type MailVars } from '../../data/mailTemplates';

const input = 'w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white';
const btn = 'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40';

/** Admin sửa mẫu mail: chọn ngôn ngữ gửi, sửa chữ (khung cố định) hoặc HTML, chèn {biến}, xem trước, gửi thử. */
export default function MailTemplatesPanel() {
  const { billing } = useAuth();
  const [all, setAll] = useState<Record<string, MailTemplate> | null>(null);
  const [custom, setCustom] = useState<string[]>([]);
  const [sample, setSample] = useState<MailVars>({});
  const [key, setKey] = useState<MailKey>('welcome');
  const [tpl, setTpl] = useState<MailTemplate | null>(null);
  const [lang, setLang] = useState<Lang>('vi');
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const lastField = useRef<{ el: HTMLInputElement | HTMLTextAreaElement; apply: (v: string) => void } | null>(null);

  useEffect(() => {
    billing('/api/admin/mail-templates').then(r => {
      if (!r.success) return toast(r.error || 'Không tải được mẫu mail.');
      setAll(r.templates); setCustom(r.customized); setSample(r.sample);
    });
  }, []);
  useEffect(() => { if (all) { setTpl(structuredClone(all[key])); setLang(all[key].langs[0] || 'vi'); } }, [key, all]);

  const def = MAIL_DEFS[key];
  const preview = useMemo(() => tpl && renderMail(tpl, def, { user: 'Minh Anh', email: 'minhanh@example.com', ...sample }, {
    appUrl: window.location.origin, unsubscribeUrl: OPT_OUT_KEYS.includes(key) ? `${window.location.origin}/api/email/unsubscribe` : undefined, word: SAMPLE_WORD,
  }), [tpl, key, sample]);
  if (!all || !tpl) return <p className="text-sm text-slate-400 p-4">Đang tải mẫu mail…</p>;

  const dirty = JSON.stringify(tpl) !== JSON.stringify(all[key]);
  const set = (patch: Partial<MailTemplate>) => setTpl({ ...tpl, ...patch });
  const setText = (field: 'subject' | 'title' | 'body' | 'cta', v: string) => setTpl({ ...tpl, text: { ...tpl.text, [lang]: { ...tpl.text[lang], [field]: v } } });
  const toggleLang = (l: Lang) => {
    const langs = tpl.langs.includes(l) ? tpl.langs.filter(x => x !== l) : [...tpl.langs, l];
    if (!langs.length) return toast('Cần ít nhất 1 ngôn ngữ.');
    set({ langs });
    if (!langs.includes(lang)) setLang(langs[0]);
  };
  const track = (apply: (v: string) => void) => ({ onFocus: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => { lastField.current = { el: e.currentTarget, apply }; } });
  const insertVar = (v: string) => {
    const f = lastField.current;
    if (!f) return toast('Bấm vào ô cần chèn trước.');
    const { el } = f, at = el.selectionStart ?? el.value.length, end = el.selectionEnd ?? at;
    f.apply(el.value.slice(0, at) + `{${v}}` + el.value.slice(end));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(at + v.length + 2, at + v.length + 2); });
  };
  const toHtmlMode = () => {
    if (!tpl.html?.html && !window.confirm('Chuyển sang sửa HTML? Bản HTML được tạo từ bản chữ hiện tại; sau đó sửa chữ ở chế độ khung sẽ không còn tác dụng cho tới khi quay lại.')) return;
    const r = renderMail({ ...tpl, mode: 'text' }, def, Object.fromEntries(def.vars.map(v => [v, `{${v}}`])), { appUrl: '{app_url}', unsubscribeUrl: OPT_OUT_KEYS.includes(key) ? '{unsubscribe_url}' : undefined });
    set({ mode: 'html', html: tpl.html?.html ? tpl.html : { subject: r.subject, html: r.html } });
  };
  const save = async () => {
    setBusy(true);
    const r = await fetchJson('PUT', `/api/admin/mail-templates/${key}`, tpl).catch(e => ({ success: false, error: `Không gửi được yêu cầu: ${e?.message || e}` }));
    setBusy(false);
    if (!r.success) return toast(r.error || 'Không lưu được.');
    setAll({ ...all, [key]: r.template }); setCustom([...new Set([...custom, key])]); toast('Đã lưu mẫu ✓');
  };
  const reset = async () => {
    if (!window.confirm('Khôi phục mẫu mặc định? Bản đã sửa sẽ mất.')) return;
    const r = await fetchJson('DELETE', `/api/admin/mail-templates/${key}`);
    if (!r.success) return toast(r.error || 'Lỗi');
    setAll({ ...all, [key]: r.template }); setCustom(custom.filter(k => k !== key)); toast('Đã khôi phục mặc định');
  };
  const test = async () => { setBusy(true); const r = await billing(`/api/admin/mail-templates/${key}/test`, tpl); setBusy(false); toast(r.success ? 'Đã gửi thử tới email của bạn' : r.error || 'Lỗi'); };
  // billing() chỉ hỗ trợ GET/POST; PUT/DELETE gọi thẳng với token.
  async function fetchJson(method: string, path: string, body?: unknown) {
    const { auth } = await import('../../lib/firebase');
    const token = await auth.currentUser?.getIdToken();
    const r = await fetch(path, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, ...(body !== undefined && { body: JSON.stringify(body) }) });
    // Máy chủ trả lỗi không phải JSON (hết thời gian, quá tải…): hiện mã lỗi để biết nguyên nhân.
    const raw = await r.text().catch(() => '');
    try { return JSON.parse(raw); } catch { return { success: false, error: `Máy chủ trả lỗi ${r.status}: ${raw.slice(0, 120) || r.statusText}` }; }
  }

  const groups = [...new Set(MAIL_KEYS.map(k => MAIL_DEFS[k].group))];
  const t = tpl.text[lang];
  return (
    <div className="space-y-3">
    <MailSchedulePanel />
    <div className="grid lg:grid-cols-[220px_1fr_1fr] gap-3">
      <nav className="bg-white rounded-xl border border-slate-100 p-2 text-sm space-y-2 self-start">
        {groups.map(g => (
          <div key={g}>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2 py-1">{g}</div>
            {MAIL_KEYS.filter(k => MAIL_DEFS[k].group === g).map(k => (
              <button key={k} type="button" onClick={() => setKey(k)} className={`w-full text-left px-2 py-1.5 rounded-md cursor-pointer flex justify-between ${k === key ? 'bg-indigo-50 text-indigo-700 font-bold' : 'hover:bg-slate-50'}`}>
                <span className={all[k].enabled === false ? 'line-through text-slate-400' : ''}>{MAIL_DEFS[k].label}</span>
                <span className="text-[10px] text-slate-400">{all[k].langs.map(l => l.toUpperCase()).join('+')}{custom.includes(k) ? ' ✎' : ''}</span>
              </button>
            ))}
          </div>
        ))}
      </nav>

      <div className="bg-white rounded-xl border border-slate-100 p-3 space-y-3 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <b className="text-base">{def.label}</b>
          <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={tpl.enabled !== false} onChange={e => set({ enabled: e.target.checked })} /> Đang gửi</label>
          <div className="ml-auto flex rounded-lg overflow-hidden border border-slate-200 text-xs font-bold">
            <button type="button" onClick={() => set({ mode: 'text' })} className={`px-2 py-1 ${tpl.mode === 'text' ? 'bg-slate-800 text-white' : ''}`}>Chữ + khung</button>
            <button type="button" onClick={toHtmlMode} className={`px-2 py-1 ${tpl.mode === 'html' ? 'bg-slate-800 text-white' : ''}`}>HTML</button>
          </div>
        </div>

        <div>
          <div className="text-xs font-bold text-slate-500 mb-1">Ngôn ngữ gửi (bấm theo thứ tự muốn hiện; nhiều ngôn ngữ = nối tiếp trong 1 mail)</div>
          <div className="flex gap-2">
            {LANGS.map(l => {
              const i = tpl.langs.indexOf(l.id);
              return <button key={l.id} type="button" onClick={() => toggleLang(l.id)} className={`${btn} ${i >= 0 ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}>{i >= 0 ? `${i + 1}. ` : ''}{l.label}</button>;
            })}
          </div>
        </div>

        <div>
          <div className="text-xs font-bold text-slate-500 mb-1">Biến tự điền (bấm để chèn vào ô đang chọn)</div>
          <div className="flex flex-wrap gap-1">
            {def.vars.map(v => <button key={v} type="button" title={MAIL_VARS[v]} onMouseDown={e => e.preventDefault()} onClick={() => insertVar(v)} className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-mono text-[11px] cursor-pointer">{`{${v}}`}<span className="font-sans text-amber-600"> {MAIL_VARS[v]}</span></button>)}
            {tpl.mode === 'html' && <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => insertVar('unsubscribe_url')} className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-mono text-[11px]">{'{unsubscribe_url}'}</button>}
          </div>
        </div>

        {tpl.mode === 'text' ? (
          <>
            <div className="flex gap-1 border-b border-slate-100">
              {LANGS.map(l => <button key={l.id} type="button" onClick={() => setLang(l.id)} className={`px-3 py-1.5 text-xs font-bold border-b-2 ${lang === l.id ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-400'}`}>{l.label}{!tpl.langs.includes(l.id) && ' (không gửi)'}</button>)}
            </div>
            <label className="block text-xs font-bold text-slate-500">Tiêu đề mail<input className={input} value={t.subject} onChange={e => setText('subject', e.target.value)} {...track(v => setText('subject', v))} /></label>
            <label className="block text-xs font-bold text-slate-500">Dòng tiêu đề trong mail<input className={input} value={t.title} onChange={e => setText('title', e.target.value)} {...track(v => setText('title', v))} /></label>
            <label className="block text-xs font-bold text-slate-500">Nội dung <span className="font-normal">(dòng trống = đoạn mới · **đậm** · "- " gạch đầu dòng)</span>
              <textarea className={`${input} font-mono text-[13px]`} rows={10} value={t.body} onChange={e => setText('body', e.target.value)} {...track(v => setText('body', v))} /></label>
            {def.path !== undefined && <label className="block text-xs font-bold text-slate-500">Chữ trên nút (mở {def.path}; để trống = không có nút)<input className={input} value={t.cta || ''} onChange={e => setText('cta', e.target.value)} {...track(v => setText('cta', v))} /></label>}
          </>
        ) : (
          <>
            <label className="block text-xs font-bold text-slate-500">Tiêu đề mail<input className={input} value={tpl.html?.subject || ''} onChange={e => set({ html: { html: tpl.html?.html || '', subject: e.target.value } })} {...track(v => set({ html: { html: tpl.html?.html || '', subject: v } }))} /></label>
            <label className="block text-xs font-bold text-slate-500">HTML toàn bộ mail
              <textarea className={`${input} font-mono text-[12px]`} rows={18} spellCheck={false} value={tpl.html?.html || ''} onChange={e => set({ html: { subject: tpl.html?.subject || '', html: e.target.value } })} {...track(v => set({ html: { subject: tpl.html?.subject || '', html: v } }))} /></label>
            <p className="text-[11px] text-slate-500">Ở chế độ HTML, phần chọn ngôn ngữ phía trên không áp dụng: bạn tự viết các khối ngôn ngữ trong HTML.</p>
          </>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          <button type="button" disabled={busy || !dirty} onClick={save} className={`${btn} bg-indigo-600 text-white`}>Lưu mẫu</button>
          <button type="button" disabled={busy} onClick={test} className={`${btn} bg-slate-100`}>Gửi thử cho tôi</button>
          {SEND_NOW_KEYS.includes(key) && <button type="button" disabled={busy || dirty} title={dirty ? 'Lưu mẫu trước khi gửi' : undefined} onClick={() => setSending(true)} className={`${btn} bg-emerald-600 text-white`}>Gửi ngay cho học viên</button>}
          {custom.includes(key) && <button type="button" onClick={reset} className={`${btn} bg-rose-50 text-rose-700`}>Khôi phục mặc định</button>}
          {dirty && <span className="text-xs text-amber-600 self-center">Chưa lưu</span>}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-100 p-3 space-y-2 self-start lg:sticky lg:top-3">
        <div className="text-xs text-slate-500">Xem trước (dữ liệu mẫu)</div>
        <div className="text-sm font-bold break-words">{preview?.subject}</div>
        <iframe title="Xem trước mail" sandbox="" srcDoc={preview?.html} className="w-full h-[620px] rounded-lg border border-slate-100 bg-white" />
      </div>
      {sending && <SendNowDialog mailKey={key} onClose={() => setSending(false)} />}
    </div>
    </div>
  );
}

type Job = 'dawn' | 'morning' | 'evening' | 'nag' | 'weekly' | 'report';
type Schedule = Record<Job, { hour: number; on: boolean; day?: number }>;
const JOB_INFO: [Job, string, string][] = [
  ['dawn', 'Sáng sớm', 'Bỏ học hôm qua'],
  ['morning', 'Buổi sáng', 'Mất chuỗi · Vắng 3 ngày · Gọi quay lại · VIP sắp/đã hết hạn'],
  ['evening', 'Buổi tối', 'Nhắc học (7 bản) · Chuỗi sắp mất'],
  ['nag', 'Nhắc lần 2', 'Người đã nhận nhắc tối mà vẫn chưa học (phải sau giờ buổi tối)'],
  ['weekly', 'Tổng kết tuần', 'Tổng kết tuần'],
  ['report', 'Báo cáo cho admin', 'Tin Telegram về hôm qua: học viên mới, hoạt động, tiền nạp, chờ duyệt, VIP'],
];
const DAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

/** Giờ gửi mail tự động (giờ Việt Nam). Máy chủ chạy mỗi giờ và gửi đợt nào trùng giờ đã hẹn; có thể trễ tối đa ~1 tiếng. */
function MailSchedulePanel() {
  const { billing } = useAuth();
  const [saved, setSaved] = useState<Schedule | null>(null);
  const [s, setS] = useState<Schedule | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { billing('/api/admin/mail-schedule').then(r => { if (r.success) { setSaved(r.schedule); setS(r.schedule); } }); }, []);
  if (!s) return null;
  const set = (j: Job, patch: Partial<Schedule[Job]>) => setS({ ...s, [j]: { ...s[j], ...patch } });
  const save = async () => {
    setBusy(true);
    const r = await billing('/api/admin/mail-schedule', s);
    setBusy(false);
    if (!r.success) return toast(r.error || 'Không lưu được giờ gửi.');
    setSaved(r.schedule); setS(r.schedule); toast('Đã lưu giờ gửi ✓');
  };
  const dirty = JSON.stringify(s) !== JSON.stringify(saved);
  return (
    <section className="bg-white rounded-xl border border-slate-100 p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div><b>Giờ gửi tự động</b> <span className="text-xs text-slate-500">(giờ Việt Nam, có thể trễ tối đa ~1 tiếng)</span></div>
        <button type="button" disabled={busy || !dirty} onClick={save} className={`${btn} bg-indigo-600 text-white`}>Lưu giờ gửi</button>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {JOB_INFO.map(([j, name, mails]) => (
          <div key={j} className={`rounded-lg border p-2 space-y-1.5 ${s[j].on ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-100 opacity-60'}`}>
            <label className="flex items-center justify-between gap-2 font-bold cursor-pointer">{name}
              <input type="checkbox" checked={s[j].on} onChange={e => set(j, { on: e.target.checked })} aria-label={`Bật ${name}`} />
            </label>
            <div className="flex gap-1">
              {j === 'weekly' && <select className={input} value={s[j].day} onChange={e => set(j, { day: Number(e.target.value) })} aria-label="Ngày trong tuần">{DAYS.map((d, i) => <option key={i} value={i}>{d}</option>)}</select>}
              <select className={input} value={s[j].hour} onChange={e => set(j, { hour: Number(e.target.value) })} aria-label={`Giờ gửi ${name}`}>{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{h}:00</option>)}</select>
            </div>
            <p className="text-[11px] text-slate-500 leading-snug">{mails}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Chọn người nhận: tất cả học viên hoặc tick từng người. Số liệu trong mail lấy theo từng người ở máy chủ. */
function SendNowDialog({ mailKey, onClose }: { mailKey: MailKey; onClose: () => void }) {
  const { billing } = useAuth();
  const [users, setUsers] = useState<any[] | null>(null);
  const [all, setAll] = useState(true);
  const [picked, setPicked] = useState<string[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { billing('/api/admin/users').then(r => setUsers(r.success ? r.users.filter((u: any) => u.email) : [])); }, []);
  const shown = (users || []).filter(u => `${u.name} ${u.email}`.toLowerCase().includes(q.toLowerCase()));
  const count = all ? users?.length ?? 0 : picked.length;
  const send = async () => {
    if (!window.confirm(`Gửi "${MAIL_DEFS[mailKey].label}" tới ${count} học viên? Không thu hồi được.`)) return;
    setBusy(true);
    const r = await billing(`/api/admin/mail-templates/${mailKey}/send`, { uids: all ? [] : picked });
    setBusy(false);
    if (!r.success) return toast(r.error || 'Gửi không được.');
    toast(`Đã gửi ${r.sent}/${r.total}${r.skipped ? ` · bỏ qua ${r.skipped} (huỷ nhận hoặc lỗi)` : ''}${r.unfinished ? ` · còn ${r.unfinished} chưa gửi, bấm gửi lại` : ''}`);
    onClose();
  };
  return (
    <AdminDialog label="Gửi ngay" onClose={onClose}>
      <div className="bg-white rounded-xl p-4 w-[min(92vw,460px)] space-y-3 text-sm">
        <b className="text-base">Gửi ngay: {MAIL_DEFS[mailKey].label}</b>
        <p className="text-xs text-slate-500">Gửi bản mẫu đã lưu. Biến như {'{due}'}, {'{streak}'}, {'{balance}'} lấy đúng số của từng người.</p>
        <label className="flex items-center gap-2 cursor-pointer"><input type="radio" checked={all} onChange={() => setAll(true)} />Tất cả học viên ({users?.length ?? '…'})</label>
        <label className="flex items-center gap-2 cursor-pointer"><input type="radio" checked={!all} onChange={() => setAll(false)} />Chọn từng người ({picked.length})</label>
        {!all && <>
          <input className={input} placeholder="Tìm tên hoặc email…" value={q} onChange={e => setQ(e.target.value)} />
          <div className="max-h-64 overflow-auto border border-slate-100 rounded-lg divide-y divide-slate-100">
            {users === null ? <p className="p-3 text-slate-400">Đang tải…</p> : shown.map(u => (
              <label key={u.uid} className="flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-slate-50">
                <input type="checkbox" checked={picked.includes(u.uid)} onChange={e => setPicked(e.target.checked ? [...picked, u.uid] : picked.filter(x => x !== u.uid))} />
                <span className="font-bold truncate">{u.name || 'Học viên'}</span><span className="text-xs text-slate-400 truncate">{u.email}</span>
              </label>
            ))}
          </div>
        </>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={`${btn} bg-slate-100`}>Huỷ</button>
          <button type="button" disabled={busy || !count} onClick={send} className={`${btn} bg-emerald-600 text-white`}>{busy ? 'Đang gửi…' : `Gửi cho ${count} người`}</button>
        </div>
      </div>
    </AdminDialog>
  );
}
