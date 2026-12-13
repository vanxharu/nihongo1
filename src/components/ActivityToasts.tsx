import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Crown, TrendingUp, Timer, Ticket, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { LIFETIME } from '../data/vip';
import { activityText, countdownText, type ActivityEvent, type ActivityPromo } from '../data/activity';

const POLL_MS = 45_000, SHOW_MS = 5_000, PROMO_SHOW_MS = 9_000, GAP_MS = 2_500, FIRST_RECENT_MS = 30 * 60_000;
/** Cùng một khuyến mãi nhắc lại tối đa mỗi 15 phút (tính theo phiên trình duyệt). */
const PROMO_EVERY_MS = 15 * 60_000;
const SEEN_KEY = 'activity_seen', PROMO_KEY = 'activity_promo_at';
const readSeen = (): Set<string> => { try { return new Set(JSON.parse(sessionStorage.getItem(SEEN_KEY) || '[]')); } catch { return new Set(); } };
const readPromoAt = (): Record<string, number> => { try { return JSON.parse(sessionStorage.getItem(PROMO_KEY) || '{}') || {}; } catch { return {}; } };
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút trước` : `${Math.round(m / 60)} giờ trước`;
};

type PromoItem =
  | { id: string; kind: 'sale'; percent: number; until: string }
  | { id: string; kind: 'coupon'; code: string; text: string; left: number; expiresAt: string | null };
type Item = ActivityEvent | PromoItem;
const isPromo = (i: Item): i is PromoItem => i.kind === 'sale' || i.kind === 'coupon';

/** Lấy bảng tin công khai: số VIP hiển thị, khuyến mãi đang chạy, sự kiện 24 giờ qua. */
export async function fetchActivityFeed(uid?: string): Promise<{ vipCount: number; showVipCount: boolean; promo?: ActivityPromo; events: ActivityEvent[] } | null> {
  try {
    const r = await fetch(`/api/activity/feed${uid ? `?me=${encodeURIComponent(uid)}` : ''}`);
    const d = await r.json();
    return d?.success ? d : null;
  } catch { return null; }
}

/** Đồng hồ đếm ngược chạy từng giây trong lúc thông báo đang hiện. */
function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
  return <b className="tabular-nums text-amber-300">{countdownText(until, now)}</b>;
}

/**
 * Thông báo nổi góc trên, hiện lần lượt từng cái:
 * - "Minh T*** vừa nâng cấp VIP 1 năm" / "... vừa lên cấp 12"
 * - đếm ngược đợt giảm giá VIP đang chạy (hạn thật admin đặt)
 * - mã coupon admin chọn quảng bá, kèm số suất còn lại thật
 */
export default function ActivityToasts() {
  const { dbUser } = useAuth();
  const uid = dbUser?.uid;
  const lifetime = !!dbUser?.isVip && dbUser?.vipUntil === LIFETIME;
  const [current, setCurrent] = useState<Item | null>(null);
  const queue = useRef<Item[]>([]);
  const seen = useRef<Set<string>>(readSeen());
  const promoAt = useRef<Record<string, number>>(readPromoAt());
  const first = useRef(true);
  const busy = useRef(false);

  const showNext = () => {
    if (busy.current) return;
    const next = queue.current.shift();
    if (!next) return;
    busy.current = true;
    setCurrent(next);
    window.setTimeout(() => { setCurrent(null); window.setTimeout(() => { busy.current = false; showNext(); }, GAP_MS); }, isPromo(next) ? PROMO_SHOW_MS : SHOW_MS);
  };

  useEffect(() => {
    let stop = false;
    const poll = async () => {
      if (document.hidden) return;
      const feed = await fetchActivityFeed(uid);
      if (stop || !feed) return;
      const fresh = feed.events.filter(e => !seen.current.has(e.id) && !e.mine).sort((a, b) => a.at.localeCompare(b.at));
      feed.events.forEach(e => seen.current.add(e.id));
      try { sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seen.current].slice(-100))); } catch { /* ignore */ }
      // Lần đầu mở trang: chỉ nhắc 1 sự kiện gần nhất trong 30 phút qua, không xả cả ngày.
      const pick: Item[] = first.current ? fresh.filter(e => Date.now() - new Date(e.at).getTime() < FIRST_RECENT_MS).slice(-1) : fresh.slice(-5);
      first.current = false;
      // Khuyến mãi: chỉ khi máy chủ báo đang chạy thật; người đã có VIP trọn đời thì không cần.
      const promos: PromoItem[] = [];
      const { sale, coupon } = feed.promo || {};
      if (!lifetime && sale && new Date(sale.until).getTime() > Date.now()) promos.push({ id: `sale:${sale.percent}:${sale.until}`, kind: 'sale', ...sale });
      if (!lifetime && coupon && coupon.left > 0) promos.push({ id: `coupon:${coupon.code}`, kind: 'coupon', ...coupon });
      for (const p of promos) {
        if (Date.now() - (promoAt.current[p.id] || 0) < PROMO_EVERY_MS || queue.current.some(q => q.id === p.id)) continue;
        promoAt.current[p.id] = Date.now();
        pick.push(p);
      }
      try { sessionStorage.setItem(PROMO_KEY, JSON.stringify(promoAt.current)); } catch { /* ignore */ }
      if (pick.length) { queue.current.push(...pick); showNext(); }
    };
    const startId = window.setTimeout(poll, 4_000);
    const id = window.setInterval(poll, POLL_MS);
    return () => { stop = true; window.clearTimeout(startId); window.clearInterval(id); };
  }, [uid, lifetime]);

  const icon = (i: Item) => i.kind === 'vip' ? ['bg-amber-500/20 text-amber-300', <Crown className="w-5 h-5" />]
    : i.kind === 'level' ? ['bg-emerald-500/20 text-emerald-300', <TrendingUp className="w-5 h-5" />]
    : i.kind === 'sale' ? ['bg-rose-500/20 text-rose-300', <Timer className="w-5 h-5" />]
    : ['bg-sky-500/20 text-sky-300', <Ticket className="w-5 h-5" />];

  const body = (i: Item) => {
    if (i.kind === 'sale') return <>
      <span className="block text-xs font-bold leading-snug">Giảm {i.percent}% tất cả gói VIP 🔥</span>
      <span className="block text-[11px] text-amber-100/80">Kết thúc sau <Countdown until={i.until} /> · <Link to="/nang-cap" className="underline font-bold text-amber-200">Xem giá</Link></span>
    </>;
    if (i.kind === 'coupon') return <>
      <span className="block text-xs font-bold leading-snug">Mã <span className="font-black text-sky-200">{i.code}</span>: {i.text}</span>
      <span className="block text-[11px] text-amber-100/80">Chỉ còn <b className="text-amber-300">{i.left.toLocaleString('vi-VN')} suất</b>{i.expiresAt && <> · hết hạn sau <Countdown until={i.expiresAt} /></>} · <Link to={`/nang-cap?ma=${encodeURIComponent(i.code)}`} className="underline font-bold text-amber-200">Dùng ngay</Link></span>
    </>;
    return <>
      <span className="block text-xs font-bold leading-snug">{activityText(i)} {i.kind === 'vip' ? '👑' : '🎉'}</span>
      <span className="block text-[10px] text-amber-100/60">{ago(i.at)}</span>
    </>;
  };

  return (
    <div className="fixed top-3 sm:top-[4.5rem] left-1/2 -translate-x-1/2 sm:left-auto sm:right-6 sm:translate-x-0 z-[118] w-[92%] max-w-[320px] pointer-events-none" aria-live="polite">
      <AnimatePresence>
        {current && (() => { const [tone, ic] = icon(current); return (
          <motion.div key={current.id}
            initial={{ opacity: 0, y: -16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 60 }}
            className="pointer-events-auto flex items-center gap-3 px-3 py-2.5 rounded-2xl shadow-2xl bg-[#1B223C]/95 backdrop-blur border border-[#E89A3C]/50 text-amber-50">
            <span className={`shrink-0 w-9 h-9 rounded-full flex items-center justify-center ${tone}`}>{ic}</span>
            <span className="min-w-0 flex-1">{body(current)}</span>
            <button type="button" aria-label="Đóng thông báo" onClick={() => setCurrent(null)} className="shrink-0 p-1 rounded-lg text-amber-100/60 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
          </motion.div>
        ); })()}
      </AnimatePresence>
    </div>
  );
}
