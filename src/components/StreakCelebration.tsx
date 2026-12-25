import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { playStreakSound } from '../utils/audio';
import { STREAK_MILESTONES, streakWeek } from '../utils/streak';
import { clock, type LessonDone } from '../utils/lessonRun';
import StreakFlame from './StreakFlame';

const COLORS = ['#e5383b', '#ffb703', '#262a4f'];

// Màn mừng toàn màn hình khi tăng chuỗi ngày (sự kiện 'nihongo:streak-up'), kiểu Duolingo với Poko: lửa bùng, số nhảy,
// ô hôm nay sáng lên. Ở lại tới khi bấm Tiếp tục, rồi báo 'nihongo:streak-done' để màn lên cấp hiện tiếp. Nhịp nằm ở streak.css.
// Xong một bài từ vựng ('nihongo:lesson-done') thì hiện màn thống kê cùng kiểu; trùng lúc với streak thì hiện sau streak.
export default function StreakCelebration() {
  const [info, setInfo] = useState<{ streak: number; week: ReturnType<typeof streakWeek> } | null>(null);

  const [lesson, setLesson] = useState<LessonDone | null>(null);

  useEffect(() => {
    const on = (e: Event) => {
      const { streak, studyDays } = (e as CustomEvent).detail || {};
      if (Number.isFinite(streak) && streak >= 1) setInfo({ streak, week: streakWeek(studyDays) });
    };
    const onLesson = (e: Event) => setLesson((e as CustomEvent<LessonDone>).detail);
    window.addEventListener('nihongo:streak-up', on);
    window.addEventListener('nihongo:lesson-done', onLesson);
    return () => { window.removeEventListener('nihongo:streak-up', on); window.removeEventListener('nihongo:lesson-done', onLesson); };
  }, []);

  return (
    <AnimatePresence mode="wait" onExitComplete={() => window.dispatchEvent(new Event('nihongo:streak-done'))}>
      {info ? <StreakScreen key="streak" {...info} onClose={() => setInfo(null)} />
        : lesson && <LessonScreen key="lesson" {...lesson} onClose={() => setLesson(null)} />}
    </AnimatePresence>
  );
}

/** Khung chung của hai màn: nền, Poko nhảy, tia sáng, âm thanh, nút Tiếp tục. `rays` là bản mừng lớn. */
function Celebration({ label, rays: big, confetti = big, flame, children, onClose }: { label: string; rays: boolean; confetti?: boolean; flame?: boolean; children: React.ReactNode; onClose: () => void }) {
  const reduced = useReducedMotion();
  const [ready, setReady] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => playStreakSound(big), [big]);
  // Nút chỉ bấm được khi hiệu ứng xong, để cú chạm trả lời câu hỏi dở không tắt mất màn mừng.
  useEffect(() => {
    const t = setTimeout(() => setReady(true), reduced ? 0 : 2500);
    return () => clearTimeout(t);
  }, [reduced]);
  useEffect(() => {
    if (!ready) return;
    const before = document.activeElement as HTMLElement | null;
    button.current?.focus();
    return () => before?.focus?.(); // trả con trỏ về ô đang gõ
  }, [ready]);
  useEffect(() => {
    // Bài học phía sau không được nhận phím trong lúc này.
    const key = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (e.key === 'Escape') close.current();
      else if (e.key === 'Tab' || document.activeElement !== button.current) e.preventDefault();
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, []);

  return (
    <motion.div role="dialog" aria-modal="true" aria-label={label}
      className={`streak-screen fixed inset-0 z-[300] ${big ? 'is-big' : ''}`}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
      {big && <div className="streak-rays" aria-hidden="true" />}
      {confetti && Array.from({ length: 36 }, (_, i) => (
        <i key={i} className="streak-confetti" aria-hidden="true"
          style={{ left: `${(i * 37) % 100}%`, background: COLORS[i % 3], animationDelay: `${2.2 + (i % 9) * 0.12}s`, animationDuration: `${2.2 + (i % 5) * 0.35}s` }} />
      ))}
      <div className="streak-body">
        <div className="streak-hero" aria-hidden="true">
          <img src={`/mascot/poko/${big ? 'hero' : 'yatta'}.webp`} alt="" width={180} height={180} />
          {flame && <span className="streak-ignite"><StreakFlame lit={false} /><StreakFlame lit /></span>}
          {Array.from({ length: 14 }, (_, i) => {
            const a = (i / 14) * 2 * Math.PI, r = 130 + (i % 3) * 26;
            return <i key={i} className="streak-spark" style={{ '--x': `${Math.cos(a) * r}px`, '--y': `${Math.sin(a) * r}px`, background: COLORS[i % 3] } as React.CSSProperties} />;
          })}
        </div>
        {children}
      </div>
      <button ref={button} type="button" className="streak-continue" disabled={!ready} onClick={onClose}>TIẾP TỤC</button>
    </motion.div>
  );
}

