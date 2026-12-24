import React, { useEffect, useMemo, useState } from 'react';
import { Settings2, Volume2, Loader2, ArrowLeftRight, Sparkles } from 'lucide-react';
import type { JLPTLevel, UserProfile, VocabularyItem } from '../../types';
import { isDue, reviewSRS } from '../../utils/srs';
import { COUNTS, DEFAULT_DAILY, PASS_SCORE, sentenceKey, buildDailyQueue, pickSentences, translateCount, type Sentence } from '../../utils/dailyReview';
import { vnDate } from '../../utils/streak';
import { speakJapanese } from '../../utils/audio';
import { authHeaders } from '../../utils/authHeaders';
import { TARGET_CHOICES, targetChoice, targetLabel, targetPatch } from '../../utils/studyTarget';
import { loadDeck } from './HomeToday';
import { SaveWordHeart } from './SaveWordHeart';

const card = 'rounded-2xl bg-[#121927] border border-[#1b253b] px-4 py-3';
type Done = { words: number; sentences: number };
const doneKey = () => `daily_review_${vnDate()}`;
const readDone = (): Done => { try { return { words: 0, sentences: 0, ...JSON.parse(localStorage.getItem(doneKey()) || '{}') }; } catch { return { words: 0, sentences: 0 }; } };
const writeDone = (d: Done) => { try { localStorage.setItem(doneKey(), JSON.stringify(d)); } catch { /* storage blocked */ } };

type Dir = 'vi-ja' | 'ja-vi';
import type { GradeResult as Grade } from '../../server/translateGrade';
import { showLearningFeedback } from '../../utils/learningMotion';

interface Props { userProfile: UserProfile; updateProfile: (p: Partial<UserProfile>) => void; onStudyReward?: (activity: string, amount: number) => boolean }

