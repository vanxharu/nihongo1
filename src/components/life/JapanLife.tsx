import { createPortal } from 'react-dom';
import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { BedDouble, Bike, Briefcase, Check, Coins, DoorOpen, Eye, EyeOff, HeartPulse, Keyboard, Languages, ListChecks, MapPin, MessageCircle, Music, RotateCcw, Send, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import { LIFE_CAST, LIFE_CHAPTERS, LIFE_JOBS, LIFE_PLACES, WORKPLACES, placeNpcs, scenesFor, type LifeJob, sceneNpc, typedChoice, type LifeChoice, type LifeLine, type LifePlace, type LifeScene, type LifeStat } from '../../data/lifeStory';
import { romajiToKana } from '../../utils/dictation';
import { playCorrectSound, playIncorrectSound, speakJapanese, stopJapaneseSpeech } from '../../utils/audio';

const CityMap3D = lazy(() => import('./CityMap3D'));
const Interior3D = lazy(() => import('./Interior3D'));
import { startMusic, stopMusic } from './lifeMusic';
import { hourOf } from './life3d';
import { signInfo } from './signData';
import { loadKayKit } from './kaykit';
import { voiceOf } from './lifeVoices';
import { AvatarEditor, ClothesShop, SalonPanel, WardrobePanel } from './LifeAvatar';
import { START_OWNED, START_WEAR, WEAR, WEAR_GIFTS, avatarLook, fixAvatar, fixWearing, lookKey, occasionBonus, remark, toggleWear, weatherEffect, type Avatar, type Wear, type Wearing } from './lifeWardrobe';
import { Hearts, MicButton, Payslip, ReviewQuiz, Ruby, ShiftGame, ShopHudBar, TapRuby, WordCard, WorkPanel, type GameWord } from './LifeExtras';
import { NET_PAY, bondLevel, monthOf, sayScore, seasonOf, sceneBond, shiftPay, weatherFor, SEASON_VI, WEATHER_JA, type Item } from './lifeSystems';
import type { ShopHud } from './shop3d';
import { addWordToNotebook } from '../../utils/notebookStorage';
import type { Hit } from '../../utils/jaWords';

const SAVE_KEY = 'nihon_life_v1';
type Stats = Required<LifeStat>;
/** words: saved from dialogue (for bedtime review); bond: friendship points per person; gifts: who already gave a gift; ledger: money in/out (newest first). */
type Save = { name: string; nameJa: string; done: string[]; stats: Stats; place: LifePlace; furigana: boolean; vi: boolean; paid: number[]; music: boolean; words: GameWord[]; bond: Record<string, number>; gifts: string[]; ledger: { t: string; yen: number }[]; shifts: number; bike?: boolean; job?: LifeJob;
  /** avatar: the player's body and hair (unset = not created yet); owned / wearing: the wardrobe; seen: how each person last saw you; fx: weather / occasion effects already applied. */
  avatar?: Avatar; owned: string[]; wearing: Wearing; seen: Record<string, string>; fx: string[] };
const START: Save = { name: '', nameJa: 'グエン', done: [], stats: { yen: 30000, hp: 100, trust: 50, ja: 0 }, place: 'airport', furigana: true, vi: false, paid: [], music: true, words: [], bond: {}, gifts: [], ledger: [], shifts: 0, owned: START_OWNED, wearing: START_WEAR, seen: {}, fx: [] };
const load = (): Save => {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
    const owned: string[] = Array.isArray(raw.owned) ? [...new Set([...START_OWNED, ...raw.owned.filter((id: unknown) => typeof id === 'string' && WEAR[id])])] : START_OWNED;
    return { ...START, ...raw, paid: raw.paid || (raw.salaryPaid ? [2] : []), // v1 saves: one salaryPaid flag for chapter 2
      avatar: raw.avatar ? fixAvatar(raw.avatar) : undefined, owned, wearing: fixWearing(raw.wearing ?? START_WEAR, owned), seen: raw.seen && typeof raw.seen === 'object' ? raw.seen : {}, fx: Array.isArray(raw.fx) ? raw.fx : [] };
  } catch { return START; }
};
const store = (s: Save) => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch { /* private mode: progress lives for this visit */ } };
const clamp = (s: Stats): Stats => ({ yen: s.yen, hp: Math.max(0, Math.min(100, s.hp)), trust: Math.max(0, Math.min(100, s.trust)), ja: Math.max(0, s.ja) });
const addStats = (a: Stats, b: LifeStat): Stats => clamp({ yen: a.yen + (b.yen || 0), hp: a.hp + (b.hp || 0), trust: a.trust + (b.trust || 0), ja: a.ja + (b.ja || 0) });
const SCENE_HP = 10, SALARY = NET_PAY, SHIFT_HP = 25;
const withLedger = (s: Save, t: string, yen: number) => ({ ledger: [{ t, yen }, ...s.ledger].slice(0, 30) });
const plain = (s: string) => s.replace(/\{([^|}]+)\|[^}]+\}/g, '$1');
/** Read a line aloud in that person's own voice (gender, age, temper); 'me' follows the player's avatar. */
const sayAs = (who: string, ja: string, avatar?: Avatar) => { const v = voiceOf(who, avatar); return speakJapanese(plain(ja), 0.95 * v.rate, undefined, { isSentence: true, voice: v.voice, pitchHz: v.hz }); };
/** 'グエン' / 'Nguyễn' in the script → the player's own names. */
const personalize = (sc: LifeScene, nameJa: string, name: string): LifeScene => JSON.parse(JSON.stringify(sc).replaceAll('グエン', JSON.stringify(nameJa).slice(1, -1)).replaceAll('Nguyễn', JSON.stringify(name).slice(1, -1)));
const toKatakana = (s: string) => romajiToKana(s, true).replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60));
/** The HUD cards are always white (they sit on the 3D view), so the app's dark theme must not turn their text and buttons light. */
const ON_WHITE = { '--ui-ink': '#1e293b', '--ui-muted': '#64748b', '--ui-surface': '#ffffff', '--ui-line': '#e2e8f0', '--ui-accent': '#b45309' } as React.CSSProperties;
const jaLevel = (xp: number) => (['N5', 'N4', 'N3', 'N2', 'N1'] as const)[Math.min(4, Math.floor(xp / 120))];

