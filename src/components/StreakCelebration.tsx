import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { playStreakSound } from '../utils/audio';
import { STREAK_MILESTONES, streakWeek } from '../utils/streak';
import { clock, type LessonDone } from '../utils/lessonRun';
import { lessonStars, lessonTier, levelBand, levelTier, streakTier } from '../utils/celebrate';
import { getPlayerLevelInfo, getRequiredXpForLevel } from '../utils/xpSystem';
import { takeWelcome, type Welcome } from '../utils/welcome';
import StreakFlame from './StreakFlame';

type LevelUp = { from: number; to: number; bonus: number };
const COLORS = ['#e5383b', '#ffb703', '#262a4f'];

// Màn mừng toàn màn hình khi tăng chuỗi ngày (sự kiện 'nihongo:streak-up'), kiểu Duolingo với Poko: lửa bùng, số nhảy,
// ô hôm nay sáng lên. Ở lại tới khi bấm Tiếp tục. Nhịp nằm ở streak.css.
// Xong một bài từ vựng ('nihongo:lesson-done') thì hiện màn thống kê cùng kiểu; trùng lúc với streak thì hiện sau streak.
// Nick mới tạo và người học quay lại sau khi đứt chuỗi ('nihongo:welcome') có màn chào mừng cùng kiểu, hiện trước các màn kia.
// Lên cấp ('nihongo:level-up'): Poko nhảy lên bậc mới, hiện sau cùng.
export default function StreakCelebration() {
  const [info, setInfo] = useState<{ streak: number; week: ReturnType<typeof streakWeek> } | null>(null);

  const [lesson, setLesson] = useState<LessonDone | null>(null);
  const [level, setLevel] = useState<LevelUp | null>(null);
  const [welcome, setWelcome] = useState<Welcome | null>(null);

  useEffect(() => {
    const on = (e: Event) => {
      const { streak, studyDays } = (e as CustomEvent).detail || {};
      if (Number.isFinite(streak) && streak >= 1) setInfo({ streak, week: streakWeek(studyDays) });
    };
    const onLesson = (e: Event) => setLesson((e as CustomEvent<LessonDone>).detail);
    const onLevel = (e: Event) => setLevel((e as CustomEvent<LevelUp>).detail);
    const onWelcome = () => { const w = takeWelcome(); if (w) setWelcome(w); };
    onWelcome(); // có thể đã báo trước khi màn này tải xong
    window.addEventListener('nihongo:streak-up', on);
    window.addEventListener('nihongo:lesson-done', onLesson);
    window.addEventListener('nihongo:level-up', onLevel);
    window.addEventListener('nihongo:welcome', onWelcome);
    return () => {
      window.removeEventListener('nihongo:streak-up', on); window.removeEventListener('nihongo:lesson-done', onLesson);
      window.removeEventListener('nihongo:level-up', onLevel); window.removeEventListener('nihongo:welcome', onWelcome);
    };
  }, []);

  return (
    <AnimatePresence mode="wait">
      {welcome ? <WelcomeScreen key="welcome" {...welcome} onClose={() => setWelcome(null)} />
        : info ? <StreakScreen key="streak" {...info} onClose={() => setInfo(null)} />
        : lesson ? <LessonScreen key="lesson" {...lesson} onClose={() => setLesson(null)} />
        : level && <LevelScreen key="level" {...level} onClose={() => setLevel(null)} />}
    </AnimatePresence>
  );
}

const CONFETTI = [0, 0, 24, 40, 60, 84];

/**
 * Khung chung của các màn: nền, Poko nhảy, tia sáng, âm thanh, nút Tiếp tục.
 * `tier` 1-5 thêm dần hiệu ứng: pháo giấy (2+), tia sáng và hào quang (3+), pháo hoa và pháo giấy rơi mãi (4+), nền cầu vồng (5).
 * `above` là phần nằm trên Poko (màn lên cấp: Poko đứng trên bậc thang ở `children`).
 * `big` là bản mừng lớn (âm thanh, Poko anh hùng). `readyAt` (giây) là lúc nút Tiếp tục hiện.
 */
