import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Mic, MicOff, Plus, Volume2, X } from 'lucide-react';
import { useWordSpans } from '../exam/TappableJa';
import SenseMeaning from '../ui/SenseMeaning';
import type { Hit } from '../../utils/jaWords';
import { playCorrectSound, playIncorrectSound, speakJapanese } from '../../utils/audio';
import { BIN, COINS, PART, PAYSLIP, NET_PAY, SHOP, WORK, bondLevel, changeCoins, makeShift, makeWork, shiftAnswer, shiftPay, yenKanji, type Bin, type FieldJob, type Item } from './lifeSystems';

const plain = (s: string) => s.replace(/\{([^|}]+)\|[^}]+\}/g, '$1');
const say = (ja: string, voice: 'nanami' | 'keita' = 'keita') => speakJapanese(plain(ja), 0.95, undefined, { isSentence: true, voice });

/** {漢字|かな} → <ruby>; furigana can be hidden. */
export function Ruby({ text, furigana }: { text: string; furigana: boolean }) {
  const parts = text.split(/(\{[^|}]+\|[^}]+\})/g);
  return <>{parts.map((p, i) => { const m = p.match(/^\{([^|}]+)\|([^}]+)\}$/); return m ? (furigana ? <ruby key={i}>{m[1]}<rt>{m[2]}</rt></ruby> : <React.Fragment key={i}>{m[1]}</React.Fragment>) : <React.Fragment key={i}>{p}</React.Fragment>; })}</>;
}

/** Japanese line (with ruby markup) whose words can be tapped: the tokenizer splits the plain text, ruby groups ride along. */
export function TapRuby({ text, vi = '', furigana, onWord, dark }: { text: string; vi?: string; furigana: boolean; onWord: (hit: Hit, sentence: string) => void; dark?: boolean }) {
  const units = useMemo(() => text.split(/(\{[^|}]+\|[^}]+\})/g).filter(Boolean).flatMap(p => { const m = p.match(/^\{([^|}]+)\|([^}]+)\}$/); return m ? [{ base: m[1], rt: m[2] }] : [...p].map(ch => ({ base: ch, rt: '' })); }), [text]);
  const flat = useMemo(() => units.map(u => u.base).join(''), [units]);
  const spans = useWordSpans(flat, vi);
  const starts = useMemo(() => { let at = 0; return units.map(u => { const s = at; at += u.base.length; return s; }); }, [units]);
  const draw = (us: typeof units) => us.map((u, i) => u.rt && furigana ? <ruby key={i}>{u.base}<rt>{u.rt}</rt></ruby> : <React.Fragment key={i}>{u.base}</React.Fragment>);
  if (!spans) return <>{draw(units)}</>;
  let at = 0;
  return <>{spans.map((sp, i) => {
    const a = at; at += sp.t.length;
    const us = units.filter((_, j) => starts[j] >= a && starts[j] < at);
    if (!sp.hit) return <React.Fragment key={i}>{draw(us)}</React.Fragment>;
    const hit = sp.hit;
    return (
      <span key={i} role="button" tabIndex={0} title="Chạm để xem nghĩa"
        onClick={e => { e.stopPropagation(); onWord(hit, flat); }} onKeyDown={e => { if (e.key === 'Enter') { e.stopPropagation(); onWord(hit, flat); } }}
        className={`cursor-pointer rounded-sm underline decoration-dotted underline-offset-4 ${dark ? 'decoration-amber-300/70 hover:bg-white/10' : 'decoration-amber-500/70 hover:bg-amber-100'}`}>{draw(us)}</span>
    );
  })}</>;
}

