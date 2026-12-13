import { useEffect, useState } from 'react';
import { BURST_EVENT, type BurstDetail } from '../../utils/answerReward';
import './rewardBurst.css';

type Burst = BurstDetail & { id: number };
let seq = 0;

/** Chữ "+10 EXP" (và "Combo ×5") bay lên rồi mờ dần tại chỗ vừa trả lời đúng. Máy tắt chuyển động thì chỉ hiện rồi tắt. */
export default function RewardBurst() {
  const [bursts, setBursts] = useState<Burst[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<BurstDetail>).detail;
      const id = ++seq;
      const x = Math.min(window.innerWidth - 60, Math.max(60, d.x)), y = Math.max(40, d.y);
      setBursts(list => [...list.slice(-4), { ...d, x, y, id }]);
      setTimeout(() => setBursts(list => list.filter(b => b.id !== id)), 1400);
    };
    window.addEventListener(BURST_EVENT, on);
    return () => window.removeEventListener(BURST_EVENT, on);
  }, []);
  if (!bursts.length) return null;
  return (
    <div className="reward-burst-layer" aria-live="polite">
      {bursts.map(b => (
        <div key={b.id} className="reward-burst" style={{ left: b.x, top: b.y }}>
          {b.xp > 0 && <span className="reward-burst-xp">+{b.xp} EXP</span>}
          {b.combo && <span className="reward-burst-combo">Combo ×5 🔥</span>}
          {b.note && <span className="reward-burst-note">{b.note}</span>}
        </div>
      ))}
    </div>
  );
}
