import { showLearningFeedback } from '../utils/learningMotion';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { HintButton } from './shop/YenShop';
import { BookOpen, Settings2 } from 'lucide-react';
import { FORMS, RULES, VERBS, conjugate, formApplies, verbsFromItems, type FormId, type Verb } from '../data/verbConjugation';
import { convertRomajiToHiragana } from '../utils/romajiInput';
import { useRomajiField } from '../hooks/useRomajiField';
import { useKeepAboveKeyboard } from '../hooks/useKeepAboveKeyboard';
export { verbsFromItems };
import type { VocabularyItem } from '../types';

const norm = (s: string) => s.replace(/[\s。、]/g, '');
const shuffle = <T,>(a: T[]): T[] => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
type Q = { verb: Verb; form: FormId };
type Mode = 'choice' | 'type';
const COMMON: FormId[] = ['te', 'ta', 'nai', 'dict'];
const PREFS_KEY = 'nihon_conjugate_prefs_v1';
// て/た nhóm 1 có 5 luật theo âm cuối: chỉ hiện luật đúng với động từ đang hỏi.
const TE_LINE: Record<string, number> = { う: 0, つ: 0, る: 0, ぶ: 1, む: 1, ぬ: 1, く: 2, ぐ: 3, す: 4 };
/** Quy tắc chuẩn cho (thể × nhóm): mỗi dòng "đuôi → đuôi"; dòng áp dụng cho động từ đang hỏi được tô đậm. */
function ruleRows(q: Q): { text: string; hit: boolean }[] {
  const lines = RULES[q.form as Exclude<FormId, 'masu'>][q.verb.g - 1].split('｜').map(l => l.replace(/（.*?）/, ''));
  if (q.verb.g === 1 && (q.form === 'te' || q.form === 'ta')) {
    const te = q.form === 'te';
    if (q.verb.kana === 'いく') return [{ text: `き → ${te ? 'いって' : 'いった'}  (ngoại lệ của いきます)`, hit: true }, ...lines.map(text => ({ text, hit: false }))];
    return lines.map((text, n) => ({ text, hit: n === TE_LINE[q.verb.kana.slice(-1)] }));
  }
  return lines.map(text => ({ text, hit: true }));
}
/** mark: tô đậm dòng áp dụng cho động từ này (chỉ dùng sau khi trả lời sai, để gợi ý không lộ đáp án). */
function RuleCard({ q, mark }: { q: Q; mark: boolean }) {
  const rows = ruleRows(q).filter(r => mark || !r.text.includes('ngoại lệ'));
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm space-y-1" lang="ja">
      {rows.map((r, n) => {
        const [from, to] = r.text.split(' → ');
        return (
          <div key={n} className={`flex flex-wrap items-center gap-1.5 ${!mark || r.hit ? 'font-bold text-amber-950' : 'text-amber-800/60'}`}>
            {to === undefined ? <span>{from}</span> : <><span className="rounded bg-white/80 px-1.5">{from}</span><span aria-hidden>→</span><span className="rounded bg-white/80 px-1.5">{to}</span></>}
          </div>
        );
      })}
    </div>
  );
}
const GROUP_STYLE = ['', 'bg-pink-100 text-pink-800', 'bg-emerald-100 text-emerald-800', 'bg-sky-100 text-sky-800'];

const TE_ENDS: [string, string][] = [['って', 'った'], ['んで', 'んだ'], ['いて', 'いた'], ['いで', 'いだ'], ['して', 'した']];
/** 3 đáp án nhiễu: áp sai quy tắc nhóm / sai đuôi て-た, rồi đến thể khác của cùng động từ. */
function distractors(q: Q, correct: string): string[] {
  const { kana, g } = q.verb;
  const wrong: string[] = [];
  if (g === 1) wrong.push(conjugate(kana, 2, q.form)); else if (g === 2) wrong.push(conjugate(kana, 1, q.form));
  if (g === 1 && (q.form === 'te' || q.form === 'ta')) TE_ENDS.forEach(e => wrong.push(kana.slice(0, -1) + e[q.form === 'te' ? 0 : 1]));
  const other = shuffle(FORMS.filter(f => f.id !== q.form).map(f => conjugate(kana, g, f.id)));
  const uniq = [...new Set([...shuffle(wrong), ...other])].filter(x => x !== correct);
  return uniq.slice(0, 3);
}

