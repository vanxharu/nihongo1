import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { Download, Trash2, UploadCloud } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import type { DailyExam } from '../types';
import { COLS, norm, rowsToQuestions } from '../utils/examImport';

const CHUNK = 512 * 1024; // khớp EXAM_MEDIA_CHUNK ở máy chủ
const toBase64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const fr = new FileReader(); fr.onload = () => resolve(String(fr.result).split(',')[1] || ''); fr.onerror = () => reject(fr.error); fr.readAsDataURL(blob);
});

export default function AdminExamImport() {
  const { token } = useAuth();
  const [title, setTitle] = useState(''); const [level, setLevel] = useState('N4'); const [year, setYear] = useState(''); const [minutes, setMinutes] = useState('125');
  const [raw, setRaw] = useState<Record<string, unknown>[]>([]);
  const [media, setMedia] = useState<File[]>([]);
  const [exams, setExams] = useState<DailyExam[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(''); const [confirmDelete, setConfirmDelete] = useState('');

  const examId = `custom_${norm(title).slice(0, 50)}`;
  const parsed = rowsToQuestions(raw, examId);
  const have = new Map(media.map(f => [f.name, f]));
  const missing = parsed.files.filter(n => !have.has(n));
  const replacing = exams.some(e => e.id === examId);
  const load = () => fetch('/api/custom-exams', { cache: 'no-store' }).then(r => r.json()).then(d => Array.isArray(d) && setExams(d)).catch(() => {});
  useEffect(() => { load(); }, []);

  const template = () => {
    const ws = XLSX.utils.aoa_to_sheet([COLS.map(c => c[1]),
      ['Từ vựng', 'もんだい1　＿＿＿の ことばは ひらがなで どう かきますか。', 1, '', '【山】に のぼります。', 'やま', 'かわ', 'うみ', 'そら', 1, '山 = やま (núi).', '', '', '', '', ''],
      ['', '', 2, '', '【水】を のみます。', 'みす', 'みず', 'すい', 'ひ', 2, '', '', '', '', '', ''],
      ['Ngữ pháp', 'もんだい1　（　）に 何を 入れますか。', 1, '', 'わたしは まいあさ 7じ（　）おきます。', 'に', 'で', 'を', 'が', 1, '', '', '', '', '', ''],
      ['Đọc hiểu', 'もんだい4　つぎの ぶんしょうを 読んで、しつもんに こたえて ください。', 2, 'きのうは 雨でした。わたしは うちで 本を 読みました。', 'きのう 何を しましたか。', '本を 読みました', 'かいものを しました', 'えいがを 見ました', 'りょうりを しました', 1, '', '', '', '', '', ''],
      ['', '', 3, '^', 'きのうの 天気は どうでしたか。', 'はれ', '雨', 'ゆき', 'くもり', 2, '', 'bang-gia.png', '', '', '', ''],
      ['Nghe', 'もんだい1', 1, '', 'おんなの人は 何を 買いますか。', '1', '2', '3', '4', 3, '', 'nghe-1.png', 'mondai1.mp3', 12, 58, '男：何を 買いますか。女：りんごを ください。'],
    ]);
    ws['!cols'] = [10, 34, 7, 40, 36, 16, 16, 16, 16, 11, 28, 16, 16, 12, 12, 40].map(wch => ({ wch }));
    const guide = XLSX.utils.aoa_to_sheet([
      ['Quy tắc điền'],
      ['Mỗi dòng là MỘT CÂU HỎI. App chỉ đọc sheet đầu tiên ("Đề"); dòng 1 là tên cột. Xóa các dòng mẫu rồi nhập đề của bạn. Tên đề, cấp độ, năm, thời gian làm bài nhập trên form.'],
      ['Phần: Từ vựng, Ngữ pháp, Đọc hiểu hoặc Nghe. Để trống thì lấy theo dòng phía trên.'],
      ['Mondai: dòng hướng dẫn của もんだい, chỉ ghi ở câu đầu tiên của mỗi mondai.'],
      ['Số câu: số in trên đề giấy. Để trống thì app đánh số theo thứ tự dòng.'],
      ['Bài đọc: đoạn văn của câu đọc hiểu. Nhiều câu chung một bài thì dòng sau ghi dấu ^ để dùng lại bài của dòng trên. Xuống dòng trong ô bằng Alt+Enter.'],
      ['Câu hỏi: từ gạch chân viết trong ngoặc 【 】, ví dụ 【山】に のぼります。'],
      ['Đáp án 1–4: cần ít nhất 2 (câu nghe 3 lựa chọn thì bỏ trống Đáp án 4). Đáp án đúng: số 1–4.'],
      ['Ảnh, Audio: ghi đúng TÊN FILE (ví dụ nghe-1.png, mondai1.mp3) rồi chọn các file đó ở ô "Ảnh và audio" trên form. Ảnh tối đa 512KB mỗi file (png, jpg, webp, gif); audio tối đa 60MB (mp3, m4a, wav, ogg).'],
      ['Bắt đầu / Kết thúc (giây): nếu một file mp3 chứa nhiều câu, ghi giây bắt đầu và kết thúc của câu đó; để trống thì phát cả file.'],
      ['Lời thoại: nội dung bài nghe, hiện sau khi trả lời. Giải thích: hiện sau khi trả lời.'],
      ['Nhập lại đề cùng tên sẽ ghi đè đề cũ. File ảnh/audio đã tải lên lần trước không cần chọn lại.'],
    ]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Đề'); XLSX.utils.book_append_sheet(wb, guide, 'Hướng dẫn'); XLSX.writeFile(wb, 'Mau_Nhap_De_Thi.xlsx');
  };
  const readExcel = async (file: File) => {
    setMsg(null);
    try { const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' }); setRaw(XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[wb.SheetNames[0]], { defval: '' })); }
    catch { setRaw([]); setMsg({ ok: false, text: 'Không đọc được file Excel này.' }); }
  };
  const post = async (url: string, body: unknown) => {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.success) throw new Error(j.error || 'Máy chủ chưa xác nhận lưu.');
    return j;
  };
  const save = async () => {
    setMsg(null);
    try {
      const files = parsed.files.map(n => have.get(n)).filter(Boolean) as File[];
      for (const [k, f] of files.entries()) {
        const count = Math.ceil(f.size / CHUNK);
        for (let index = 0; index < count; index++) {
          setBusy(`Đang tải file ${k + 1}/${files.length}: ${f.name} (${index + 1}/${count})`);
          await post('/api/admin/exam-media', { exam: examId, name: f.name, mime: f.type, size: f.size, index, count, base64: await toBase64(f.slice(index * CHUNK, (index + 1) * CHUNK)) });
        }
      }
      setBusy('Đang lưu đề…');
      const j = await post('/api/admin/custom-exams/import', { exam: { id: examId, title: title.trim(), level, year, durationMinutes: Number(minutes), questions: parsed.questions } });
      setMsg({ ok: true, text: `Đã lưu đề "${title.trim()}" (${j.count} câu, ${files.length} file). Đề nằm trong mục Luyện thi.` });
      setRaw([]); setMedia([]); load();
    } catch (e: any) { setMsg({ ok: false, text: e.message || 'Không lưu được đề.' }); }
    setBusy('');
  };
  const remove = async (id: string) => {
    if (confirmDelete !== id) { setConfirmDelete(id); return; }
    setConfirmDelete('');
    try { await post('/api/admin/custom-exams/delete', { id }); setMsg({ ok: true, text: 'Đã xóa đề và các file của đề.' }); load(); }
    catch (e: any) { setMsg({ ok: false, text: e.message || 'Không xóa được đề.' }); }
  };

  const field = 'w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm';
  const ready = norm(title) && parsed.questions.length > 0 && !parsed.errors.length && !busy;
  return (
    <details className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4">
      <summary className="cursor-pointer text-sm font-bold">Nhập đề thi từ Excel{exams.length ? ` (đang có ${exams.length} đề)` : ''}</summary>
      <div className="mt-4 space-y-4">
        <button type="button" onClick={template} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-bold cursor-pointer">
          <Download className="w-3.5 h-3.5" /> Tải file Excel mẫu
        </button>
        <div className="grid gap-3 sm:grid-cols-4">
          <label className="text-xs font-bold sm:col-span-2">Tên đề<input className={field} value={title} onChange={e => setTitle(e.target.value)} placeholder="JLPT N4 – Đề số 1" maxLength={150} /></label>
          <label className="text-xs font-bold">Cấp độ<select className={field} value={level} onChange={e => setLevel(e.target.value)}>{['N5', 'N4', 'N3', 'N2', 'N1'].map(l => <option key={l}>{l}</option>)}</select></label>
          <label className="text-xs font-bold">Năm (tùy chọn)<input className={field} value={year} onChange={e => setYear(e.target.value)} inputMode="numeric" maxLength={10} /></label>
          <label className="text-xs font-bold">Thời gian (phút)<input className={field} value={minutes} onChange={e => setMinutes(e.target.value)} inputMode="numeric" /></label>
          <label className="text-xs font-bold sm:col-span-3">File Excel của đề<input className={field} type="file" accept=".xlsx,.xls,.csv" onChange={e => e.target.files?.[0] && readExcel(e.target.files[0])} /></label>
          <label className="text-xs font-bold sm:col-span-4">Ảnh và audio của đề (chọn nhiều file cùng lúc)<input className={field} type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif,audio/*" onChange={e => setMedia([...(e.target.files || [])])} /></label>
        </div>
        {raw.length > 0 && (
          <div className="text-xs space-y-1" aria-live="polite">
            <p className="font-bold">Đọc được {parsed.questions.length} câu, dùng {parsed.files.length} file ảnh/audio.</p>
            {replacing && <p className="text-amber-700 dark:text-amber-400">Đã có đề cùng tên: lưu sẽ ghi đè đề cũ.</p>}
            {missing.length > 0 && <p className="text-amber-700 dark:text-amber-400">Chưa chọn {missing.length} file: {missing.slice(0, 8).join(', ')}{missing.length > 8 ? '…' : ''}. Nếu đã tải lên ở lần nhập trước thì bỏ qua, nếu chưa thì câu đó sẽ thiếu ảnh/audio.</p>}
            {parsed.errors.slice(0, 12).map(e => <p key={e} className="text-rose-600">{e}</p>)}
            {parsed.errors.length > 12 && <p className="text-rose-600">…và {parsed.errors.length - 12} lỗi khác.</p>}
          </div>
        )}
        <button type="button" disabled={!ready} onClick={save} className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 text-white px-4 py-2 text-xs font-bold disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed">
          <UploadCloud className="w-3.5 h-3.5" /> {busy || 'Lưu đề'}
        </button>
        {msg && <p role="status" className={`text-xs font-bold ${msg.ok ? 'text-emerald-600' : 'text-rose-600'}`}>{msg.text}</p>}
        {exams.length > 0 && (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {exams.map(e => (
              <li key={e.id} className="flex items-center justify-between gap-3 py-2">
                <span>{e.title} · {e.level} · {e.questions.length} câu</span>
                <button type="button" onClick={() => remove(e.id)} className="inline-flex items-center gap-1 text-rose-600 font-bold cursor-pointer">
                  <Trash2 className="w-3.5 h-3.5" /> {confirmDelete === e.id ? 'Bấm lần nữa để xóa hẳn' : 'Xóa'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </details>
  );
}
