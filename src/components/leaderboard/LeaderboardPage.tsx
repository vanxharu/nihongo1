import React, { useCallback, useEffect, useState } from 'react';
import { Crown, Flame, Gift, EyeOff, Eye, Medal, RefreshCw } from 'lucide-react';
import SlidingTabs from '../ui/SlidingTabs';
import UserAvatar from '../UserAvatar';
import type { UserProfile } from '../../types';
import {
  BOARD_TABS, BOARD_TAB_LABEL, lastSeenText, badgeIcon, badgeLabel, type BoardEntry, type BoardTab,
} from '../../data/leaderboard';
import { SHOP_ITEMS } from '../../data/shop';
import { openShop } from '../shop/YenShop';

/** Thưởng của kỳ vừa chốt. Bản cũ (trước khi đổi sang đồ trang trí) có points / vipDays. */
interface Reward { kind: 'week' | 'month'; period: string; rank: number; frame?: string; points?: number; vipDays?: number; seen?: boolean }
interface BoardResponse {
  tab: BoardTab; period: string | null; endsAt: string | null;
  /** Tên khung thưởng cho top 1/2/3 mỗi kỳ. */
  rewards: { week: string[]; month: string[] };
  leaderboard: BoardEntry[];
  me: { score: number; rank: number | null; hidden: boolean; reward: Reward | null } | null;
}

const MEDAL = ['🥇', '🥈', '🥉'];
const unit = (tab: BoardTab) => (tab === 'streak' ? 'ngày' : 'EXP');
const fmt = (n: number) => n.toLocaleString('vi-VN');

function countdown(endsAt: string | null) {
  if (!endsAt) return '';
  const ms = new Date(endsAt).getTime() - Date.now();
  if (ms <= 0) return 'đang chốt kết quả';
  const h = Math.floor(ms / 3_600_000);
  return h >= 24 ? `còn ${Math.floor(h / 24)} ngày ${h % 24} giờ` : `còn ${h} giờ ${Math.floor((ms % 3_600_000) / 60_000)} phút`;
}

function rewardLine(tab: BoardTab) {
  if (tab === 'week' || tab === 'month') return `Top 1-3 cuối ${tab === 'week' ? 'tuần' : 'tháng'} nhận khung avatar vàng/bạc/đồng${tab === 'month' ? ' có viền sáng' : ''} và huy hiệu, giữ mãi`;
  return 'Top 1-3 có huy hiệu vàng, bạc, đồng';
}