/** Simple illustrated bust for a cast member (no external art). */
function Portrait({ who, size = 220, helmet = false }: { who: string; size?: number; helmet?: boolean }) {
  const c = LIFE_CAST[who];
  if (!c || who === 'me') return null;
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
/** cinematic: the 3D room shows the people talking, so no painted backdrop / portrait. onLine: someone says a line (drives mouths in 3D). */
type OnWord = (hit: Hit, sentence: string, vi: string) => void;
function SceneView({ scene, save, setPrefs, onClose, onDone, cinematic, onLine, onWord }: { scene: LifeScene; save: Save; setPrefs: (p: Partial<Save>) => void; onClose: () => void; onDone: (r: SceneResult) => void; cinematic: boolean; onLine: (who: string, ja: string) => void; onWord: OnWord }) {
  const place = LIFE_PLACES[scene.place];
  // Flatten beats into steps: lines to read, then a question.
  const [beat, setBeat] = useState(0);
  const [line, setLine] = useState(0);
  const [reply, setReply] = useState<LifeLine | null>(null);
  const [last, setLast] = useState<LifeLine | null>(null); // previous reply, shown when a beat has no lines of its own
  const [picked, setPicked] = useState<{ c: LifeChoice; i: number } | null>(null);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [voice, setVoice] = useState<{ heard: string; score: number } | null>(null);
  const delta = useRef<Stats>({ yen: 0, hp: 0, trust: 0, ja: 0 });
  const mistakes = useRef(0);
  const b = scene.beats[beat];
  const asking = !reply && line >= b.lines.length && !!b.ask;
  const current: LifeLine | null = reply || b.lines[Math.min(line, b.lines.length - 1)] || last; // keep the last line on screen while answering
  const speaker = current ? LIFE_CAST[current.who] : null;

  const say = (l: LifeLine | null) => { if (l) onLine(l.who, l.ja); if (l) sayAs(l.who, l.ja, save.avatar); };
  useEffect(() => { if (current !== last) say(current); }, [beat, line, reply]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => stopJapaneseSpeech(), []);

  const nextBeat = () => {
    setLast(reply); setReply(null); setPicked(null); setTyped(''); setVoice(null);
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
    if (c.ok) { onLine('me', c.ja); playCorrectSound(); delta.current.ja += mistakes.current ? 3 : 6; delta.current.trust += 2; }
    else { playIncorrectSound(); mistakes.current++; delta.current.trust -= 3; }
  };
  const submitTyped = () => {
    const c = typedChoice(b, typed, s => romajiToKana(s, true));
    if (c) choose(c, b.ask!.choices.indexOf(c));
    else { playIncorrectSound(); mistakes.current++; setPicked({ c: { ja: typed, vi: '', ok: false, note: 'Chưa đúng ý. Gợi ý: xem lại các lựa chọn hoặc gõ bằng hiragana / romaji.' }, i: -1 }); }
  };
  // spoken answer: the closest choice wins if it's close enough; the score is shown as pronunciation feedback
  const heard = (text: string) => {
    const scored = b.ask!.choices.map((c, i) => ({ c, i, s: sayScore(text, c) })).sort((x, y) => y.s - x.s)[0];
    setVoice({ heard: text, score: scored.s });
    if (scored.s >= 0.6) choose(scored.c, scored.i); else playIncorrectSound();
  };
  const order = useMemo(() => shuffleFor(scene.id + beat, b.ask?.choices.length || 0), [scene.id, beat, b.ask]);

  // Portal: outside #app-root-container so the brand theme's !important color remaps don't hit the scene palette.
  return createPortal(
    <div className="fixed inset-0 z-[120] flex flex-col overflow-y-auto" role="dialog" aria-modal="true" aria-label={scene.title}
      style={{ background: cinematic ? 'linear-gradient(180deg, rgba(15,23,42,.35), transparent 22%, transparent 55%, rgba(15,23,42,.55))' : `linear-gradient(180deg, ${place.sky[0]}, ${place.sky[1]})` }}>
      {/* scenery */}
      {!cinematic && <>
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/2" style={{ background: `linear-gradient(180deg, transparent, ${place.color}55)` }} />
      <div aria-hidden className="absolute left-1/2 top-[16%] -translate-x-1/2 text-[18vw] md:text-[9rem] font-black opacity-[0.08] select-none font-jp text-slate-900"><Ruby text={place.ja} furigana={false} /></div>
      </>}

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
        {!cinematic && speaker && current?.who !== 'me' && <div key={current?.who} className="h-full flex items-end animate-[fadeIn_.3s_ease-out]"><Portrait who={current!.who} helmet={scene.place === 'factory' || scene.place === 'genba'} size={Math.min(260, window.innerWidth * 0.55)} /></div>}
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
            <p className="font-jp text-lg md:text-xl leading-loose" lang="ja"><TapRuby text={current.ja} vi={current.vi} furigana={save.furigana} dark onWord={(h, sn) => onWord(h, sn, current.vi)} /></p>
            {save.vi && <p className="mt-1 text-sm text-slate-300">{current.vi}</p>}
            {!asking && <p className="mt-2 text-right text-[11px] opacity-60">Chạm để tiếp ▸</p>}
          </button>
        )}

        {asking && b.ask && (
          <div className="mt-2 rounded-2xl bg-white/95 p-3 shadow-2xl text-slate-800">
            <div className="mb-2 flex items-center gap-2">
              <p className="text-sm font-bold flex-1">{b.ask.q}</p>
              <MicButton onHeard={heard} />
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
            {voice && <p className={`mt-2 rounded-lg px-2 py-1 text-xs ${voice.score >= 0.6 ? 'bg-sky-50 text-sky-900' : 'bg-rose-50 text-rose-800'}`} role="status">🎙️ Nghe được: <span className="font-jp">「{voice.heard}」</span> · Phát âm {Math.round(voice.score * 100)}%{voice.score < 0.6 && ' — chưa khớp câu nào, nói lại nhé.'}</p>}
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

type ChatMsg = { from: 'me' | 'npc'; ja: string; vi?: string; fix?: string };

/** Talking to someone inside a place: their scripted greeting, then free conversation with an AI playing them. */
function NpcTalk({ who, place, save, onClose, onChat, onLine, cinematic, onWord, onGift, opening }: { opening?: LifeLine | null; who: string; place: LifePlace; save: Save; onClose: () => void; onChat: () => void; onLine: (who: string, ja: string) => void; cinematic: boolean; onWord: OnWord; onGift: () => void }) {
  const c = LIFE_CAST[who];
  const [chat, setChat] = useState(false);
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const hi = opening ?? c.hi[0], lv = bondLevel(save.bond[who]); // opening: a remark about your new look, or a present
  const name = (ja: string) => ja.replaceAll('グエン', save.nameJa);
  const unlocked = (c.bond || []).slice(0, lv >= 3 ? 2 : lv >= 2 ? 1 : 0).map(l => ({ ...l, ja: name(l.ja) }));
  const say = (ja: string) => { onLine(who, ja); sayAs(who, ja, save.avatar); };
  useEffect(() => { if (hi) say(hi.ja); return () => stopJapaneseSpeech(); }, [who]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs, busy]);

  const send = async () => {
    const t = text.trim(); if (!t || busy) return;
    const history = [...msgs, { from: 'me' as const, ja: t }];
    setMsgs(history); setText(''); setBusy(true); setErr(''); onLine('me', t);
    try {
      const res = await fetch('/api/japanese-chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [{ sender: 'ai', text: plain(hi?.ja || 'こんにちは。') }, ...history.map(m => ({ sender: m.from === 'me' ? 'user' : 'ai', text: m.ja }))],
          persona: {
            name: plain(c.name), role: WORKPLACES.includes(place) ? c.rj.replace('工場', plain(LIFE_PLACES[place].ja)) : c.rj,
            description: `${plain(LIFE_PLACES[place].ja)}にいる${WORKPLACES.includes(place) ? c.rj.replace('工場', plain(LIFE_PLACES[place].ja)) : c.rj}。話し相手はベトナムから来た技能実習生の${save.nameJa}さん（親しさ: ${['初対面に近い', '顔見知り', '知り合い', '仲がいい', '親友のよう'][lv]}）。その場所にいる人として、場面に合った自然な会話をする。親しさに合わせて話し方を変える。`,
            speakingStyle: 'やさしい日本語。基本は丁寧語。相手のレベルに合わせて短く話す。',
          },
          level: jaLevel(save.stats.ja), responseLength: 'concise',
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || typeof data?.japaneseResponse !== 'string') throw new Error(typeof data?.error === 'string' ? data.error : res.status === 429 ? 'AI đang bận, thử lại sau chút nhé.' : 'Không kết nối được AI. Thử gửi lại nhé.');
      setMsgs(m => [...m, { from: 'npc', ja: data.japaneseResponse, vi: data.vietnameseTranslation, fix: data.correctionAdvice || '' }]);
      say(data.japaneseResponse); onChat();
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setMsgs(history.slice(0, -1)); setText(t); }
    finally { setBusy(false); }
  };

  return createPortal(
    <div className={`fixed inset-x-0 bottom-0 z-[120] mx-auto flex ${cinematic ? 'max-h-[52dvh]' : 'max-h-[85dvh]'} w-full max-w-2xl flex-col rounded-t-3xl bg-white text-slate-800 shadow-2xl md:bottom-4 md:rounded-3xl`} role="dialog" aria-modal="true" aria-label={`Nói chuyện với ${plain(c.name)}`}>
      <div className="flex items-center gap-3 border-b border-slate-100 p-3">
        {!cinematic && <div className="h-14 w-12 overflow-hidden rounded-xl bg-amber-50"><Portrait who={who} size={48} helmet={place === 'factory' || place === 'genba'} /></div>}
        <div className="min-w-0 flex-1"><p className="font-jp font-bold"><Ruby text={c.name} furigana={save.furigana} /> <Hearts p={save.bond[who]} /></p><p className="text-xs text-slate-500">{c.role} · {LIFE_PLACES[place].name}{lv < 3 && ' · trò chuyện nhiều để thân hơn'}</p></div>
        <button type="button" onClick={onClose} className="rounded-lg p-2 hover:bg-slate-100 cursor-pointer" aria-label="Tạm biệt"><X className="w-4 h-4" /></button>
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto p-3">
        {hi && (
          <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-amber-50 p-2.5">
            <p className="font-jp" lang="ja"><TapRuby text={hi.ja} vi={hi.vi} furigana={save.furigana} onWord={(h, sn) => onWord(h, sn, hi.vi)} /> <button type="button" onClick={() => say(hi.ja)} className="inline align-middle text-amber-700 cursor-pointer" aria-label="Nghe lại"><Volume2 className="inline w-4 h-4" /></button></p>
            {save.vi && <p className="text-xs text-slate-500">{hi.vi}</p>}
          </div>
        )}
        {unlocked.map((l, i) => (
          <div key={i} className="max-w-[85%] rounded-2xl rounded-tl-sm border border-rose-200 bg-rose-50 p-2.5">
            <p className="text-[10px] font-bold text-rose-500">💗 Câu thoại mở khoá khi thân hơn</p>
            <p className="font-jp" lang="ja"><TapRuby text={l.ja} vi={l.vi} furigana={save.furigana} onWord={(h, sn) => onWord(h, sn, l.vi)} /> <button type="button" onClick={() => say(l.ja)} className="inline align-middle text-rose-600 cursor-pointer" aria-label="Nghe lại"><Volume2 className="inline w-4 h-4" /></button></p>
            {save.vi && <p className="text-xs text-slate-500">{l.vi}</p>}
          </div>
        ))}
        {lv >= 3 && c.gift && !save.gifts.includes(who) && <button type="button" onClick={onGift} className="w-full rounded-xl border-2 border-dashed border-rose-300 bg-rose-50 py-2 text-sm font-bold text-rose-700 cursor-pointer">🎁 Nhận quà: {c.gift.vi}</button>}
        {msgs.map((m, i) => m.from === 'me'
          ? <p key={i} className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-slate-900 p-2.5 font-jp text-white" lang="ja">{m.ja}</p>
          : (
            <div key={i} className="max-w-[85%] rounded-2xl rounded-tl-sm bg-amber-50 p-2.5">
              <p className="font-jp" lang="ja"><TapRuby text={m.ja} vi={m.vi} furigana={false} onWord={(h, sn) => onWord(h, sn, m.vi || '')} /> <button type="button" onClick={() => say(m.ja)} className="inline align-middle text-amber-700 cursor-pointer" aria-label="Nghe lại"><Volume2 className="inline w-4 h-4" /></button></p>
              {save.vi && m.vi && <p className="text-xs text-slate-500">{m.vi}</p>}
              {m.fix && <p className="mt-1 rounded-lg bg-sky-50 p-1.5 text-xs text-sky-900">✏️ {m.fix}</p>}
            </div>
          ))}
        {busy && <p className="text-xs text-slate-400">{plain(c.name)} đang trả lời…</p>}
        {err && <p className="rounded-lg bg-rose-50 p-2 text-xs text-rose-700" role="alert">{err}</p>}
        <div ref={end} />
      </div>
      <div className="border-t border-slate-100 p-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        {chat ? (
          <form onSubmit={e => { e.preventDefault(); void send(); }} className="flex gap-2">
            <input autoFocus value={text} onChange={e => setText(e.target.value)} lang="ja" maxLength={200} placeholder="Nói gì đó bằng tiếng Nhật…" className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2 font-jp" aria-label="Tin nhắn tiếng Nhật" />
            <button type="submit" disabled={busy || !text.trim()} className="rounded-xl bg-amber-500 px-3 text-slate-900 cursor-pointer disabled:opacity-50" aria-label="Gửi"><Send className="w-4 h-4" /></button>
          </form>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setChat(true)} className="inline-flex items-center justify-center gap-1 rounded-xl bg-amber-500 py-2 text-sm font-bold text-slate-900 cursor-pointer"><MessageCircle className="w-4 h-4" />Trò chuyện tự do (AI)</button>
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 py-2 text-sm font-semibold cursor-pointer">Tạm biệt（さようなら）</button>
          </div>
        )}
        {chat && <p className="mt-1 text-[11px] text-slate-400">AI đóng vai nhân vật và góp ý khi câu của bạn chưa tự nhiên. Mỗi lượt trò chuyện: tiếng Nhật +1, thân thiết +2. Chạm vào từ để tra và lưu.</p>}
      </div>
    </div>,
    document.body,
  );
}

