import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, ChevronRight, Eye, Headphones, Lightbulb, Loader2, Pause, Play, RotateCcw, Volume2 } from 'lucide-react';
import LESSONS from '../../data/dictationLessons.json';
import type { JaToken } from '../../utils/jaWords';
import { chunkTokens, DICTATION_RATIOS, isCorrect, pickBlanks, ratioHint, romajiToKana, toHira, type DictationChunk, type DictationLesson } from '../../utils/dictation';
import { useFreeDaily, VipLimitCard } from '../upgrade/VipGate';
import { playCorrectSound, playIncorrectSound, speakJapanese, stopJapaneseSpeech, type JapaneseSpeechHandle } from '../../utils/audio';

const lessons = LESSONS as DictationLesson[];
const LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const;
const PROGRESS_KEY = 'nihon_dictation_progress_v1';
const PREFS_KEY = 'nihon_dictation_prefs_v1';

type Progress = Record<string, { best: number; ratio: number }>;
type Prefs = { ratio: number; tapToPlay: boolean; autoNext: boolean; level: string; showVi: boolean; speed: number };
const readJson = <T,>(key: string, fallback: T): T => { try { return { ...fallback, ...JSON.parse(localStorage.getItem(key) || '{}') }; } catch { return fallback; } };
const writeJson = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } };

// Speaking rates: JLPT recordings are slower and more deliberate than everyday TTS.
const SPEEDS = [[0.7, 'Chậm'], [0.85, 'Vừa'], [1, 'Thường']] as const;
/** Decorative waveform bars for a sentence: stable heights from its text. */
const waveBars = (text: string) => {
  let h = 7;
  return Array.from({ length: Math.min(28, Math.max(5, Math.round(text.length / 1.6))) }, (_, i) => {
    h = (h * 31 + text.charCodeAt(i % text.length)) % 997;
    return 25 + (h % 75);
  });
};
const voiceOf = (sp: string) => (sp === 'F' ? 'nanami' : 'keita');
const speakerTag = (line: DictationLesson['lines'][number]) => (line.sp === 'R' ? line.who : line.sp === 'N' ? 'Dẫn' : line.who || (line.sp === 'M' ? 'A' : 'B'));

/** Plays [start, end] of a recording; onEnd when the slice finishes, never after stop(). onFail if it cannot play. */
function playClip(audio: HTMLAudioElement, start: number, end: number, rate: number, onEnd: () => void, onFail: () => void): JapaneseSpeechHandle {
  stopJapaneseSpeech();
  let raf = 0, stopped = false, timer = 0;
  const cleanup = () => { cancelAnimationFrame(raf); window.clearTimeout(timer); audio.removeEventListener('loadedmetadata', go); audio.removeEventListener('error', fail); };
  const finish = (ended: boolean) => {
    if (stopped) return;
    stopped = true; cleanup(); audio.pause();
    if (ended) onEnd();
  };
  const fail = () => { if (stopped) return; stopped = true; cleanup(); onFail(); };
  const tick = () => { if (audio.currentTime >= end || audio.ended) finish(true); else raf = requestAnimationFrame(tick); };
  function go() {
    if (stopped) return;
    window.clearTimeout(timer);
    audio.playbackRate = rate;
    audio.currentTime = start;
    audio.play().then(() => { raf = requestAnimationFrame(tick); }).catch(e => { if (e?.name !== 'AbortError') fail(); });
  }
  audio.pause();
  if (audio.error) { window.setTimeout(fail, 0); return { stop: () => finish(false) }; }
  audio.addEventListener('error', fail);
  // A generated voice can take a few seconds the first time; give up after 25 s.
  timer = window.setTimeout(fail, 25000);
  // Seeking before the metadata has loaded is ignored by some browsers.
  if (audio.readyState >= 1) go(); else audio.addEventListener('loadedmetadata', go, { once: true });
  return { stop: () => finish(false) };
}

// ── Tokens: one request per line, cached per lesson ─────────────────────────
async function loadTokens(lesson: DictationLesson): Promise<JaToken[][]> {
  const key = `nihon_dictation_tokens_v2:${lesson.id}`;
  try { const cached = JSON.parse(localStorage.getItem(key) || 'null'); if (cached?.text === lesson.lines.map(l => l.ja).join('\n')) return cached.tokens; } catch { /* ignore */ }
  const result = await Promise.all(lesson.lines.map(line => fetch('/api/ja/tokens', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: line.ja }),
  }).then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then(d => d.tokens as JaToken[])));
  writeJson(key, { text: lesson.lines.map(l => l.ja).join('\n'), tokens: result });
  return result;
}