function Celebration({ label, tier, big = tier >= 4, flame, readyAt = 2.5, above, children, onClose }: { label: string; tier: number; big?: boolean; flame?: boolean; readyAt?: number; above?: React.ReactNode; children: React.ReactNode; onClose: () => void }) {
  const reduced = useReducedMotion();
  const [ready, setReady] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => playStreakSound(big), [big]);
  // Nút chỉ bấm được khi hiệu ứng xong, để cú chạm trả lời câu hỏi dở không tắt mất màn mừng.
  useEffect(() => {
    const t = setTimeout(() => setReady(true), reduced ? 0 : readyAt * 1000);
    return () => clearTimeout(t);
  }, [reduced, readyAt]);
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

  const fireworks = tier >= 4 ? (tier - 3) * 3 : 0;
  return (
    <motion.div role="dialog" aria-modal="true" aria-label={label}
      className={`streak-screen fixed inset-0 z-[300] ${big ? 'is-big' : ''}`} data-tier={tier}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
      {tier >= 3 && <div className="streak-rays" aria-hidden="true" />}
      {tier >= 5 && <div className="streak-rays is-back" aria-hidden="true" />}
      {Array.from({ length: CONFETTI[tier] || 0 }, (_, i) => (
        <i key={i} className="streak-confetti" aria-hidden="true"
          style={{ left: `${(i * 37) % 100}%`, background: COLORS[i % 3], animationDelay: `${2.2 + (i % 12) * 0.15}s`, animationDuration: `${2.2 + (i % 5) * 0.35}s`, animationIterationCount: tier >= 4 ? 'infinite' : 1 }} />
      ))}
      {Array.from({ length: fireworks }, (_, f) => (
        <span key={`f${f}`} className="streak-firework" aria-hidden="true" style={{ left: `${12 + ((f * 37) % 76)}%`, top: `${8 + ((f * 23) % 36)}%` }}>
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * 2 * Math.PI;
            return <i key={i} style={{ '--x': `${Math.cos(a) * 60}px`, '--y': `${Math.sin(a) * 60}px`, background: COLORS[(i + f) % 3], animationDelay: `${2.3 + f * 0.6}s`, animationIterationCount: tier >= 5 ? 'infinite' : 2 } as React.CSSProperties} />;
          })}
        </span>
      ))}
      <div className={`streak-body ${above ? 'is-climb' : ''}`}>
        {above}
        <div className="streak-hero" aria-hidden="true">
          {tier >= 3 && <span className="streak-halo" />}
          <img src={`/mascot/poko/${big && !above ? 'hero' : 'yatta'}.webp`} alt="" width={180} height={180} />
          {flame && <span className="streak-ignite"><StreakFlame lit={false} /><StreakFlame lit /></span>}
          {Array.from({ length: 10 + tier * 4 }, (_, i) => {
            const a = (i / (10 + tier * 4)) * 2 * Math.PI, r = 130 + (i % 3) * 26;
            return <i key={i} className="streak-spark" style={{ '--x': `${Math.cos(a) * r}px`, '--y': `${Math.sin(a) * r}px`, background: COLORS[i % 3] } as React.CSSProperties} />;
          })}
        </div>
        {children}
      </div>
      <button ref={button} type="button" className="streak-continue" disabled={!ready} onClick={onClose} style={{ animationDelay: `${readyAt}s` }}>TIẾP TỤC</button>
    </motion.div>
  );
}

export function StreakScreen({ streak, week, onClose }: { streak: number; week: ReturnType<typeof streakWeek>; onClose: () => void }) {
  const milestone = STREAK_MILESTONES.includes(streak);
  const tier = Math.min(5, streakTier(streak) + (milestone ? 1 : 0));
  return (
    <Celebration label={`Chuỗi ${streak} ngày liên tiếp`} tier={tier} big={milestone || tier >= 4} flame onClose={onClose}>
      <div className="streak-number" aria-hidden="true"><span>{streak - 1}</span><span>{streak}</span></div>
      <p className="streak-label">ngày streak!</p>
      {milestone && <p className="streak-badge">🏅 MỐC {streak} NGÀY</p>}
      <ol className="streak-week">
        {week.map(d => (
          <li key={d.ymd} data-done={d.done} data-today={d.isToday} aria-label={`${d.label}: ${d.done ? 'đã học' : 'chưa học'}`}>
            <b>{d.label}</b><span>{d.done ? '✓' : ''}</span>
          </li>
        ))}
      </ol>
      <p className="streak-note"><b>Poko:</b> {milestone || tier >= 4 ? 'Bạn siêu thật đấy! Mình cùng tới mốc tiếp theo nhé 🐧' : tier >= 2 ? 'Lửa đang cháy to dần rồi! Mai gặp lại nhé 🐧' : 'Giỏi lắm! Mai gặp lại nhé 🐧'}</p>
    </Celebration>
  );
}

/** Số chạy từ 0 lên `to` trong `seconds` giây, bắt đầu sau `delay` giây. */
function useCountUp(to: number, seconds: number, delay: number) {
  const reduced = useReducedMotion();
  const [n, setN] = useState(reduced ? to : 0);
  useEffect(() => {
    if (reduced) { setN(to); return; }
    let raf = 0;
    const start = performance.now() + delay * 1000;
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / (seconds * 1000)));
      setN(Math.round(to * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, seconds, delay, reduced]);
  return n;
}

