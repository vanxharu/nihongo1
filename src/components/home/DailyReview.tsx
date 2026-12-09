import React, { useEffect, useMemo, useState } from 'react';
import { Settings2, Volume2, Loader2, ArrowLeftRight, Sparkles } from 'lucide-react';
import type { JLPTLevel, UserProfile, VocabularyItem } from '../../types';
import { isDue, reviewSRS } from '../../utils/srs';
import { COUNTS, DEFAULT_DAILY, buildDailyQueue, pickSentences, translateCount, type Sentence } from '../../utils/dailyReview';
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
type Grade = { score: number; verdict: string; corrected: string; reference: string; errors: string[]; tip: string };

interface Props { userProfile: UserProfile; updateProfile: (p: Partial<UserProfile>) => void }

/** Thẻ "Ôn hôm nay" ở trang chủ: ôn từ SRS (thẻ lật) rồi dịch câu, AI chấm điểm. */
export default function DailyReview({ userProfile, updateProfile }: Props) {
  const choice = targetChoice(userProfile);
  const level: JLPTLevel | 'BIZ' = choice;
  const total = userProfile.dailyReviewCount || DEFAULT_DAILY;
  const [deck, setDeck] = useState<VocabularyItem[]>([]);
  const [done, setDone] = useState<Done>(readDone);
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

  const bump = (k: keyof Done) => setDone(d => { const n = { ...d, [k]: d[k] + 1 }; writeDone(n); return n; });

  const mark = (remembered: boolean) => {
    if (!word) return;
    const old = userProfile.vocabStatus?.[word.id];
    updateProfile({ vocabStatus: { ...userProfile.vocabStatus, [word.id]: reviewSRS(typeof old === 'object' ? old : null, remembered) } });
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
            <span className="shrink-0 rounded-lg bg-[#2dd4bf] px-3 py-1.5 text-xs font-bold text-slate-900">Ôn ngay</span>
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
            <button type="button" onClick={() => mark(true)} className="rounded-lg bg-[#2dd4bf] px-3 py-1.5 text-xs font-bold text-slate-900">Nhớ</button>
          </div>
        </div>
      ) : sentencesLeft > 0 ? (
        <TranslateDrill level={choice === 'BIZ' ? userProfile.targetLevel : choice} deck={deck} onGraded={() => bump('sentences')} />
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
            className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${o.v === value ? 'bg-[#2dd4bf] text-slate-900' : 'bg-[#1b253b] text-slate-300'}`}>{o.t}</button>
        ))}
      </div>
    </div>
  );
}

const DIR_KEY = 'translate_dir';
const readDir = (): Dir => { try { return localStorage.getItem(DIR_KEY) === 'ja-vi' ? 'ja-vi' : 'vi-ja'; } catch { return 'vi-ja'; } };

function TranslateDrill({ level, deck, onGraded }: { level: JLPTLevel; deck: VocabularyItem[]; onGraded: () => void }) {
  const [dir, setDir] = useState<Dir>(readDir);
  const [sentence, setSentence] = useState<Sentence | undefined>();
  const [used, setUsed] = useState(0);
  const [answer, setAnswer] = useState('');
  const [grade, setGrade] = useState<Grade | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sentences = useMemo(() => pickSentences(deck, vnDate(), 30), [deck]);

  useEffect(() => { if (!sentence && sentences.length) setSentence(sentences[0]); }, [sentences, sentence]);

  const flip = () => { const d: Dir = dir === 'vi-ja' ? 'ja-vi' : 'vi-ja'; setDir(d); try { localStorage.setItem(DIR_KEY, d); } catch { /* ignore */ } setGrade(null); setAnswer(''); };
  const call = async (url: string, body: any) => {
    const res = await fetch(url, { method: 'POST', headers: await authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) throw new Error('Đăng nhập để dùng AI chấm điểm.');
    if (!res.ok) throw new Error(data.error || 'AI đang bận, thử lại sau.');
    return data;
  };
  const next = () => {
    setGrade(null); setAnswer(''); setError('');
    const i = used + 1; setUsed(i);
    setSentence(sentences[i]);
  };
  const aiSentence = async () => {
    setBusy(true); setError(''); setGrade(null); setAnswer('');
    try { const s = await call('/api/ai/translate-sentence', { level, words: sentences.slice(0, 5).map(x => x.word?.kanji).filter(Boolean) }); setSentence({ ja: s.ja, vi: s.vi }); }
    catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sentence || !answer.trim()) return;
    setBusy(true); setError('');
    try {
      const g = await call('/api/ai/translate-grade', { dir, level, source: dir === 'vi-ja' ? sentence.vi : sentence.ja, reference: dir === 'vi-ja' ? sentence.ja : sentence.vi, answer });
      setGrade(g); onGraded();
    } catch (e: any) { setError(e.message); }
    setBusy(false);
  };

  const source = sentence && (dir === 'vi-ja' ? sentence.vi : sentence.ja);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={flip} className="inline-flex items-center gap-1 rounded-md bg-[#1b253b] px-2 py-0.5 text-[11px] font-bold text-slate-300" aria-label="Đổi chiều dịch">
          {dir === 'vi-ja' ? 'Việt → Nhật' : 'Nhật → Việt'} <ArrowLeftRight className="w-3 h-3" />
        </button>
        <button type="button" onClick={aiSentence} disabled={busy} className="inline-flex items-center gap-1 text-[11px] font-bold text-[#38bdf8] disabled:opacity-50">
          <Sparkles className="w-3 h-3" /> Câu AI
        </button>
      </div>
      {source ? (
        <>
          <div className="flex items-start gap-2 rounded-xl bg-[#131316] px-3 py-2">
            <p lang={dir === 'ja-vi' ? 'ja' : 'vi'} className="flex-1 text-sm text-white">{source}</p>
            {sentence?.word && <SaveWordHeart word={sentence.word} />}
          </div>
          {!grade ? (
            <form onSubmit={submit} className="flex gap-2">
              <input value={answer} onChange={e => setAnswer(e.target.value)} lang={dir === 'vi-ja' ? 'ja' : 'vi'} aria-label="Bài dịch của bạn"
                placeholder={dir === 'vi-ja' ? 'Viết câu tiếng Nhật…' : 'Dịch sang tiếng Việt…'}
                className="flex-1 min-w-0 h-9 rounded-lg bg-[#131316] border border-[#1b253b] px-2 text-sm text-white outline-none focus:border-[#2dd4bf]" />
              <button type="submit" disabled={busy || !answer.trim()} className="shrink-0 rounded-lg bg-[#2dd4bf] px-3 text-xs font-bold text-slate-900 disabled:opacity-50">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Chấm'}
              </button>
            </form>
          ) : (
            <div className="space-y-1 text-xs">
              <p><b className={grade.score >= 80 ? 'text-emerald-400' : grade.score >= 50 ? 'text-amber-300' : 'text-rose-300'}>{grade.score}/100</b> <span className="text-slate-300">{grade.verdict}</span></p>
              {grade.corrected && grade.corrected !== answer.trim() && <p className="text-slate-300">Sửa: <span lang={dir === 'vi-ja' ? 'ja' : 'vi'} className="text-white">{grade.corrected}</span></p>}
              <p className="text-slate-300">Mẫu: <span lang={dir === 'vi-ja' ? 'ja' : 'vi'} className="text-white">{grade.reference}</span></p>
              {grade.errors.length > 0 && <ul className="list-disc pl-4 text-slate-400">{grade.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
              {grade.tip && <p className="text-slate-400">💡 {grade.tip}</p>}
              <button type="button" onClick={next} className="mt-1 rounded-lg bg-[#1b253b] px-3 py-1.5 font-bold text-white">Câu tiếp</button>
            </div>
          )}
        </>
      ) : <p className="text-xs text-slate-400">Hết câu ví dụ, bấm "Câu AI" để AI tạo câu mới.</p>}
      {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
    </div>
  );
}