export function StreakScreen({ streak, week, onClose }: { streak: number; week: ReturnType<typeof streakWeek>; onClose: () => void }) {
  const big = STREAK_MILESTONES.includes(streak);
  return (
    <Celebration label={`Chuỗi ${streak} ngày liên tiếp`} rays={big} flame onClose={onClose}>
      <div className="streak-number" aria-hidden="true"><span>{streak - 1}</span><span>{streak}</span></div>
      <p className="streak-label">ngày streak!</p>
      {big && <p className="streak-badge">🏅 MỐC {streak} NGÀY</p>}
      <ol className="streak-week">
        {week.map(d => (
          <li key={d.ymd} data-done={d.done} data-today={d.isToday} aria-label={`${d.label}: ${d.done ? 'đã học' : 'chưa học'}`}>
            <b>{d.label}</b><span>{d.done ? '✓' : ''}</span>
          </li>
        ))}
      </ol>
      <p className="streak-note"><b>Poko:</b> {big ? 'Bạn siêu thật đấy! Mình cùng tới mốc tiếp theo nhé 🐧' : 'Giỏi lắm! Mai gặp lại nhé 🐧'}</p>
    </Celebration>
  );
}

export function LessonScreen({ name, cards, right, wrong, best, seconds, xp, onClose }: LessonDone & { onClose: () => void }) {
  const answered = right + wrong;
  const perfect = answered > 0 && wrong === 0;
  const stats = [
    ...(answered ? [['✅', right, 'Đúng ngay'], ['💪', wrong, 'Cần ôn thêm'], ['🔥', best, 'Đúng liên tiếp']] : []),
    ['⏱️', clock(seconds), 'Thời gian'],
  ];
  return (
    <Celebration label={`Hoàn thành bài ${name}`} rays={perfect} confetti onClose={onClose}>
      <p className="streak-label">{perfect ? 'Hoàn hảo!' : 'Xong bài rồi!'}</p>
      <p className="lesson-name">{name}</p>
      <div className="streak-number" aria-hidden="true"><span>0</span><span>{answered ? `${Math.round((right / answered) * 100)}%` : cards}</span></div>
      <p className="lesson-sub">{answered ? `đúng ngay lần đầu (${right}/${answered} thẻ)` : 'thẻ đã xem hết'}</p>
      {xp > 0 && <p className="streak-badge">+{xp} EXP</p>}
      <dl className="lesson-stats">
        {stats.map(([icon, value, label]) => <div key={label}><dt><span aria-hidden="true">{icon}</span> {label}</dt><dd>{value}</dd></div>)}
      </dl>
      <p className="streak-note"><b>Poko:</b> {perfect ? 'Không sai thẻ nào luôn! Siêu quá 🐧' : wrong ? 'Giỏi lắm! Mấy thẻ sai mình ôn lại sau nhé 🐧' : 'Giỏi lắm! Mình học tiếp nhé 🐧'}</p>
    </Celebration>
  );
}