function Ruby({ parts }: { parts: DictationChunk['parts'] }) {
  return <>{parts.map((p, i) => (p.furigana ? <ruby key={i}>{p.text}<rt className="text-[0.55em] font-normal opacity-70">{p.furigana}</rt></ruby> : <React.Fragment key={i}>{p.text}</React.Fragment>))}</>;
}

export default function DictationPage({ onStudyReward }: { onStudyReward?: (activity: string, amount: number) => boolean }) {
  const [params, setParams] = useSearchParams();
  const [prefs, setPrefsState] = useState<Prefs>(() => readJson(PREFS_KEY, { ratio: 0.5, tapToPlay: true, autoNext: true, level: 'N4', showVi: false, speed: 0.85 }));
  const [progress, setProgress] = useState<Progress>(() => readJson(PROGRESS_KEY, {}));
  const setPrefs = (patch: Partial<Prefs>) => setPrefsState(p => { const next = { ...p, ...patch }; writeJson(PREFS_KEY, next); return next; });
  const lesson = lessons.find(l => l.id === params.get('bai'));

  const saveResult = (id: string, pct: number, ratio: number) => setProgress(p => {
    const old = p[id];
    const next = { ...p, [id]: !old || ratio > old.ratio || (ratio === old.ratio && pct > old.best) ? { best: pct, ratio } : old };
    writeJson(PROGRESS_KEY, next);
    return next;
  });

  if (lesson) {
    return <LessonView key={lesson.id} lesson={lesson} prefs={prefs} setPrefs={setPrefs} onStudyReward={onStudyReward}
      onDone={(pct, ratio) => saveResult(lesson.id, pct, ratio)}
      onBack={() => { stopJapaneseSpeech(); setParams({}); }}
      onNext={() => {
        const list = lessons.filter(l => l.level === lesson.level);
        const next = list[(list.indexOf(lesson) + 1) % list.length];
        setParams({ bai: next.id });
      }} />;
  }

  const shown = lessons.filter(l => prefs.level === 'all' || l.level === prefs.level);
  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 px-3 pb-24 pt-3 sm:px-4">
      <header className="rounded-2xl border border-[var(--ui-line)] bg-[var(--ui-surface)] p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--ui-tint)] text-[var(--ui-primary)]"><Headphones className="h-5 w-5" /></span>
          <div className="min-w-0">
            <h1 className="text-lg font-bold">Nghe chép</h1>
            <p className="text-sm text-[var(--ui-muted)]">Nghe từng câu hội thoại JLPT và điền từ còn thiếu. Gõ romaji, chữ tự đổi sang kana.</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5" role="tablist" aria-label="Cấp độ">
          {[...LEVELS, 'all'].map(lv => {
            const count = lv === 'all' ? lessons.length : lessons.filter(l => l.level === lv).length;
            if (!count) return null;
            const active = prefs.level === lv;
            return (
              <button key={lv} type="button" role="tab" aria-selected={active} onClick={() => setPrefs({ level: lv })}
                className={`rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${active ? 'border-transparent bg-[var(--ui-primary)] text-[var(--ui-on-primary)]' : 'border-[var(--ui-line)] text-[var(--ui-muted)] hover:text-[var(--ui-ink)]'}`}>
                {lv === 'all' ? 'Tất cả' : lv} <span className="opacity-70">{count}</span>
              </button>
            );
          })}
        </div>
      </header>

      <ul className="grid gap-2.5 sm:grid-cols-2">
        {shown.map((l, i) => {
          const done = progress[l.id];
          return (
            <li key={l.id}>
              <button type="button" onClick={() => setParams({ bai: l.id })}
                className="flex w-full items-start gap-3 rounded-xl border border-[var(--ui-line)] bg-[var(--ui-surface)] p-3 text-left transition hover:border-[var(--ui-primary)]">
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-xs font-bold ${done ? 'bg-[var(--ui-success-soft)] text-[var(--ui-success)]' : 'bg-[var(--ui-soft)] text-[var(--ui-muted)]'}`}>
                  {done ? <Check className="h-4 w-4" /> : i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-jp text-[15px] font-semibold" lang="ja">{l.q || l.lines[0].ja}</span>
                  <span className="mt-0.5 block text-xs text-[var(--ui-muted)]">
                    {l.level} · {l.lines.length} câu · {l.source}{l.quiz ? ' · có câu hỏi đề thật' : ''}{done ? ` · đúng ${done.best}% (mức ${Math.round(done.ratio * 100)}%)` : ''}
                  </span>
                </span>
                <ChevronRight className="mt-1.5 h-4 w-4 shrink-0 text-[var(--ui-muted)]" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

type BlankState = { value: string; status: 'empty' | 'ok' | 'bad' | 'shown'; helped: boolean; missed: boolean };

function LessonView({ lesson, prefs, setPrefs, onBack, onNext, onDone, onStudyReward }: {
  lesson: DictationLesson; prefs: Prefs; setPrefs: (p: Partial<Prefs>) => void;
  onBack: () => void; onNext: () => void; onDone: (pct: number, ratio: number) => void;
  onStudyReward?: (activity: string, amount: number) => boolean;
}) {
  const [tokens, setTokens] = useState<JaToken[][] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [current, setCurrent] = useState(0);
  const [blanks, setBlanks] = useState<Record<string, BlankState>>({});
  const [heard, setHeard] = useState<Set<number>>(new Set());
  const free = useFreeDaily('dictation');
  const [playing, setPlaying] = useState<{ line: number; all: boolean } | null>(null);
  const [finished, setFinished] = useState<{ pct: number; reward: boolean } | null>(null);
  const speech = useRef<JapaneseSpeechHandle | null>(null);
  const recording = useRef<HTMLAudioElement | null>(null);
  const gap = useRef(0); // pause between two sentences of "Nghe cả bài"
  const clips = useRef<Record<string, HTMLAudioElement>>({});
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const composing = useRef(false);
  const ratio = prefs.ratio;

  const load = useCallback(() => {
    setLoadError(false);
    loadTokens(lesson).then(setTokens).catch(() => setLoadError(true));
  }, [lesson]);
  useEffect(() => { load(); return () => { window.clearTimeout(gap.current); speech.current?.stop(); }; }, [load]);
  // Recordings: start downloading the file with the page, so the first sentence plays without a wait.
  useEffect(() => { if (lesson.audio && !recording.current) recording.current = Object.assign(new Audio(lesson.audio), { preload: 'auto' }); }, [lesson.audio]);

  const chunks = useMemo(() => tokens?.map(chunkTokens) ?? [], [tokens]);
  const hidden = useMemo(() => chunks.map((c, i) => pickBlanks(c, ratio, `${lesson.id}:${i}:${ratio}`)), [chunks, ratio, lesson.id]);
  const key = (line: number, idx: number) => `${line}:${idx}`;
  const get = (k: string): BlankState => blanks[k] || { value: '', status: 'empty', helped: false, missed: false };
  const lineDone = (i: number) => (hidden[i]?.length ? hidden[i].every(idx => ['ok', 'shown'].includes(get(key(i, idx)).status)) : heard.has(i));
  const doneCount = lesson.lines.filter((_, i) => lineDone(i)).length;

  // Changing the level starts the lesson over: different words are hidden.
  const changeRatio = (r: number) => { setPrefs({ ratio: r }); setBlanks({}); setHeard(new Set()); setCurrent(0); setFinished(null); };

  const stop = () => { window.clearTimeout(gap.current); speech.current?.stop(); speech.current = null; setPlaying(null); };
  const play: (line: number, all?: boolean) => void = useCallback((line: number, all = false) => {
    window.clearTimeout(gap.current);
    speech.current?.stop();
    const text = lesson.lines[line]?.ja;
    if (!text) { setPlaying(null); return; }
    setPlaying({ line, all });
    const done = () => {
      setHeard(h => new Set(h).add(line));
      if (all && line + 1 < lesson.lines.length) gap.current = window.setTimeout(() => play(line + 1, true), 900);
      else setPlaying(null);
    };
    const t = lesson.lines[line].t;
    if (lesson.audio && t) {
      // Real recording: play this sentence's slice. "Vừa" is the recording's own pace.
      recording.current ||= Object.assign(new Audio(lesson.audio), { preload: 'auto' });
      speech.current = playClip(recording.current, t[0], t[1], prefs.speed + 0.15, done, () => setPlaying(null));
      return;
    }
    // VOICEVOX file for this line; the Azure/browser voice when there is none (or it fails to play).
    const fallback = () => { speech.current = speakJapanese(text, prefs.speed, done, { isSentence: true, voice: voiceOf(lesson.lines[line].sp) }); };
    const file = lesson.lines[line].a;
    if (!file) { fallback(); return; }
    const clip = (f: string) => (clips.current[f] ||= Object.assign(new Audio(f), { preload: 'auto' }));
    speech.current = playClip(clip(file), 0, Number.POSITIVE_INFINITY, prefs.speed + 0.15, done, fallback);
    const next = lesson.lines[line + 1]?.a;
    if (next) clip(next); // start loading the next sentence
  }, [lesson, prefs.speed]);

  /** Focus the first unfinished blank of `line` (after `after`, wrapping), judged by `state` — the state just set, not the last render's. */
  const focusFirstOpen = useCallback((line: number, state: Record<string, BlankState> = blanks, after = -1) => {
    const open = (hidden[line] || []).filter(i => !['ok', 'shown'].includes(state[key(line, i)]?.status || 'empty'));
    const idx = open.find(i => i > after) ?? open[0];
    if (idx === undefined) return;
    // Wait for React to render the new state (a finished blank turns from <input> into text).
    window.setTimeout(() => inputs.current[key(line, idx)]?.focus({ preventScroll: true }), 30);
  }, [hidden, blanks]);

  const goTo = (line: number, autoplay: boolean) => {
    if (line < 0 || line >= lesson.lines.length) return;
    setCurrent(line);
    if (autoplay) play(line);
    focusFirstOpen(line);
  };

  // First line plays as soon as the lesson is ready.
  const started = useRef(false);
  useEffect(() => { if (tokens && !started.current) { started.current = true; play(0); focusFirstOpen(0); } }, [tokens, play, focusFirstOpen]);

  const finish = useCallback((state: Record<string, BlankState>) => {
    const all = hidden.flatMap((list, line) => list.map(idx => state[key(line, idx)]));
    const clean = all.filter(b => b && b.status === 'ok' && !b.missed && !b.helped).length;
    const pct = all.length ? Math.round((clean / all.length) * 100) : 100;
    const amount = ratio >= 1 ? 30 : ratio >= 0.8 ? 25 : 20;
    const reward = onStudyReward?.(`dictation:${lesson.id}:${ratio}`, amount) ?? false;
    onDone(pct, ratio);
    setFinished({ pct, reward });
    playCorrectSound();
  }, [hidden, ratio, lesson.id, onDone, onStudyReward]);

  const lineDoneIn = (state: Record<string, BlankState>, heardSet: Set<number>, i: number) =>
    hidden[i]?.length ? hidden[i].every(idx => ['ok', 'shown'].includes(state[key(i, idx)]?.status || 'empty')) : heardSet.has(i);

  const advance = (state: Record<string, BlankState>) => {
    if (!lineDone(current)) free.use(); // mỗi câu làm xong lần đầu tính 1 câu
    const heardNow = new Set(heard).add(current);
    setHeard(heardNow);
    if (lesson.lines.every((_, i) => lineDoneIn(state, heardNow, i))) { finish(state); return; }
    const next = lesson.lines.findIndex((_, i) => i > current && !lineDoneIn(state, heardNow, i));
    const target = next >= 0 ? next : lesson.lines.findIndex((_, i) => !lineDoneIn(state, heardNow, i));
    if (target >= 0) goTo(target, prefs.autoNext);
  };

  const check = () => {
    if (lineDone(current)) { advance(blanks); return; }
    const next = { ...blanks };
    let wrong = 0;
    let empty = 0;
    for (const idx of hidden[current] || []) {
      const k = key(current, idx), b = get(k);
      if (b.status === 'ok' || b.status === 'shown') continue;
      if (!b.value.trim()) { empty++; continue; } // not answered yet: not a mistake
      if (isCorrect(b.value, chunks[current][idx])) next[k] = { ...b, status: 'ok' };
      else { next[k] = { ...b, status: 'bad', missed: true }; wrong++; }
    }
    setBlanks(next);
    if (wrong) playIncorrectSound();
    if (wrong || empty) { focusFirstOpen(current, next); return; }
    if (hidden[current]?.length) playCorrectSound();
    advance(next);
  };

  /** Enter in one blank: check just that blank, then move to the next unfinished one (or the next sentence). */
  const checkBlank = (idx: number) => {
    const k = key(current, idx), b = get(k);
    if (!b.value.trim()) { focusFirstOpen(current, blanks, idx); return; }
    if (!isCorrect(b.value, chunks[current][idx])) {
      setBlanks(s => ({ ...s, [k]: { ...b, status: 'bad', missed: true } }));
      playIncorrectSound();
      return;
    }
    const next = { ...blanks, [k]: { ...b, status: 'ok' as const } };
    setBlanks(next);
    const remaining = (hidden[current] || []).some(i => !['ok', 'shown'].includes(next[key(current, i)]?.status || 'empty'));
    if (remaining) { playCorrectSound(); focusFirstOpen(current, next, idx); return; }
    playCorrectSound();
    advance(next);
  };

  const reveal = () => {
    const next = { ...blanks };
    for (const idx of hidden[current] || []) {
      const k = key(current, idx), b = get(k);
      if (b.status !== 'ok') next[k] = { ...b, value: toHira(chunks[current][idx].reading), status: 'shown' };
    }
    setBlanks(next);
  };

  const hint = () => {
    const focused = Object.entries(inputs.current).find(([, el]) => el && el === document.activeElement)?.[0];
    const idx = focused?.startsWith(`${current}:`) ? Number(focused.split(':')[1])
      : hidden[current]?.find(i => !['ok', 'shown'].includes(get(key(current, i)).status));
    if (idx === undefined) return;
    const k = key(current, idx), b = get(k), answer = toHira(chunks[current][idx].reading);
    let n = 0;
    const typed = toHira(romajiToKana(b.value, true));
    while (n < typed.length && typed[n] === answer[n]) n++;
    const value = answer.slice(0, Math.min(answer.length, n + 1));
    setBlanks(s => ({ ...s, [k]: { ...b, value, status: value === answer ? 'ok' : 'empty', helped: true } }));
    inputs.current[k]?.focus();
  };

  const restart = () => { setBlanks({}); setHeard(new Set()); setFinished(null); setCurrent(0); started.current = false; setTokens(t => (t ? [...t] : t)); };

  const line = lesson.lines[current];
  const lineChunks = chunks[current] || [];
  const lineHidden = new Set(hidden[current] || []);
  const isFiller = !!tokens && !lineHidden.size;
  const currentDone = lineDone(current);
  if (free.locked && !finished) return <VipLimitCard feature="Nghe chép" />;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-3 px-3 pb-24 pt-3 sm:px-4">
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-semibold text-[var(--ui-muted)] hover:text-[var(--ui-ink)]">
          <ArrowLeft className="h-4 w-4" /> Bài nghe
        </button>
        <span className="ml-auto rounded-full bg-[var(--ui-soft)] px-2.5 py-1 text-xs font-bold">{lesson.level}</span>
      </div>

      {/* Player: plays the whole conversation; each segment is one sentence. */}
      <section className="rounded-2xl bg-[var(--ui-primary)] p-3 text-[var(--ui-on-primary)] shadow-sm sm:p-4">
        <div className="flex items-center gap-3">
          <button type="button" aria-label={playing?.all ? 'Dừng' : 'Nghe cả bài'} onClick={() => (playing?.all ? stop() : play(0, true))}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[var(--ui-on-primary)] text-[var(--ui-primary)]">
            {playing?.all ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex h-8 items-center gap-1.5">
              {lesson.lines.map((l, i) => {
                const tone = playing?.line === i ? 'opacity-100' : lineDone(i) ? 'opacity-70' : 'opacity-35';
                return (
                  <button key={i} type="button" aria-label={`Nghe câu ${i + 1}`} onClick={() => play(i)} style={{ flexGrow: Math.max(4, l.ja.length) }}
                    className={`flex h-full min-w-[8px] items-center gap-[2px] overflow-hidden transition-opacity ${tone}`}>
                    {waveBars(l.ja).map((h, k) => (
                      <span key={k} className={`w-[3px] flex-1 rounded-full bg-[var(--ui-on-primary)] ${playing?.line === i ? 'animate-pulse' : ''}`} style={{ height: `${h}%`, minWidth: 2 }} />
                    ))}
                  </button>
                );
              })}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <p className="text-xs font-semibold opacity-90">文 {(playing?.line ?? current) + 1} / {lesson.lines.length} · đã xong {doneCount}</p>
              <div className="ml-auto flex rounded-full bg-black/15 p-0.5" role="group" aria-label="Tốc độ đọc">
                {SPEEDS.map(([v, label]) => (
                  <button key={v} type="button" aria-pressed={prefs.speed === v} onClick={() => setPrefs({ speed: v })}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${prefs.speed === v ? 'bg-[var(--ui-on-primary)] text-[var(--ui-primary)]' : 'opacity-80'}`}>{label}</button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-semibold">
        {([['tapToPlay', 'Bấm vào câu là phát câu đó'], ['autoNext', 'Tự phát câu tiếp theo']] as const).map(([k, label]) => (
          <label key={k} className="inline-flex cursor-pointer items-center gap-2">
            <input type="checkbox" className="peer sr-only" checked={prefs[k]} onChange={e => setPrefs({ [k]: e.target.checked } as Partial<Prefs>)} />
            <span className="relative h-5 w-9 rounded-full bg-[var(--ui-line)] transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-[var(--ui-primary)] peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--ui-primary)]" />
            {label}
          </label>
        ))}
      </section>

      <section className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--ui-line)] bg-[var(--ui-surface)] p-2">
        {DICTATION_RATIOS.map(r => (
          <button key={r} type="button" onClick={() => changeRatio(r)} aria-pressed={ratio === r}
            className={`rounded-lg px-3.5 py-2 text-sm font-bold ${ratio === r ? 'bg-[var(--ui-primary)] text-[var(--ui-on-primary)]' : 'bg-[var(--ui-soft)] text-[var(--ui-muted)]'}`}>{Math.round(r * 100)}%</button>
        ))}
        <p className="!min-w-[12rem] flex-1 text-xs text-[var(--ui-muted)]">{ratioHint[ratio]}</p>
        <button type="button" onClick={() => setPrefs({ showVi: !prefs.showVi })} aria-pressed={prefs.showVi}
          className={`rounded-lg px-3 py-2 text-xs font-bold ${prefs.showVi ? 'bg-[var(--ui-ink)] text-[var(--ui-surface)]' : 'bg-[var(--ui-soft)] text-[var(--ui-muted)]'}`}>
          {prefs.showVi ? 'Ẩn bản dịch' : 'Xem bản dịch'}
        </button>
      </section>

      <section className="rounded-2xl border border-[var(--ui-line)] bg-[var(--ui-surface)] p-3 sm:p-4">
        <div className="flex flex-wrap gap-1.5" aria-label="Các câu">
          {lesson.lines.map((_, i) => {
            const done = lineDone(i);
            return (
              <button key={i} type="button" onClick={() => goTo(i, prefs.tapToPlay)} aria-current={i === current}
                className={`grid h-8 w-8 place-items-center rounded-full border text-xs font-bold ${i === current ? 'border-transparent bg-[var(--ui-ink)] text-[var(--ui-surface)]' : done ? 'border-transparent bg-[var(--ui-success)] text-[var(--ui-surface)]' : 'border-[var(--ui-line)] text-[var(--ui-muted)]'}`}>
                {done && i !== current ? <Check className="h-4 w-4" /> : i + 1}
              </button>
            );
          })}
        </div>

        {loadError ? (
          <div className="mt-4 rounded-xl bg-[var(--ui-error-soft)] p-4 text-sm text-[var(--ui-error)]">
            Không tải được bài nghe. <button type="button" onClick={load} className="font-bold underline">Thử lại</button>
          </div>
        ) : !tokens ? (
          <div className="mt-6 flex items-center gap-2 text-sm text-[var(--ui-muted)]"><Loader2 className="h-4 w-4 animate-spin" /> Đang chuẩn bị bài…</div>
        ) : finished ? (
          <div className="mt-4 rounded-xl bg-[var(--ui-success-soft)] p-4 text-center">
            <p className="text-2xl font-bold text-[var(--ui-success)]">{finished.pct}%</p>
            <p className="mt-1 text-sm">số ô đúng ngay lần đầu, không cần gợi ý{finished.reward ? ` · +${ratio >= 1 ? 30 : ratio >= 0.8 ? 25 : 20} EXP` : ''}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={restart} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--ui-line)] bg-[var(--ui-surface)] px-3 py-2 text-sm font-bold"><RotateCcw className="h-4 w-4" /> Làm lại</button>
              {ratio < 1 && <button type="button" onClick={() => changeRatio(ratio < 0.8 ? 0.8 : 1)} className="rounded-lg border border-[var(--ui-line)] bg-[var(--ui-surface)] px-3 py-2 text-sm font-bold">Thử mức {ratio < 0.8 ? '80' : '100'}%</button>}
              <button type="button" onClick={onNext} className="inline-flex items-center gap-1 rounded-lg bg-[var(--ui-primary)] px-3 py-2 text-sm font-bold text-[var(--ui-on-primary)]">Bài tiếp <ChevronRight className="h-4 w-4" /></button>
            </div>
            {/* Whole transcript for review: tap a line to hear it again. */}
            <ol className="mt-4 space-y-2 text-left">
              {lesson.lines.map((l, i) => (
                <li key={i}>
                  <button type="button" onClick={() => play(i)} className="flex w-full gap-2 rounded-lg bg-[var(--ui-surface)] p-2.5 text-left">
                    {speakerTag(l) && <span className="mt-1 shrink-0 rounded bg-[var(--ui-soft)] px-1.5 text-[11px] font-bold" lang="ja">{speakerTag(l)}</span>}
                    <span className="min-w-0">
                      <span lang="ja" className="block font-jp leading-[2.2]">{(chunks[i] || []).map((c, k) => <Ruby key={k} parts={c.parts} />)}</span>
                      {l.vi && <span className="block text-xs text-[var(--ui-muted)]">{l.vi}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        ) : (
          <div className="mt-4 border-l-4 border-[var(--ui-primary)] pl-3 sm:pl-4">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--ui-muted)]">
              <button type="button" aria-label="Nghe câu này" onClick={() => (playing && !playing.all && playing.line === current ? stop() : play(current))}
                className="grid h-9 w-9 place-items-center rounded-full bg-[var(--ui-primary)] text-[var(--ui-on-primary)]">
                {playing && playing.line === current ? <Pause className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              {speakerTag(line) && <span className={`rounded px-1.5 py-0.5 font-jp ${line.sp === 'F' ? 'bg-[var(--ui-tint)] text-[var(--ui-primary)]' : 'bg-[var(--ui-soft)]'}`} lang="ja">{speakerTag(line)}</span>}
              <span>文 {current + 1}/{lesson.lines.length} · {isFiller ? 'câu đệm' : `${lineHidden.size} ô trống`}</span>
            </div>

            {/* Tapping the sentence (not a blank) replays it. */}
            <p lang="ja" onClick={e => { if (prefs.tapToPlay && !(e.target as HTMLElement).closest('input')) play(current); }}
              className="mt-3 cursor-pointer font-jp text-lg leading-[2.6] sm:text-xl">
              {lineChunks.map((c, idx) => {
                if (!lineHidden.has(idx)) return <span key={idx}><Ruby parts={c.parts} /></span>;
                const k = key(current, idx), b = get(k);
                if (b.status === 'ok' || b.status === 'shown') {
                  return <span key={idx} className={`mx-0.5 rounded-md px-1 ${b.status === 'ok' && !b.helped ? 'bg-[var(--ui-success-soft)] text-[var(--ui-success)]' : 'bg-[var(--ui-soft)] text-[var(--ui-accent)]'}`}><Ruby parts={c.parts} /></span>;
                }
                return (
                  <input key={idx} ref={el => { inputs.current[k] = el; }} value={b.value} lang="ja" aria-label={`Ô trống ${idx + 1}`}
                    autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} enterKeyHint="next"
                    style={{ width: 'calc(7em + 14px)' }}
                    className={`mx-0.5 h-9 max-w-full rounded-md border-2 bg-[var(--ui-canvas)] px-1.5 text-center align-middle font-jp text-base outline-none focus:border-[var(--ui-primary)] ${b.status === 'bad' ? 'border-[var(--ui-error)]' : 'border-[var(--ui-line)]'}`}
                    onCompositionStart={() => { composing.current = true; }}
                    onCompositionEnd={e => { composing.current = false; const v = e.currentTarget.value; setBlanks(s => ({ ...s, [k]: { ...get(k), value: v, status: 'empty' } })); }}
                    onChange={e => { const v = composing.current ? e.target.value : romajiToKana(e.target.value); setBlanks(s => ({ ...s, [k]: { ...(s[k] || get(k)), value: v, status: 'empty' } })); }}
                    onKeyDown={e => { if (e.key === 'Enter' && !composing.current && !e.nativeEvent.isComposing) { e.preventDefault(); checkBlank(idx); } }} />
                );
              })}
            </p>
            {isFiller && <p className="text-xs text-[var(--ui-muted)]">Câu đệm — chỉ cần nghe.</p>}
            {prefs.showVi && line.vi && <p className="mt-1 text-sm italic text-[var(--ui-muted)]">{line.vi}</p>}

            <div className="mt-4 flex flex-wrap items-center gap-2">
              {!isFiller && !currentDone && <>
                <button type="button" onClick={hint} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-bold text-[var(--ui-muted)] hover:text-[var(--ui-ink)]"><Lightbulb className="h-4 w-4" /> Gợi ý</button>
                <button type="button" onClick={reveal} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-bold text-[var(--ui-muted)] hover:text-[var(--ui-ink)]"><Eye className="h-4 w-4" /> Xem đáp án</button>
              </>}
              <button type="button" onClick={check}
                className="ml-auto inline-flex items-center gap-2 rounded-lg bg-[var(--ui-primary)] px-4 py-2 text-sm font-bold text-[var(--ui-on-primary)]">
                {currentDone || isFiller ? <>Câu tiếp theo <ChevronRight className="h-4 w-4" /></> : <><Check className="h-4 w-4" /> Kiểm tra</>}
                <kbd className="hidden rounded bg-black/15 px-1.5 text-[11px] sm:inline">Enter</kbd>
              </button>
            </div>
          </div>
        )}
      </section>
      {lesson.quiz && <ExamQuestion lesson={lesson} onPlayAll={() => play(0, true)} onStudyReward={onStudyReward} />}
      {lesson.voices?.length ? (
        <p className="px-1 text-[11px] text-[var(--ui-muted)]">Giọng đọc: {lesson.voices.map(v => `VOICEVOX:${v}`).join(', ')}</p>
      ) : null}
      {lesson.credit && (
        <p className="px-1 text-[11px] text-[var(--ui-muted)]">Nguồn: <a href={lesson.credit.url} target="_blank" rel="noopener noreferrer" className="underline">{lesson.credit.text}</a></p>
      )}
    </div>
  );
}