/** Meaning card for a tapped word, with “save to my notebook”. */
export function WordCard({ hit, sentence, saved, onSave, onClose }: { hit: Hit; sentence: string; saved: boolean; onSave: () => void; onClose: () => void }) {
  return (
    <div className="rounded-2xl border border-amber-200 bg-white p-3 text-slate-800 shadow-xl" role="dialog" aria-label={`Từ ${hit.word}`}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="font-jp text-xl font-bold" lang="ja">{hit.word} <span className="text-sm font-normal text-slate-500">{hit.reading}</span></p>
          <p className="text-sm"><SenseMeaning word={hit.surface || hit.word} meaning={hit.meaning} sentence={sentence} /></p>
        </div>
        <button type="button" onClick={() => say(hit.word)} className="rounded-lg p-1.5 hover:bg-slate-100 cursor-pointer" aria-label="Nghe"><Volume2 className="w-4 h-4" /></button>
        <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-slate-100 cursor-pointer" aria-label="Đóng"><X className="w-4 h-4" /></button>
      </div>
      <button type="button" onClick={onSave} disabled={saved} className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded-xl bg-amber-500 py-1.5 text-sm font-bold text-slate-900 cursor-pointer disabled:bg-emerald-100 disabled:text-emerald-800">
        {saved ? <><Check className="w-4 h-4" />Đã lưu vào Từ vựng của tôi</> : <><Plus className="w-4 h-4" />Lưu vào Từ vựng của tôi</>}
      </button>
    </div>
  );
}

export type GameWord = { w: string; r: string; m: string };
/** Bedtime review: pick the meaning of words you saved in the game. */
export function ReviewQuiz({ words, onDone }: { words: GameWord[]; onDone: (correct: number, total: number) => void }) {
  const qs = useMemo(() => [...words].sort(() => Math.random() - 0.5).slice(0, 5).map(q => ({ q, opts: [q, ...words.filter(w => w.w !== q.w).sort(() => Math.random() - 0.5).slice(0, 3)].sort(() => Math.random() - 0.5) })), [words]);
  const [i, setI] = useState(0), [ok, setOk] = useState(0), [pick, setPick] = useState<string | null>(null);
  const cur = qs[i];
  useEffect(() => { if (cur) say(cur.q.w); }, [i]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!cur) return null;
  const next = () => { setPick(null); if (i + 1 < qs.length) setI(i + 1); else onDone(ok, qs.length); };
  return (
    <div className="rounded-3xl bg-white p-5 text-slate-800 shadow-2xl">
      <p className="text-xs font-bold text-indigo-600">🌙 Ôn từ trước khi ngủ · {i + 1}/{qs.length}</p>
      <p className="mt-2 font-jp text-3xl font-black" lang="ja">{cur.q.w}</p><p className="text-sm text-slate-500">{cur.q.r}</p>
      <div className="mt-3 grid gap-2">
        {cur.opts.map(o => { const st = pick ? (o.w === cur.q.w ? 'ok' : o.w === pick ? 'no' : '') : '';
          return <button key={o.w} type="button" disabled={!!pick} onClick={() => { setPick(o.w); if (o.w === cur.q.w) { setOk(ok + 1); playCorrectSound(); } else playIncorrectSound(); }}
            className={`rounded-xl border px-3 py-2 text-left text-sm cursor-pointer ${st === 'ok' ? 'border-emerald-500 bg-emerald-50' : st === 'no' ? 'border-rose-400 bg-rose-50' : 'border-slate-200 hover:border-slate-400'}`}>{o.m.replace(/^Nhiều nghĩa: /, '')}</button>; })}
      </div>
      {pick && <button type="button" autoFocus onClick={next} className="mt-3 w-full rounded-xl bg-slate-900 py-2 font-bold text-white cursor-pointer">{i + 1 < qs.length ? 'Tiếp' : 'Đi ngủ 💤'}</button>}
      <button type="button" onClick={() => onDone(ok, i)} className="mt-2 w-full text-xs text-slate-400 underline cursor-pointer">Bỏ qua, đi ngủ luôn</button>
    </div>
  );
}

export const Hearts = ({ p }: { p?: number }) => { const n = bondLevel(p); return <span className="text-xs tracking-tight" aria-label={`Thân thiết ${n}/4`} title={`Thân thiết ${n}/4`}>{'❤️'.repeat(n)}{'🤍'.repeat(4 - n)}</span>; };

