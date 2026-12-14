import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, MessageCircle, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import UserAvatar from './UserAvatar';
import { timeAgo } from '../data/announcements';
import { type UserNotification, notificationPath } from '../data/userNotifications';
import { fetchNotifications, markNotificationsRead } from './announcements/api';

const POLL_MS = 60_000;

/** Chuông thông báo kiểu Facebook: chấm đỏ đếm số chưa đọc, bấm mở danh sách, bấm một mục thì tới đúng bình luận. */
export default function NotificationBell({ className = '' }: { className?: string }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [list, setList] = useState<UserNotification[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (!user) return;
    const r = await fetchNotifications();
    if (r.success) { setList(r.notifications || []); setUnread(r.unread || 0); }
  }, [user?.uid]);

  useEffect(() => {
    if (!user) { setList(null); setUnread(0); return; }
    void load();
    const tick = () => { if (document.visibilityState === 'visible') void load(); };
    const t = window.setInterval(tick, POLL_MS);
    window.addEventListener('focus', tick);
    return () => { window.clearInterval(t); window.removeEventListener('focus', tick); };
  }, [user?.uid, load]);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent | TouchEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('touchstart', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('touchstart', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  if (!user) return null;

  const go = (n: UserNotification) => {
    setOpen(false);
    if (!n.read) {
      setList(l => l && l.map(x => x.id === n.id ? { ...x, read: true } : x));
      setUnread(u => Math.max(0, u - 1));
      void markNotificationsRead(n.id);
    }
    navigate(notificationPath(n));
  };
  const readAll = () => {
    setList(l => l && l.map(x => ({ ...x, read: true })));
    setUnread(0);
    void markNotificationsRead();
  };

  return (
    <div ref={box} className={`relative ${className}`}>
      <button type="button" onClick={() => { setOpen(o => !o); if (!open) void load(); }}
        aria-label={unread ? `Thông báo, ${unread} chưa đọc` : 'Thông báo'} aria-expanded={open} title="Thông báo"
        className={`relative flex items-center justify-center w-8 h-8 rounded-full cursor-pointer transition-colors ${open ? 'bg-[#E89A3C]/20 text-[#E89A3C]' : 'text-slate-300 hover:text-white hover:bg-white/10'}`}>
        <Bell className="w-[18px] h-[18px]" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#e5383b] text-[10px] font-black leading-[18px] text-center ring-2 ring-[#0F1424]" style={{ color: "#fff" }}>
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div role="dialog" aria-label="Thông báo"
          className="fixed left-3 right-3 top-16 xl:absolute xl:left-auto xl:right-0 xl:top-full xl:mt-2 z-[70] xl:w-[22rem] rounded-2xl border border-[var(--ui-line)] bg-[var(--ui-surface)] text-[var(--ui-ink)] shadow-2xl overflow-hidden">
          <div className="flex items-center justify-between px-4 pt-3 pb-2">
            <h3 className="font-black text-base">Thông báo</h3>
            {unread > 0 && (
              <button type="button" onClick={readAll} className="inline-flex items-center gap-1 text-xs font-semibold text-[#E89A3C] hover:underline cursor-pointer">
                <CheckCheck className="w-3.5 h-3.5" />Đánh dấu đã đọc
              </button>
            )}
          </div>
          <ul className="max-h-[60vh] overflow-y-auto pb-2">
            {list === null && <li className="px-4 py-6 text-center text-xs text-[var(--ui-muted)]">Đang tải…</li>}
            {list && !list.length && (
              <li className="px-4 py-8 text-center">
                <Bell className="w-8 h-8 mx-auto text-[var(--ui-muted)] opacity-50" />
                <p className="mt-2 text-sm font-semibold">Chưa có thông báo nào</p>
                <p className="text-xs text-[var(--ui-muted)]">Khi có người trả lời bình luận của bạn, thông báo sẽ hiện ở đây.</p>
              </li>
            )}
            {list?.map(n => (
              <li key={n.id}>
                <button type="button" onClick={() => go(n)}
                  className={`w-[calc(100%-1rem)] mx-2 flex items-start gap-3 px-2.5 py-2.5 text-left rounded-xl hover:bg-[var(--ui-soft)] cursor-pointer ${n.read ? '' : 'bg-[#E89A3C]/10'}`}>
                  <span className="relative shrink-0">
                    <UserAvatar avatar={n.fromAvatar} name={n.fromName} className={`w-11 h-11 rounded-full ${n.fromAdmin ? 'ring-2 ring-[#f5b301]' : ''}`} />
                    <span style={{ color: '#fff' }} className={`absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full flex items-center justify-center ring-2 ring-[var(--ui-surface)] ${n.fromAdmin ? 'bg-[#e5383b]' : 'bg-[#2a9d8f]'}`}>
                      {n.fromAdmin ? <ShieldCheck className="w-3 h-3" /> : <MessageCircle className="w-3 h-3" />}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] leading-snug">
                      <b>{n.fromName}</b>{n.fromAdmin && <span className="ml-1 align-middle rounded-full bg-[#e5383b] px-1.5 py-px text-[9px] font-black" style={{ color: "#fff" }}>ADMIN</span>}
                      {' '}đã trả lời bình luận của bạn trong <b>{n.annTitle}</b>: “{n.text.length > 90 ? `${n.text.slice(0, 90)}…` : n.text}”
                    </span>
                    <span className={`block mt-0.5 text-[11px] ${n.read ? 'text-[var(--ui-muted)]' : 'text-[#E89A3C] font-bold'}`}>{timeAgo(n.at)}</span>
                  </span>
                  {!n.read && <span className="shrink-0 self-center w-2.5 h-2.5 rounded-full bg-[#E89A3C]" aria-label="Chưa đọc" />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
