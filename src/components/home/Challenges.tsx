import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';
import { auth } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from '../ui/Toasts';
import { openShop } from '../shop/YenShop';
import { CHALLENGE_METRICS, type MyChallenge, frameName, goalText } from '../../data/challenges';
import { durationText, vnWhen } from '../../data/maintenance';

const card = 'rounded-2xl bg-[#121927] border border-[#1b253b] px-4 py-3';

async function fetchChallenges(): Promise<{ challenges: MyChallenge[]; earned: string[] } | null> {
  try {
    const token = auth.currentUser ? await auth.currentUser.getIdToken().catch(() => '') : '';
    if (!token) return null;
    const r = await fetch('/api/challenges', { cache: 'no-store', headers: { Authorization: `Bearer ${token}` } });
    const d = await r.json().catch(() => null);
    return d?.success ? { challenges: d.challenges || [], earned: d.earned || [] } : null;
  } catch { return null; }
}

function Row({ c, avatar }: { c: MyChallenge; avatar: string }) {
  const M = CHALLENGE_METRICS[c.metric];
  const pct = Math.min(100, Math.round((c.progress / Math.max(1, c.goal)) * 100));
  const now = Date.now();
  const when = c.state === 'upcoming' ? `Bắt đầu ${vnWhen(c.startsAt)}`
    : c.state === 'active' ? `Còn ${durationText(Date.parse(c.endsAt) - now)}` : 'Đã kết thúc';
  const done = !!c.doneAt;
  return (
    <li className={`rounded-xl px-3 py-2.5 ${done ? 'bg-amber-400/10 border border-amber-400/30' : 'bg-white/[0.04]'}`}>
      <div className="flex items-start gap-2.5">
        <span className="text-xl leading-none mt-0.5" aria-hidden="true">{c.emoji}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-white truncate">{c.title}</span>
            <span className="shrink-0 text-[10px] text-slate-400">{when}</span>
          </div>
          <div className="text-[11px] text-slate-400">{c.title.toLowerCase() === goalText(c).toLowerCase() ? '' : `Mục tiêu: ${goalText(c)} · `}{vnWhen(c.startsAt)} → {vnWhen(c.endsAt)}</div>
          {c.state !== 'upcoming' && (
            <>
              <div className="mt-1.5 h-2 rounded-full bg-white/10 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={c.goal} aria-valuenow={Math.min(c.progress, c.goal)} aria-label={`Tiến độ ${c.title}`}>
                <div className={`h-full rounded-full transition-all duration-700 ${done ? 'bg-amber-400' : 'bg-[#E89A3C]'}`} style={{ width: `${Math.max(pct, 3)}%` }} />
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px]">
                <span className="text-slate-300 font-semibold">{Math.min(c.progress, c.goal).toLocaleString('vi-VN')} / {c.goal.toLocaleString('vi-VN')} {M.unit}</span>
                <span className="text-slate-400">{pct}%</span>
              </div>
            </>
          )}
          <div className="mt-1.5 flex items-center gap-2 text-[11px]">
            <span className={`lb-frame-${c.frame} inline-flex w-6 h-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white text-xs`}>
              {avatar && /^(https:|data:image\/|\/)/.test(avatar) ? <img src={avatar} alt="" className="w-full h-full object-cover" /> : avatar || '🐥'}
            </span>
            {done
              ? <span className="text-amber-300 font-semibold">Đã hoàn thành · đã nhận khung "{frameName(c.frame)}" + huy hiệu <button type="button" onClick={openShop} className="underline cursor-pointer">Đổi khung</button></span>
              : <span className="text-slate-400">Thưởng: khung "{frameName(c.frame)}" + huy hiệu</span>}
          </div>
        </div>
      </div>
    </li>
  );
}

/** Thử thách đang chạy / sắp tới / vừa hết kèm tiến độ của học viên. Đủ mục tiêu là máy chủ phát thưởng ngay khi tải. */
export default function Challenges({ className = '' }: { className?: string }) {
  const { user, dbUser, syncProfile } = useAuth();
  const [list, setList] = useState<MyChallenge[] | null>(null);
  const last = useRef(0);
  // Tải lại khi EXP đổi (vừa học xong) nhưng tối đa mỗi 20 giây một lần.
  const load = useCallback(async () => {
    if (Date.now() - last.current < 20_000) return;
    last.current = Date.now();
    const r = await fetchChallenges();
    if (!r) return;
    setList(r.challenges);
    if (r.earned.length) {
      const won = r.challenges.filter(c => r.earned.includes(c.id));
      for (const c of won) toast(`🎉 Hoàn thành thử thách "${c.title}"! Bạn nhận khung "${frameName(c.frame)}" + huy hiệu.`);
      window.dispatchEvent(new Event('app-celebrate'));
      void syncProfile?.();
    }
  }, [syncProfile]);
  useEffect(() => {
    if (!user) return;
    void load();
    const onVisible = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', onVisible);
    const t = setInterval(() => void load(), 5 * 60_000);
    return () => { document.removeEventListener('visibilitychange', onVisible); clearInterval(t); };
  }, [user?.uid, dbUser?.xp, load]);
  if (!list?.length) return null;
  return (
    <section className={`${card} ${className}`} aria-labelledby="home-challenges">
      <div className="flex items-center justify-between mb-2">
        <h2 id="home-challenges" className="flex items-center gap-1.5 text-sm font-bold text-white"><Trophy className="w-4 h-4 text-amber-400" />Thử thách</h2>
        <span className="text-[11px] text-slate-400">{list.filter(c => c.doneAt).length}/{list.length} hoàn thành</span>
      </div>
      <ul className="space-y-2">{list.map(c => <Row key={c.id} c={c} avatar={dbUser?.avatar || ''} />)}</ul>
    </section>
  );
}
