import React, { useEffect, useMemo, useState } from 'react';
import type { UserProfile, VocabularyItem } from '../../types';
import { isDue } from '../../utils/srs';
import { buildTranslateQueue, PASS_SCORE, recordSentence } from '../../utils/dailyReview';
import { TARGET_CHOICES, targetChoice, targetLabel, type TargetChoice } from '../../utils/studyTarget';
import { loadDeck } from '../home/HomeToday';
import { TranslateDrill } from '../home/DailyReview';
import { useFreeDaily, VipLimitCard } from '../upgrade/VipGate';

interface Props { userProfile: UserProfile; updateProfile: (p: Partial<UserProfile>) => void }

/** Tab Luyện tập → Dịch câu: câu ngẫu nhiên theo trình độ, không giới hạn; câu đến hạn SRS lên trước. */
export default function TranslatePractice({ userProfile, updateProfile }: Props) {
  const [level, setLevel] = useState<TargetChoice>(() => targetChoice(userProfile));
  const [deck, setDeck] = useState<VocabularyItem[]>([]);
  const [session, setSession] = useState({ n: 0, sum: 0, pass: 0 });
  const map = userProfile.sentenceSrs || {};
  const free = useFreeDaily('translate');

  useEffect(() => {
    let live = true;
    setDeck([]);
    loadDeck(level).then(d => { if (live) setDeck(d); }).catch(() => {});
    return () => { live = false; };
  }, [level]);

  // Hàng đợi chốt theo bộ từ: chấm xong không xếp lại, để câu đang làm không nhảy.
  const queue = useMemo(() => buildTranslateQueue(deck, map, level), [deck]);
  const due = Object.values(map).filter(r => r.level === level && isDue(r.srs)).length;
  const avg = session.n ? Math.round(session.sum / session.n) : 0;
  const jlpt = level === 'BIZ' ? userProfile.targetLevel : level;

  return (
    <div className="w-full max-w-lg mx-auto px-4 py-2 space-y-2 text-white pb-6">
      <div className="rounded-2xl bg-[#121927] border border-[#1b253b] px-4 py-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-sm font-bold">Luyện dịch câu</h1>
          <span className="text-[11px] text-slate-400">{due} câu đến hạn ôn</span>
        </div>
        <div role="radiogroup" aria-label="Trình độ" className="flex flex-wrap gap-1">
          {TARGET_CHOICES.map(c => (
            <button key={c} type="button" role="radio" aria-checked={c === level} onClick={() => setLevel(c)}
              className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${c === level ? 'bg-[#2dd4bf] text-slate-900' : 'bg-[#1b253b] text-slate-300'}`}>{targetLabel(c)}</button>
          ))}
        </div>
        {session.n > 0 && (
          <p className="text-[11px] text-slate-400">
            Phiên này: <b className="text-white">{session.n}</b> câu · trung bình <b className="text-white">{avg}</b>/100 · đạt (≥{PASS_SCORE}) <b className="text-emerald-400">{session.pass}</b>
          </p>
        )}
      </div>

      <div className="rounded-2xl bg-[#121927] border border-[#1b253b] px-4 py-3">
        {free.locked ? <VipLimitCard feature="Luyện dịch" /> : deck.length ? (
          <TranslateDrill level={jlpt} sentences={queue} onGraded={(s, g) => {
            updateProfile({ sentenceSrs: recordSentence(userProfile.sentenceSrs, s, g.score, level) });
            free.use();
            setSession(x => ({ n: x.n + 1, sum: x.sum + g.score, pass: x.pass + (g.score >= PASS_SCORE ? 1 : 0) }));
          }} />
        ) : <p className="text-xs text-slate-400">Đang tải câu…</p>}
      </div>
    </div>
  );
}
