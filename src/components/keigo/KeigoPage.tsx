import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, Check, ChevronDown, Dumbbell, ExternalLink, HandHeart, MessagesSquare, RotateCcw, Table2, Volume2, X } from 'lucide-react';
import {
  KEIGO_CONFUSIONS, KEIGO_DECISION, KEIGO_QUESTIONS, KEIGO_RULES, KEIGO_SITUATIONS, KEIGO_SOURCE, KEIGO_TIPS, KEIGO_TYPES, KEIGO_VERBS, VERB_COLUMNS,
  type KeigoExample, type KeigoQuestion,
} from '../../data/keigo';
import { AskKeigoAiButton, KeigoAssistantProvider } from './KeigoAssistant';
import { buildDrill, isTypedKeigoCorrect, speakable, type KeigoDrillItem } from '../../utils/keigoDrill';
import { romajiToKana } from '../../utils/dictation';
import { playCorrectSound, playIncorrectSound, speakJapanese } from '../../utils/audio';

type Tab = 'ly-thuyet' | 'dong-tu' | 'luyen-tap' | 'tinh-huong';
const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: 'ly-thuyet', label: 'Lý thuyết', icon: BookOpen },
  { id: 'dong-tu', label: 'Động từ', icon: Table2 },
  { id: 'luyen-tap', label: 'Luyện tập', icon: Dumbbell },
  { id: 'tinh-huong', label: 'Tình huống', icon: MessagesSquare },
];

const card = 'rounded-2xl border border-[var(--ui-line)] bg-[var(--ui-surface)]';
const say = (text: string) => speakJapanese(speakable(text));

