import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { MessageCircle, X } from 'lucide-react';
import { type Announcement, pickPopup, popupKey, timeAgo } from '../../data/announcements';
import { AnnouncementLink, ReactionButton, ReactionSummary, RichText } from './AnnouncementPost';
import { ANN_EVENT, fetchAnnouncements, markSeen, readSeen } from './api';

const DELAY_MS = 1500;

/** Cửa sổ thông báo mới khi mở web. Mỗi thông báo chỉ hiện một lần trên mỗi trình duyệt. */
export default function AnnouncementPopup() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [a, setA] = useState<Announcement | null>(null);
  const skip = pathname.startsWith('/admin');

  useEffect(() => {
    if (skip) return;
    let live = true;
    const id = window.setTimeout(() => {
      void fetchAnnouncements().then(r => {
        if (!live || !r.success) return;
        const next = pickPopup(r.announcements || [], readSeen());
        if (next) { markSeen(popupKey(next)); setA(next); }
      });
    }, DELAY_MS);
    return () => { live = false; window.clearTimeout(id); };
    // Chỉ hỏi một lần khi mở web (không hỏi lại mỗi lần chuyển trang).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!a) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setA(null); };
    const onUpdate = (e: Event) => { const { id, patch } = (e as CustomEvent).detail || {}; if (id === a.id) setA(x => x && { ...x, ...patch }); };
    window.addEventListener('keydown', onKey);
    window.addEventListener(ANN_EVENT, onUpdate);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener(ANN_EVENT, onUpdate); };
  }, [a?.id]);

  const close = () => setA(null);
  const openComments = () => { if (!a) return; close(); navigate(`/?thongbao=${encodeURIComponent(a.id)}`); };
  return (
    <AnimatePresence>
      {a && (
        <motion.div className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}>
          <motion.div role="dialog" aria-modal="true" aria-labelledby="ann-popup-title"
            initial={{ opacity: 0, y: 24, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 24, scale: 0.95 }}
            onClick={e => e.stopPropagation()}
            className="relative w-full max-w-md max-h-[85vh] flex flex-col rounded-3xl bg-[#121927] border border-[#E89A3C]/40 shadow-2xl text-white overflow-hidden">
            <button type="button" aria-label="Đóng thông báo" onClick={close} className="absolute top-3 right-3 z-10 p-1.5 rounded-full bg-black/30 text-slate-300 hover:text-white cursor-pointer"><X className="w-5 h-5" /></button>
            {a.imageUrl
              ? <img src={a.imageUrl} alt="" className="w-full max-h-56 object-cover" />
              : <div className="pt-6 flex justify-center"><span className="w-16 h-16 rounded-full bg-[#E89A3C]/15 border border-[#E89A3C]/40 flex items-center justify-center text-3xl">{a.emoji || '📢'}</span></div>}
            <div className="px-5 pt-4 pb-2 overflow-y-auto">
              <div className="text-[11px] uppercase tracking-wide font-bold text-[#E89A3C] mb-1">Thông báo mới · {timeAgo(a.createdAt)}</div>
              <h2 id="ann-popup-title" className="text-lg font-black leading-snug mb-2">{a.title}</h2>
              <RichText text={a.body} className="text-sm text-slate-300" />
              {a.linkUrl && <div className="mt-3"><AnnouncementLink a={a} onGo={close} /></div>}
            </div>
            <div className="px-5 pb-3">
              <ReactionSummary a={a} onComments={openComments} />
              <div className="flex border-t border-white/5 pt-1">
                <ReactionButton a={a} onChange={p => setA(x => x && { ...x, ...p })} />
                <button type="button" onClick={openComments}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-sm font-semibold text-slate-300 hover:bg-white/5 cursor-pointer">
                  <MessageCircle className="w-4 h-4" />Bình luận
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
