import { useEffect, useRef, useState } from 'react';
import { buildVoiceSeed, type VoiceItem } from '../../utils/voiceSeed';
import { wavToMp3 } from '../../utils/wavToMp3';

/**
 * Tạo giọng đọc bằng VOICEVOX (hoặc AivisSpeech) chạy trên máy này rồi tải lên web.
 * Trình duyệt gọi thẳng engine (VOICEVOX http://127.0.0.1:50021, AivisSpeech :10101), nén mp3 rồi gửi lên /api/admin/voice/upload.
 */
const ENGINES = [
  { id: 'voicevox', name: 'VOICEVOX', url: 'http://127.0.0.1:50021' },
  { id: 'aivis', name: 'AivisSpeech', url: 'http://127.0.0.1:10101' },
];
type Style = { id: number; label: string; speaker: string };
const LS = 'nihongo_aivis_settings_v1';
const DONE = 'nihongo_aivis_done_v1';
const SAMPLE = 'はじめまして。今日から一緒に日本語を勉強しましょう。';

const load = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } };
const itemId = (x: VoiceItem) => `${x.g}|${x.text}`;
function loadDone(): Set<string> { try { return new Set(JSON.parse(localStorage.getItem(DONE) || '[]')); } catch { return new Set(); } }
function saveDone(s: Set<string>) { try { localStorage.setItem(DONE, JSON.stringify([...s])); } catch { /* đầy bộ nhớ: lần sau hỏi lại server */ } }

function toBase64(bytes: Uint8Array) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); }

