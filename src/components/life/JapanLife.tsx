import { createPortal } from 'react-dom';
import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Briefcase, Check, Coins, Eye, EyeOff, HeartPulse, Keyboard, Languages, ListChecks, MapPin, RotateCcw, Sparkles, Volume2, X } from 'lucide-react';
import { LIFE_CAST, LIFE_CHAPTERS, LIFE_PLACES, LIFE_SCENES, typedChoice, type LifeChoice, type LifeLine, type LifePlace, type LifeScene, type LifeStat } from '../../data/lifeStory';
import { romajiToKana } from '../../utils/dictation';
import { playCorrectSound, playIncorrectSound, speakJapanese, stopJapaneseSpeech } from '../../utils/audio';

const CityMap3D = lazy(() => import('./CityMap3D'));

const SAVE_KEY = 'nihon_life_v1';
type Stats = Required<LifeStat>;
type Save = { name: string; done: string[]; stats: Stats; place: LifePlace; furigana: boolean; vi: boolean; salaryPaid: boolean };
const START: Save = { name: '', done: [], stats: { yen: 30000, hp: 100, trust: 50, ja: 0 }, place: 'airport', furigana: true, vi: false, salaryPaid: false };
const load = (): Save => { try { return { ...START, ...JSON.parse(localStorage.getItem(SAVE_KEY) || '{}') }; } catch { return START; } };
const store = (s: Save) => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* private mode: progress lives for this visit */ } };
const clamp = (s: Stats): Stats => ({ yen: s.yen, hp: Math.max(0, Math.min(100, s.hp)), trust: Math.max(0, Math.min(100, s.trust)), ja: Math.max(0, s.ja) });
const addStats = (a: Stats, b: LifeStat): Stats => clamp({ yen: a.yen + (b.yen || 0), hp: a.hp + (b.hp || 0), trust: a.trust + (b.trust || 0), ja: a.ja + (b.ja || 0) });
const SCENE_HP = 10, SALARY = 80000;
const plain = (s: string) => s.replace(/\{([^|}]+)\|[^}]+\}/g, '$1');
const jaLevel = (xp: number) => (['N5', 'N4', 'N3', 'N2', 'N1'] as const)[Math.min(4, Math.floor(xp / 120))];

/** {漢字|かな} → <ruby>; furigana can be hidden. */
function Ruby({ text, furigana }: { text: string; furigana: boolean }) {
  const parts = text.split(/(\{[^|}]+\|[^}]+\})/g);
  return <>{parts.map((p, i) => { const m = p.match(/^\{([^|}]+)\|([^}]+)\}$/); return m ? (furigana ? <ruby key={i}>{m[1]}<rt>{m[2]}</rt></ruby> : <React.Fragment key={i}>{m[1]}</React.Fragment>) : <React.Fragment key={i}>{p}</React.Fragment>; })}</>;
}

