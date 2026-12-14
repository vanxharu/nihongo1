import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { MessageCircle, X } from 'lucide-react';
import { type Announcement, pickPopup, popupKey, timeAgo } from '../../data/announcements';
import { ReactionButton, ReactionSummary } from './AnnouncementPost';
import { PokoLetter } from './PokoCard';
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
            // Style inline để thắng luật chung cho hộp thoại trong responsive.css (ép max-width:100%, làm cửa sổ trải hết màn hình).
            style={{ maxWidth: 'min(460px, 100%)', maxHeight: 'min(820px, calc(100dvh - 2rem))' }}
            className="poko-popup relative w-full flex flex-col overflow-hidden rounded-[30px] bg-[#fff8ec] shadow-2xl">
            <button type="button" aria-label="Đóng thông báo" onClick={close} className="poko-close absolute top-4 right-4 z-10 w-8 h-8 rounded-full bg-[#262a4f] text-white flex items-center justify-center hover:bg-[#e5383b] cursor-pointer"><X className="w-4 h-4" /></button>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2.5 pb-0">
            <PokoLetter compact a={a} onGo={close} meta={`Thông báo mới · ${timeAgo(a.createdAt)}`} footer={
              <div className="mt-3">
                <ReactionSummary a={a} onComments={openComments} />
                <div className="flex border-t-2 border-dashed border-[#f1e3d0] pt-1">
                  <ReactionButton a={a} onChange={p => setA(x => x && { ...x, ...p })} />
                  <button type="button" onClick={openComments}
                    className="flex-1 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-sm font-semibold text-[#3b3f5c] hover:bg-[#fff8ec] cursor-pointer">
                    <MessageCircle className="w-4 h-4" />Bình luận
                  </button>
                </div>
              </div>
            } />
            </div>
            <p className="shrink-0 text-center text-[11px] text-[#8a8fa8] py-2">Học tiếng Nhật mỗi ngày 🐧</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
