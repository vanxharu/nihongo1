import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Crown, TrendingUp, X, Medal, TrendingDown, Timer, Ticket } from 'lucide-react';
import { LIFETIME } from '../data/vip';
import { useAuth } from '../contexts/AuthContext';
import { activityText, overtakeText, countdownText, type ActivityEvent, type ActivityPromo, type OvertakeAlert } from '../data/activity';

/** Thông báo riêng cho người đang xem (bị vượt mặt trên bảng xếp hạng). */
type PersonalToast = { id: string; at: string; kind: 'overtaken'; text: string };
/** Khuyến mãi đang chạy thật: đếm ngược đợt giảm giá, mã coupon còn suất. */
type PromoToast =
  | { id: string; at: string; kind: 'sale'; percent: number; until: string }
  | { id: string; at: string; kind: 'coupon'; code: string; text: string; left: number; expiresAt: string | null };
type Toast = ActivityEvent | PersonalToast | PromoToast;
const isPromo = (t: Toast): t is PromoToast => t.kind === 'sale' || t.kind === 'coupon';
const toastText = (t: ActivityEvent | PersonalToast) => (t.kind === 'overtaken' ? t.text : activityText(t));
const ICON: Record<Toast['kind'], [React.ComponentType<{ className?: string }>, string, string]> = {
  vip: [Crown, 'bg-amber-500/20 text-amber-300', '👑'],
  level: [TrendingUp, 'bg-emerald-500/20 text-emerald-300', '🎉'],
  rank: [Medal, 'bg-yellow-500/20 text-yellow-300', '🏆'],
  overtaken: [TrendingDown, 'bg-rose-500/20 text-rose-300', '💪'],
  sale: [Timer, 'bg-rose-500/20 text-rose-300', '🔥'],
  coupon: [Ticket, 'bg-sky-500/20 text-sky-300', '🎟️'],
};

async function fetchOvertake(): Promise<OvertakeAlert | null> {
  try { const r = await fetch('/api/user/alerts'); const d = await r.json(); return d?.success ? d.overtaken : null; } catch { return null; }
}

const POLL_MS = 45_000, SHOW_MS = 5_000, PROMO_SHOW_MS = 9_000, GAP_MS = 2_500, FIRST_RECENT_MS = 30 * 60_000;
/** Cùng một khuyến mãi nhắc lại tối đa mỗi 15 phút (tính theo phiên trình duyệt). */
const PROMO_EVERY_MS = 15 * 60_000;
const SEEN_KEY = 'activity_seen', PROMO_KEY = 'activity_promo_at';
const readSeen = (): Set<string> => { try { return new Set(JSON.parse(sessionStorage.getItem(SEEN_KEY) || '[]')); } catch { return new Set(); } };
const readPromoAt = (): Record<string, number> => { try { return JSON.parse(sessionStorage.getItem(PROMO_KEY) || '{}') || {}; } catch { return {}; } };

/** Đồng hồ đếm ngược chạy từng giây trong lúc thông báo đang hiện. */
function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
  return <b className="tabular-nums text-amber-300">{countdownText(until, now)}</b>;
}
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  return m < 1 ? 'vừa xong' : m < 60 ? `${m} phút trước` : `${Math.round(m / 60)} giờ trước`;
};