export function LessonScreen({ name, cards, right, wrong, best, seconds, xp, onClose }: LessonDone & { onClose: () => void }) {
  const answered = right + wrong;
  const perfect = answered > 0 && wrong === 0;
  const tier = lessonTier(right, answered);
  const stars = lessonStars(right, answered);
  const pct = answered ? Math.round((right / answered) * 100) : cards;
  const countFor = 1 + tier * 0.4; // càng đúng nhiều số chạy càng lâu
  const shown = useCountUp(pct, countFor, 1.05);
  const starsAt = 1.05 + countFor;
  const stats = [
    ...(answered ? [['✅', right, 'Đúng ngay'], ['💪', wrong, 'Cần ôn thêm'], ['🔥', best, 'Đúng liên tiếp']] : []),
    ['⏱️', clock(seconds), 'Thời gian'],
  ];
  return (
    <Celebration label={`Hoàn thành bài ${name}`} tier={tier} big={perfect} readyAt={Math.max(2.5, starsAt + 0.3 * stars)} onClose={onClose}>
      <p className="streak-label">{perfect ? 'Hoàn hảo!' : tier >= 3 ? 'Xuất sắc!' : 'Xong bài rồi!'}</p>
      <p className="lesson-name">{name}</p>
      <div className="streak-number" aria-hidden="true"><b className="lesson-count">{answered ? `${shown}%` : shown}</b></div>
      {answered > 0 && (
        <div className="lesson-stars" role="img" aria-label={`${stars} trên 3 sao`}>
          {[0, 1, 2].map(i => <span key={i} className={i < stars ? 'on' : ''} style={{ animationDelay: `${starsAt + i * 0.3}s` }}>★</span>)}
        </div>
      )}
      <p className="lesson-sub">{answered ? `đúng ngay lần đầu (${right}/${answered} thẻ)` : 'thẻ đã xem hết'}</p>
      {xp > 0 && <p className="streak-badge" style={{ animationDelay: `${starsAt}s` }}>+{xp} EXP</p>}
      <dl className="lesson-stats">
        {stats.map(([icon, value, label]) => <div key={label}><dt><span aria-hidden="true">{icon}</span> {label}</dt><dd>{value}</dd></div>)}
      </dl>
      <p className="streak-note"><b>Poko:</b> {perfect ? 'Không sai thẻ nào luôn! Siêu quá 🐧' : tier >= 3 ? 'Gần như hoàn hảo! Sắp chạm 100% rồi 🐧' : wrong ? 'Giỏi lắm! Mấy thẻ sai mình ôn lại sau nhé 🐧' : 'Giỏi lắm! Mình học tiếp nhé 🐧'}</p>
    </Celebration>
  );
}

/** Lên cấp: Poko nhảy từ bậc cũ lên bậc mới, bậc mới sáng đỏ lúc chạm chân. Danh hiệu càng cao càng nhiều hiệu ứng. */
export function LevelScreen({ from, to, bonus, onClose }: LevelUp & { onClose: () => void }) {
  const newTitle = levelBand(from) !== levelBand(to);
  const title = getPlayerLevelInfo(getRequiredXpForLevel(to)).title.replace(/^\S+\s/, ''); // bỏ emoji đầu danh hiệu
  return (
    <Celebration label={`Lên cấp ${to}, ${title}`} tier={levelTier(from, to)} onClose={onClose} above={
      <div className="level-head">
        <p className="streak-label">Lên cấp rồi!</p>
        <p className="level-number"><small>Lv.</small><b>{to}</b></p>
        <p className="level-title">{title}</p>
        {newTitle && <p className="level-new">🏅 Danh hiệu mới</p>}
        {bonus > 0 && <p className="streak-badge">+{bonus} EXP thưởng</p>}
      </div>
    }>
      <div className="level-steps" aria-hidden="true"><span>{from}</span><b>{to}</b><span>{to + 1}</span></div>
    </Celebration>
  );
}

/** Chào nick mới tạo, hoặc chào người học quay lại sau khi đứt chuỗi. */
export function WelcomeScreen({ onClose, ...w }: Welcome & { onClose: () => void }) {
  if (w.kind === 'new') {
    return (
      <Celebration label="Chào mừng bạn tới NihonGo" tier={4} big onClose={onClose}>
        <p className="welcome-ja" lang="ja">ようこそ!</p>
        <p className="streak-label">Chào mừng{w.name ? `, ${w.name}` : ' bạn'}!</p>
        <p className="lesson-sub">Poko sẽ học tiếng Nhật cùng bạn mỗi ngày</p>
        <ul className="welcome-tips">
          <li style={{ animationDelay: '1.45s' }}>🔥 Học mỗi ngày để giữ lửa chuỗi ngày</li>
          <li style={{ animationDelay: '1.65s' }}>⭐ Kiếm EXP để lên cấp và mở danh hiệu mới</li>
          <li style={{ animationDelay: '1.85s' }}>🎯 Mục tiêu mỗi ngày: 50 EXP</li>
        </ul>
        <p className="streak-note"><b>Poko:</b> Mình bắt đầu bài đầu tiên nhé 🐧</p>
      </Celebration>
    );
  }
  return (
    <Celebration label="Mừng bạn trở lại" tier={3} flame onClose={onClose}>
      <p className="welcome-ja" lang="ja">おかえりなさい!</p>
      <p className="streak-label">Mừng bạn trở lại!</p>
      <p className="lesson-sub">{w.away === 1 ? 'Bạn vừa nghỉ 1 ngày' : `Bạn đã nghỉ ${w.away} ngày`}{w.lost > 1 ? `, chuỗi ${w.lost} ngày đã dừng` : ''}</p>
      <p className="streak-badge">Học 1 bài hôm nay để thắp lửa mới</p>
      <p className="streak-note"><b>Poko:</b> Nhớ bạn lắm! Mình học tiếp từ chỗ cũ nhé 🐧</p>
    </Celebration>
  );
}