// ── factory shift ─────────────────────────────────────────────────────
const BINS: Bin[] = ['left', 'center', 'right', 'ng'];
/** 3D work shift (đào sen, hái dâu, lọc xương, siết kẹp): the rule from the boss, then tap the right piece in the scene each round. */
export function WorkPanel({ job, seed, furigana, picked, onRound, onDone, onQuit }: { job: FieldJob; seed: number; furigana: boolean; picked: { right: boolean; n: number } | null; onRound: (r: { round: number; yes: number } | null) => void; onDone: (correct: number, n: number) => void; onQuit: () => void }) {
  const w = WORK[job], rounds = useMemo(() => makeWork(seed), [seed]), n = rounds.length;
  const [stage, setStage] = useState<'intro' | 'play' | 'end'>('intro');
  const [i, setI] = useState(0), [ok, setOk] = useState(0), [flash, setFlash] = useState<null | boolean>(null), [left, setLeft] = useState(6);
  useEffect(() => { say(w.rule.ja); return () => onRound(null); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onRound(stage === 'play' ? { round: i, yes: rounds[i] } : null); }, [stage, i]); // eslint-disable-line react-hooks/exhaustive-deps
  const answer = (right: boolean) => {
    if (flash !== null || stage !== 'play') return;
    if (right) { setOk(o => o + 1); playCorrectSound(); } else playIncorrectSound();
    setFlash(right);
    setTimeout(() => { setFlash(null); setLeft(6); if (i + 1 >= n) setStage('end'); else setI(i + 1); }, 900);
  };
  useEffect(() => { if (picked) answer(picked.right); }, [picked]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (stage !== 'play' || flash !== null) return; if (left <= 0) { answer(false); return; } const t = setTimeout(() => setLeft(l => l - 1), 1000); return () => clearTimeout(t); }, [left, stage, flash]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="w-[min(92vw,26rem)] rounded-2xl bg-white/95 p-3 text-slate-800 shadow-xl backdrop-blur">
      <div className="mb-1 flex items-center justify-between"><p className="text-sm font-bold">{w.title}</p><button type="button" onClick={onQuit} className="rounded-lg p-1 hover:bg-slate-100 cursor-pointer" aria-label="Bỏ ca"><X className="w-4 h-4" /></button></div>
      <p className="font-jp text-base leading-loose" lang="ja"><span className="text-xs font-bold text-amber-600">山本 · </span><Ruby text={w.rule.ja} furigana={furigana} /> <button type="button" onClick={() => say(w.rule.ja)} className="inline align-middle text-amber-700 cursor-pointer" aria-label="Nghe lại"><Volume2 className="inline w-4 h-4" /></button></p>
      <details className="text-xs text-slate-500"><summary className="cursor-pointer">Xem dịch</summary>{w.rule.vi}</details>
      {stage === 'intro' && <button type="button" autoFocus onClick={() => setStage('play')} className="mt-2 w-full rounded-xl bg-amber-500 py-2 font-bold text-slate-900 cursor-pointer">はい、わかりました！ Bắt đầu</button>}
      {stage === 'play' && (
        <div className="mt-1">
          <div className="flex justify-between text-xs text-slate-500"><span>Lượt {i + 1}/{n} · đúng {ok} · bấm vào <span className="font-jp font-bold text-slate-700"><Ruby text={w.yes} furigana={furigana} /></span> trong cảnh</span><span className={left <= 2 ? 'font-bold text-rose-600' : ''}>⏱ {left}s</span></div>
          {flash !== null && <p className={`mt-1 text-center text-sm font-bold ${flash ? 'text-emerald-600' : 'text-rose-600'}`}>{flash ? 'ヨシ！ Đúng' : <>Chưa đúng — cái đó là <span className="font-jp"><Ruby text={w.no} furigana={furigana} /></span> hoặc hết giờ</>}</p>}
        </div>
      )}
      {stage === 'end' && (
        <div className="mt-2 space-y-2 text-center">
          <p className="font-jp text-lg font-bold">お{'疲'}れさまでした！</p>
          <p className="text-sm">Đúng {ok}/{n} lượt · Lương ca: <b>¥{shiftPay(ok, n).toLocaleString('ja-JP')}</b></p>
          <button type="button" autoFocus onClick={() => onDone(ok, n)} className="w-full rounded-xl bg-slate-900 py-2 font-bold text-white cursor-pointer">Nhận lương ca</button>
        </div>
      )}
    </div>
  );
}