/** Simple illustrated bust for a cast member (no external art). */
function Portrait({ who, size = 220 }: { who: string; size?: number }) {
  const c = LIFE_CAST[who];
  if (!c || who === 'me') return null;
  const helmet = who === 'yamamoto' || who === 'sato';
  return (
    <svg viewBox="0 0 200 240" aria-hidden className="drop-shadow-xl" style={{ height: '100%', maxHeight: size * 1.2, width: 'auto' }}>
      <path d="M20 240 Q20 165 100 160 Q180 165 180 240 Z" fill={c.shirt} />
      {who === 'isha' && <path d="M70 175 L100 240 L130 175" fill="none" stroke="#94a3b8" strokeWidth="6" />}
      <rect x="86" y="132" width="28" height="34" rx="10" fill="#f5c9a3" />
      <ellipse cx="100" cy="98" rx="50" ry="56" fill="#fcd9b6" />
      <path d={`M48 96 Q48 34 100 34 Q152 34 152 96 Q140 62 100 60 Q62 62 48 96 Z`} fill={c.hair} />
      {helmet && <path d="M42 88 Q44 26 100 24 Q156 26 158 88 Z" fill="#facc15" stroke="#ca8a04" strokeWidth="3" />}
      <ellipse cx="80" cy="102" rx="6" ry="8" fill="#1f2937" /><ellipse cx="120" cy="102" rx="6" ry="8" fill="#1f2937" />
      <circle cx="82" cy="99" r="2" fill="#fff" /><circle cx="122" cy="99" r="2" fill="#fff" />
      <ellipse cx="68" cy="120" rx="8" ry="4" fill="#fca5a5" opacity=".5" /><ellipse cx="132" cy="120" rx="8" ry="4" fill="#fca5a5" opacity=".5" />
      <path d="M88 128 Q100 136 112 128" stroke="#9a3412" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}

const shuffleFor = (id: string, n: number) => { const idx = Array.from({ length: n }, (_, i) => i); let h = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7); for (let i = n - 1; i > 0; i--) { h = (h * 97 + 13) % 9973; const j = h % (i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; } return idx; };

interface SceneResult { delta: Stats; mistakes: number }
function SceneView({ scene, save, setPrefs, onClose, onDone }: { scene: LifeScene; save: Save; setPrefs: (p: Partial<Save>) => void; onClose: () => void; onDone: (r: SceneResult) => void }) {
  const place = LIFE_PLACES[scene.place];
  // Flatten beats into steps: lines to read, then a question.
  const [beat, setBeat] = useState(0);
  const [line, setLine] = useState(0);
  const [reply, setReply] = useState<LifeLine | null>(null);
  const [picked, setPicked] = useState<{ c: LifeChoice; i: number } | null>(null);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const delta = useRef<Stats>({ yen: 0, hp: 0, trust: 0, ja: 0 });
  const mistakes = useRef(0);
  const b = scene.beats[beat];
  const asking = !reply && line >= b.lines.length && !!b.ask;
  const current: LifeLine | null = reply || b.lines[Math.min(line, b.lines.length - 1)] || null; // keep the last line on screen while answering
  const speaker = current ? LIFE_CAST[current.who] : null;

  const say = (l: LifeLine | null) => { if (l) speakJapanese(plain(l.ja), 0.95, undefined, { isSentence: true, voice: LIFE_CAST[l.who]?.voice || 'keita' }); };
  useEffect(() => { say(current); }, [beat, line, reply]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stopJapaneseSpeech(), []);

  const nextBeat = () => {
    setReply(null); setPicked(null); setTyped('');
    if (beat + 1 < scene.beats.length) { setBeat(beat + 1); setLine(0); }
    else onDone({ delta: delta.current, mistakes: mistakes.current });
  };
  const advance = () => {
    if (asking) return;
    if (reply) return nextBeat();
    if (line + 1 < b.lines.length || b.ask) setLine(line + 1); else nextBeat();
  };
  const choose = (c: LifeChoice, i: number) => {
    if (picked?.c.ok) return;
    setPicked({ c, i });
    if (c.ok) { playCorrectSound(); delta.current.ja += mistakes.current ? 3 : 6; delta.current.trust += 2; }
    else { playIncorrectSound(); mistakes.current++; delta.current.trust -= 3; }
  };
  const submitTyped = () => {
    const c = typedChoice(b, typed, s => romajiToKana(s, true));
    if (c) choose(c, b.ask!.choices.indexOf(c));
    else { playIncorrectSound(); mistakes.current++; setPicked({ c: { ja: typed, vi: '', ok: false, note: 'Chưa đúng ý. Gợi ý: xem lại các lựa chọn hoặc gõ bằng hiragana / romaji.' }, i: -1 }); }
  };
  const order = useMemo(() => shuffleFor(scene.id + beat, b.ask?.choices.length || 0), [scene.id, beat, b.ask]);

  // Portal: outside #app-root-container so the brand theme's !important color remaps don't hit the scene palette.
  return createPortal(
    <div className="fixed inset-0 z-[120] flex flex-col overflow-y-auto" role="dialog" aria-modal="true" aria-label={scene.title}
      style={{ background: `linear-gradient(180deg, ${place.sky[0]}, ${place.sky[1]})` }}>
      {/* scenery */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/2" style={{ background: `linear-gradient(180deg, transparent, ${place.color}55)` }} />
      <div aria-hidden className="absolute left-1/2 top-[16%] -translate-x-1/2 text-[18vw] md:text-[9rem] font-black opacity-[0.08] select-none font-jp text-slate-900"><Ruby text={place.ja} furigana={false} /></div>

      <header className="relative z-10 flex items-center justify-between gap-2 p-3 md:p-4">
        <div className="rounded-xl bg-white/80 px-3 py-1.5 text-slate-800 shadow-sm backdrop-blur">
          <p className="text-[11px] font-semibold opacity-70">{scene.time} · {place.name}</p>
          <p className="text-sm font-bold">{scene.title}</p>
        </div>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => setPrefs({ furigana: !save.furigana })} className="rounded-lg bg-white/80 px-2.5 py-1.5 text-xs font-bold text-slate-700 shadow-sm cursor-pointer" aria-pressed={save.furigana}>ふ</button>
          <button type="button" onClick={() => setPrefs({ vi: !save.vi })} className="rounded-lg bg-white/80 p-1.5 text-slate-700 shadow-sm cursor-pointer" aria-pressed={save.vi} aria-label="Bật/tắt dịch">{save.vi ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}</button>
          <button type="button" onClick={onClose} className="rounded-lg bg-white/80 p-1.5 text-slate-700 shadow-sm cursor-pointer" aria-label="Rời cảnh"><X className="w-4 h-4" /></button>
        </div>
      </header>

      <div className="relative z-10 mx-3 rounded-xl bg-amber-50/90 px-3 py-2 text-xs text-amber-900 shadow-sm md:mx-auto md:max-w-3xl"><b>Mục tiêu:</b> {scene.goal}</div>

      <div className="relative flex-1 min-h-0 flex items-end justify-center overflow-hidden pointer-events-none">
        {speaker && current?.who !== 'me' && <div key={current?.who} className="h-full flex items-end animate-[fadeIn_.3s_ease-out]"><Portrait who={current!.who} size={Math.min(260, window.innerWidth * 0.55)} /></div>}
      </div>

      {/* dialogue box */}
      <div className="relative z-10 mx-auto w-full max-w-3xl p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        {current && (
          <button type="button" onClick={advance} aria-disabled={asking} className={`w-full text-left rounded-2xl border border-white/60 bg-slate-900/85 p-4 text-white shadow-2xl backdrop-blur ${asking ? "cursor-default" : "cursor-pointer"}`}>
            <div className="mb-1 flex items-center gap-2">
              <span className="rounded-md bg-amber-400 px-2 py-0.5 text-xs font-bold text-slate-900 font-jp"><Ruby text={speaker?.name || ''} furigana={false} /></span>
              {speaker?.role && <span className="text-[11px] opacity-70">{speaker.role}</span>}
              <span role="button" tabIndex={0} onClick={e => { e.stopPropagation(); say(current); }} onKeyDown={e => { if (e.key === 'Enter') { e.stopPropagation(); say(current); } }} className="ml-auto rounded-md p-1 hover:bg-white/10" aria-label="Nghe lại"><Volume2 className="w-4 h-4" /></span>
            </div>
            <p className="font-jp text-lg md:text-xl leading-loose" lang="ja"><Ruby text={current.ja} furigana={save.furigana} /></p>
            {save.vi && <p className="mt-1 text-sm text-slate-300">{current.vi}</p>}
            {!asking && <p className="mt-2 text-right text-[11px] opacity-60">Chạm để tiếp ▸</p>}
          </button>
        )}

        {asking && b.ask && (
          <div className="mt-2 rounded-2xl bg-white/95 p-3 shadow-2xl text-slate-800">
            <div className="mb-2 flex items-center gap-2">
              <p className="text-sm font-bold flex-1">{b.ask.q}</p>
              <button type="button" onClick={() => { setTyping(!typing); setPicked(null); }} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold cursor-pointer" aria-pressed={typing}>
                {typing ? <ListChecks className="w-3.5 h-3.5" /> : <Keyboard className="w-3.5 h-3.5" />}{typing ? 'Chọn câu' : 'Tự gõ'}
              </button>
            </div>
            {typing ? (
              <form onSubmit={e => { e.preventDefault(); if (typed.trim()) submitTyped(); }} className="flex gap-2">
                <input autoFocus value={typed} onChange={e => setTyped(e.target.value)} lang="ja" placeholder="Gõ tiếng Nhật (kana / romaji)…" className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2 font-jp" aria-label="Câu trả lời tiếng Nhật" />
                <button type="submit" className="rounded-xl bg-slate-900 px-4 font-bold text-white cursor-pointer">Nói</button>
              </form>
            ) : (
              <div className="grid gap-2">
                {order.map(i => { const c = b.ask!.choices[i]; const state = picked?.i === i ? (c.ok ? 'ok' : 'no') : '';
                  return (
                    <button key={i} type="button" onClick={() => choose(c, i)} disabled={!!picked?.c.ok}
                      className={`rounded-xl border px-3 py-2 text-left transition cursor-pointer ${state === 'ok' ? 'border-emerald-500 bg-emerald-50' : state === 'no' ? 'border-rose-400 bg-rose-50' : 'border-slate-200 hover:border-slate-400'}`}>
                      <span className="font-jp text-base" lang="ja"><Ruby text={c.ja} furigana={save.furigana} /></span>
                      {(save.vi || picked) && <span className="block text-xs text-slate-500">{c.vi}</span>}
                    </button>
                  ); })}
              </div>
            )}
            {picked && (
              <div ref={el => el?.scrollIntoView({ block: 'nearest' })} className={`mt-2 rounded-xl p-2.5 text-sm ${picked.c.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`} role="status">
                <b>{picked.c.ok ? '✓ Đúng rồi! ' : '✗ Chưa ổn. '}</b>{picked.c.note}
                {picked.c.ok ? (
                  <button type="button" onClick={() => { setReply(picked.c.reply || null); if (!picked.c.reply) nextBeat(); }} className="mt-2 block w-full rounded-lg bg-emerald-600 py-1.5 font-bold text-white cursor-pointer">Tiếp tục</button>
                ) : <p className="mt-1 text-xs opacity-80">Chọn lại câu khác nhé (uy tín −3).</p>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

function Bar({ icon, label, value, max = 100, tone, text }: { icon: React.ReactNode; label: string; value: number; max?: number; tone: string; text?: string }) {
  return (
    <div className="min-w-0" title={label}>
      <div className="flex items-center gap-1 text-[11px] font-bold text-slate-700">{icon}<span className="truncate">{label}</span><span className="ml-auto tabular-nums">{text ?? value}</span></div>
      <div className="mt-0.5 h-1.5 rounded-full bg-slate-200"><div className="h-full rounded-full" style={{ width: `${Math.min(100, (value / max) * 100)}%`, background: tone }} /></div>
    </div>
  );
}

export default function JapanLife({ onStudyReward }: { onStudyReward?: (activity: string, amount: number) => boolean }) {
  const [save, setSave] = useState<Save>(load);
  const [nameDraft, setNameDraft] = useState('');
  const [scene, setScene] = useState<LifeScene | null>(null);
  const [walkTo, setWalkTo] = useState<{ place: LifePlace } | null>(null);
  const [toast, setToast] = useState('');
  const [result, setResult] = useState<{ scene: LifeScene; r: SceneResult; salary: boolean } | null>(null);
  const [no3d, setNo3d] = useState(false);
  const update = (p: Partial<Save>) => setSave(s => { const n = { ...s, ...p }; store(n); return n; });

  const next = LIFE_SCENES.find(s => !save.done.includes(s.id)) || null;
  const chapterDone = (c: number) => LIFE_SCENES.filter(s => s.chapter === c).every(s => save.done.includes(s.id));
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t); }, [toast]);

  const arrive = (p: LifePlace) => {
    update({ place: p });
    if (next && next.place === p) {
      if (save.stats.hp < SCENE_HP) { setToast('Bạn mệt quá rồi. Về ký túc xá nghỉ ngơi trước đã (寮).'); return; }
      setScene(next);
    } else if (p === 'dorm') {
      update({ stats: addStats(save.stats, { hp: 100 }), place: p });
      setToast('Bạn đã nghỉ ngơi ở ký túc xá. Thể lực hồi đầy. (ゆっくり休みました)');
    } else setToast(next ? `Ở đây chưa có việc. Nhiệm vụ tiếp: ${LIFE_PLACES[next.place].name}.` : 'Bạn đã hoàn thành mọi nhiệm vụ hiện có!');
  };

  const finish = (r: SceneResult) => {
    const sc = scene!;
    let stats = addStats(addStats(save.stats, r.delta), { ...sc.reward, hp: (sc.reward.hp || 0) - SCENE_HP });
    const done = [...new Set([...save.done, sc.id])];
    // Lương tháng đầu khi xong chương 2 (ngày đầu ở nhà máy).
    const salary = !save.salaryPaid && LIFE_SCENES.filter(s => s.chapter === 2).every(s => done.includes(s.id));
    if (salary) stats = addStats(stats, { yen: SALARY });
    update({ stats, done, salaryPaid: save.salaryPaid || salary });
    onStudyReward?.(`life:${sc.id}`, r.mistakes ? 20 : 30);
    setScene(null); setResult({ scene: sc, r, salary });
  };

  if (!save.name) {
    return (
      <div className="mx-auto max-w-xl p-4 md:p-8">
        <div className="rounded-3xl border border-[var(--ui-line)] bg-[var(--ui-surface)] p-6 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-500">Nhập vai · 日本ライフ</p>
          <h1 className="mt-1 text-2xl font-black">Sống ở Nhật: thực tập sinh nhà máy</h1>
          <p className="mt-2 text-sm text-[var(--ui-muted)]">Bạn vừa đặt chân đến Aichi theo diện thực tập sinh kỹ năng (技能実習生). Đi lại trong thị trấn 3D, gặp người Nhật, trả lời bằng tiếng Nhật để vượt qua từng ngày: nhận phòng, ngày đầu ở xưởng, đi ủy ban, khám bệnh…</p>
          <ul className="mt-3 space-y-1 text-sm">
            <li>🎯 Chọn câu đúng hoặc tự gõ (kana / romaji) để qua màn.</li>
            <li>💴 Tiền · ❤️ Thể lực · 🤝 Uy tín · 🈳 Tiếng Nhật thay đổi theo cách bạn ứng xử.</li>
            <li>🔊 Nhân vật đọc lời thoại, có furigana và bật/tắt dịch.</li>
          </ul>
          <form className="mt-5 flex gap-2" onSubmit={e => { e.preventDefault(); if (nameDraft.trim()) update({ name: nameDraft.trim().slice(0, 20) }); }}>
            <input value={nameDraft} onChange={e => setNameDraft(e.target.value)} placeholder="Tên nhân vật (vd: Nguyễn Văn)" className="min-w-0 flex-1 rounded-xl border border-[var(--ui-line)] bg-transparent px-3 py-2" aria-label="Tên nhân vật" maxLength={20} />
            <button type="submit" className="rounded-xl bg-amber-500 px-4 font-bold text-slate-900 cursor-pointer disabled:opacity-50" disabled={!nameDraft.trim()}>Bắt đầu</button>
          </form>
        </div>
      </div>
    );
  }

  const s = save.stats;
  const chapter = next?.chapter ?? LIFE_CHAPTERS.length;
  return (
    <div className="relative h-[calc(100dvh-64px)] min-h-[520px] overflow-hidden md:rounded-2xl">
      {!no3d && (
        <Suspense fallback={<div className="absolute inset-0 grid place-items-center text-sm text-[var(--ui-muted)]">Đang dựng thị trấn 3D…</div>}>
          <CityMap3D target={next?.place ?? null} current={save.place} onArrive={arrive} walkTo={walkTo} onFail={() => setNo3d(true)} />
        </Suspense>
      )}
      {no3d && <div className="absolute inset-0 bg-gradient-to-b from-sky-200 to-emerald-100" />}

      {/* HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 p-2 md:p-3">
        <div className="pointer-events-auto mx-auto grid max-w-3xl grid-cols-2 gap-x-3 gap-y-1.5 rounded-2xl bg-white/85 p-2.5 shadow-lg backdrop-blur md:grid-cols-4">
          <Bar icon={<Coins className="w-3 h-3" />} label="Tiền" value={Math.max(0, s.yen)} max={150000} tone="#f59e0b" text={`¥${s.yen.toLocaleString('ja-JP')}`} />
          <Bar icon={<HeartPulse className="w-3 h-3" />} label="Thể lực" value={s.hp} tone="#ef4444" />
          <Bar icon={<Briefcase className="w-3 h-3" />} label="Uy tín" value={s.trust} tone="#3b82f6" />
          <Bar icon={<Languages className="w-3 h-3" />} label={`Tiếng Nhật ${jaLevel(s.ja)}`} value={s.ja % 120} max={120} tone="#10b981" text={`${s.ja}`} />
        </div>
      </div>

      {/* quest + places */}
      <div className="absolute bottom-0 left-0 right-0 z-10 p-2 md:p-3 md:right-auto md:w-80">
        <div className="rounded-2xl bg-white/90 p-3 text-slate-800 shadow-lg backdrop-blur">
          <p className="text-[11px] font-bold uppercase tracking-wide text-amber-600">{save.name} · Chương {chapter}: {LIFE_CHAPTERS[chapter - 1]}</p>
          {next ? (
            <>
              <p className="mt-0.5 text-sm font-bold">{next.title}</p>
              <p className="text-xs text-slate-600">{next.time} · Đến <b>{LIFE_PLACES[next.place].name}</b> (biển báo có mũi tên vàng)</p>
              <button type="button" onClick={() => (no3d ? arrive(next.place) : setWalkTo({ place: next.place }))} className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded-xl bg-amber-500 py-2 text-sm font-bold text-slate-900 cursor-pointer"><MapPin className="w-4 h-4" />Đi tới {LIFE_PLACES[next.place].name}</button>
            </>
          ) : <p className="mt-1 text-sm">🎉 Bạn đã hoàn thành 3 chương đầu. Các chương mới sẽ sớm có!</p>}
          <details className="mt-2 text-xs">
            <summary className="cursor-pointer font-semibold text-slate-600">Địa điểm & tiến độ ({save.done.length}/{LIFE_SCENES.length})</summary>
            <div className="mt-1.5 grid grid-cols-2 gap-1">
              {(Object.keys(LIFE_PLACES) as LifePlace[]).map(p => (
                <button key={p} type="button" onClick={() => (no3d ? arrive(p) : setWalkTo({ place: p }))} className="rounded-lg border border-slate-200 px-2 py-1 text-left hover:bg-slate-50 cursor-pointer">
                  <span className="font-jp"><Ruby text={LIFE_PLACES[p].ja} furigana={false} /></span> · {LIFE_PLACES[p].name}
                </button>
              ))}
            </div>
            <p className="mt-2 text-slate-500">Kéo để xoay bản đồ, cuộn/chụm để phóng to. Về ký túc xá (寮) để hồi thể lực.</p>
            <button type="button" onClick={() => { if (confirm('Chơi lại từ đầu? Tiến độ trong game sẽ bị xóa.')) { store(START); setSave(START); } }} className="mt-2 inline-flex items-center gap-1 text-rose-600 underline cursor-pointer"><RotateCcw className="w-3 h-3" />Chơi lại từ đầu</button>
          </details>
        </div>
      </div>

      {toast && <div role="status" className="absolute left-1/2 top-24 z-20 w-[min(90%,420px)] -translate-x-1/2 rounded-xl bg-slate-900/90 px-4 py-2.5 text-center text-sm text-white shadow-lg">{toast}</div>}

      {scene && <SceneView scene={scene} save={save} setPrefs={update} onClose={() => { stopJapaneseSpeech(); setScene(null); }} onDone={finish} />}

      {result && createPortal(
        <div className="fixed inset-0 z-[130] grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Kết quả">
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 text-slate-800 shadow-2xl">
            <p className="flex items-center gap-1 text-xs font-bold text-emerald-600"><Check className="w-4 h-4" />Hoàn thành</p>
            <h2 className="text-lg font-black">{result.scene.title}</h2>
            <p className="mt-1 text-sm text-slate-600">{result.r.mistakes ? `${result.r.mistakes} lần trả lời chưa ổn — xem lại phần giải thích nhé.` : 'Hoàn hảo, không sai lần nào!'}</p>
            <ul className="mt-3 space-y-1 text-sm">
              <li>🈳 Tiếng Nhật +{result.r.delta.ja + (result.scene.reward.ja || 0)}</li>
              <li>🤝 Uy tín {result.r.delta.trust + (result.scene.reward.trust || 0) >= 0 ? '+' : ''}{result.r.delta.trust + (result.scene.reward.trust || 0)}</li>
              {!!result.scene.reward.yen && <li>💴 ¥{result.scene.reward.yen.toLocaleString('ja-JP')}</li>}
              <li>❤️ Thể lực {(result.scene.reward.hp || 0) - SCENE_HP >= 0 ? '+' : ''}{(result.scene.reward.hp || 0) - SCENE_HP}</li>
              {result.salary && <li className="font-bold text-amber-600">💰 Nhận lương tháng đầu: +¥{SALARY.toLocaleString('ja-JP')} (給料)</li>}
            </ul>
            {chapterDone(result.scene.chapter) && <p className="mt-3 flex items-center gap-1 rounded-xl bg-amber-50 p-2 text-sm font-bold text-amber-700"><Sparkles className="w-4 h-4" />Xong chương {result.scene.chapter}: {LIFE_CHAPTERS[result.scene.chapter - 1]}</p>}
            <button type="button" autoFocus onClick={() => setResult(null)} className="mt-4 w-full rounded-xl bg-slate-900 py-2.5 font-bold text-white cursor-pointer">Tiếp tục</button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