export default function JapanLife({ onStudyReward }: { onStudyReward?: (activity: string, amount: number) => boolean }) {
  const [save, setSave] = useState<Save>(load);
  useEffect(() => { void loadKayKit(); }, []); // KayKit models: fetch while the player is still reading the menu
  const [nameDraft, setNameDraft] = useState('');
  const [jaDraft, setJaDraft] = useState('');
  const [jobDraft, setJobDraft] = useState<LifeJob>('kojo');
  const [scene, setScene] = useState<LifeScene | null>(null);
  const [walkTo, setWalkTo] = useState<{ place: LifePlace } | null>(null);
  const [inside, setInside] = useState<LifePlace | null>(null);
  const [goTo, setGoTo] = useState<{ who: string } | null>(null);
  const [talk, setTalk] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [result, setResult] = useState<{ scene: LifeScene; r: SceneResult; salary: boolean } | null>(null);
  const [no3d, setNo3d] = useState(false);
  const [speak, setSpeak] = useState<{ who: string; seconds: number; n: number } | null>(null);
  const [word, setWord] = useState<{ hit: Hit; sentence: string; vi: string } | null>(null);
  const [review, setReview] = useState(false);
  const [panel, setPanel] = useState<null | 'shift' | 'shop' | 'work' | 'closet' | 'mirror' | 'clothes' | 'salon'>(null);
  const [opening, setOpening] = useState<LifeLine | null>(null);
  const [workRound, setWorkRound] = useState<{ round: number; yes: number } | null>(null);
  const [shopHud, setShopHud] = useState<ShopHud | null>(null);
  const [workPick, setWorkPick] = useState<{ right: boolean; n: number } | null>(null);
  const line = (who: string, ja: string) => setSpeak(p => ({ who, seconds: Math.max(1.2, plain(ja).length * 0.13), n: (p?.n || 0) + 1 }));
  const update = (p: Partial<Save> | ((s: Save) => Partial<Save>)) => setSave(s => { const n = { ...s, ...(typeof p === 'function' ? p(s) : p) }; store(n); return n; });
  const bondUp = (who: string, by: number) => update(s => ({ bond: { ...s.bond, [who]: Math.min(100, (s.bond[who] || 0) + by) } }));
  const onWord: OnWord = (hit, sentence, vi) => setWord({ hit, sentence, vi });
  /** A signboard, road sign or poster was tapped in the 3D world: show how to read it (and let it be saved like any word). */
  const openSign = (text: string) => {
    const info = signInfo(text), flat = text.replace(/\s*\n\s*/g, ' ・ ');
    const here = info ? null : (Object.values(LIFE_PLACES) as { name: string; ja: string }[]).find(p => plain(p.ja) === text);
    const reading = info?.read ?? (here ? here.ja.replace(/\{[^|}]+\|([^}]+)\}/g, '$1') : ''), vi = info ? info.vi + (info.note ? ` · ${info.note}` : '') : here?.name ?? 'Bảng hiệu';
    setWord({ hit: { word: flat, reading: reading === flat ? '' : reading, meaning: vi }, sentence: flat, vi: info?.vi ?? here?.name ?? '' });
  };
  const saveWord = () => {
    if (!word) return;
    const { hit, sentence, vi } = word, m = hit.meaning.replace(/^Nhiều nghĩa: /, '');
    addWordToNotebook({ kanji: hit.word, furigana: hit.reading, meaning: m, example: sentence, exampleMeaning: vi, notebookId: 'default_fav', source: 'game' });
    update(s => ({ words: [{ w: hit.word, r: hit.reading, m }, ...s.words.filter(x => x.w !== hit.word)].slice(0, 40) }));
    setToast(`Đã lưu 「${hit.word}」 vào Từ vựng của tôi.`);
  };

  const job = save.job ?? 'kojo', workAt = LIFE_JOBS[job].place;
  const scenes = useMemo(() => scenesFor(job), [job]);
  const next = scenes.find(s => !save.done.includes(s.id)) || null;
  // In-game clock: starts at the quest's time, then 1 real second = 1 game minute (the sky follows it).
  const [clock, setClock] = useState(() => hourOf(next?.time));
  useEffect(() => { setClock(hourOf(next?.time)); }, [next?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) setClock(c => (c + 1 / 60) % 24); }, 1000); return () => clearInterval(t); }, []);
  const clockText = `${String(Math.floor(clock)).padStart(2, '0')}:${String(Math.floor((clock % 1) * 60)).padStart(2, '0')}`;
  const questNpc = next && inside === next.place ? sceneNpc(next) : null;
  const month = monthOf(next?.time), season = seasonOf(month), weather = next ? weatherFor(next.id, month) : 'clear';
  const chapterDone = (c: number) => scenes.filter(s => s.chapter === c).every(s => save.done.includes(s.id));
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t); }, [toast]);

  // Background music needs a user gesture before it may start.
  useEffect(() => {
    if (!save.music || !save.name) { stopMusic(); return; }
    const go = () => startMusic();
    window.addEventListener('pointerdown', go, { once: true });
    return () => { window.removeEventListener('pointerdown', go); stopMusic(); };
  }, [save.music, save.name]);

  const enter = (p: LifePlace) => {
    update({ place: p }); setInside(p); setTalk(null); setWalkTo(null); setGoTo(null); // pending requests would replay when the 3D view remounts
    // dressed for the occasion (once per place per step of the story)
    const bonus = occasionBonus(p, save.wearing), key = `o:${p}:${save.done.length}`;
    if (bonus && !save.fx.includes(key)) {
      update(s0 => ({ fx: [key, ...s0.fx].slice(0, 40), stats: addStats(s0.stats, { trust: bonus.trust || 0 }), bond: { ...s0.bond, ...Object.fromEntries((bonus.bond || []).map(w => [w, Math.min(100, (s0.bond[w] || 0) + 3)])) } }));
      setToast(`👔 ${plain(bonus.ja)} · ${bonus.vi}`); return;
    }
    setToast(next?.place === p ? `Đã vào ${LIFE_PLACES[p].name}. Tìm người có mũi tên vàng để làm nhiệm vụ.` : `Đã vào ${LIFE_PLACES[p].name}. Bấm vào ai đó để bắt chuyện.`);
  };
  /** Step out into the street: the weather tells you whether you dressed right. Returns true when it had something to say. */
  const leave = () => {
    const from = inside; setInside(null); setTalk(null); setPanel(null);
    const fx = from ? weatherEffect(save.wearing, season) : null, key = `w:${from}:${save.done.length}`;
    if (!fx || save.fx.includes(key)) return false;
    update(s0 => ({ fx: [key, ...s0.fx].slice(0, 40), stats: addStats(s0.stats, { hp: fx.hp }) }));
    setToast(`🥶 ${plain(fx.ja)} · ${fx.vi} (thể lực ${fx.hp})`.replace('🥶', season === 'winter' ? '🥶' : '🥵')); return true;
  };
  const talkTo = (who: string) => {
    setGoTo(null);
    if (next && inside === next.place && sceneNpc(next) === who) {
      if (save.stats.hp < SCENE_HP) { setToast('Bạn mệt quá rồi. Về ký túc xá (寮) nghỉ ngơi trước đã.'); return; }
      setScene(personalize(next, save.nameJa, save.name));
    } else {
      // people notice a new haircut or outfit, and close friends hand down clothes
      const a = save.avatar, gift = WEAR_GIFTS[who], give = gift && bondLevel(save.bond[who]) >= 2 && !save.owned.includes(gift.id);
      const note = a && !give ? remark(who, save.seen[who], a, save.wearing, season) : null;
      if (give) { update(s0 => ({ owned: [...s0.owned, gift.id] })); setTimeout(() => setToast(`🎁 Nhận được ${WEAR[gift.id].vi} (đã cất vào tủ đồ).`), 600); }
      else if (note?.nice) bondUp(who, 3);
      if (a) update(s0 => ({ seen: { ...s0.seen, [who]: lookKey(a, s0.wearing) } }));
      setOpening(give ? { ...gift.line, ja: gift.line.ja.replaceAll('グエン', save.nameJa) } : note?.line ?? null); setTalk(who);
    }
  };
  const mine = useMemo(() => (save.avatar ? avatarLook(save.avatar, save.wearing) : undefined), [save.avatar, save.wearing]);
  /** Shop and salon lines: spoken in the speaker's voice, mouths move in the 3D room. */
  const speakLine = (who: string, ja: string) => { line(who, ja); sayAs(who, ja, save.avatar); };
  const buyWear = (it: Wear) => {
    update(s0 => ({ owned: [...new Set([...s0.owned, it.id])], wearing: fixWearing(s0.wearing[it.slot] === it.id ? s0.wearing : toggleWear(it.slot === 'top' || it.slot === 'bottom' ? { ...s0.wearing, set: undefined } : s0.wearing, it.id), [...s0.owned, it.id]), stats: addStats(s0.stats, { yen: -it.yen, ja: 1 }), bond: { ...s0.bond, [inside === 'super' ? 'tenin' : 'fukuten']: Math.min(100, (s0.bond[inside === 'super' ? 'tenin' : 'fukuten'] || 0) + 2) }, ...withLedger(s0, `${plain(it.ja)} ${it.vi}`, -it.yen) }));
    onStudyReward?.(`life-wear:${it.id}`, 10);
  };
  const salonDone = (patch: Partial<Avatar>, cost: number, what: string) => {
    update(s0 => ({ avatar: s0.avatar ? { ...s0.avatar, ...patch } : s0.avatar, stats: addStats(s0.stats, { yen: -cost, ja: 2 }), bond: { ...s0.bond, biyoshi: Math.min(100, (s0.bond.biyoshi || 0) + 3) }, ...withLedger(s0, `美容院 ${what}`, -cost) }));
    onStudyReward?.(`life-salon:${Date.now() >> 16}`, 10);
  };
  const useThing = (id: string) => setPanel(id === 'closet' ? 'closet' : id === 'mirror' ? 'mirror' : id === 'salon' ? 'salon' : 'clothes');
  const rest = () => { if (save.words.length >= 4 && (clock >= 20 || clock < 5)) setReview(true); else sleep(); };
  const sleep = () => {
    const night = clock >= 20 || clock < 5;
    update({ stats: addStats(save.stats, { hp: 100 }) }); setClock(c => (night ? 7 : (c + 1) % 24));
    setToast(night ? 'Bạn ngủ một đêm ngon giấc, sáng rồi! Thể lực hồi đầy. (おはようございます)' : 'Bạn chợp mắt một lúc. Thể lực hồi đầy. (ゆっくり休みました)');
  };
  const chatted = () => {
    update(s => ({ stats: addStats(s.stats, { ja: 1 }) })); if (talk) bondUp(talk, 2);
    onStudyReward?.(`life-chat:${talk}:${new Date().toISOString().slice(0, 10)}`, 10);
  };

  const finish = (r: SceneResult) => {
    const sc = scene!;
    let stats = addStats(addStats(save.stats, r.delta), { ...sc.reward, hp: (sc.reward.hp || 0) - SCENE_HP });
    const done = [...new Set([...save.done, sc.id])];
    // Lương tháng: mỗi khi xong một chương từ chương 2 trở đi.
    const salary = sc.chapter >= 2 && !save.paid.includes(sc.chapter) && scenes.filter(s => s.chapter === sc.chapter).every(s => done.includes(s.id));
    if (salary) stats = addStats(stats, { yen: SALARY });
    update(s0 => ({ stats, done, paid: salary ? [...s0.paid, sc.chapter] : s0.paid, bond: { ...s0.bond, [sceneNpc(sc)]: Math.min(100, (s0.bond[sceneNpc(sc)] || 0) + sceneBond(r.mistakes)) }, ...(salary ? withLedger(s0, '給料 Lương tháng', SALARY) : sc.reward.yen ? withLedger(s0, sc.title, sc.reward.yen) : {}) }));
    onStudyReward?.(`life:${sc.id}`, r.mistakes ? 20 : 30);
    setScene(null); setResult({ scene: sc, r, salary });
  };

  if (!save.name) {
    const kata = jaDraft.trim() ? (/[ァ-ヶー]/.test(jaDraft) ? jaDraft.trim() : toKatakana(jaDraft.trim())) : '';
    return (
      <div className="mx-auto max-w-xl p-4 md:p-8">
        <div className="rounded-3xl border border-[var(--ui-line)] bg-[var(--ui-surface)] p-6 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-amber-500">Nhập vai · 日本ライフ</p>
          <h1 className="mt-1 text-2xl font-black">Sống ở Nhật: thực tập sinh kỹ năng</h1>
          <p className="mt-2 text-sm text-[var(--ui-muted)]">Bạn vừa đặt chân đến Nhật theo diện thực tập sinh kỹ năng (技能実習生). Chọn diện nghề của bạn bên dưới. Đi lại trong thị trấn 3D, vào từng nơi gặp người Nhật, trả lời bằng tiếng Nhật để vượt qua 7 chương: từ ngày đầu đi làm đến phỏng vấn visa kỹ năng đặc định.</p>
          <ul className="mt-3 space-y-1 text-sm">
            <li>🏠 Bấm vào toà nhà để đi tới và vào bên trong, bấm vào người để nói chuyện.</li>
            <li>🎯 Nhiệm vụ: chọn câu đúng hoặc tự gõ (kana / romaji). Ngoài nhiệm vụ: trò chuyện tự do với AI.</li>
            <li>💴 Tiền · ❤️ Thể lực · 🤝 Uy tín · 🈳 Tiếng Nhật thay đổi theo cách bạn ứng xử.</li>
          </ul>
          <form className="mt-5 space-y-2" onSubmit={e => { e.preventDefault(); if (nameDraft.trim()) update({ name: nameDraft.trim().slice(0, 20), nameJa: (kata || 'グエン').slice(0, 12), job: jobDraft }); }}>
            <input value={nameDraft} onChange={e => setNameDraft(e.target.value)} placeholder="Tên nhân vật (vd: Nguyễn Văn)" className="w-full rounded-xl border border-[var(--ui-line)] bg-transparent px-3 py-2" aria-label="Tên nhân vật" maxLength={20} />
            <input value={jaDraft} onChange={e => setJaDraft(e.target.value)} placeholder="Tên người Nhật gọi bạn (gõ romaji, vd: van)" className="w-full rounded-xl border border-[var(--ui-line)] bg-transparent px-3 py-2" aria-label="Tên tiếng Nhật" maxLength={20} />
            <fieldset className="grid grid-cols-1 gap-1.5 sm:grid-cols-2"><legend className="mb-1 text-sm font-bold">Diện nghề</legend>
              {(Object.keys(LIFE_JOBS) as LifeJob[]).map(j => (
                <label key={j} className={`flex cursor-pointer gap-2 rounded-xl border p-2 text-sm ${jobDraft === j ? 'border-amber-500 bg-amber-50 text-slate-900' : 'border-[var(--ui-line)]'}`}>
                  <input type="radio" name="job" value={j} checked={jobDraft === j} onChange={() => setJobDraft(j)} className="sr-only" />
                  <span className="text-xl" aria-hidden>{LIFE_JOBS[j].icon}</span>
                  <span><b>{LIFE_JOBS[j].name}</b> <span className="font-jp text-xs">{plain(LIFE_JOBS[j].ja)}</span><span className="block text-xs opacity-75">{LIFE_JOBS[j].desc}</span></span>
                </label>))}
            </fieldset>
            <p className="text-xs text-[var(--ui-muted)]">Người Nhật sẽ gọi bạn là: <b className="font-jp">{kata || 'グエン'}さん</b></p>
            <button type="submit" className="w-full rounded-xl bg-amber-500 py-2 font-bold text-slate-900 cursor-pointer disabled:opacity-50" disabled={!nameDraft.trim()}>Bắt đầu</button>
          </form>
        </div>
      </div>
    );
  }

  if (!save.avatar) return <div className="grid min-h-[70dvh] place-items-center p-3 md:p-6"><AvatarEditor first wearing={save.wearing} onDone={a => update({ avatar: fixAvatar(a) })} /></div>;

  const s = save.stats;
  const chapter = next?.chapter ?? LIFE_CHAPTERS.length;
  const people = inside ? placeNpcs(inside, job) : [];
  const go = (p: LifePlace) => (no3d ? enter(p) : setWalkTo({ place: p }));
  const shopDone = (items: Item[], total: number) => {
    const hp = items.reduce((a, it) => a + it.hp, 0);
    update(s0 => ({ stats: addStats(s0.stats, { yen: -total, hp }), bond: { ...s0.bond, tenin: Math.min(100, (s0.bond.tenin || 0) + 1) }, ...withLedger(s0, `${inside === 'konbini' ? 'コンビニ' : 'スーパー'} (${items.length} món)`, -total) }));
    onStudyReward?.(`life-shop:${Date.now() >> 16}`, 5); setPanel(null); setToast(`Đã mua ${items.length} món: thể lực +${hp}.`);
  };
  const endShift = (ok: number, n: number) => {
    const pay = shiftPay(ok, n);
    update(s0 => ({ shifts: s0.shifts + 1, stats: addStats(s0.stats, { yen: pay, hp: -SHIFT_HP, ja: ok, trust: ok >= n - 1 ? 3 : ok < n / 2 ? -3 : 0 }), bond: { ...s0.bond, yamamoto: Math.min(100, (s0.bond.yamamoto || 0) + (ok >= n - 1 ? 4 : 1)) }, ...withLedger(s0, 'シフト Ca làm', pay) }));
    setClock(c => (c + 4) % 24); setPanel(null); onStudyReward?.(`life-shift:${save.shifts}`, 10 + ok * 2); setToast(`Xong ca: +¥${pay.toLocaleString('ja-JP')} (4 tiếng sau)`);
  };
  const loading = <div className="absolute inset-0 grid place-items-center text-sm text-[var(--ui-muted)]">Đang dựng cảnh 3D…</div>;
  return (
    <div className="relative h-[calc(100dvh-64px)] min-h-[520px] overflow-hidden md:rounded-2xl">
      {!no3d && !inside && <Suspense fallback={loading}><CityMap3D key={season + weather} season={season} weather={weather} hour={clock} target={next?.place ?? null} current={save.place} onArrive={enter} walkTo={walkTo} bike={!!save.bike} onFail={() => setNo3d(true)} onSign={openSign} mine={mine} /></Suspense>}
      {!no3d && inside && <Suspense fallback={loading}><Interior3D key={inside + season + weather} season={season} weather={weather} hour={clock} place={inside} npcs={people} quest={questNpc} onTalk={talkTo} onExit={leave} onRest={rest} goTo={goTo} onFail={() => setNo3d(true)} onSign={openSign} mine={mine} onUse={useThing} focus={scene ? sceneNpc(scene) : talk} speak={speak} work={panel === 'work' && workRound && job !== 'kojo' ? { job, ...workRound } : null} onPick={right => setWorkPick(p => ({ right, n: (p?.n || 0) + 1 }))} shop={panel === 'shop' ? { wallet: Math.max(0, s.yen) } : null} onShopHud={setShopHud} onShopDone={shopDone} /></Suspense>}
      {panel === 'shop' && (inside === 'konbini' || inside === 'super') && <div className="pointer-events-none absolute inset-x-0 bottom-20 z-20 flex justify-center px-2"><div className="pointer-events-auto"><ShopHudBar hud={shopHud} kind={inside} wallet={Math.max(0, s.yen)} furigana={save.furigana} onClose={() => setPanel(null)} /></div></div>}
      {panel === 'work' && job !== 'kojo' && inside === workAt && <div className="pointer-events-none absolute inset-x-0 bottom-20 z-20 flex justify-center px-2"><div className="pointer-events-auto"><WorkPanel job={job} seed={save.shifts * 13 + 5} furigana={save.furigana} picked={workPick} onRound={setWorkRound} onQuit={() => setPanel(null)} onDone={endShift} /></div></div>}
      {no3d && <div className="absolute inset-0 bg-gradient-to-b from-sky-200 to-emerald-100" />}

      {/* HUD (hidden while talking: the conversation owns the screen) */}
      {!scene && !talk && <>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 p-2 md:p-3">
        <div style={ON_WHITE} className="pointer-events-auto mx-auto flex max-w-3xl items-center gap-2 rounded-2xl bg-white/85 p-2.5 shadow-lg backdrop-blur">
          <div className="grid flex-1 grid-cols-2 gap-x-3 gap-y-1.5 md:grid-cols-4">
            <Bar icon={<Coins className="w-3 h-3" />} label="Tiền" value={Math.max(0, s.yen)} max={300000} tone="#f59e0b" text={`¥${s.yen.toLocaleString('ja-JP')}`} />
            <Bar icon={<HeartPulse className="w-3 h-3" />} label="Thể lực" value={s.hp} tone="#ef4444" />
            <Bar icon={<Briefcase className="w-3 h-3" />} label="Uy tín" value={s.trust} tone="#3b82f6" />
            <Bar icon={<Languages className="w-3 h-3" />} label={`Tiếng Nhật ${jaLevel(s.ja)}`} value={s.ja % 120} max={120} tone="#10b981" text={`${s.ja}`} />
          </div>
          <span className="font-mono text-sm font-bold tabular-nums text-slate-700" aria-label={`Giờ trong game ${clockText}`}>{weather === 'rain' ? '🌧️' : weather === 'snow' ? '🌨️' : clock >= 6 && clock < 18 ? '☀️' : '🌙'}{clockText}</span>
          <span className="hidden text-[11px] font-semibold text-slate-600 md:inline" title={`Tháng ${month} · ${WEATHER_JA[weather]}`}>{SEASON_VI[season]}</span>
          {!inside && <button type="button" onClick={() => update({ bike: !save.bike })} className={`rounded-lg p-1.5 cursor-pointer ${save.bike ? 'bg-teal-100 text-teal-700' : 'text-slate-700 hover:bg-slate-100'}`} aria-pressed={!!save.bike} aria-label={save.bike ? 'Đang đi xe đạp (bấm để đi bộ)' : 'Đi bộ (bấm để đi xe đạp)'} title={save.bike ? 'Xe đạp 自転車' : 'Đi bộ'}>
            <Bike className="w-4 h-4" />
          </button>}
          <button type="button" onClick={() => { if (save.music) stopMusic(); else startMusic(); update({ music: !save.music }); }} className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-100 cursor-pointer" aria-pressed={save.music} aria-label={save.music ? 'Tắt nhạc nền' : 'Bật nhạc nền'}>
            {save.music ? <Music className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* quest + places / people */}
      <div className={`absolute bottom-0 left-0 right-0 z-10 p-2 md:p-3 md:right-auto md:w-80 ${panel === 'work' || panel === 'shop' ? 'hidden' : ''}`}>
        <div style={ON_WHITE} className="max-h-[45dvh] overflow-y-auto rounded-2xl bg-white/90 p-3 text-slate-800 shadow-lg backdrop-blur">
          <p className="text-[11px] font-bold uppercase tracking-wide text-amber-600">{save.name} ({save.nameJa}さん) · Chương {chapter}: {LIFE_CHAPTERS[chapter - 1]}</p>
          {next ? (
            <>
              <p className="mt-0.5 text-sm font-bold">{next.title}</p>
              <p className="text-xs text-slate-600">{next.time} · <b>{LIFE_PLACES[next.place].name}</b>, gặp <span className="font-jp">{plain(LIFE_CAST[sceneNpc(next)].name)}</span> (mũi tên vàng)</p>
              {inside === next.place
                ? <button type="button" onClick={() => (no3d ? talkTo(sceneNpc(next)) : setGoTo({ who: sceneNpc(next) }))} className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded-xl bg-amber-500 py-2 text-sm font-bold text-slate-900 cursor-pointer"><MessageCircle className="w-4 h-4" />Nói chuyện với {plain(LIFE_CAST[sceneNpc(next)].name)}</button>
                : <button type="button" onClick={() => { if (inside && !leave()) setToast(`Đã ra ngoài. Đang đi tới ${LIFE_PLACES[next.place].name}…`); go(next.place); }} className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded-xl bg-amber-500 py-2 text-sm font-bold text-slate-900 cursor-pointer"><MapPin className="w-4 h-4" />{inside ? 'Ra ngoài và đi' : 'Đi'} tới {LIFE_PLACES[next.place].name}</button>}
            </>
          ) : <p className="mt-1 text-sm">🎉 Bạn đã hoàn thành cả {LIFE_CHAPTERS.length} chương! Vẫn có thể đi khắp nơi và trò chuyện với mọi người.</p>}

          {inside ? (
            <div className="mt-2 text-xs">
              <p className="font-semibold text-slate-600">Đang ở <span className="font-jp">{plain(LIFE_PLACES[inside].ja)}</span> · {LIFE_PLACES[inside].name}</p>
              <div className="mt-1.5 grid grid-cols-2 gap-1">
                {people.map(w => (
                  <button key={w} type="button" onClick={() => (no3d ? talkTo(w) : setGoTo({ who: w }))} className={`rounded-lg border px-2 py-1 text-left text-slate-800 hover:bg-slate-50 cursor-pointer ${w === questNpc ? 'border-amber-400 bg-amber-50' : 'border-slate-200'}`}>
                    {w === questNpc && '❗'}<span className="font-jp">{plain(LIFE_CAST[w].name)}</span> <span className="text-slate-500">· {LIFE_CAST[w].role}</span> <Hearts p={save.bond[w]} />
                  </button>
                ))}
              </div>
              <div className="mt-2 flex gap-1">
                {(inside === 'konbini' || inside === 'super') && <button type="button" onClick={() => { setShopHud(null); setPanel('shop'); }} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-amber-300 bg-amber-50 py-1.5 font-semibold text-slate-900 cursor-pointer">🛒 Mua đồ</button>}
                {inside === workAt && <button type="button" disabled={s.hp < SHIFT_HP} onClick={() => { setWorkPick(null); setPanel(job === 'kojo' ? 'shift' : 'work'); }} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-amber-300 bg-amber-50 py-1.5 font-semibold text-slate-900 cursor-pointer disabled:opacity-50" title={s.hp < SHIFT_HP ? 'Mệt quá, cần nghỉ trước' : ''}>{LIFE_JOBS[job].icon} Làm ca (−{SHIFT_HP} thể lực)</button>}
                {inside === 'dorm' && <button type="button" onClick={rest} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 py-1.5 font-semibold text-slate-800 cursor-pointer"><BedDouble className="w-3.5 h-3.5" />Ngủ nghỉ</button>}
                <button type="button" onClick={() => { leave(); }} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 py-1.5 font-semibold text-slate-800 cursor-pointer"><DoorOpen className="w-3.5 h-3.5" />Ra ngoài（出口）</button>
              </div>
              {(inside === 'dorm' || inside === 'super' || inside === 'fukuya' || inside === 'biyoin') && <div className="mt-1 flex gap-1">
                {inside === 'dorm' && <><button type="button" onClick={() => setPanel('closet')} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-amber-300 bg-amber-50 py-1.5 font-semibold text-slate-900 cursor-pointer">👕 Tủ đồ</button><button type="button" onClick={() => setPanel('mirror')} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 py-1.5 font-semibold text-slate-800 cursor-pointer">🪞 Gương</button></>}
                {(inside === 'super' || inside === 'fukuya') && <button type="button" onClick={() => setPanel('clothes')} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-amber-300 bg-amber-50 py-1.5 font-semibold text-slate-900 cursor-pointer">👕 Mua quần áo</button>}
                {inside === 'biyoin' && <button type="button" onClick={() => setPanel('salon')} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-amber-300 bg-amber-50 py-1.5 font-semibold text-slate-900 cursor-pointer">✂️ Cắt / nhuộm tóc</button>}
              </div>}
            </div>
          ) : (
            <details className="mt-2 text-xs">
              <summary className="cursor-pointer font-semibold text-slate-600">Địa điểm & tiến độ ({save.done.length}/{scenes.length})</summary>
              <div className="mt-1.5 grid grid-cols-2 gap-1">
                {(Object.keys(LIFE_PLACES) as LifePlace[]).map(p => (
                  <button key={p} type="button" onClick={() => go(p)} className="rounded-lg border border-slate-200 px-2 py-1 text-left text-slate-800 hover:bg-slate-50 cursor-pointer">
                    <span className="font-jp"><Ruby text={LIFE_PLACES[p].ja} furigana={false} /></span> · {LIFE_PLACES[p].name}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-slate-500">Kéo để xoay, cuộn/chụm để phóng to. Bấm toà nhà để đi tới và vào trong. Ngủ ở ký túc xá (寮) để hồi thể lực.</p>
              {!!save.ledger.length && <div className="mt-2"><p className="font-semibold text-slate-600">{'家計簿'} · Sổ chi tiêu</p>{save.ledger.slice(0, 8).map((l, i) => <p key={i} className="flex justify-between gap-2"><span className="truncate font-jp">{l.t}</span><span className={`tabular-nums ${l.yen < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>{l.yen > 0 ? '+' : ''}{l.yen.toLocaleString('ja-JP')}</span></p>)}</div>}
              {!!save.words.length && <p className="mt-2 text-slate-600">📒 {save.words.length} từ đã lưu trong game — ngủ ban đêm ở ký túc xá để ôn.</p>}
              <label className="mt-2 flex items-center gap-2">Tên tiếng Nhật:
                <input defaultValue={save.nameJa} onBlur={e => { const v = e.target.value.trim(); if (v) update({ nameJa: (/[ァ-ヶー]/.test(v) ? v : toKatakana(v)).slice(0, 12) }); }} className="min-w-0 flex-1 rounded-md border border-slate-200 px-2 py-1 font-jp" aria-label="Tên tiếng Nhật (katakana hoặc romaji)" />
              </label>
              <button type="button" onClick={() => { if (confirm('Chơi lại từ đầu? Tiến độ trong game sẽ bị xóa.')) { store(START); setSave(START); setInside(null); } }} className="mt-2 inline-flex items-center gap-1 text-rose-600 underline cursor-pointer"><RotateCcw className="w-3 h-3" />Chơi lại từ đầu</button>
            </details>
          )}
        </div>
      </div>

      </>}

      {toast && <div role="status" className="absolute left-1/2 top-24 z-20 w-[min(90%,420px)] -translate-x-1/2 rounded-xl bg-slate-900/90 px-4 py-2.5 text-center text-sm text-white shadow-lg">{toast}</div>}

      {talk && inside && <NpcTalk key={talk} who={talk} place={inside} save={save} onClose={() => setTalk(null)} onChat={chatted} onLine={line} cinematic={!no3d} onWord={onWord} opening={opening}
        onGift={() => { const g = LIFE_CAST[talk].gift!; update(s0 => ({ gifts: [...s0.gifts, talk], stats: addStats(s0.stats, g.stat), ...(g.stat.yen ? withLedger(s0, `🎁 ${plain(LIFE_CAST[talk].name)}`, g.stat.yen) : {}) })); setToast(`🎁 ${g.vi}`); }} />}

      {(panel === 'closet' || panel === 'mirror' || panel === 'clothes' || panel === 'salon') && createPortal(
        <div className="fixed inset-0 z-[130] grid place-items-center bg-black/50 p-2 md:p-4">
          {panel === 'closet' && <WardrobePanel avatar={save.avatar} owned={save.owned} wearing={save.wearing} season={season} furigana={save.furigana} onChange={w => update(s0 => ({ wearing: fixWearing(w, s0.owned) }))} onClose={() => setPanel(null)} />}
          {panel === 'mirror' && <AvatarEditor value={save.avatar} wearing={save.wearing} onDone={a => { update({ avatar: fixAvatar({ ...a, style: save.avatar!.style, hair: save.avatar!.hair }) }); setPanel(null); }} onClose={() => setPanel(null)} />}
          {panel === 'clothes' && <ClothesShop at={inside === 'super' ? 'super' : 'fukuya'} avatar={save.avatar} owned={save.owned} wearing={save.wearing} wallet={Math.max(0, s.yen)} furigana={save.furigana} say={speakLine} onBuy={buyWear} onClose={() => { stopJapaneseSpeech(); setPanel(null); }} />}
          {panel === 'salon' && <SalonPanel avatar={save.avatar} wearing={save.wearing} wallet={Math.max(0, s.yen)} furigana={save.furigana} say={speakLine} onDone={salonDone} onClose={() => { stopJapaneseSpeech(); setPanel(null); }} />}
        </div>, document.body)}

      {word && createPortal(<div className="fixed inset-x-0 top-16 z-[140] mx-auto w-[min(92vw,380px)]"><WordCard hit={word.hit} sentence={word.sentence} saved={save.words.some(x => x.w === word.hit.word)} onSave={saveWord} onClose={() => setWord(null)} /></div>, document.body)}

      {(review || panel === 'shift') && createPortal(
        <div className="fixed inset-0 z-[130] grid place-items-center bg-black/50 p-4">
          {review && <div className="w-full max-w-sm"><ReviewQuiz words={save.words} onDone={(ok, n) => { setReview(false); if (n) { update(s0 => ({ stats: addStats(s0.stats, { ja: ok * 2 }) })); onStudyReward?.(`life-review:${new Date().toISOString().slice(0, 10)}`, 5 * ok); setTimeout(() => setToast(`Ôn được ${ok}/${n} từ (tiếng Nhật +${ok * 2}). Chúc ngủ ngon! おやすみなさい`), 0); } sleep(); }} /></div>}
          {panel === 'shift' && <ShiftGame seed={save.shifts * 13 + 5} furigana={save.furigana} onQuit={() => setPanel(null)} onDone={endShift} />}
        </div>, document.body)}

      {scene && <SceneView scene={scene} save={save} setPrefs={update} onClose={() => { stopJapaneseSpeech(); setScene(null); }} onDone={finish} cinematic={!no3d && !!inside} onLine={line} onWord={onWord} />}

      {result && createPortal(
        <div className="fixed inset-0 z-[130] grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Kết quả">
          <div className="w-full max-w-sm rounded-3xl bg-white p-5 text-slate-800 shadow-2xl">
            <p className="flex items-center gap-1 text-xs font-bold text-emerald-600"><Check className="w-4 h-4" />Hoàn thành</p>
            <h2 className="text-lg font-black">{result.scene.title}</h2>
            <p className="mt-1 text-sm text-slate-600">{result.r.mistakes ? `${result.r.mistakes} lần trả lời chưa ổn — xem lại phần giải thích nhé.` : 'Hoàn hảo, không sai lần nào!'}</p>
            <ul className="mt-3 space-y-1 text-sm">
              <li>🈳 Tiếng Nhật +{result.r.delta.ja + (result.scene.reward.ja || 0)}</li>
              <li>🤝 Uy tín {result.r.delta.trust + (result.scene.reward.trust || 0) >= 0 ? '+' : ''}{result.r.delta.trust + (result.scene.reward.trust || 0)}</li>
              {!!result.scene.reward.yen && <li>💴 {result.scene.reward.yen > 0 ? '+' : '−'}¥{Math.abs(result.scene.reward.yen).toLocaleString('ja-JP')}</li>}
              <li>❤️ Thể lực {(result.scene.reward.hp || 0) - SCENE_HP >= 0 ? '+' : ''}{(result.scene.reward.hp || 0) - SCENE_HP}</li>
              {result.salary && <li className="font-bold text-amber-600">💰 Nhận lương tháng: +¥{SALARY.toLocaleString('ja-JP')} (給料)</li>}
              <li>💗 Thân thiết với {plain(LIFE_CAST[sceneNpc(result.scene)].name)} +{sceneBond(result.r.mistakes)}</li>
            </ul>
            {result.salary && <Payslip />}
            {chapterDone(result.scene.chapter) && <p className="mt-3 flex items-center gap-1 rounded-xl bg-amber-50 p-2 text-sm font-bold text-amber-700"><Sparkles className="w-4 h-4" />Xong chương {result.scene.chapter}: {LIFE_CHAPTERS[result.scene.chapter - 1]}</p>}
            <button type="button" autoFocus onClick={() => setResult(null)} className="mt-4 w-full rounded-xl bg-slate-900 py-2.5 font-bold text-white cursor-pointer">Tiếp tục</button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