/** Thẻ "Ôn hôm nay" ở trang chủ: ôn từ SRS (thẻ lật) rồi dịch câu, AI chấm điểm. */
export default function DailyReview({ userProfile, updateProfile, onStudyReward }: Props) {
  const choice = targetChoice(userProfile);
  const level: JLPTLevel | 'BIZ' = choice;
  const total = userProfile.dailyReviewCount || DEFAULT_DAILY;
  const [deck, setDeck] = useState<VocabularyItem[]>([]);
  const [saved, setDone] = useState(() => ({ day: vnDate(), ...readDone() }));
  const done: Done = saved.day === vnDate() ? saved : readDone(); // tab mở qua đêm: sang ngày mới là đếm lại từ đầu
  const [showSettings, setShowSettings] = useState(false);
  const [active, setActive] = useState(false);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    let live = true;
    loadDeck(level).then(d => { if (live) setDeck(d); }).catch(() => {});
    return () => { live = false; };
  }, [level]);

  // Hàng đợi chốt khi bắt đầu phiên, để từ vừa ôn không làm danh sách nhảy.
  const [queue, setQueue] = useState<VocabularyItem[]>([]);
  const wordsLeft = Math.max(0, total - done.words);
  const preview = useMemo(() => buildDailyQueue(deck, userProfile.vocabStatus, wordsLeft), [deck, userProfile.vocabStatus, wordsLeft]);
  const dueCount = useMemo(() => deck.filter(w => { const s = userProfile.vocabStatus?.[w.id]; return typeof s === 'object' && isDue(s); }).length, [deck, userProfile.vocabStatus]);
  const sentencesTotal = translateCount(total);
  const sentencesLeft = Math.max(0, sentencesTotal - done.sentences);
  const word = active ? queue[0] : undefined;
  const [reading, setReading] = useState(false); // đang xem kết quả chấm: chưa chuyển sang màn hình xong
  const dailySentences = useMemo(() => pickSentences(deck, vnDate(), 30), [deck]);

  const bump = (k: keyof Done) => { const n = { ...readDone(), [k]: done[k] + 1 }; writeDone(n); setDone({ day: vnDate(), ...n }); };

  const mark = (remembered: boolean) => {
    if (!word) return;
    const old = userProfile.vocabStatus?.[word.id];
    updateProfile({ vocabStatus: { ...userProfile.vocabStatus, [word.id]: reviewSRS(typeof old === 'object' ? old : null, remembered) } });
    onStudyReward?.(`daily-review:${word.id}`, remembered ? 10 : 2); // như lật thẻ ở tab Từ vựng: ôn cũng tính ngày học
    showLearningFeedback(remembered ? 'correct' : 'incorrect');
    setQueue(q => q.slice(1));
    setFlipped(false);
    bump('words');
  };

  const allDone = wordsLeft === 0 && sentencesLeft === 0;

  return (
    <div className={card} id="home-daily-review">
      <div className="flex items-center justify-between mb-2 gap-2">
        <h2 className="text-sm font-bold text-white">Ôn hôm nay</h2>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-slate-400">{done.words}/{total} từ · {done.sentences}/{sentencesTotal} câu dịch</span>
          <button type="button" aria-label="Cài đặt ôn hôm nay" aria-expanded={showSettings} onClick={() => setShowSettings(s => !s)} className="rounded-full p-1 text-slate-400 hover:text-white">
            <Settings2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showSettings && (
        <div className="mb-2 space-y-2 rounded-xl bg-[#131316] p-2">
          <Segmented label="Số từ mỗi ngày" value={total} options={COUNTS.map(c => ({ v: c, t: String(c) }))} onPick={v => updateProfile({ dailyReviewCount: v })} />
          <Segmented label="Trình độ" value={choice} options={TARGET_CHOICES.map(c => ({ v: c, t: targetLabel(c) }))} onPick={v => updateProfile(targetPatch(v))} />
        </div>
      )}

      {!active ? (
        allDone ? <p className="text-xs text-emerald-400 font-bold">Đã xong bài ôn hôm nay 🎉</p> : (
          <button type="button" id="btn-daily-review-start" onClick={() => { setQueue(preview); setActive(true); }}
            className="w-full flex items-center justify-between gap-3 rounded-xl bg-[#14283d] px-3 py-2 text-left">
            <span className="text-xs text-slate-300 min-w-0 truncate">
              {wordsLeft > 0 ? <>{Math.min(dueCount, wordsLeft)} từ đến hạn · {Math.max(0, preview.length - Math.min(dueCount, wordsLeft))} từ mới</> : <>Còn {sentencesLeft} câu dịch</>}
            </span>
            <span className="shrink-0 rounded-lg bg-[#2dd4bf] px-3 py-1.5 text-xs font-bold text-[#06231f]">Ôn ngay</span>
          </button>
        )
      ) : word ? (
        <div>
          <button type="button" onClick={() => setFlipped(f => !f)} className="w-full rounded-xl bg-[#131316] px-3 py-4 text-center" aria-label={flipped ? 'Úp thẻ' : 'Lật thẻ xem nghĩa'}>
            <span lang="ja" className="block text-2xl font-bold text-white">{word.kanji}</span>
            {flipped ? (
              <>
                {word.hiragana && word.hiragana !== word.kanji && <span lang="ja" className="block text-xs text-slate-400">{word.hiragana}</span>}
                <span className="block text-sm text-[#2dd4bf] font-bold">{word.meaning}</span>
              </>
            ) : <span className="block text-[11px] text-slate-500 mt-1">Chạm để lật</span>}
          </button>
          <div className="mt-2 flex items-center gap-2">
            <button type="button" aria-label={`Nghe ${word.kanji}`} onClick={() => speakJapanese(word.hiragana || word.kanji)} className="rounded-full p-1.5 text-[#38bdf8] hover:bg-[#14283d]"><Volume2 className="w-4 h-4" /></button>
            <SaveWordHeart word={word} />
            <span className="flex-1" />
            <button type="button" onClick={() => mark(false)} className="rounded-lg border border-rose-400/40 px-3 py-1.5 text-xs font-bold text-rose-300">Quên</button>
            <button type="button" onClick={() => mark(true)} className="rounded-lg bg-[#2dd4bf] px-3 py-1.5 text-xs font-bold text-[#06231f]">Nhớ</button>
          </div>
        </div>
      ) : sentencesLeft > 0 || reading ? (
        <TranslateDrill level={choice === 'BIZ' ? userProfile.targetLevel : choice} sentences={dailySentences} onNext={() => setReading(false)} onGraded={(s, g) => { showLearningFeedback(g.score >= PASS_SCORE ? 'correct' : 'incorrect'); setReading(true); bump('sentences'); onStudyReward?.(`translate:${sentenceKey(s)}`, g.score >= PASS_SCORE ? 10 : 3); }} />
      ) : (
        <p className="text-xs text-emerald-400 font-bold">Đã xong bài ôn hôm nay 🎉</p>
      )}
    </div>
  );
}