export function ShiftGame({ seed, furigana, onDone, onQuit }: { seed: number; furigana: boolean; onDone: (correct: number, n: number) => void; onQuit: () => void }) {
  const shift = useMemo(() => makeShift(seed), [seed]);
  const n = shift.rounds.length;
  const [stage, setStage] = useState<'intro' | 'play' | 'change' | 'end'>('intro');
  const [i, setI] = useState(0), [ok, setOk] = useState(0), [flash, setFlash] = useState<null | { right: boolean; answer: Bin }>(null), [left, setLeft] = useState(7);
  const r = shift.rounds[i];
  useEffect(() => { if (stage === 'intro') say(shift.intro.ja); if (stage === 'change') say(shift.change.ja); }, [stage]); // eslint-disable-line react-hooks/exhaustive-deps
  const answer = (b: Bin | null) => {
    if (flash || stage !== 'play') return;
    const right = b === shiftAnswer(shift, i); if (right) { setOk(o => o + 1); playCorrectSound(); } else playIncorrectSound();
    setFlash({ right, answer: shiftAnswer(shift, i) });
    setTimeout(() => { setFlash(null); setLeft(7); if (i + 1 >= n) setStage('end'); else { if (i + 1 === shift.changeAt) setStage('change'); setI(i + 1); } }, 900);
  };
  useEffect(() => { if (stage !== 'play' || flash) return; if (left <= 0) { answer(null); return; } const t = setTimeout(() => setLeft(l => l - 1), 1000); return () => clearTimeout(t); }, [left, stage, flash]); // eslint-disable-line react-hooks/exhaustive-deps
  const note = (t: { ja: string; vi: string }, go: () => void, label: string) => (
    <div className="space-y-3">
      <p className="text-xs font-bold text-amber-600">山本班長 · Tổ trưởng</p>
      <p className="font-jp text-lg leading-loose" lang="ja"><Ruby text={t.ja} furigana={furigana} /> <button type="button" onClick={() => say(t.ja)} className="inline align-middle text-amber-700 cursor-pointer" aria-label="Nghe lại"><Volume2 className="inline w-4 h-4" /></button></p>
      <details className="text-sm text-slate-500"><summary className="cursor-pointer">Xem dịch</summary>{t.vi}</details>
      <button type="button" autoFocus onClick={go} className="w-full rounded-xl bg-amber-500 py-2 font-bold text-slate-900 cursor-pointer">{label}</button>
    </div>
  );
  return (
    <div className="w-full max-w-md rounded-3xl bg-white p-5 text-slate-800 shadow-2xl">
      <div className="mb-3 flex items-center justify-between"><p className="font-bold">🏭 Ca làm · ライン作業</p><button type="button" onClick={onQuit} className="rounded-lg p-1 hover:bg-slate-100 cursor-pointer" aria-label="Bỏ ca"><X className="w-4 h-4" /></button></div>
      {stage === 'intro' && note(shift.intro, () => setStage('play'), 'はい、わかりました！ Bắt đầu')}
      {stage === 'change' && note(shift.change, () => setStage('play'), 'はい！ Làm tiếp')}
      {stage === 'play' && r && (
        <div>
          <div className="flex justify-between text-xs text-slate-500"><span>Linh kiện {i + 1}/{n} · đúng {ok}</span><span className={left <= 2 ? 'font-bold text-rose-600' : ''}>⏱ {left}s</span></div>
          <div className="my-4 grid place-items-center">
            <div className="relative grid h-24 w-24 place-items-center rounded-2xl shadow-inner" style={{ background: PART[r.color].hex }}>
              <span className="font-jp text-lg font-bold text-white/90"><Ruby text={PART[r.color].ja} furigana={furigana} /></span>
              {r.defect && <span className="absolute -right-2 -top-2 rotate-12 rounded bg-white px-1 font-jp text-sm font-black text-rose-600 shadow">{'傷'}</span>}
              {r.defect && <span className="absolute left-3 top-8 h-1 w-14 rotate-[25deg] rounded bg-white/80" />}
            </div>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {BINS.map(b => <button key={b} type="button" onClick={() => answer(b)}
              className={`rounded-xl border-2 py-3 font-jp text-sm font-bold cursor-pointer ${flash?.answer === b ? (flash.right ? 'border-emerald-500 bg-emerald-50' : 'border-amber-500 bg-amber-50') : b === 'ng' ? 'border-rose-200 bg-rose-50' : 'border-slate-200 hover:border-slate-400'}`}>
              <Ruby text={BIN[b].ja} furigana={furigana} /><span className="block text-[10px] font-normal text-slate-500">{BIN[b].vi}</span></button>)}
          </div>
          <details className="mt-2 text-xs text-slate-500"><summary className="cursor-pointer">📋 Xem lại lệnh của tổ trưởng</summary><p className="mt-1 font-jp text-sm text-slate-700" lang="ja"><Ruby text={r.phase ? shift.change.ja : shift.intro.ja} furigana={furigana} /></p></details>
          {flash && <p className={`mt-2 text-center text-sm font-bold ${flash.right ? 'text-emerald-600' : 'text-rose-600'}`}>{flash.right ? 'ヨシ！ Đúng' : `Sai rồi — đúng là ${BIN[flash.answer].vi}`}</p>}
        </div>
      )}
      {stage === 'end' && (
        <div className="space-y-2 text-center">
          <p className="font-jp text-lg font-bold">お{'疲'}れさまでした！</p>
          <p className="text-sm">Đúng {ok}/{n} linh kiện · Lương ca: <b>¥{shiftPay(ok, n).toLocaleString('ja-JP')}</b></p>
          <button type="button" autoFocus onClick={() => onDone(ok, n)} className="w-full rounded-xl bg-slate-900 py-2 font-bold text-white cursor-pointer">Nhận lương ca</button>
        </div>
      )}
    </div>
  );
}