export default function AivisVoicePanel() {
  const saved = load();
  const [base, setBase] = useState<string>(saved.base || ENGINES[0].url);
  const [styles, setStyles] = useState<Style[]>([]);
  const [female, setFemale] = useState<number | ''>(saved.female ?? '');
  const [male, setMale] = useState<number | ''>(saved.male ?? '');
  const [status, setStatus] = useState('');
  const [connError, setConnError] = useState(false);
  const [queueCount, setQueueCount] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, failed: 0, current: '' });
  const stopRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => { localStorage.setItem(LS, JSON.stringify({ base, female, male })); }, [base, female, male]);
  useEffect(() => {
    fetch('/api/admin/voice/queue').then(r => r.ok ? r.json() : null).then(d => d && setQueueCount(d.items.length)).catch(() => {});
  }, []);

  const engine = base.replace(/\/+$/, '');
  const connect = async () => {
    setStatus('Đang kết nối phần mềm đọc…'); setConnError(false);
    try {
      const r = await fetch(`${engine}/speakers`);
      if (!r.ok) throw new Error(String(r.status));
      const list = await r.json();
      const all: Style[] = list.flatMap((sp: any) => (sp.styles || []).filter((st: any) => !st.type || st.type === 'talk').map((st: any) => ({ id: st.id, label: `${sp.name} · ${st.name}`, speaker: sp.name })));
      setStyles(all);
      if (female === '' && all[0]) setFemale(all[0].id);
      setStatus(`Đã kết nối: ${all.length} kiểu giọng.`);
    } catch {
      setConnError(true);
      setStatus('Không kết nối được. Phần mềm đã mở chưa?');
    }
  };

  const synth = async (text: string, speaker: number) => {
    const q = await fetch(`${engine}/audio_query?text=${encodeURIComponent(text)}&speaker=${speaker}`, { method: 'POST' });
    if (!q.ok) throw new Error(`audio_query ${q.status}`);
    const query = await q.json();
    const w = await fetch(`${engine}/synthesis?speaker=${speaker}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(query) });
    if (!w.ok) throw new Error(`synthesis ${w.status}`);
    return wavToMp3(await w.arrayBuffer());
  };

  const preview = async (speaker: number | '') => {
    if (speaker === '') return;
    try {
      setStatus('Đang tạo câu nghe thử…');
      const mp3 = await synth(SAMPLE, speaker);
      audioRef.current?.pause();
      audioRef.current = new Audio(URL.createObjectURL(new Blob([mp3], { type: 'audio/mpeg' })));
      await audioRef.current.play();
      setStatus('Đang phát câu thử.');
    } catch (e: any) { setStatus(`Nghe thử lỗi: ${e?.message || e}`); }
  };

  const run = async (mode: 'queue' | 'all') => {
    if (female === '') { setStatus('Chọn giọng nữ trước.'); return; }
    stopRef.current = false; setRunning(true);
    try {
      const engineName = ENGINES.find(e => engine.endsWith(e.url.split(':').pop()!))?.name || 'VOICEVOX';
      const credits = [...new Set([female, male].filter(v => v !== '').map(v => styles.find(st => st.id === v)?.speaker).filter(Boolean).map(n => `${engineName}:${n}`))];
      await fetch('/api/admin/voice/credit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ credits }) }).catch(() => {});
      setStatus('Đang lấy danh sách câu…');
      const queue: VoiceItem[] = await fetch('/api/admin/voice/queue').then(r => r.ok ? r.json() : { items: [] }).then(d => d.items).catch(() => []);
      const seed = mode === 'all' ? await buildVoiceSeed() : [];
      const seen = new Set<string>(); const list: VoiceItem[] = [];
      for (const x of [...queue, ...seed]) { const id = itemId(x); if (!seen.has(id)) { seen.add(id); list.push(x); } }
      const done = loadDone();
      let todo = list.filter(x => !done.has(itemId(x)));
      // Kiểm tra song song từng lô 300 câu, có tiến độ; lô lỗi/treo coi như chưa có (tải lên lại cũng không sao).
      const missing: VoiceItem[] = [];
      const batches: VoiceItem[][] = [];
      for (let i = 0; i < todo.length; i += 300) batches.push(todo.slice(i, i + 300));
      let checked = 0, next = 0;
      setStatus(`Đang kiểm tra câu nào đã có trên web: 0/${todo.length}…`);
      const worker = async () => {
        while (next < batches.length && !stopRef.current) {
          const batch = batches[next++];
          let have: boolean[] = [];
          try {
            const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 25000);
            const r = await fetch('/api/admin/voice/have', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: batch }), signal: ctrl.signal });
            clearTimeout(timer);
            if (r.ok) have = (await r.json()).have;
          } catch { /* coi như chưa có */ }
          batch.forEach((x, k) => { if (have[k]) done.add(itemId(x)); else missing.push(x); });
          checked += batch.length;
          setStatus(`Đang kiểm tra câu nào đã có trên web: ${checked}/${todo.length}…`);
        }
      };
      await Promise.all(Array.from({ length: 4 }, worker));
      saveDone(done);
      todo = missing;
      let ok = 0, failed = 0, streak = 0;
      setProgress({ done: 0, total: todo.length, failed: 0, current: '' });
      for (const item of todo) {
        if (stopRef.current) break;
        setProgress({ done: ok, total: todo.length, failed, current: item.text });
        const speaker = item.g === 'm' && male !== '' ? male : female;
        try {
          const mp3 = await synth(item.text, speaker);
          const up = await fetch('/api/admin/voice/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: item.text, g: item.g, base64: toBase64(mp3) }) });
          if (!up.ok) throw new Error(`upload ${up.status}`);
          ok++; streak = 0; done.add(itemId(item));
          if (ok % 25 === 0) saveDone(done);
        } catch (e: any) {
          failed++; streak++;
          if (streak >= 5) { setStatus(`Dừng vì lỗi liên tiếp: ${e?.message || e}. Kiểm tra AivisSpeech/mạng rồi bấm lại để chạy tiếp.`); break; }
          await new Promise(r => setTimeout(r, 2000 * streak));
        }
      }
      saveDone(done);
      setProgress(p => ({ ...p, done: ok, failed, current: '' }));
      if (streak < 5) setStatus(stopRef.current ? `Đã dừng. Xong ${ok} câu.` : `Hoàn tất: tạo ${ok} câu, lỗi ${failed}.`);
    } catch (e: any) {
      setStatus(`Lỗi: ${e?.message || e}`);
    } finally { setRunning(false); }
  };

  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0;
  const select = (value: number | '', set: (v: number | '') => void, allowNone: boolean) => (
    <select className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white disabled:bg-slate-50" value={value} onChange={e => set(e.target.value === '' ? '' : Number(e.target.value))} disabled={!styles.length}>
      {allowNone && <option value="">(dùng giọng nữ)</option>}
      {!allowNone && !styles.length && <option value="">Chưa kết nối</option>}
      {styles.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
    </select>
  );

  return (
    <div className="space-y-4 text-sm" data-aivis-panel>
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <h3 className="font-bold text-slate-900">Giọng đọc VOICEVOX / AivisSpeech</h3>
        <p className="text-xs text-slate-600">Mở VOICEVOX (hoặc AivisSpeech) trên máy này, kết nối, chọn giọng rồi bấm tạo. Trình duyệt dùng phần mềm trên máy bạn để đọc từng câu và tải file lên web, sau đó nghe được trên mọi thiết bị.</p>
        <div className="flex gap-2" role="group" aria-label="Phần mềm">
          {ENGINES.map(e => <button key={e.id} type="button" onClick={() => { setBase(e.url); setStyles([]); setFemale(''); setMale(''); setConnError(false); setStatus(''); }}
            className={`px-3 py-1 rounded-lg border text-xs font-bold ${base === e.url ? 'bg-slate-900 text-white border-slate-900' : 'border-slate-300 text-slate-700'}`} disabled={running}>{e.name}</button>)}
        </div>
        <div className="flex gap-2">
          <input className="flex-1 min-w-0 border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm bg-white" value={base} onChange={e => setBase(e.target.value)} aria-label="Địa chỉ engine" />
          <button type="button" className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold disabled:opacity-50" onClick={connect} disabled={running}>Kết nối</button>
        </div>
        {connError && (
          <div className="text-xs bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-1">
            <p className="font-bold">Cần cho phép web gọi phần mềm đọc (làm một lần):</p>
            <p>1. Mở VOICEVOX/AivisSpeech, rồi mở <a className="underline" href={`${engine}/setting`} target="_blank" rel="noreferrer">{engine}/setting</a>.</p>
            <p>2. Mục CORS Policy Mode chọn <b>all</b> (hoặc thêm <b>{window.location.origin}</b> vào Allow Origin), bấm Lưu.</p>
            <p>3. Tắt và mở lại phần mềm, rồi bấm Kết nối. Nếu Chrome hỏi quyền truy cập thiết bị trong mạng nội bộ, chọn Cho phép.</p>
          </div>
        )}
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1"><span className="text-xs font-bold">Giọng nữ</span>{select(female, setFemale, false)}
            <button type="button" className="mt-1 px-2.5 py-1 rounded-lg border border-slate-300 text-slate-700 text-xs font-bold disabled:opacity-50" onClick={() => preview(female)} disabled={female === '' || running}>▶ Nghe thử</button></label>
          <label className="flex flex-col gap-1"><span className="text-xs font-bold">Giọng nam</span>{select(male, setMale, true)}
            <button type="button" className="mt-1 px-2.5 py-1 rounded-lg border border-slate-300 text-slate-700 text-xs font-bold disabled:opacity-50" onClick={() => preview(male)} disabled={male === '' || running}>▶ Nghe thử</button></label>
        </div>
        <p className="text-xs text-slate-500">Mỗi câu lẻ được tạo bằng cả hai giọng, lúc học chọn ngẫu nhiên; hội thoại đọc theo vai. Mỗi giọng có điều khoản riêng; VOICEVOX yêu cầu ghi "VOICEVOX:tên nhân vật" – app tự hiện dòng ghi tên các giọng đã dùng. Đổi giọng sau khi đã tạo thì chỉ câu mới dùng giọng mới.</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap gap-2">
          <button type="button" className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold disabled:opacity-50" onClick={() => run('queue')} disabled={running || !styles.length}>Tạo câu web đã cần{queueCount != null ? ` (${queueCount})` : ''}</button>
          <button type="button" className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold disabled:opacity-50" onClick={() => run('all')} disabled={running || !styles.length}>Tạo toàn bộ câu chưa có mp3 (~7.900 file)</button>
          {running && <button type="button" className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-bold" onClick={() => { stopRef.current = true; }}>Dừng</button>}
        </div>
        {status && <p className="text-xs text-slate-700" role="status">{status}</p>}
        {progress.total > 0 && (
          <div className="space-y-1">
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} /></div>
            <p className="text-xs text-slate-600">{progress.done}/{progress.total} câu ({pct}%) · lỗi {progress.failed}{progress.current ? ` · đang đọc: ${progress.current.slice(0, 40)}` : ''}</p>
          </div>
        )}
        <p className="text-xs text-slate-500">Có thể dừng bất cứ lúc nào; lần sau bấm lại sẽ tiếp tục từ câu chưa có. Câu nào web cần mà chưa có giọng sẽ tự vào danh sách "câu web đã cần".</p>
      </div>
    </div>
  );
}
