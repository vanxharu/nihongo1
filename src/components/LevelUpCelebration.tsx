import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { getPlayerLevelInfo, getRequiredXpForLevel } from '../utils/xpSystem';
import { levelBand } from '../utils/celebrate';
import './levelup.css';

type LevelUp = { from: number; to: number; bonus: number };

// Mỗi danh hiệu một màu và bộ hình bay; level càng cao càng nhiều vòng sóng, pháo hoa, sao.
const BANDS = [
  { hue: 140, icons: ['🌱', '🍃', '✨', '🌸'] },
  { hue: 210, icons: ['📘', '✏️', '⭐', '✨'] },
  { hue: 24, icons: ['🎯', '🔥', '⭐', '🎉'] },
  { hue: 268, icons: ['🚀', '🌟', '💫', '✨'] },
  { hue: 48, icons: ['⚡', '💥', '✨', '⭐'] },
  { hue: 38, icons: ['👑', '💎', '🏆', '✨'] },
  { hue: 250, icons: ['🌌', '🪐', '🌠', '💫'] },
];
const CHEERS = [
  ['やった!', 'Tuyệt quá!'], ['すごい!', 'Giỏi ghê!'], ['がんばったね!', 'Bạn đã cố gắng nhiều rồi!'], ['その調子!', 'Cứ thế mà tiến!'],
  ['おめでとう!', 'Chúc mừng bạn!'], ['天才かも!', 'Thiên tài là đây!'], ['最高!', 'Đỉnh nhất luôn!'], ['かっこいい!', 'Ngầu quá đi!'],
];
const AUTO_CLOSE_MS = 7000;

// Hiệu ứng toàn màn hình khi lên level (sự kiện 'nihongo:level-up'). Chạm, Esc hoặc đợi 7 giây để đóng.
export default function LevelUpCelebration() {
  const [info, setInfo] = useState<LevelUp | null>(null);
  const openedAt = useRef(0);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const on = (e: Event) => {
      const d = (e as CustomEvent).detail || {};
      const to = Number(d.to), from = Number(d.from);
      if (!Number.isFinite(to) || to < 2) return;
      clearTimeout(t);
      openedAt.current = Date.now();
      setInfo({ from: Number.isFinite(from) && from < to ? from : to - 1, to, bonus: Math.max(0, Number(d.bonus) || 0) });
      t = setTimeout(() => setInfo(null), AUTO_CLOSE_MS);
    };
    window.addEventListener('nihongo:level-up', on);
    return () => { clearTimeout(t); window.removeEventListener('nihongo:level-up', on); };
  }, []);

  useEffect(() => {
    if (!info) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setInfo(null); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [info]);

  // Cú chạm trả lời câu hỏi dở không được tắt mất màn mừng.
  const close = () => { if (Date.now() - openedAt.current > 1200) setInfo(null); };

  return (
    <AnimatePresence>
      {info && (
        <motion.div key={info.to} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
          <LevelUpScreen {...info} onClose={close} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function LevelUpScreen({ from, to, bonus, onClose }: LevelUp & { onClose: () => void }) {
  const band = levelBand(to);
  const theme = BANDS[band];
  const hue = theme.hue + ((to * 47) % 40) - 20; // mỗi level lệch màu một chút
  const lv = levelMeta(to);
  const newTitle = levelBand(from) !== band;
  const [ja, vi] = CHEERS[to % CHEERS.length];
  const bursts = 16 + band * 4 + (to % 4) * 2;
  const rings = 1 + Math.min(4, Math.ceil(band / 2) + (to % 2));
  const fireworks = band >= 2 ? band - 1 + (newTitle ? 2 : 0) : newTitle ? 1 : 0;

  return (
    <div role="status" aria-live="polite" className="lvup" data-band={band} onClick={onClose}
      style={{ '--h': hue, '--ray': `${8 + (to % 5) * 2}deg`, '--dir': to % 2 ? 'normal' : 'reverse' } as React.CSSProperties}>
      {band === 6 && <div className="lvup-aurora" aria-hidden="true" />}
      <div className="lvup-rays" aria-hidden="true" />
      {band >= 3 && <div className="lvup-rays is-back" aria-hidden="true" />}
      {band >= 4 && Array.from({ length: 30 }, (_, i) => (
        <i key={`s${i}`} className="lvup-star" aria-hidden="true"
          style={{ left: `${(i * 37 + to * 11) % 100}%`, top: `${(i * 53 + to * 7) % 100}%`, animationDelay: `${(i % 10) * 0.25}s` }} />
      ))}
      {Array.from({ length: rings }, (_, i) => (
        <i key={`r${i}`} className="lvup-ring" aria-hidden="true" style={{ animationDelay: `${0.2 + i * 0.35}s` }} />
      ))}
      {Array.from({ length: bursts }, (_, i) => {
        const a = (i / bursts) * 2 * Math.PI, r = 150 + (i % 3) * 70;
        return (
          <span key={`b${i}`} className="lvup-burst" aria-hidden="true"
            style={{ '--x': `${Math.cos(a) * r}px`, '--y': `${Math.sin(a) * r - 30}px`, '--r': `${(i % 2 ? 1 : -1) * 180}deg`, animationDelay: `${0.25 + (i % 3) * 0.08}s` } as React.CSSProperties}>
            {theme.icons[i % theme.icons.length]}
          </span>
        );
      })}
      {Array.from({ length: fireworks }, (_, f) => (
        <span key={`f${f}`} className="lvup-firework" aria-hidden="true" style={{ left: `${15 + ((f * 41 + to * 13) % 70)}%`, top: `${12 + ((f * 29 + to * 5) % 45)}%` }}>
          {Array.from({ length: 12 }, (_, i) => {
            const a = (i / 12) * 2 * Math.PI;
            return <i key={i} style={{ '--x': `${Math.cos(a) * 70}px`, '--y': `${Math.sin(a) * 70}px`, '--d': f * 50, animationDelay: `${1.1 + f * 0.55}s`, animationIterationCount: band === 6 ? 'infinite' : 1 } as React.CSSProperties} />;
          })}
        </span>
      ))}

      <div className="lvup-badge" aria-hidden="true"><span>{lv.badge}</span></div>
      <p className="lvup-kicker">Lên cấp!</p>
      <div className="lvup-level" aria-label={`Level ${to}`}>
        <small>Lv.</small>
        <span className="new">{to}</span>
        <span className="old" aria-hidden="true">{from}</span>
      </div>
      <p className="lvup-title">{lv.title}</p>
      {newTitle && <p className="lvup-new-title">🏅 DANH HIỆU MỚI</p>}
      <p className="lvup-cheer"><b lang="ja">{ja}</b> {vi}{bonus > 0 ? ` · +${bonus} EXP thưởng` : ''} 🐧</p>
      <p className="lvup-hint">Chạm để tiếp tục</p>
    </div>
  );
}

function levelMeta(level: number) {
  const { title, badge } = getPlayerLevelInfo(getRequiredXpForLevel(level));
  return { title: title.replace(/^\S+\s/, ''), badge }; // bỏ emoji đầu tiêu đề vì đã hiện to ở trên
}