function Segmented<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: { v: T; t: string }[]; onPick: (v: T) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-[11px] text-slate-400 w-24 shrink-0">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1">
        {options.map(o => (
          <button key={String(o.v)} type="button" role="radio" aria-checked={o.v === value} onClick={() => onPick(o.v)}
            className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${o.v === value ? 'bg-[#2dd4bf] text-[#06231f]' : 'bg-[#1b253b] text-slate-300'}`}>{o.t}</button>
        ))}
      </div>
    </div>
  );
}

const DIR_KEY = 'translate_dir';
const readDir = (): Dir => { try { return localStorage.getItem(DIR_KEY) === 'ja-vi' ? 'ja-vi' : 'vi-ja'; } catch { return 'vi-ja'; } };

/** Một câu dịch + chấm AI. Hết danh sách thì quay vòng; "Câu AI" thêm câu mới. Dùng ở trang chủ và trang Luyện dịch. */
export function TranslateDrill({ level, sentences, onGraded, onNext }: { onNext?: () => void; level: JLPTLevel; sentences: Sentence[]; onGraded: (s: Sentence, g: Grade) => void }) {
  const [dir, setDir] = useState<Dir>(readDir);
  const [sentence, setSentence] = useState<Sentence | undefined>();
  const [used, setUsed] = useState(0);
  const [answer, setAnswer] = useState('');
  const [grade, setGrade] = useState<Grade | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Danh sách đổi (đổi trình độ) thì bắt đầu lại từ câu đầu.
  useEffect(() => { setSentence(sentences[0]); setUsed(0); setGrade(null); setAnswer(''); }, [sentences]);

  const flip = () => { const d: Dir = dir === 'vi-ja' ? 'ja-vi' : 'vi-ja'; setDir(d); try { localStorage.setItem(DIR_KEY, d); } catch { /* ignore */ } setGrade(null); setAnswer(''); };
  const call = async (url: string, body: any) => {
    const res = await fetch(url, { method: 'POST', headers: await authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) throw new Error('Đăng nhập để dùng AI chấm điểm.');
    if (!res.ok) throw new Error(data.error || 'AI đang bận, thử lại sau.');
    return data;
  };
  const next = () => {
    onNext?.();
    setGrade(null); setAnswer(''); setError('');
    const i = used + 1; setUsed(i);
    setSentence(sentences.length ? sentences[i % sentences.length] : undefined);
  };
  const aiSentence = async () => {
    onNext?.();
    setBusy(true); setError(''); setGrade(null); setAnswer('');
    try { setSentence(await fetchAiSentence(call, level, pickWord(sentences))); }
    catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sentence || !answer.trim()) return;
    setBusy(true); setError('');
    try {
      const g = await call('/api/ai/translate-grade', { dir, level, source: dir === 'vi-ja' ? sentence.vi : sentence.ja, reference: dir === 'vi-ja' ? sentence.ja : sentence.vi, answer });
      setGrade(g); onGraded(sentence, g);
    } catch (e: any) { setError(e.message); }
    setBusy(false);
  };

  const source = sentence && (dir === 'vi-ja' ? sentence.vi : sentence.ja);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={flip} disabled={busy} className="disabled:opacity-50 inline-flex items-center gap-1 rounded-md bg-[#1b253b] px-2 py-0.5 text-[11px] font-bold text-slate-300" aria-label="Đổi chiều dịch">
          {dir === 'vi-ja' ? 'Việt → Nhật' : 'Nhật → Việt'} <ArrowLeftRight className="w-3 h-3" />
        </button>
        <button type="button" onClick={aiSentence} disabled={busy} className="inline-flex items-center gap-1 text-[11px] font-bold text-[#38bdf8] disabled:opacity-50">
          <Sparkles className="w-3 h-3" /> Câu AI
        </button>
      </div>
      {source ? (
        <>
          {sentence?.context && <p className="text-[11px] text-slate-400">📍 {sentence.context}</p>}
          <div className="flex items-start gap-2 rounded-xl bg-[#131316] px-3 py-2">
            <p lang={dir === 'ja-vi' ? 'ja' : 'vi'} className="flex-1 text-sm text-white">{source}</p>
            {sentence?.word && <SaveWordHeart word={sentence.word} />}
          </div>
          {!grade ? (
            <form onSubmit={submit} className="flex gap-2">
              <input value={answer} onChange={e => setAnswer(e.target.value)} lang={dir === 'vi-ja' ? 'ja' : 'vi'} aria-label="Bài dịch của bạn"
                placeholder={dir === 'vi-ja' ? 'Viết câu tiếng Nhật…' : 'Dịch sang tiếng Việt…'}
                className="flex-1 min-w-0 h-9 rounded-lg bg-[#131316] border border-[#1b253b] px-2 text-sm text-white outline-none focus:border-[#2dd4bf]" />
              <button type="submit" disabled={busy || !answer.trim()} className="shrink-0 rounded-lg bg-[#2dd4bf] px-3 text-xs font-bold text-[#06231f] disabled:opacity-50">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Chấm'}
              </button>
            </form>
          ) : (
            <div className="space-y-2">
              <GradeView grade={grade} answer={answer.trim()} ja={dir === 'vi-ja'} level={level} />
              <button type="button" onClick={next} className="rounded-lg bg-[#1b253b] px-3 py-1.5 text-xs font-bold text-white">Câu tiếp</button>
            </div>
          )}
        </>
      ) : <p className="text-xs text-slate-400">Hết câu ví dụ, bấm "Câu AI" để AI tạo câu mới.</p>}
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
    </div>
  );
}

/** Một từ (không phải 5 từ) để AI dựng câu quanh nó: nhiều từ không liên quan ép vào một câu làm câu vô nghĩa. */
export const pickWord = (sentences: Sentence[], rand = Math.random) => {
  const words = sentences.map(s => s.word).filter((w): w is VocabularyItem => !!w?.kanji);
  return words.length ? words[Math.floor(rand() * words.length)] : undefined;
};
type Call = (url: string, body: any) => Promise<any>;
/** Gọi AI soạn câu: 1 từ cần luyện (tuỳ chọn) + chủ đề, server chọn mẫu ngữ pháp đúng cấp. */
export async function fetchAiSentence(call: Call, level: string, word?: VocabularyItem, topic?: string): Promise<Sentence> {
  const s = await call('/api/ai/translate-sentence', { level, topic, word: word ? { word: word.kanji, reading: word.hiragana, meaning: word.meaning } : undefined });
  return { ja: s.ja, vi: s.vi, reading: s.reading, context: s.context, topic: s.topic, grammar: s.grammar, hints: s.words, ai: true };
}

const tone = (n: number) => n >= 80 ? { text: 'text-emerald-400', ring: '#34d399' } : n >= 50 ? { text: 'text-amber-300', ring: '#fcd34d' } : { text: 'text-rose-300', ring: '#fb7185' };
const rank = (n: number) => n >= 90 ? 'Xuất sắc' : n >= 75 ? 'Tốt' : n >= 50 ? 'Khá' : n >= 25 ? 'Cần luyện thêm' : 'Chưa đạt';
const CRITERIA: [keyof Grade['criteria'], string][] = [['meaning', 'Đúng nghĩa'], ['grammar', 'Ngữ pháp'], ['vocab', 'Từ vựng'], ['natural', 'Tự nhiên']];

/** Kết quả chấm: vòng điểm, 4 tiêu chí, so sánh bài/sửa/mẫu, từng lỗi, từ khoá, mẹo. */
export function GradeView({ grade, answer, ja, level }: { grade: Grade; answer: string; ja: boolean; level?: JLPTLevel }) {
  const t = tone(grade.score);
  const r = 22, len = 2 * Math.PI * r;
  const lang = ja ? 'ja' : 'vi';
  const criteria = grade.criteria || { meaning: grade.score, grammar: grade.score, vocab: grade.score, natural: grade.score };
  return (
    <div className="space-y-2 text-xs">
      <div className="flex items-center gap-3 rounded-xl bg-[#131316] p-2">
        <svg width="56" height="56" viewBox="0 0 56 56" role="img" aria-label={`${grade.score} trên 100 điểm`} className="shrink-0">
          <circle cx="28" cy="28" r={r} fill="none" style={{ stroke: 'var(--ui-soft)' }} strokeWidth="6" />
          <circle cx="28" cy="28" r={r} fill="none" stroke={t.ring} strokeWidth="6" strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - grade.score / 100)} transform="rotate(-90 28 28)" />
          <text x="28" y="33" textAnchor="middle" fontSize="15" fontWeight="800" style={{ fill: 'var(--ui-ink)' }}>{grade.score}</text>
        </svg>
        <div className="min-w-0">
          <b className={`block text-sm ${t.text}`}>{rank(grade.score)}</b>
          <p className="text-slate-300">{grade.verdict}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
        {CRITERIA.map(([k, label]) => (
          <div key={k}>
            <div className="flex justify-between text-[11px]"><span className="text-slate-400">{label}</span><b className={tone(criteria[k]).text}>{criteria[k]}</b></div>
            <div className="h-1.5 rounded-full" style={{ background: 'var(--ui-soft)' }}><div className="h-full rounded-full" style={{ width: `${criteria[k]}%`, background: tone(criteria[k]).ring }} /></div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-[var(--ui-line)] divide-y divide-[var(--ui-line)]">
        <Row label="Bài của bạn" color="text-rose-300"><span lang={lang} className={grade.score < 25 ? 'line-through decoration-rose-400/70 text-slate-300' : 'text-white'}>{answer}</span></Row>
        {grade.corrected && grade.corrected !== answer && <Row label="Đã sửa" color="text-amber-300"><span lang={lang} className="text-white">{grade.corrected}</span></Row>}
        <Row label="Câu mẫu" color="text-emerald-400">
          <span className="flex items-start gap-1">
            <span className="flex-1">
              <span lang={lang} className="block text-white font-bold">{grade.reference}</span>
              {grade.referenceReading && <span lang="ja" className="block text-[11px] text-slate-400">{grade.referenceReading}</span>}
            </span>
            {ja && <button type="button" aria-label="Nghe câu mẫu" onClick={() => speakJapanese(grade.reference)} className="rounded-full p-1 text-[#38bdf8] hover:bg-[#14283d]"><Volume2 className="w-4 h-4" /></button>}
          </span>
        </Row>
      </div>

      {grade.errors.length > 0 && (
        <div className="space-y-1.5">
          <b className="text-slate-300">Lỗi cần sửa ({grade.errors.length})</b>
          {grade.errors.map((e, i) => (
            <div key={i} className="rounded-lg px-2 py-1.5" style={{ background: 'var(--ui-error-soft)', border: '1px solid color-mix(in srgb, var(--ui-error) 25%, transparent)' }}>
              <div className="flex flex-wrap items-center gap-1.5">
                {e.type && <span className="rounded bg-rose-400/15 px-1.5 text-[10px] font-bold text-rose-300">{e.type}</span>}
                {e.wrong && <span lang={lang} className="line-through decoration-rose-400 text-rose-200">{e.wrong}</span>}
                {e.wrong && e.fix && <span className="text-slate-500">→</span>}
                {e.fix && <span lang={lang} className="font-bold text-emerald-300">{e.fix}</span>}
              </div>
              {e.why && <p className="text-slate-400 mt-0.5">{e.why}</p>}
            </div>
          ))}
        </div>
      )}

      {grade.keywords?.length > 0 && (
        <div>
          <b className="text-slate-300">Từ khoá trong câu</b>
          <div className="mt-1 flex flex-wrap gap-1">
            {grade.keywords.map((k, i) => (
              <div key={i} className="flex items-center rounded-lg bg-[#14283d] pr-0.5">
                <button type="button" onClick={() => speakJapanese(k.reading || k.word)} className="px-2 py-1 text-left" aria-label={`Nghe ${k.word}`}>
                  <span lang="ja" className="font-bold text-white">{k.word}</span>
                  {k.reading && k.reading !== k.word && <span lang="ja" className="ml-1 text-slate-400">{k.reading}</span>}
                  <span className="block text-[11px] text-[#2dd4bf]">{k.meaning}</span>
                </button>
                <SaveWordHeart word={{ id: `kw_${k.word}`, kanji: k.word, hiragana: k.reading, meaning: k.meaning, level } as VocabularyItem} />
              </div>
            ))}
          </div>
        </div>
      )}

      {grade.tip && <p className="rounded-lg bg-amber-300/10 border border-amber-300/20 px-2 py-1.5 text-amber-100">💡 {grade.tip}</p>}
    </div>
  );
}

function Row({ label, color, children }: { label: string; color: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2 px-2 py-1.5">
      <span className={`w-20 shrink-0 font-bold ${color}`}>{label}</span>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}