// ── shop & checkout ───────────────────────────────────────────────────
type Step = 'pick' | 'warm' | 'bag' | 'pay' | 'change';
export function ShopView({ kind, wallet, furigana, onDone, onClose }: { kind: 'konbini' | 'super'; wallet: number; furigana: boolean; onDone: (items: Item[], total: number) => void; onClose: () => void }) {
  const items = SHOP[kind];
  const [cart, setCart] = useState<Record<string, number>>({});
  const [step, setStep] = useState<Step>('pick'), [bag, setBag] = useState(false), [paid, setPaid] = useState<number[]>([]), [msg, setMsg] = useState(''), [digits, setDigits] = useState(false);
  const list = items.flatMap(it => Array(cart[it.id] || 0).fill(it) as Item[]);
  const total = list.reduce((s, it) => s + it.yen, 0) + (bag ? 3 : 0), given = paid.reduce((a, b) => a + b, 0);
  const clerk = (ja: string) => { setMsg(ja); say(ja, 'nanami'); };
  const toPay = (withBag: boolean) => { setBag(withBag); setStep('pay'); clerk(`{合計|ごうけい}${yenKanji(list.reduce((s, it) => s + it.yen, 0) + (withBag ? 3 : 0))}{円|えん}です。`); };
  const ask = (s: Step) => { setStep(s); if (s === 'warm') clerk('お{弁当|べんとう}、{温|あたた}めますか。'); else if (s === 'bag') clerk('{袋|ふくろ}はご{利用|りよう}ですか。'); };
  const checkout = () => (list.some(it => it.warm) ? ask('warm') : ask('bag'));
  const pay = () => { if (given < total) { clerk(`あと${yenKanji(total - given)}{円|えん}です。`); return; } setStep('change'); clerk(given === total ? 'ちょうどお{預|あず}かりします。ありがとうございました。' : `${yenKanji(given - total)}{円|えん}のお{返|かえ}しです。ありがとうございました。`); };
  const reply = (ja: string, then: () => void) => <button type="button" onClick={() => { say(ja); then(); }} className="rounded-xl border border-slate-200 px-3 py-2 text-left font-jp hover:border-slate-400 cursor-pointer"><Ruby text={ja} furigana={furigana} /></button>;
  return (
    <div className="flex max-h-[85dvh] w-full max-w-md flex-col rounded-3xl bg-white p-5 text-slate-800 shadow-2xl">
      <div className="mb-2 flex items-center justify-between"><p className="font-bold">{kind === 'konbini' ? '🏪 コンビニ' : '🛒 スーパー'} · Ví ¥{wallet.toLocaleString('ja-JP')}</p><button type="button" onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100 cursor-pointer" aria-label="Đóng"><X className="w-4 h-4" /></button></div>
      {msg && step !== 'pick' && <p className="mb-3 rounded-xl bg-amber-50 p-2.5 font-jp" lang="ja">🧑‍💼 <Ruby text={msg} furigana={furigana} /> <button type="button" onClick={() => say(msg, 'nanami')} className="inline align-middle text-amber-700 cursor-pointer" aria-label="Nghe lại"><Volume2 className="inline w-4 h-4" /></button></p>}
      {step === 'pick' && (
        <div className="min-h-0 flex-1 overflow-y-auto">
          {items.map(it => (
            <div key={it.id} className="flex items-center gap-2 border-b border-slate-100 py-2">
              <div className="min-w-0 flex-1"><p className="font-jp" lang="ja"><Ruby text={it.ja} furigana={furigana} /> <span className="font-bold">{it.yen}{'円'}</span></p><p className="text-xs text-slate-500">{it.vi} · ❤️+{it.hp}</p></div>
              <button type="button" onClick={() => setCart(c => ({ ...c, [it.id]: Math.max(0, (c[it.id] || 0) - 1) }))} className="h-8 w-8 rounded-lg border border-slate-200 cursor-pointer" aria-label={`Bớt ${it.vi}`}>−</button>
              <span className="w-5 text-center tabular-nums">{cart[it.id] || 0}</span>
              <button type="button" onClick={() => setCart(c => ({ ...c, [it.id]: (c[it.id] || 0) + 1 }))} className="h-8 w-8 rounded-lg border border-slate-200 cursor-pointer" aria-label={`Thêm ${it.vi}`}>＋</button>
            </div>
          ))}
          <p className="mt-2 text-xs text-slate-500">Giá đã gồm thuế (税込). Ra quầy rồi nghe nhân viên đọc tổng tiền nhé.</p>
          <button type="button" disabled={!list.length} onClick={checkout} className="mt-2 w-full rounded-xl bg-amber-500 py-2 font-bold text-slate-900 cursor-pointer disabled:opacity-50">Ra quầy thu ngân（レジ）</button>
        </div>
      )}
      {step === 'warm' && <div className="grid gap-2">{reply('はい、お{願|ねが}いします。', () => ask('bag'))}{reply('いいえ、{大丈夫|だいじょうぶ}です。', () => ask('bag'))}</div>}
      {step === 'bag' && <div className="grid gap-2">{reply('はい、お{願|ねが}いします。', () => toPay(true))}{reply('いいえ、{大丈夫|だいじょうぶ}です。', () => toPay(false))}<p className="text-xs text-slate-500">Túi nilon tính 3 円.</p></div>}
      {step === 'pay' && (
        <div>
          <p className="text-sm">Tổng: <button type="button" onClick={() => setDigits(!digits)} className="font-bold underline decoration-dotted cursor-pointer">{digits ? `${total.toLocaleString('ja-JP')}円` : 'nghe/đọc số kanji ở trên — bấm để xem số'}</button></p>
          <p className="mt-2 text-xs text-slate-500">Chọn tiền đưa cho nhân viên (đã đưa: <b>{given.toLocaleString('ja-JP')}円</b>)</p>
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {COINS.filter(c => c <= 10000).map(c => <button key={c} type="button" disabled={given + c > wallet} onClick={() => setPaid(p => [...p, c])}
              className={`rounded-lg border py-2 text-xs font-bold cursor-pointer disabled:opacity-30 ${c >= 1000 ? 'border-emerald-300 bg-emerald-50' : 'rounded-full border-amber-300 bg-amber-50'}`}>{c.toLocaleString('ja-JP')}円</button>)}
          </div>
          <div className="mt-2 flex gap-2"><button type="button" onClick={() => setPaid([])} className="flex-1 rounded-xl border border-slate-200 py-2 text-sm cursor-pointer">Lấy lại tiền</button><button type="button" disabled={!given} onClick={pay} className="flex-1 rounded-xl bg-slate-900 py-2 text-sm font-bold text-white cursor-pointer disabled:opacity-40">Đưa tiền</button></div>
        </div>
      )}
      {step === 'change' && (
        <div className="space-y-2">
          <p className="text-sm">Tổng {total.toLocaleString('ja-JP')}円 · đưa {given.toLocaleString('ja-JP')}円 · tiền thừa <b>{(given - total).toLocaleString('ja-JP')}円</b></p>
          {given > total && <p className="text-xs text-slate-500">Nhận lại: {changeCoins(given - total).map(c => `${c}円`).join(' + ')}</p>}
          {given - total >= 1000 && <p className="text-xs text-amber-700">Mẹo: đưa vừa đủ hoặc thêm lẻ (ví dụ 1.003円 cho 503円) để nhận lại xu chẵn — người Nhật rất hay làm vậy.</p>}
          <button type="button" autoFocus onClick={() => onDone(list, total)} className="w-full rounded-xl bg-amber-500 py-2 font-bold text-slate-900 cursor-pointer">Nhận hàng · ありがとうございます</button>
        </div>
      )}
    </div>
  );
}

