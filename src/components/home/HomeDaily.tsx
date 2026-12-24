import React, { useEffect, useMemo, useState } from 'react';
import { Volume2 } from 'lucide-react';
import type { UserProfile } from '../../types';
import { auth } from '../../lib/firebase';
import NotificationBell from '../NotificationBell';
import { vnDate } from '../../utils/streak';
import StreakFlame from '../StreakFlame';
import { callName } from '../../utils/callName';
import { speakJapanese } from '../../utils/audio';
import { quizFor } from '../../data/dailyQuiz';
import { kotowazaFor, plainReading, rubyParts } from '../../data/kotowaza';
import { showLearningFeedback } from '../../utils/learningMotion';

const card = 'rounded-2xl bg-[#121927] border border-[#1b253b] px-4 py-3';
const vnHour = () => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', hour: 'numeric', hour12: false }).format(new Date())) % 24;

/** Lời chào theo giờ Việt Nam, kèm lời nhắc theo chuỗi ngày học. */
export function HomeGreeting({ userProfile }: { userProfile: UserProfile }) {
  const h = vnHour();
  const part = h < 11 ? 'buổi sáng' : h < 13 ? 'buổi trưa' : h < 18 ? 'buổi chiều' : 'buổi tối';
  const name = callName(userProfile.name);
  const streak = userProfile.streak || 0;
  const studiedToday = (userProfile.studyDays || []).includes(vnDate());
  const note = studiedToday
    ? `Hôm nay bạn đã học rồi, chuỗi ${streak} ngày 🔥. Giỏi lắm!`
    : streak > 0 ? `Chuỗi ${streak} ngày 🔥 rồi, hôm nay học tiếp để giữ chuỗi nhé.`
    : 'Học một chút hôm nay để bắt đầu chuỗi ngày học nhé.';
  return (
    <section className={`${card} flex items-center gap-3 sm:gap-4`} aria-label="Lời chào">
      <img src="/mascot/poko/ganbaru.webp" alt="" width={56} height={56} className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 object-contain" />
      <div className="min-w-0 flex-1">
        <h1 className="text-base sm:text-lg font-black text-white">Chào {part}{name ? `, ${name}` : ''}! 👋</h1>
        <p className="text-xs text-slate-400 mt-0.5">{note}</p>
      </div>
      <div className="flex flex-col items-center shrink-0" role="img" aria-label={`Chuỗi ${streak} ngày${studiedToday ? '' : ', hôm nay chưa học'}`}>
        <StreakFlame lit={studiedToday} className="w-9 sm:w-10" />
        <strong className="streak-count" data-lit={studiedToday}>{streak}</strong>
      </div>
      {/* Máy tính có chuông ở thanh trên; điện thoại không có thanh trên nên đặt chuông ở đây. */}
      <NotificationBell className="xl:hidden self-start shrink-0" />
    </section>
  );
}

type QuizState = { counts: number[]; mine: number | null };

