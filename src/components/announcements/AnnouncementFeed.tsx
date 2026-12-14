import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Megaphone } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import type { Announcement } from '../../data/announcements';
import AnnouncementPost from './AnnouncementPost';
import { ANN_EVENT, fetchAnnouncements } from './api';

const FIRST = 3, MORE = 5;

/** Bảng tin trang chủ: lịch sử thông báo của admin, ghim lên đầu, có cảm xúc và bình luận. */
export default function AnnouncementFeed({ showEmpty }: { showEmpty?: boolean } = {}) {
  const { user } = useAuth();
  const [list, setList] = useState<Announcement[] | null>(null);
  const [commentsEnabled, setCommentsEnabled] = useState(true);
  const [shown, setShown] = useState(FIRST);
  const [params, setParams] = useSearchParams();
  const [openId, setOpenId] = useState<string | null>(null);
  const [focusComment, setFocusComment] = useState<string | undefined>();

  useEffect(() => {
    let live = true;
    void fetchAnnouncements().then(r => { if (live && r.success) { setList(r.announcements || []); setCommentsEnabled(r.commentsEnabled !== false); } else if (live) setList([]); });
    return () => { live = false; };
  }, [user?.uid]);

  // Cửa sổ thông báo bấm "Bình luận" → /?thongbao=<id>: mở bài đó, bật bình luận, cuộn tới.
  // Chuông thông báo → /?thongbao=<id>&binhluan=<cid>: mở bài và cuộn tới bình luận đó.
  const target = params.get('thongbao');
  useEffect(() => {
    if (!target || !list) return;
    const i = list.findIndex(a => a.id === target);
    if (i >= 0) {
      setShown(s => Math.max(s, i + 1));
      setOpenId(target);
      setFocusComment(params.get('binhluan') || undefined);
      window.setTimeout(() => document.getElementById(`ann-${target}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
    }
    params.delete('thongbao');
    params.delete('binhluan');
    setParams(params, { replace: true });
  }, [target, list]);

  const patch = (id: string, p: Partial<Announcement>) => setList(l => l && l.map(a => a.id === id ? { ...a, ...p } : a));
  useEffect(() => {
    const on = (e: Event) => { const { id, patch: p } = (e as CustomEvent).detail || {}; if (id) patch(id, p); };
    window.addEventListener(ANN_EVENT, on);
    return () => window.removeEventListener(ANN_EVENT, on);
  }, []);

  if (!list || !list.length) {
    if (!showEmpty || !list) return null;
    return (
      <section className="poko-feed rounded-2xl border border-[#262a4f] bg-[#ffffff] text-center px-4 py-6" id="home-announcements">
        <img src="/mail/poko/question.png" alt="" className="mx-auto w-24 h-24" />
        <p className="text-sm font-bold text-[#262a4f]">Chưa có thông báo nào</p>
        <p className="text-xs text-[#8a8fa8]">Tin mới, ưu đãi và sự kiện của Poko sẽ hiện ở đây.</p>
      </section>
    );
  }
  return (
    <section aria-labelledby="home-announcements-title" className="poko-feed space-y-2" id="home-announcements">
      <div className="flex items-center gap-1.5">
        <Megaphone className="w-4 h-4 text-[#E89A3C]" />
        <h2 id="home-announcements-title" className="text-sm font-bold text-white">Bảng tin</h2>
      </div>
      {list.slice(0, shown).map(a => (
        <AnnouncementPost key={a.id + (openId === a.id ? ':open' : '')} a={a} commentsEnabled={commentsEnabled} defaultOpen={openId === a.id} focusComment={openId === a.id ? focusComment : undefined} onChange={p => patch(a.id, p)} />
      ))}
      {list.length > shown && (
        <button type="button" onClick={() => setShown(s => s + MORE)}
          className="w-full rounded-xl border border-[#1b253b] bg-[#121927] py-2 text-xs font-semibold text-slate-300 hover:bg-[#162036] cursor-pointer">
          Xem thông báo cũ hơn ({list.length - shown})
        </button>
      )}
    </section>
  );
}