function Speak({ text, small }: { text: string; small?: boolean }) {
  return (
    <button type="button" onClick={e => { e.stopPropagation(); say(text); }} aria-label="Nghe"
      className={`inline-grid shrink-0 place-items-center rounded-full text-[var(--ui-primary)] hover:bg-[var(--ui-tint)] ${small ? 'h-6 w-6' : 'h-8 w-8'}`}>
      <Volume2 className={small ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
    </button>
  );
}

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex rounded-full border border-[var(--ui-line)] bg-[var(--ui-soft)] p-0.5 text-xs font-bold">
      {options.map(o => (
        <button key={o.id} type="button" role="tab" aria-selected={value === o.id} onClick={() => onChange(o.id)}
          className={`rounded-full px-3 py-1.5 transition-colors ${value === o.id ? 'bg-[var(--ui-primary)] text-[var(--ui-on-primary)]' : 'text-[var(--ui-muted)] hover:text-[var(--ui-ink)]'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function ExampleLine({ ex, tone }: { ex: KeigoExample; tone?: 'good' | 'bad' }) {
  const mark = tone === 'good' ? <Check className="mt-1 h-4 w-4 shrink-0 text-[var(--ui-success)]" /> : tone === 'bad' ? <X className="mt-1 h-4 w-4 shrink-0 text-[var(--ui-error)]" /> : null;
  return (
    <li className="flex items-start gap-2">
      {mark}
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-1">
          <span lang="ja" className={`font-jp text-[15px] leading-relaxed ${tone === 'bad' ? 'text-[var(--ui-error)]' : ''}`}>{ex.ja}</span>
          {tone !== 'bad' && <Speak text={ex.ja} small />}
        </div>
        {ex.plain && <div lang="ja" className="font-jp text-xs text-[var(--ui-muted)]">thường: {ex.plain}</div>}
        <div className="text-[13px] text-[var(--ui-muted)]">{ex.vi}</div>
      </div>
    </li>
  );
}

function Theory() {
  const [part, setPart] = useState<'loai' | 'nham' | 'quy-tac'>('loai');
  return (
    <div className="space-y-3">
      <Seg<'loai' | 'nham' | 'quy-tac'> label="Phần lý thuyết" value={part} onChange={setPart}
        options={[{ id: 'loai', label: '5 loại' }, { id: 'nham', label: 'Dễ nhầm & mẹo nhớ' }, { id: 'quy-tac', label: 'Quy tắc' }]} />
      {part === 'loai' && <Types />}
      {part === 'nham' && <Confusions />}
      {part === 'quy-tac' && <Rules />}
    </div>
  );
}

function Confusions() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <section className={`${card} space-y-3 p-4`}>
        <h2 className="font-bold">3 câu tự hỏi trước khi nói</h2>
        <ol className="space-y-2.5">
          {KEIGO_DECISION.map((d, i) => (
            <li key={d.q} className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--ui-primary)] text-xs font-bold text-[var(--ui-on-primary)]">{i + 1}</span>
              <div className="min-w-0 space-y-1 text-sm">
                <div className="font-semibold">{d.q}</div>
                <div><span className="font-semibold text-[var(--ui-success)]">→ </span>{d.yes}</div>
                <div className="text-[var(--ui-muted)]"><span className="font-semibold">→ </span>{d.no}</div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <h2 className="pt-1 text-base font-bold">Mẹo nhớ</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {KEIGO_TIPS.map(t => (
          <section key={t.title} className={`${card} space-y-2 p-4`}>
            <h3 className="font-bold text-[var(--ui-primary)]"><span lang="ja" className="font-jp">{t.title}</span></h3>
            <p className="text-sm">{t.body}</p>
            <ul className="space-y-1.5">{t.examples.map(ex => <ExampleLine key={ex.ja} ex={ex} />)}</ul>
          </section>
        ))}
      </div>

      <h2 className="pt-1 text-base font-bold">Các cặp dễ nhầm</h2>
      {KEIGO_CONFUSIONS.map(c => {
        const isOpen = open === c.id;
        return (
          <section key={c.id} className={card}>
            <button type="button" onClick={() => setOpen(isOpen ? null : c.id)} aria-expanded={isOpen} className="flex w-full items-center gap-2 p-4 text-left">
              <span lang="ja" className="flex-1 font-jp text-[15px] font-semibold">{c.pair[0]} <span className="text-[var(--ui-muted)]">vs</span> {c.pair[1]}</span>
              <span className="text-[11px] text-[var(--ui-muted)]">{c.ref}</span>
              <ChevronDown className={`h-5 w-5 shrink-0 text-[var(--ui-muted)] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            {isOpen && (
              <div className="space-y-3 border-t border-[var(--ui-line)] p-4 pt-3 text-sm">
                <div className="grid gap-2 sm:grid-cols-2">
                  {c.pair.map((p, i) => (
                    <div key={p} className="rounded-xl bg-[var(--ui-soft)] p-3">
                      <div lang="ja" className="font-jp font-bold">{p}</div>
                      <div className="text-[var(--ui-muted)]">{c.who[i]}</div>
                    </div>
                  ))}
                </div>
                <p><span className="font-semibold">Vì sao dễ nhầm: </span>{c.trap}</p>
                <p><span className="font-semibold text-[var(--ui-primary)]">Cách nhớ: </span>{c.fix}</p>
                <ul className="space-y-2">
                  <ExampleLine ex={c.good} tone="good" />
                  {c.bad && <ExampleLine ex={c.bad} tone="bad" />}
                </ul>
                <AskKeigoAiButton label="Hỏi AI thêm ví dụ" draft={`Cho tôi thêm 3 ví dụ phân biệt ${c.pair[0]} và ${c.pair[1]}, kèm giải thích ngắn.`} context={`${c.pair[0]} vs ${c.pair[1]}: ${c.who.join(' / ')}`} />
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Types() {
  const [open, setOpen] = useState<string | null>(KEIGO_TYPES[0].id);
  return (
    <div className="space-y-3">
      <p className="text-sm text-[var(--ui-muted)]">
        『敬語の指針』 chia kính ngữ thành 5 loại. Cách chia 3 loại quen thuộc (尊敬語・謙譲語・丁寧語) vẫn dùng được: 謙譲語 được tách thành Ⅰ và Ⅱ, 丁寧語 tách ra 美化語.
      </p>
      {KEIGO_TYPES.map(t => {
        const isOpen = open === t.id;
        return (
          <section key={t.id} className={card}>
            <button type="button" onClick={() => setOpen(isOpen ? null : t.id)} aria-expanded={isOpen}
              className="flex w-full items-center gap-3 p-4 text-left">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span lang="ja" className="font-jp text-lg font-bold">{t.name}</span>
                  <span className="text-sm font-semibold">{t.vi}</span>
                </div>
                <div lang="ja" className="font-jp text-xs text-[var(--ui-muted)]">{t.reading} · {t.pattern}</div>
              </div>
              <ChevronDown className={`h-5 w-5 shrink-0 text-[var(--ui-muted)] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            {isOpen && (
              <div className="space-y-3 border-t border-[var(--ui-line)] p-4 pt-3">
                <div>
                  <p lang="ja" className="font-jp text-[15px] font-semibold">{t.definition}</p>
                  <p className="text-sm text-[var(--ui-muted)]">{t.definitionVi}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {t.words.map(w => (
                    <button key={w} type="button" onClick={() => say(w)} lang="ja"
                      className="rounded-full border border-[var(--ui-line)] px-2.5 py-1 font-jp text-sm hover:border-[var(--ui-primary)]">{w}</button>
                  ))}
                </div>
                <ul className="space-y-2">{t.examples.map(ex => <ExampleLine key={ex.ja} ex={ex} />)}</ul>
                <ul className="list-disc space-y-1 pl-5 text-sm">{t.points.map(p => <li key={p}>{p}</li>)}</ul>
                <div className="text-[11px] text-[var(--ui-muted)]">指針 trang {t.page}</div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Rules() {
  return (
    <div className="space-y-3">
      {KEIGO_RULES.map(r => (
        <section key={r.id} className={`${card} space-y-2 p-4`}>
          <h3 className="font-bold"><span lang="ja" className="font-jp">{r.title}</span></h3>
          <p className="text-sm">{r.vi}</p>
          <ul className="space-y-2">
            {r.good.map(ex => <ExampleLine key={ex.ja} ex={ex} tone="good" />)}
            {r.bad.map(ex => <ExampleLine key={ex.ja} ex={ex} tone="bad" />)}
          </ul>
          <div className="text-[11px] text-[var(--ui-muted)]">指針 trang {r.page}</div>
        </section>
      ))}
    </div>
  );
}

function VerbTable() {
  const [view, setView] = useState<'bang' | 'the'>('bang');
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-[var(--ui-muted)]">Các dạng đặc biệt (特定形) phải học thuộc. Chạm vào chữ để nghe.</p>
        <Seg<"bang" | "the"> label="Kiểu xem" value={view} onChange={setView} options={[{ id: 'bang', label: 'Bảng' }, { id: 'the', label: 'Thẻ lật' }]} />
      </div>
      {view === 'bang' ? (
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs text-[var(--ui-muted)]">
              <tr className="border-b border-[var(--ui-line)]">
                <th className="p-3 font-semibold">Thường</th>
                {VERB_COLUMNS.map(c => <th key={c.key} className="p-3 font-semibold"><span lang="ja" className="font-jp">{c.name}</span><br />{c.vi}</th>)}
              </tr>
            </thead>
            <tbody>
              {KEIGO_VERBS.map(v => (
                <tr key={v.id} className="border-b border-[var(--ui-line)] last:border-0 align-top">
                  <td className="p-3">
                    <div lang="ja" className="font-jp text-[15px] font-semibold">{v.plain}</div>
                    <div className="text-xs text-[var(--ui-muted)]">{v.vi}</div>
                  </td>
                  {VERB_COLUMNS.map(c => (
                    <td key={c.key} className="p-3">
                      {v[c.key].length ? v[c.key].map(x => (
                        <button key={x.ja} type="button" onClick={() => say(x.kana)} className="block text-left hover:text-[var(--ui-primary)]">
                          <span lang="ja" className="font-jp text-[15px]">{x.ja}</span>
                          {x.kana !== x.ja && <span lang="ja" className="ml-1 font-jp text-xs text-[var(--ui-muted)]">{x.kana}</span>}
                        </button>
                      )) : <span className="text-[var(--ui-muted)]">—</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="space-y-1 border-t border-[var(--ui-line)] p-3 text-xs text-[var(--ui-muted)]">
            {KEIGO_VERBS.filter(v => v.note).map(v => <li key={v.id}><span lang="ja" className="font-jp">{v.plain}</span>: {v.note}</li>)}
            <li>Ô "—": không có dạng đặc biệt, dùng dạng chung (お……になる / お……する / ……いたす) nếu phù hợp.</li>
          </ul>
        </div>
      ) : <FlipCards />}
    </div>
  );
}

function FlipCards() {
  const [deck, setDeck] = useState(() => buildDrill(999));
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const item = deck[i];
  const col = VERB_COLUMNS.find(c => c.key === item.column)!;
  const next = (d: number) => { setFlipped(false); setI((i + d + deck.length) % deck.length); };
  return (
    <div className="space-y-3">
      <button type="button" onClick={() => { setFlipped(f => !f); if (!flipped) say(item.answers[0].kana); }}
        className={`${card} grid min-h-[200px] w-full place-items-center p-6 text-center`}>
        {!flipped ? (
          <div>
            <div className="text-xs font-bold uppercase tracking-wide text-[var(--ui-muted)]"><span lang="ja" className="font-jp">{col.name}</span> · {col.vi}</div>
            <div lang="ja" className="mt-2 font-jp text-3xl font-bold">{item.verb.plain}</div>
            <div className="mt-1 text-sm text-[var(--ui-muted)]">{item.verb.vi}</div>
            <div className="mt-4 text-xs text-[var(--ui-muted)]">Chạm để lật</div>
          </div>
        ) : (
          <div>
            {item.answers.map(a => (
              <div key={a.ja}>
                <div lang="ja" className="font-jp text-3xl font-bold text-[var(--ui-primary)]">{a.ja}</div>
                {a.kana !== a.ja && <div lang="ja" className="font-jp text-sm text-[var(--ui-muted)]">{a.kana}</div>}
              </div>
            ))}
            {item.verb.note && <div className="mt-3 text-xs text-[var(--ui-muted)]">{item.verb.note}</div>}
          </div>
        )}
      </button>
      <div className="flex items-center justify-between text-sm">
        <button type="button" onClick={() => next(-1)} className="rounded-full border border-[var(--ui-line)] px-4 py-2 font-semibold">Trước</button>
        <span className="text-[var(--ui-muted)]">{i + 1}/{deck.length}</span>
        <button type="button" onClick={() => next(1)} className="rounded-full border border-[var(--ui-line)] px-4 py-2 font-semibold">Tiếp</button>
      </div>
      <button type="button" onClick={() => { setDeck(buildDrill(999)); setI(0); setFlipped(false); }}
        className="mx-auto flex items-center gap-1.5 text-xs font-semibold text-[var(--ui-muted)]"><RotateCcw className="h-3.5 w-3.5" /> Xáo lại</button>
    </div>
  );
}

const shuffleIdx = (n: number) => { const a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function Practice({ onStudyReward }: { onStudyReward?: (activity: string, amount: number) => boolean }) {
  const [kind, setKind] = useState<'tinh-huong' | 'dong-tu'>('tinh-huong');
  const [answerMode, setAnswerMode] = useState<'chon' | 'go'>('chon');
  const [round, setRound] = useState(0);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Seg label="Dạng bài" value={kind} onChange={v => { setKind(v); setRound(r => r + 1); }}
          options={[{ id: 'tinh-huong', label: 'Chọn cách nói đúng' }, { id: 'dong-tu', label: 'Động từ đặc biệt' }]} />
        {kind === 'dong-tu' && (
          <Seg label="Cách trả lời" value={answerMode} onChange={v => { setAnswerMode(v); setRound(r => r + 1); }}
            options={[{ id: 'chon', label: 'Chọn 1/4' }, { id: 'go', label: 'Gõ đáp án' }]} />
        )}
      </div>
      {kind === 'tinh-huong'
        ? <SituationQuiz key={`q${round}`} onDone={() => onStudyReward?.('keigo:quiz', 15)} onAgain={() => setRound(r => r + 1)} />
        : <VerbDrill key={`d${round}${answerMode}`} typed={answerMode === 'go'} onDone={() => onStudyReward?.(`keigo:verbs:${answerMode}`, 10)} onAgain={() => setRound(r => r + 1)} />}
    </div>
  );
}

function Finished({ right, total, onAgain }: { right: number; total: number; onAgain: () => void }) {
  return (
    <div className={`${card} space-y-3 p-6 text-center`}>
      <div className="text-3xl font-bold">{right}/{total}</div>
      <p className="text-sm text-[var(--ui-muted)]">{right === total ? 'Chính xác hết!' : 'Xem lại phần Lý thuyết và Tình huống rồi làm lại nhé.'}</p>
      <button type="button" onClick={onAgain} className="rounded-full bg-[var(--ui-primary)] px-5 py-2 text-sm font-bold text-[var(--ui-on-primary)]">Làm lại</button>
    </div>
  );
}

function SituationQuiz({ onDone, onAgain }: { onDone: () => void; onAgain: () => void }) {
  const [order] = useState(() => shuffleIdx(KEIGO_QUESTIONS.length).map(i => ({ q: KEIGO_QUESTIONS[i], opts: shuffleIdx(KEIGO_QUESTIONS[i].options.length) })));
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [right, setRight] = useState(0);
  if (i >= order.length) return <Finished right={right} total={order.length} onAgain={onAgain} />;
  const { q, opts } = order[i];
  const fill = (o: string) => (q.ja ? q.ja.replace('＿＿', o) : o);
  const pick = (k: number) => {
    if (picked !== null) return;
    setPicked(k);
    if (k === q.answer) { setRight(r => r + 1); playCorrectSound(); say(fill(q.options[q.answer])); } else playIncorrectSound();
  };
  const next = () => { setPicked(null); if (i + 1 >= order.length) onDone(); setI(i + 1); };
  return (
    <QuestionShell index={i} total={order.length} right={right}>
      <p className="text-sm text-[var(--ui-muted)]">{q.context}</p>
      {q.ja && <p lang="ja" className="font-jp text-lg font-semibold leading-relaxed">{q.ja}</p>}
      <div className="grid gap-2">
        {opts.map(k => {
          const state = picked === null ? '' : k === q.answer ? 'ok' : k === picked ? 'bad' : 'dim';
          return (
            <button key={k} type="button" onClick={() => pick(k)} disabled={picked !== null}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left font-jp text-[15px] transition-colors ${state === 'ok' ? 'border-[var(--ui-success)] bg-[var(--ui-success-soft)] text-[var(--ui-success)]' : state === 'bad' ? 'border-[var(--ui-error)] bg-[var(--ui-error-soft)] text-[var(--ui-error)]' : state === 'dim' ? 'border-[var(--ui-line)] opacity-60' : 'border-[var(--ui-line)] hover:border-[var(--ui-primary)]'}`}>
              <span lang="ja" className="flex-1">{q.options[k]}</span>
              {state === 'ok' && <Check className="h-4 w-4" />}{state === 'bad' && <X className="h-4 w-4" />}
            </button>
          );
        })}
      </div>
      {picked !== null && <Explain q={q} correct={picked === q.answer} onNext={next} last={i + 1 >= order.length} />}
    </QuestionShell>
  );
}

function Explain({ q, correct, onNext, last }: { q: KeigoQuestion; correct: boolean; onNext: () => void; last: boolean }) {
  return (
    <div className="space-y-2 rounded-xl bg-[var(--ui-soft)] p-3">
      <div className={`text-sm font-bold ${correct ? 'text-[var(--ui-success)]' : 'text-[var(--ui-error)]'}`}>{correct ? 'Đúng rồi!' : 'Chưa đúng.'}</div>
      <p className="text-sm">{q.explain}</p>
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[11px] text-[var(--ui-muted)]">指針 {q.ref}
          <AskKeigoAiButton draft="Giải thích kỹ hơn vì sao đáp án này đúng và các phương án kia sai." context={`${q.context}\n${q.ja}\nPhương án: ${q.options.join(' / ')}\nĐáp án đúng: ${q.options[q.answer]}`} /></span>
        <button type="button" onClick={onNext} className="rounded-full bg-[var(--ui-primary)] px-4 py-1.5 text-sm font-bold text-[var(--ui-on-primary)]">{last ? 'Xem kết quả' : 'Câu tiếp'}</button>
      </div>
    </div>
  );
}

function QuestionShell({ index, total, right, children }: { index: number; total: number; right: number; children: React.ReactNode }) {
  return (
    <div className={`${card} space-y-3 p-4`}>
      <div className="flex items-center justify-between text-xs font-semibold text-[var(--ui-muted)]">
        <span>Câu {index + 1}/{total}</span><span>Đúng {right}</span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-[var(--ui-soft)]"><div className="h-full bg-[var(--ui-primary)] transition-all" style={{ width: `${(index / total) * 100}%` }} /></div>
      {children}
    </div>
  );
}

function VerbDrill({ typed, onDone, onAgain }: { typed: boolean; onDone: () => void; onAgain: () => void }) {
  const [items] = useState<KeigoDrillItem[]>(() => buildDrill(10));
  const [i, setI] = useState(0);
  const [right, setRight] = useState(0);
  const [result, setResult] = useState<{ ok: boolean; picked?: string } | null>(null);
  const [value, setValue] = useState('');
  if (i >= items.length) return <Finished right={right} total={items.length} onAgain={onAgain} />;
  const item = items[i];
  const col = VERB_COLUMNS.find(c => c.key === item.column)!;
  const answerSet = new Set(item.answers.map(a => a.ja));
  const finish = (ok: boolean, picked?: string) => {
    setResult({ ok, picked });
    if (ok) { setRight(r => r + 1); playCorrectSound(); } else playIncorrectSound();
    say(item.answers[0].kana);
  };
  const next = () => { setResult(null); setValue(''); if (i + 1 >= items.length) onDone(); setI(i + 1); };
  const others = VERB_COLUMNS.filter(c => c.key !== item.column && item.verb[c.key].length);
  return (
    <QuestionShell index={i} total={items.length} right={right}>
      <p className="text-sm">Dạng <b lang="ja" className="font-jp">{col.name}</b> ({col.vi}) của</p>
      <p><span lang="ja" className="font-jp text-2xl font-bold">{item.verb.plain}</span> <span className="text-sm text-[var(--ui-muted)]">({item.verb.vi})</span></p>
      {typed ? (
        <form onSubmit={e => { e.preventDefault(); if (!result && value.trim()) finish(isTypedKeigoCorrect(value, item.answers)); }} className="flex gap-2">
          <input value={value} onChange={e => setValue(romajiToKana(e.target.value))} disabled={!!result} autoFocus lang="ja"
            placeholder="gõ kana / romaji, vd: ossharu" autoCapitalize="off" autoCorrect="off" spellCheck={false}
            className="min-w-0 flex-1 rounded-xl border border-[var(--ui-line)] bg-transparent px-3 py-2 font-jp text-[15px] outline-none focus:border-[var(--ui-primary)]" />
          {!result && <button type="submit" className="rounded-xl bg-[var(--ui-primary)] px-4 text-sm font-bold text-[var(--ui-on-primary)]">Kiểm tra</button>}
        </form>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {item.options.map(o => {
            const state = !result ? '' : answerSet.has(o) ? 'ok' : o === result.picked ? 'bad' : 'dim';
            return (
              <button key={o} type="button" disabled={!!result} onClick={() => finish(answerSet.has(o), o)}
                className={`rounded-xl border px-3 py-2.5 font-jp text-[15px] transition-colors ${state === 'ok' ? 'border-[var(--ui-success)] bg-[var(--ui-success-soft)] text-[var(--ui-success)]' : state === 'bad' ? 'border-[var(--ui-error)] bg-[var(--ui-error-soft)] text-[var(--ui-error)]' : state === 'dim' ? 'border-[var(--ui-line)] opacity-60' : 'border-[var(--ui-line)] hover:border-[var(--ui-primary)]'}`}>
                <span lang="ja">{o}</span>
              </button>
            );
          })}
        </div>
      )}
      {result && (
        <div className="space-y-2 rounded-xl bg-[var(--ui-soft)] p-3 text-sm">
          <div className={`font-bold ${result.ok ? 'text-[var(--ui-success)]' : 'text-[var(--ui-error)]'}`}>{result.ok ? 'Đúng rồi!' : 'Chưa đúng.'}</div>
          <div>Đáp án: <span lang="ja" className="font-jp font-semibold">{item.answers.map(a => a.kana !== a.ja ? `${a.ja}（${a.kana}）` : a.ja).join('・')}</span></div>
          {others.length > 0 && (
            <div className="text-[var(--ui-muted)]">
              {others.map(c => <div key={c.key}><span lang="ja" className="font-jp">{c.name}</span>: <span lang="ja" className="font-jp">{item.verb[c.key].map(x => x.ja).join('・')}</span></div>)}
            </div>
          )}
          {item.verb.note && <div className="text-[var(--ui-muted)]">{item.verb.note}</div>}
          <div className="flex items-center justify-between gap-2">
            <AskKeigoAiButton draft={`Cho tôi 2 câu ví dụ dùng ${item.answers[0].ja} và mẹo nhớ dạng ${col.name} của ${item.verb.plain}.`} context={`${item.verb.plain} → ${col.name}: ${item.answers.map(a => a.ja).join('・')}`} /><button type="button" onClick={next} className="rounded-full bg-[var(--ui-primary)] px-4 py-1.5 font-bold text-[var(--ui-on-primary)]">{i + 1 >= items.length ? 'Xem kết quả' : 'Câu tiếp'}</button>
          </div>
        </div>
      )}
    </QuestionShell>
  );
}

function Situations() {
  const groups = useMemo(() => [...new Set(KEIGO_SITUATIONS.map(s => s.group))], []);
  const [group, setGroup] = useState<string>('all');
  const [showJa, setShowJa] = useState<Record<string, boolean>>({});
  const list = KEIGO_SITUATIONS.filter(s => group === 'all' || s.group === group);
  return (
    <div className="space-y-3">
      <div className="-mx-3 flex gap-1.5 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {['all', ...groups].map(g => (
          <button key={g} type="button" onClick={() => setGroup(g)}
            className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-bold ${group === g ? 'border-transparent bg-[var(--ui-primary)] text-[var(--ui-on-primary)]' : 'border-[var(--ui-line)] text-[var(--ui-muted)]'}`}>
            {g === 'all' ? `Tất cả ${KEIGO_SITUATIONS.length}` : g}
          </button>
        ))}
      </div>
      {list.map(s => (
        <section key={s.id} className={`${card} space-y-2.5 p-4`}>
          <div className="flex items-start gap-2">
            <span className="rounded-md bg-[var(--ui-tint)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--ui-primary)]">{s.ref}</span>
            <p className="flex-1 text-sm font-semibold">{s.vi}</p>
          </div>
          <button type="button" onClick={() => setShowJa(m => ({ ...m, [s.id]: !m[s.id] }))} className="text-xs font-semibold text-[var(--ui-muted)] underline-offset-2 hover:underline">
            {showJa[s.id] ? 'Ẩn câu hỏi gốc' : 'Xem câu hỏi gốc (tiếng Nhật)'}
          </button>
          {showJa[s.id] && <p lang="ja" className="font-jp text-sm leading-relaxed text-[var(--ui-muted)]">{s.ja}</p>}
          <ul className="space-y-1.5">
            {s.bad && <li className="flex items-start gap-2"><X className="mt-1 h-4 w-4 shrink-0 text-[var(--ui-error)]" /><span lang="ja" className="font-jp text-[15px] text-[var(--ui-error)]">{s.bad}</span></li>}
            {s.good.map(g => (
              <li key={g} className="flex items-start gap-2">
                <Check className="mt-1 h-4 w-4 shrink-0 text-[var(--ui-success)]" />
                <span lang="ja" className="flex-1 font-jp text-[15px]">{g}</span>
                <Speak text={g} small />
              </li>
            ))}
          </ul>
          <p className="rounded-xl bg-[var(--ui-soft)] p-3 text-sm">{s.explain}</p>
          <AskKeigoAiButton draft="Giải thích tình huống này kỹ hơn và cho tôi thêm một tình huống tương tự để luyện." context={`${s.ref} ${s.ja}\n${s.bad ? `✗ ${s.bad}\n` : ''}✓ ${s.good.join(' / ')}`} />
        </section>
      ))}
    </div>
  );
}

export default function KeigoPage({ onStudyReward }: { onStudyReward?: (activity: string, amount: number) => boolean }) {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.find(t => t.id === params.get('tab'))?.id ?? 'ly-thuyet') as Tab;
  return (
    <KeigoAssistantProvider>
    <div className="mx-auto w-full max-w-4xl space-y-4 px-3 pb-24 pt-3 sm:px-4">
      <header className={`${card} p-4 sm:p-5`}>
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--ui-tint)] text-[var(--ui-primary)]"><HandHeart className="h-5 w-5" /></span>
          <div className="min-w-0">
            <h1 className="text-lg font-bold">Kính ngữ <span lang="ja" className="font-jp">敬語</span></h1>
            <p className="text-sm text-[var(--ui-muted)]">Tôn kính, khiêm nhường, lịch sự — theo 『敬語の指針』 của 文化庁.</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-4 gap-1 rounded-xl bg-[var(--ui-soft)] p-1" role="tablist" aria-label="Phần học">
          {TABS.map(t => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button key={t.id} type="button" role="tab" aria-selected={active} onClick={() => setParams({ tab: t.id }, { replace: true })}
                className={`flex flex-col items-center gap-0.5 rounded-lg px-1 py-2 text-[11px] font-bold sm:flex-row sm:justify-center sm:gap-1.5 sm:text-xs ${active ? 'bg-[var(--ui-surface)] text-[var(--ui-primary)] shadow-sm' : 'text-[var(--ui-muted)]'}`}>
                <Icon className="h-4 w-4" />{t.label}
              </button>
            );
          })}
        </div>
      </header>

      {tab === 'ly-thuyet' && <Theory />}
      {tab === 'dong-tu' && <VerbTable />}
      {tab === 'luyen-tap' && <Practice onStudyReward={onStudyReward} />}
      {tab === 'tinh-huong' && <Situations />}

      <footer className="space-y-1 px-1 text-[11px] leading-relaxed text-[var(--ui-muted)]">
        <p lang="ja" className="font-jp">{KEIGO_SOURCE.credit}</p>
        <p>
          Nguồn: {KEIGO_SOURCE.publisher} · <a href={KEIGO_SOURCE.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline">PDF gốc <ExternalLink className="h-3 w-3" /></a>
          {' '}· Điều khoản: <a href={KEIGO_SOURCE.terms} target="_blank" rel="noreferrer" className="underline">文部科学省ウェブサイト利用規約</a> (tương thích CC BY 4.0). Bản dịch và giải thích tiếng Việt do app biên soạn.
        </p>
      </footer>
    </div>
    </KeigoAssistantProvider>
  );
}