async function authHeader(): Promise<Record<string, string>> {
  const token = auth.currentUser ? await auth.currentUser.getIdToken().catch(() => '') : '';
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** "Poko đố hôm nay": một câu mỗi ngày cho mọi người, trả lời xong thấy giải thích và tỉ lệ mọi người chọn. */
export function DailyQuiz({ uid, onStudyXp }: { uid?: string; onStudyXp?: (activity: string, amount: number) => boolean }) {
  const today = vnDate();
  const quiz = useMemo(() => quizFor(today), [today]);
  const storeKey = `poko_daily_quiz_v1:${uid || 'guest'}:${today}`;
  const [state, setState] = useState<QuizState>(() => {
    const saved = localStorage.getItem(storeKey);
    return { counts: [0, 0, 0, 0], mine: saved !== null && /^[0-3]$/.test(saved) ? Number(saved) : null };
  });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const r = await fetch('/api/daily-quiz', { cache: 'no-store', headers: await authHeader() });
        const d = await r.json().catch(() => null);
        if (live && d?.success && d.day === today) setState(s => ({ counts: d.counts, mine: typeof d.mine === 'number' ? d.mine : s.mine }));
      } catch { /* tỉ lệ là phần phụ: không tải được thì vẫn chơi được */ }
    })();
    return () => { live = false; };
  }, [today, uid]);

  const answer = async (choice: number) => {
    if (state.mine !== null || sending) return;
    setSending(true); setError('');
    try {
      const r = await fetch('/api/daily-quiz/answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(await authHeader()) },
        body: JSON.stringify({ choice, day: today }),
      });
      const d = await r.json().catch(() => null);
      if (!d?.success) { setError(d?.error || 'Chưa gửi được câu trả lời, hãy thử lại.'); return; }
      try { localStorage.setItem(storeKey, String(d.mine)); } catch { /* ignore */ }
      setState({ counts: d.counts, mine: d.mine });
      showLearningFeedback(d.mine === quiz.answer ? 'correct' : 'incorrect');
      if (d.first && d.mine === quiz.answer) onStudyXp?.(`daily-quiz:${today}`, 10);
    } catch {
      setError('Mất kết nối, hãy thử lại.');
    } finally { setSending(false); }
  };

  const answered = state.mine !== null;
  const total = state.counts.reduce((a, b) => a + b, 0);
  const pct = (i: number) => (total ? Math.round((state.counts[i] / total) * 100) : 0);
  const right = state.mine === quiz.answer;
  const blank = quiz.ja.split('（　）');

  return (
    <section className={card} aria-label="Poko đố hôm nay">
      <div className="flex items-center justify-between mb-2">
        <h2 className="flex items-center gap-1.5 text-sm font-bold text-white">🐧 Poko đố hôm nay</h2>
        {total > 0 && <span className="text-[11px] text-slate-400">{total.toLocaleString('vi-VN')} người đã trả lời</span>}
      </div>
      <div className="flex gap-3 items-start">
        <img src="/mascot/poko/question.webp" alt="" width={72} height={72} className="hidden sm:block w-[72px] h-[72px] shrink-0 object-contain" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-white">{quiz.prompt}</div>
          {quiz.ja && (
            <p lang="ja" className="mt-1 text-lg sm:text-xl text-white">
              {blank.map((part, i) => (
                <React.Fragment key={i}>{part}{i < blank.length - 1 && <span className="text-[#E89A3C] font-bold">（{answered ? quiz.options[quiz.answer] : '　'}）</span>}</React.Fragment>
              ))}
            </p>
          )}
          <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
            {quiz.options.map((o, i) => {
              const isAnswer = i === quiz.answer, isMine = i === state.mine;
              const tone = !answered ? 'border-[#1b253b] hover:border-[#E89A3C] cursor-pointer'
                : isAnswer ? 'border-[#2dd4bf] text-[#2dd4bf]' : isMine ? 'border-[#f87171] text-[#f87171]' : 'border-[#1b253b] text-slate-400';
              return (
                <button key={i} type="button" disabled={answered || sending} onClick={() => answer(i)}
                  className={`relative overflow-hidden rounded-xl border-2 bg-white/[0.03] px-2 py-2 text-center font-bold text-white disabled:cursor-default ${tone}`}>
                  {answered && <span aria-hidden="true" className={`absolute inset-y-0 left-0 ${isAnswer ? 'bg-[#2dd4bf]/20' : 'bg-white/[0.06]'}`} style={{ width: `${pct(i)}%` }} />}
                  <span lang="ja" className="relative block text-base">{answered && isAnswer ? '✓ ' : ''}{o}</span>
                  {answered && <span className="relative block text-[10px] text-slate-400 font-semibold">{pct(i)}%</span>}
                </button>
              );
            })}
          </div>
          {error && <p className="mt-2 text-xs text-[#f87171]">{error}</p>}
          {!answered
            ? <p className="mt-2 text-[11px] text-slate-400">Trả lời đúng được +10 EXP · câu mới mỗi ngày lúc 0h</p>
            : (
              <p className={`mt-2 text-xs ${right ? 'text-[#2dd4bf]' : 'text-slate-300'}`}>
                <b>{right ? 'Chính xác!' : 'Chưa đúng rồi.'}</b> {quiz.explain}
                {total > 0 && <span className="block mt-0.5 text-[11px] text-slate-400">{pct(quiz.answer)}% mọi người chọn đúng</span>}
              </p>
            )}
        </div>
      </div>
    </section>
  );
}

/** "Câu nói hay mỗi ngày": một câu ことわざ có furigana, nghĩa và cách hiểu. */
export function DailyKotowaza() {
  const k = kotowazaFor(vnDate());
  return (
    <section className={card} aria-label="Câu nói hay mỗi ngày">
      <div className="flex items-center justify-between mb-1">
        <h2 className="flex items-center gap-1.5 text-sm font-bold text-white">🌸 Câu nói hay mỗi ngày</h2>
        <span lang="ja" className="text-[11px] text-slate-400">ことわざ</span>
      </div>
      <div className="flex items-center gap-2">
        <p lang="ja" className="text-xl sm:text-2xl font-black text-white leading-loose">
          {rubyParts(k.ja).map((p, i) => p.ruby
            ? <ruby key={i}>{p.base}<rt className="text-[10px] font-medium text-[#38bdf8]">{p.ruby}</rt></ruby>
            : <React.Fragment key={i}>{p.base}</React.Fragment>)}
        </p>
        <button type="button" aria-label="Nghe câu này" onClick={() => speakJapanese(plainReading(k.ja))} className="rounded-full p-1.5 text-[#38bdf8] hover:bg-[#14283d] cursor-pointer">
          <Volume2 className="w-4 h-4" />
        </button>
      </div>
      <p className="text-sm font-bold text-[#E89A3C]">{k.literal}</p>
      <p className="text-xs text-slate-400 mt-0.5">{k.meaning}</p>
    </section>
  );
}