/** Lấy bảng tin công khai: số VIP hiển thị, khuyến mãi đang chạy, sự kiện 24 giờ qua. */
export async function fetchActivityFeed(uid?: string): Promise<{ vipCount: number; showVipCount: boolean; promo?: ActivityPromo; events: ActivityEvent[] } | null> {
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
  const lifetime = !!dbUser?.isVip && dbUser?.vipUntil === LIFETIME;
  const [current, setCurrent] = useState<Toast | null>(null);
  const queue = useRef<Toast[]>([]);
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
      // Bị vượt mặt: ưu tiên hiện trước các tin chung.
      const mine = uid ? await fetchOvertake() : null;
      if (!stop && mine) { queue.current.unshift({ id: `overtaken-${mine.at}`, at: mine.at, kind: 'overtaken', text: `${overtakeText(mine)}. Học thêm để giành lại nhé!` }); showNext(); }
      if (stop || !feed) return;
      const fresh = feed.events.filter(e => !seen.current.has(e.id) && !e.mine).sort((a, b) => a.at.localeCompare(b.at));
      feed.events.forEach(e => seen.current.add(e.id));
      try { sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seen.current].slice(-100))); } catch { /* ignore */ }
      // Lần đầu mở trang: chỉ nhắc 1 sự kiện gần nhất trong 30 phút qua, không xả cả ngày.
      const pick: Toast[] = first.current ? fresh.filter(e => Date.now() - new Date(e.at).getTime() < FIRST_RECENT_MS).slice(-1) : fresh.slice(-5);
      first.current = false;
      // Khuyến mãi: chỉ khi máy chủ báo đang chạy thật; người đã có VIP trọn đời thì không cần.
      const { sale, coupon } = feed.promo || {};
      const promos: PromoToast[] = [];
      const at = new Date().toISOString();
      if (!lifetime && sale && new Date(sale.until).getTime() > Date.now()) promos.push({ id: `sale:${sale.percent}:${sale.until}`, at, kind: 'sale', ...sale });
      if (!lifetime && coupon && coupon.left > 0) promos.push({ id: `coupon:${coupon.code}`, at, kind: 'coupon', ...coupon });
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

  return (
    <div className="fixed top-3 sm:top-[4.5rem] left-1/2 -translate-x-1/2 sm:left-auto sm:right-6 sm:translate-x-0 z-[118] w-[92%] max-w-[320px] pointer-events-none" aria-live="polite">
      <AnimatePresence>
        {current && (
          <motion.div key={current.id}
            initial={{ opacity: 0, y: -16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 60 }}
            className="pointer-events-auto flex items-center gap-3 px-3 py-2.5 rounded-2xl shadow-2xl bg-[#1B223C]/95 backdrop-blur border border-[#E89A3C]/50 text-amber-50">
            {(() => { const [Icon, cls] = ICON[current.kind]; return <span className={`shrink-0 w-9 h-9 rounded-full flex items-center justify-center ${cls}`}><Icon className="w-5 h-5" /></span>; })()}
            <span className="min-w-0 flex-1">
              {current.kind === 'sale' ? <>
                <span className="block text-xs font-bold leading-snug">Giảm {current.percent}% tất cả gói VIP {ICON.sale[2]}</span>
                <span className="block text-[11px] text-amber-100/80">Kết thúc sau <Countdown until={current.until} /> · <Link to="/nang-cap" className="underline font-bold text-amber-200">Xem giá</Link></span>
              </> : current.kind === 'coupon' ? <>
                <span className="block text-xs font-bold leading-snug">Mã <span className="font-black text-sky-200">{current.code}</span>: {current.text}</span>
                <span className="block text-[11px] text-amber-100/80">Chỉ còn <b className="text-amber-300">{current.left.toLocaleString('vi-VN')} suất</b>{current.expiresAt && <> · hết hạn sau <Countdown until={current.expiresAt} /></>} · <Link to={`/nang-cap?ma=${encodeURIComponent(current.code)}`} className="underline font-bold text-amber-200">Dùng ngay</Link></span>
              </> : <>
                <span className="block text-xs font-bold leading-snug">{toastText(current)} {ICON[current.kind][2]}</span>
                <span className="block text-[10px] text-amber-100/60">{ago(current.at)}</span>
              </>}
            </span>
            <button type="button" aria-label="Đóng thông báo" onClick={() => setCurrent(null)} className="shrink-0 p-1 rounded-lg text-amber-100/60 hover:text-white cursor-pointer"><X className="w-4 h-4" /></button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