export default function LeaderboardPage({ userProfile, onOpenAuth }: { userProfile?: UserProfile | null; onOpenAuth?: () => void }) {
  const [tab, setTab] = useState<BoardTab>('week');
  const [data, setData] = useState<BoardResponse | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const signedIn = !!userProfile?.uid;

  const load = useCallback(async (t: BoardTab) => {
    setError('');
    try {
      const r = await fetch(`/api/leaderboard?tab=${t}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.success) throw new Error(j.error || 'Không tải được bảng xếp hạng.');
      setData(j);
    } catch (e: any) { setError(e?.message || 'Không tải được bảng xếp hạng.'); }
  }, []);
  useEffect(() => { void load(tab); }, [tab, load, userProfile?.uid]);

  const toggleHidden = async () => {
    if (!data?.me) return;
    setBusy(true);
    try {
      await fetch('/api/leaderboard/visibility', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ hidden: !data.me.hidden }) });
      await load(tab);
    } finally { setBusy(false); }
  };
  const dismissReward = () => {
    void fetch('/api/leaderboard/reward-seen', { method: 'POST' });
    setData(d => (d?.me?.reward ? { ...d, me: { ...d.me, reward: { ...d.me.reward, seen: true } } } : d));
  };

  const board = data?.tab === tab ? data.leaderboard : [];
  const reward = data?.me?.reward && !data.me.reward.seen ? data.me.reward : null;

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-5 text-[color:var(--ui-ink)]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black flex items-center gap-2"><Medal className="w-6 h-6 text-yellow-400" /> Bảng xếp hạng</h1>
          <p className="text-sm text-[color:var(--ui-muted)]">{rewardLine(tab)}{data?.endsAt ? ` · ${countdown(data.endsAt)}` : ''}</p>
        </div>
        <SlidingTabs<BoardTab> id="leaderboard" value={tab} onChange={setTab} items={BOARD_TABS.map(t => [t, BOARD_TAB_LABEL[t]] as [BoardTab, string])} />
      </header>

      {reward && (
        <div role="status" className="rounded-2xl p-4 flex items-start gap-3 border border-yellow-400/40 bg-yellow-400/10">
          <Gift className="w-6 h-6 text-yellow-500 shrink-0" />
          <div className="flex-1 text-sm">
            <p className="font-bold">Chúc mừng! Bạn đạt hạng {reward.rank} {reward.kind === 'week' ? 'tuần' : 'tháng'} {reward.period}.</p>
            <p className="text-[color:var(--ui-muted)]">{reward.frame
              ? <>Bạn nhận khung avatar <b>{SHOP_ITEMS.find(i => i.id === reward.frame)?.name}</b> và huy hiệu <b>{badgeIcon(reward.rank)} {badgeLabel(reward)}</b> (xem ở trang Cá nhân). <button type="button" onClick={openShop} className="font-bold underline text-[color:var(--ui-accent)]">Đổi khung</button></>
              : reward.points ? `Đã cộng ${fmt(reward.points)} EXP vào tài khoản.` : `Đã cộng ${reward.vipDays} ngày VIP.`}</p>
          </div>
          <button type="button" onClick={dismissReward} className="text-xs font-bold px-3 py-1.5 rounded-full bg-[color:var(--ui-accent)] text-[color:var(--ui-on-primary)]">Tuyệt!</button>
        </div>
      )}

      {error && (
        <div className="rounded-2xl p-4 text-sm border border-[color:var(--ui-line)] flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => load(tab)} className="inline-flex items-center gap-1 font-bold text-[color:var(--ui-accent)]"><RefreshCw className="w-4 h-4" /> Thử lại</button>
        </div>
      )}

      {!error && data && board.length === 0 && (
        <p className="text-center py-12 text-[color:var(--ui-muted)]">Chưa có ai trên bảng {BOARD_TAB_LABEL[tab].toLowerCase()}. Học một bài để là người đầu tiên!</p>
      )}

      <ol className="space-y-2" aria-label={`Bảng xếp hạng ${BOARD_TAB_LABEL[tab]}`}>
        {board.map(e => {
          const mine = e.id === userProfile?.uid;
          const seen = lastSeenText(e.lastSeenAt);
          return (
            <li key={e.id} className={`flex items-center gap-3 p-3 rounded-2xl border ${mine ? 'border-[color:var(--ui-accent)] bg-[color:var(--ui-tint)]' : 'border-[color:var(--ui-line)] bg-[color:var(--ui-surface)]'} ${e.rank <= 3 ? 'shadow-sm' : ''}`}>
              <span className="w-8 text-center font-black text-lg shrink-0">{e.rank <= 3 ? MEDAL[e.rank - 1] : e.rank}</span>
              <UserAvatar avatar={e.avatar} name={e.name} className={`w-10 h-10 rounded-full bg-[color:var(--ui-soft)] shrink-0 ${e.frame ? `lb-frame-${e.frame}` : ''}`} fallbackEmoji="🎓" />
              <div className="flex-1 min-w-0">
                <p className="font-bold truncate flex items-center gap-1.5">
                  {e.name}{mine && <span className="text-xs text-[color:var(--ui-accent)]">(bạn)</span>}
                  {e.isVip && <Crown className="w-4 h-4 text-amber-400 shrink-0" aria-label="VIP" />}
                  {!!e.badges && <span className="text-[11px] font-bold shrink-0 text-yellow-700 dark:text-yellow-300" title={`${e.badges} huy hiệu bảng xếp hạng`} aria-label={`${e.badges} huy hiệu bảng xếp hạng`}>🏅{e.badges > 1 ? `×${e.badges}` : ''}</span>}
                </p>
                <p className="text-xs text-[color:var(--ui-muted)] truncate">
                  {e.level}
                  {e.badge && <> · <span className="text-yellow-600 dark:text-yellow-400 font-semibold">{e.badge}</span></>}
                  {' · '}<span className={seen === 'Đang online' ? 'text-[color:var(--ui-success)] font-semibold' : ''}>{seen === 'Đang online' ? '● Đang online' : `Online ${seen}`}</span>
                </p>
              </div>
              <span className="text-right shrink-0">
                <span className="font-black tabular-nums flex items-center gap-1 justify-end">{tab === 'streak' && <Flame className="w-4 h-4 text-orange-500" />}{fmt(e.score)}</span>
                <span className="text-[10px] text-[color:var(--ui-muted)]">{unit(tab)}</span>
              </span>
            </li>
          );
        })}
      </ol>

      <footer className="[@media(min-height:500px)]:sticky bottom-20 md:bottom-4 rounded-2xl p-3 border border-[color:var(--ui-line)] bg-[color:var(--ui-surface)] flex flex-wrap items-center justify-between gap-2 text-sm shadow-lg">
        {!signedIn ? (
          <>
            <span>Đăng nhập để lên bảng và nhận thưởng top.</span>
            {onOpenAuth && <button type="button" onClick={onOpenAuth} className="font-bold px-3 py-1.5 rounded-full bg-[color:var(--ui-accent)] text-[color:var(--ui-on-primary)]">Đăng nhập</button>}
          </>
        ) : data?.me ? (
          <>
            <span>
              {data.me.hidden ? 'Bạn đang ẩn khỏi bảng xếp hạng (không nhận thưởng top).' : <>Hạng của bạn: <b>{data.me.rank ? `#${data.me.rank}` : 'chưa có'}</b> · {fmt(data.me.score)} {unit(tab)}</>}
            </span>
            <button type="button" disabled={busy} onClick={toggleHidden} className="inline-flex items-center gap-1 text-xs font-bold text-[color:var(--ui-muted)] hover:text-[color:var(--ui-ink)] disabled:opacity-50">
              {data.me.hidden ? <><Eye className="w-4 h-4" /> Hiện lại tên tôi</> : <><EyeOff className="w-4 h-4" /> Ẩn tôi khỏi bảng</>}
            </button>
          </>
        ) : <span className="text-[color:var(--ui-muted)]">Đang tải hạng của bạn…</span>}
      </footer>
    </div>
  );
}