/** Hiện dạng chia một lần; chỉ thêm dòng kana khi khác với dạng kanji. */
function ConjText({ verb, form, cls, sub }: { verb: Verb; form: FormId; cls: string; sub: string }) {
  const k = conjugate(verb.kanji, verb.g, form, true), h = conjugate(verb.kana, verb.g, form);
  return <><div className={cls} lang="ja">{k}</div>{k !== h && <div className={sub} lang="ja">{h}</div>}</>;
}

const pill = (on: boolean) => `px-2.5 py-1.5 rounded-md text-xs font-bold border ${on ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300'}`;

/** Chia động từ: mỗi động từ của bài được chia lần lượt qua các thể đã chọn (cài đặt); chọn đáp án hoặc gõ. */
export default function VocabConjugateMode({ items = [] }: { items?: VocabularyItem[] }) {
  const lessonVerbs = useMemo(() => verbsFromItems(items), [items]);
  const pool = lessonVerbs.length >= 3 ? lessonVerbs : VERBS;
  // Cách trả lời, các thể đã chọn và nút Quy tắc được nhớ cho lần sau.
  const saved = useMemo(() => { try { return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}'); } catch { return {}; } }, []);
  const [mode, setMode] = useState<Mode>(saved.mode === 'type' ? 'type' : 'choice');
  const [picked, setPicked] = useState<FormId[]>(() => { const p = (saved.picked || []).filter((id: FormId) => FORMS.some(f => f.id === id)); return p.length ? p : COMMON; });
  const [settings, setSettings] = useState(false);
  const [showRule, setShowRule] = useState(!!saved.showRule);
  const composing = useRef(false);
  const [run, setRun] = useState(0);
  const [retry, setRetry] = useState<Q[] | null>(null);
  const [i, setI] = useState(0);
  const field = useRomajiField();
  const actionsRef = useKeepAboveKeyboard<HTMLDivElement>();
  const text = field.text, setText = field.set;
  const [chosen, setChosen] = useState<string | null>(null);
  const [hinted, setHinted] = useState<string[] | null>(null); // gợi ý tốn Yên: đáp án sai đã bỏ (chọn) / [] khi đã điền sẵn (gõ)
  const [res, setRes] = useState<'ok' | 'bad' | null>(null);
  const [wrong, setWrong] = useState<Q[]>([]);
  const [score, setScore] = useState({ ok: 0, total: 0 });
  // Mỗi động từ đi liền một mạch qua các thể đã chọn (theo thứ tự bảng thể), tối đa ~24 câu.
  const qs: Q[] = useMemo(() => retry ?? shuffle(pool).slice(0, Math.max(1, Math.floor(24 / picked.length)))
    .flatMap(verb => FORMS.filter(f => picked.includes(f.id) && formApplies(verb, f.id)).map(f => ({ verb, form: f.id }))), [pool, picked, run, retry]);
  useEffect(() => { try { localStorage.setItem(PREFS_KEY, JSON.stringify({ mode, picked, showRule })); } catch { /* ignore */ } }, [mode, picked, showRule]);
  const reset = () => { setI(0); setText(''); setChosen(null); setRes(null); setHinted(null); setWrong([]); setScore({ ok: 0, total: 0 }); };
  const restart = (r: Q[] | null = null) => { setRetry(r); setRun(n => n + 1); reset(); };
  const togglePicked = (id: FormId) => { setPicked(p => p.includes(id) ? (p.length > 1 ? p.filter(x => x !== id) : p) : [...p, id]); restart(); };
  const q = qs[i];
  const kanaAns = q ? conjugate(q.verb.kana, q.verb.g, q.form) : '';
  const kanjiAns = q ? conjugate(q.verb.kanji, q.verb.g, q.form, true) : '';
  const options = useMemo(() => q ? shuffle([kanaAns, ...distractors(q, kanaAns)]) : [], [q, kanaAns]);
  const grade = (ok: boolean) => { showLearningFeedback(ok ? 'correct' : 'incorrect'); setRes(ok ? 'ok' : 'bad'); setScore(s => ({ ok: s.ok + (ok ? 1 : 0), total: s.total + 1 })); if (!ok) setWrong(w => [...w, q]); };
  const check = () => { if (res !== null) return; const t = norm(convertRomajiToHiragana(text, true)); grade(t === norm(kanaAns) || t === norm(kanjiAns)); };
  const choose = (o: string) => { if (res) return; setChosen(o); grade(o === kanaAns); };
  const next = () => { setI(n => n + 1); setText(''); setChosen(null); setRes(null); setHinted(null); };
  const applyHint = () => {
    if (mode === 'choice') setHinted(shuffle(options.filter(o => o !== kanaAns)).slice(0, 2));
    else { setHinted([]); setText(kanaAns.slice(0, Math.ceil(kanaAns.length / 2))); }
  };
  const form = q && FORMS.find(f => f.id === q.form)!;
  // Phím 1–4 chọn đáp án; Enter sang câu tiếp sau khi đã chấm.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!q || e.ctrlKey || e.metaKey || e.altKey) return;
      if (res !== null && e.key === 'Enter' && (e.target as HTMLElement)?.tagName !== 'BUTTON') { e.preventDefault(); next(); return; }
      if (mode === 'choice' && res === null && /^[1-4]$/.test(e.key) && options[+e.key - 1] && !hinted?.includes(options[+e.key - 1])) { e.preventDefault(); choose(options[+e.key - 1]); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return (
    <div className="w-full max-w-lg mx-auto space-y-4">
      <div className="flex items-center gap-2">
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs" role="radiogroup" aria-label="Cách trả lời">
          {([['choice', 'Chọn đáp án'], ['type', 'Tự điền']] as const).map(([k, l]) => (
            <button key={k} role="radio" aria-checked={mode === k} onClick={() => setMode(k)} className={`px-3 py-1.5 rounded-md font-bold ${mode === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>{l}</button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1">
          <button aria-pressed={showRule} onClick={() => setShowRule(v => !v)} className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-bold ${showRule ? 'bg-amber-100 text-amber-900' : 'text-slate-600 hover:bg-slate-100'}`}><BookOpen className="w-4 h-4" />Quy tắc</button>
          <button aria-label="Cài đặt thể cần chia" aria-expanded={settings} onClick={() => setSettings(v => !v)} className={`p-1.5 rounded-md ${settings ? 'bg-slate-200 text-slate-900' : 'text-slate-600 hover:bg-slate-100'}`}><Settings2 className="w-4 h-4" /></button>
        </div>
      </div>
      {settings && (
        <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
          <p className="text-sm font-bold text-slate-900">Thể cần chia ({picked.length}/{FORMS.length}) — mỗi từ được chia lần lượt qua các thể đã chọn</p>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chọn thể cần luyện">
            {FORMS.map(f => <button key={f.id} aria-pressed={picked.includes(f.id)} onClick={() => togglePicked(f.id)} className={pill(picked.includes(f.id))}>{f.jp}</button>)}
          </div>
        </div>
      )}
      {lessonVerbs.length < 3 && <p className="text-xs text-slate-600">Bài này chưa có đủ động từ, đang dùng động từ cơ bản.</p>}
      {!q ? (
        <div className="text-center py-8 space-y-3">
          <div className="text-4xl font-black text-emerald-600">{score.ok}/{score.total}</div>
          <div className="flex justify-center gap-2">
            {wrong.length > 0 && <button onClick={() => restart(shuffle(wrong))} className="min-h-[44px] px-5 rounded-xl border-2 border-pink-500 text-pink-600 text-sm font-bold">Ôn lại {wrong.length} câu sai</button>}
            <button onClick={() => restart()} className="min-h-[44px] px-6 rounded-xl bg-pink-500 text-white text-sm font-bold">Làm lại</button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-600 font-mono"><span>{i + 1}/{qs.length}{retry ? ' · ôn câu sai' : ''}</span><span>Đúng {score.ok}/{score.total}</span></div>
          <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden"><div className="h-full bg-pink-500 transition-[width]" style={{ width: `${(i / qs.length) * 100}%` }} /></div>
          <div className="text-center space-y-1">
            <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-extrabold ${GROUP_STYLE[q.verb.g]}`}>NHÓM {q.verb.g}</span>
            <ConjText verb={q.verb} form="masu" cls="text-3xl font-extrabold text-slate-900" sub="text-sm text-slate-600" />
            <div className="text-sm text-slate-600">{q.verb.vi}</div>
            <div className="text-base font-bold text-pink-600">→ {form!.jp} <span className="text-slate-600 font-normal">({form!.vi})</span></div>
          </div>
          {showRule && res !== 'bad' && <RuleCard q={q} mark={false} />}
          {mode === 'choice' ? (
            <div className="grid grid-cols-2 gap-2" lang="ja">
              {options.map(o => {
                const show = res !== null;
                const cls = show ? (o === kanaAns ? 'border-emerald-500 bg-emerald-50 text-emerald-900' : o === chosen ? 'border-rose-400 bg-rose-50 text-rose-900' : 'border-slate-200 bg-white text-slate-500') : 'border-slate-300 bg-white text-slate-900 hover:border-pink-400';
                const gone = !show && !!hinted?.includes(o);
                return <button key={o} disabled={show || gone} onClick={() => choose(o)} className={`relative min-h-[52px] rounded-xl border-2 px-2 text-lg font-bold ${cls} ${gone ? 'opacity-25 line-through' : ''}`}><kbd className="absolute left-2 top-1.5 hidden text-[10px] font-mono text-slate-400 sm:block">{options.indexOf(o) + 1}</kbd>{o}</button>;
              })}
            </div>
          ) : (
            <input
              key={i} value={field.props.value} disabled={res !== null} lang="ja" autoFocus
              autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false}
              onCompositionStart={() => { composing.current = true; }}
              onCompositionEnd={() => { composing.current = false; }}
              onChange={field.props.onChange}
              onKeyDown={e => { field.props.onKeyDown(e); if (e.key === 'Enter' && !composing.current && !e.nativeEvent.isComposing) { e.preventDefault(); if (text.trim()) check(); } }}
              placeholder="Gõ romaji (tự đổi sang kana) hoặc kanji"
              className={`w-full min-h-[48px] rounded-xl border-2 px-3 text-lg text-slate-900 ${res === 'ok' ? 'border-emerald-500 bg-emerald-50' : res === 'bad' ? 'border-rose-400 bg-rose-50' : 'border-slate-300 bg-white'}`}
            />
          )}
          {mode === 'type' && res === null && field.preview && <p lang="ja" className="-mt-2 text-lg text-slate-700">→ {field.preview}</p>}
          {res === 'ok' && <p className="text-sm font-bold text-emerald-700">Chính xác!</p>}
          {res === 'bad' && <div className="space-y-1.5"><p className="text-sm font-bold text-rose-700" lang="ja">Đáp án: {kanjiAns === kanaAns ? kanaAns : `${kanjiAns}（${kanaAns}）`}</p><RuleCard q={q} mark /></div>}
          <div ref={actionsRef} className="flex gap-2">
            {res === null && <HintButton disabled={hinted !== null} onUse={applyHint} label={mode === 'choice' ? '50/50' : 'Nửa đáp án'} className="min-h-[44px] px-3 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700 disabled:opacity-40" />}
            {res === null && mode === 'type' && <button onClick={() => { setText(kanaAns); grade(false); }} className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700">Xem đáp án</button>}
            {res === null && mode === 'type' && <button disabled={!text.trim()} onClick={check} className="flex-1 min-h-[44px] rounded-xl bg-pink-500 disabled:opacity-40 text-white text-sm font-bold">Kiểm tra</button>}
            {res !== null && <button onClick={next} autoFocus className="flex-1 min-h-[44px] rounded-xl bg-slate-900 text-white text-sm font-bold">Tiếp</button>}
          </div>
        </div>
      )}
    </div>
  );
}