export function Payslip() {
  return (
    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs">
      <p className="font-jp font-bold">{'給与明細'} · Phiếu lương tháng</p>
      {PAYSLIP.map(l => <p key={l.ja} className="flex justify-between gap-2"><span className="font-jp"><Ruby text={l.ja} furigana={false} /> <span className="text-slate-500">{l.vi}</span></span><span className={`tabular-nums ${l.yen < 0 ? 'text-rose-600' : ''}`}>{l.yen.toLocaleString('ja-JP')}</span></p>)}
      <p className="mt-1 flex justify-between border-t border-amber-200 pt-1 font-bold"><span className="font-jp">{'差引支給額'} · Thực lĩnh</span><span>¥{NET_PAY.toLocaleString('ja-JP')}</span></p>
    </div>
  );
}

// ── voice answer ──────────────────────────────────────────────────────
type Rec = { lang: string; interimResults: boolean; maxAlternatives: number; start: () => void; abort: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onerror: (e: { error: string }) => void; onend: () => void };
const RecCtor = () => (typeof window === 'undefined' ? undefined : (window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec }).SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: new () => Rec }).webkitSpeechRecognition);
/** Microphone button: one Japanese utterance → `onHeard(text)`. Hidden when the browser has no speech recognition. */
export function MicButton({ onHeard }: { onHeard: (text: string) => void }) {
  const [on, setOn] = useState(false), [err, setErr] = useState('');
  const rec = useRef<Rec | null>(null);
  useEffect(() => () => rec.current?.abort(), []);
  const Ctor = RecCtor(); if (!Ctor) return null;
  const start = () => {
    if (on) { rec.current?.abort(); return; }
    setErr(''); const r = new Ctor(); r.lang = 'ja-JP'; r.interimResults = false; r.maxAlternatives = 1;
    r.onresult = e => { const t = Array.from(e.results).map(x => x[0].transcript).join(''); if (t.trim()) onHeard(t.trim()); };
    r.onerror = e => { if (e.error === 'not-allowed') setErr('Hãy cho phép micro trong trình duyệt.'); else if (e.error === 'no-speech') setErr('Chưa nghe thấy gì, thử lại nhé.'); };
    r.onend = () => setOn(false);
    rec.current = r; setOn(true); r.start();
  };
  return (
    <span className="inline-flex flex-col items-end">
      <button type="button" onClick={start} aria-pressed={on} className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold cursor-pointer ${on ? 'animate-pulse border-rose-400 bg-rose-50 text-rose-700' : 'border-slate-200'}`}>
        {on ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}{on ? 'Đang nghe…' : 'Nói'}
      </button>
      {err && <span className="text-[10px] text-rose-600">{err}</span>}
    </span>
  );
}
