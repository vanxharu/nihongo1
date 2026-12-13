import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { getPlayerLevelInfo, getRequiredXpForLevel } from '../utils/xpSystem';

type LevelUp = { from: number; to: number; bonus: number };

// Hiệu ứng toàn màn hình khi lên level (sự kiện 'nihongo:level-up'), cùng kiểu với StreakCelebration.
export default function LevelUpCelebration() {
  const [info, setInfo] = useState<LevelUp | null>(null);
  const [shown, setShown] = useState(0);
  const reduced = useReducedMotion();

  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail || {};
      const to = Number(d.to), from = Number(d.from);
      if (!Number.isFinite(to) || to < 2) return;
      const start = Number.isFinite(from) && from < to ? from : to - 1;
      clearTimeout(t);
      setShown(start);
      setInfo({ from: start, to, bonus: Math.max(0, Number(d.bonus) || 0) });
      setTimeout(() => setShown(to), 700); // số nhảy từ level cũ lên level mới
      t = setTimeout(() => setInfo(null), 3800);
    };
    window.addEventListener('nihongo:level-up', on);
    return () => { clearTimeout(t); window.removeEventListener('nihongo:level-up', on); };
  }, []);

  const lv = info ? levelMeta(info.to) : null;

  return (
    <AnimatePresence>
      {info && lv && (
        <motion.div
          role="status" aria-live="polite"
          className="fixed inset-0 z-[300] flex flex-col items-center justify-center bg-[#0b1020]/90 backdrop-blur-sm cursor-pointer px-6 text-center"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={() => setInfo(null)}
        >
          {!reduced && Array.from({ length: 20 }, (_, i) => (
            <motion.span key={i} aria-hidden="true" className="absolute text-2xl"
              style={{ left: '50%', top: '42%' }}
              initial={{ x: 0, y: 0, opacity: 1, scale: 0.4 }}
              animate={{ x: Math.cos((i / 20) * 6.283) * (150 + (i % 3) * 60), y: Math.sin((i / 20) * 6.283) * (150 + (i % 3) * 60) - 40, opacity: 0, scale: 1.2 }}
              transition={{ duration: 1.5, delay: 0.25, ease: 'easeOut' }}>
              {['⭐', '✨', '🎉', '🍡'][i % 4]}
            </motion.span>
          ))}
          <motion.div
            className="text-[110px] sm:text-[140px] leading-none select-none"
            initial={{ scale: 0, rotate: -12 }}
            animate={reduced ? { scale: 1 } : { scale: [0, 1.35, 1], rotate: [-12, 6, 0] }}
            transition={{ duration: 0.8, ease: 'easeOut' }}
          >
            <motion.span className="inline-block" animate={reduced ? undefined : { y: [0, -8, 0] }} transition={{ repeat: Infinity, duration: 1.2, delay: 0.8 }}>{lv.badge}</motion.span>
          </motion.div>
          <motion.p className="mt-3 text-lg font-black uppercase tracking-[0.3em] text-emerald-300" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 }}>
            Lên cấp!
          </motion.p>
          <div className="relative h-24 overflow-hidden text-7xl sm:text-8xl font-black text-amber-300 tabular-nums flex items-center gap-2">
            <span className="text-4xl sm:text-5xl text-amber-200/80">Lv.</span>
            <AnimatePresence mode="popLayout">
              <motion.span key={shown} className="inline-block" initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -80, opacity: 0 }} transition={{ duration: 0.4 }}>
                {shown}
              </motion.span>
            </AnimatePresence>
          </div>
          <motion.p className="mt-2 text-xl font-bold text-white" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.5 }}>
            {lv.title}
          </motion.p>
          <motion.p className="mt-1 text-sm text-slate-300" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }}>
            {info.bonus > 0 ? `+${info.bonus} EXP thưởng · ` : ''}Poko mở tiệc mochi 🐧
          </motion.p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function levelMeta(level: number) {
  const { title, badge } = getPlayerLevelInfo(getRequiredXpForLevel(level));
  return { title: title.replace(/^\S+\s/, ''), badge }; // bỏ emoji đầu tiêu đề vì đã hiện to ở trên
}
