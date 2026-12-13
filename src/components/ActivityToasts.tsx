import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Crown, TrendingUp, X, Medal, TrendingDown } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { activityText, overtakeText, type ActivityEvent, type OvertakeAlert } from '../data/activity';

/** Thông báo riêng cho người đang xem (bị vượt mặt trên bảng xếp hạng). */
type PersonalToast = { id: string; at: string; kind: 'overtaken'; text: string };
type Toast = ActivityEvent | PersonalToast;
const toastText = (t: Toast) => (t.kind === 'overtaken' ? t.text : activityText(t));
const ICON: Record<Toast['kind'], [React.ComponentType<{ className?: string }>, string, string]> = {
  vip: [Crown, 'bg-amber-500/20 text-amber-300', '👑'],
  level: [TrendingUp, 'bg-emerald-500/20 text-emerald-300', '🎉'],
  rank: [Medal, 'bg-yellow-500/20 text-yellow-300', '🏆'],
  overtaken: [TrendingDown, 'bg-rose-500/20 text-rose-300', '💪'],
};

async function fetchOvertake(): Promise<OvertakeAlert | null> {
  try { const r = await fetch('/api/user/alerts'); const d = await r.json(); return d?.success ? d.overtaken : null; } catch { return null; }
}

const POLL_MS = 45_000, SHOW_MS = 5_000, GAP_MS = 2_500, FIRST_RECENT_MS = 30 * 60_000;
const SEEN_KEY = 'activity_seen';
const readSeen = (): Set<string> => { try { return new Set(JSON.parse(sessionStorage.getItem(SEEN_KEY) || '[]')); } catch { return new Set(); } };
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút trước` : `${Math.round(m / 60)} giờ trước`;
};

/** Lấy bảng tin công khai: số VIP hiển thị + sự kiện 24 giờ qua. */
export async function fetchActivityFeed(uid?: string): Promise<{ vipCount: number; showVipCount: boolean; events: ActivityEvent[] } | null> {
  try {
    const r = await fetch(`/api/activity/feed${uid ? `?me=${encodeURIComponent(uid)}` : ''}`);
    const d = await r.json();
    return d?.success ? d : null;
  } catch { return null; }
}

/** Thông báo nổi "Minh T*** vừa nâng cấp VIP 1 năm" / "... vừa lên cấp 12". Hiện lần lượt từng cái, góc trên. */
export default function ActivityToasts() {
  const { dbUser } = useAuth();
  const uid = dbUser?.uid;
  const [current, setCurrent] = useState<Toast | null>(null);
  const queue = useRef<Toast[]>([]);
  const seen = useRef<Set<string>>(readSeen());
  const first = useRef(true);
  const busy = useRef(false);

  const showNext = () => {
    if (busy.current) return;
    const next = queue.current.shift();
    if (!next) return;
    busy.current = true;
    setCurrent(next);
    window.setTimeout(() => { setCurrent(null); window.setTimeout(() => { busy.current = false; showNext(); }, GAP_MS); }, SHOW_MS);
  };

  useEffect(() => {
    let stop = false;
    const poll = async () => {
      if (document.hidden) return;
      const feed = await fetchActivityFeed(uid);
      // Bị vượt mặt: ưu tiên hiện trước các tin chung.
      const mine = uid ? await fetchOvertake() : null;
      if (!stop && mine) { queue.current.unshift({ id: `overtaken-${mine.at}`, at: mine.at, kind: 'overtaken', text: `${overtakeText(mine)}. Học thêm để giành lại nhé!` }); showNext(); }
      if (stop || !feed) return;
      const fresh = feed.events.filter(e => !seen.current.has(e.id) && !e.mine).sort((a, b) => a.at.localeCompare(b.at));
      feed.events.forEach(e => seen.current.add(e.id));
      try { sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seen.current].slice(-100))); } catch { /* ignore */ }
      // Lần đầu mở trang: chỉ nhắc 1 sự kiện gần nhất trong 30 phút qua, không xả cả ngày.
      const pick = first.current ? fresh.filter(e => Date.now() - new Date(e.at).getTime() < FIRST_RECENT_MS).slice(-1) : fresh.slice(-5);
      first.current = false;
      if (pick.length) { queue.current.push(...pick); showNext(); }
    };
    const startId = window.setTimeout(poll, 4_000);
    const id = window.setInterval(poll, POLL_MS);
    return () => { stop = true; window.clearTimeout(startId); window.clearInterval(id); };
  }, [uid]);

  return (
    <div className="fixed top-3 sm:top-[4.5rem] left-1/2 -translate-x-1/2 sm:left-auto sm:right-6 sm:translate-x-0 z-[118] w-[92%] max-w-[320px] pointer-events-none" aria-live="polite">
      <AnimatePresence>
        {current && (
          <motion.div key={current.id}
            initial={{ opacity: 0, y: -16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 60 }}
            className="pointer-events-auto flex items-center gap-3 px-3 py-2.5 rounded-2xl shadow-2xl bg-[#1B223C]/95 backdrop-blur border border-[#E89A3C]/50 text-amber-50">
            {(() => { const [Icon, cls] = ICON[current.kind]; return <span className={`shrink-0 w-9 h-9 rounded-full flex items-center justify-center ${cls}`}><Icon className="w-5 h-5" /></span>; })()}
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold leading-snug">{toastText(current)} {ICON[current.kind][2]}</span>
              <span className="block text-[10px] text-amber-100/60">{ago(current.at)}</span>
            </span>
            <button type="button" aria-label="Đóng thông báo" onClick={() => setCurrent(null)} className="shrink-0 p-1 rounded-lg text-amber-100/60 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