/** The real exam question of a recorded lesson: answer once, then see the official answer. */
function ExamQuestion({ lesson, onPlayAll, onStudyReward }: {
  lesson: DictationLesson; onPlayAll: () => void; onStudyReward?: (activity: string, amount: number) => boolean;
}) {
  const quiz = lesson.quiz!;
  const [picked, setPicked] = useState<number | null>(null);
  const choose = (i: number) => {
    if (picked !== null) return;
    setPicked(i);
    if (i === quiz.correct) { playCorrectSound(); onStudyReward?.(`dictation-quiz:${lesson.id}`, 10); } else playIncorrectSound();
  };
  return (
    <section className="rounded-2xl border border-[var(--ui-line)] bg-[var(--ui-surface)] p-3 sm:p-4" aria-label="Câu hỏi đề thi">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-[var(--ui-tint)] px-2.5 py-1 text-[11px] font-bold text-[var(--ui-primary)]">Câu hỏi thật · JLPT N4 đề mẫu {lesson.audio?.includes('2012') ? 2012 : 2018}</span>
        <button type="button" onClick={onPlayAll} className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[var(--ui-muted)] hover:text-[var(--ui-ink)]">
          <Play className="h-3.5 w-3.5" /> Nghe cả bài
        </button>
      </div>
      <p lang="ja" className="mt-3 font-jp text-base font-semibold sm:text-lg">{quiz.q}</p>
      {quiz.image && (
        <img src={quiz.image} alt="Hình của câu hỏi trong đề" loading="lazy"
          className="mt-3 max-h-80 w-full rounded-xl border border-[var(--ui-line)] bg-white object-contain" />
      )}
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {quiz.options.map((o, i) => {
          const state = picked === null ? '' : i === quiz.correct ? 'ok' : i === picked ? 'bad' : 'dim';
          return (
            <button key={i} type="button" onClick={() => choose(i)} disabled={picked !== null}
              className={`flex items-center gap-2.5 rounded-xl border-2 px-3 py-2.5 text-left transition-colors ${
                state === 'ok' ? 'border-[var(--ui-success)] bg-[var(--ui-success-soft)]'
                : state === 'bad' ? 'border-[var(--ui-error)] bg-[var(--ui-error-soft)]'
                : state === 'dim' ? 'border-[var(--ui-line)] opacity-60' : 'border-[var(--ui-line)] hover:border-[var(--ui-primary)]'}`}>
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--ui-soft)] text-sm font-bold">{i + 1}</span>
              <span lang="ja" className="font-jp text-[15px]">{o}</span>
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <p className={`mt-3 text-sm font-semibold ${picked === quiz.correct ? 'text-[var(--ui-success)]' : 'text-[var(--ui-error)]'}`}>
          {picked === quiz.correct ? 'Chính xác! ' : `Chưa đúng — đáp án là ${quiz.correct + 1}. `}
          <span className="font-normal text-[var(--ui-muted)]">{quiz.note}</span>
        </p>
      )}
    </section>
  );
}
