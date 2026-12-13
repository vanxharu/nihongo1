import React, { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';

const SEEN_KEY = 'poko_gifts_seen_v1';
const readSeen = (): string[] => { try { const v = JSON.parse(localStorage.getItem(SEEN_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };

/** Cửa sổ "Bạn nhận quà" khi admin tặng quà riêng: hiện một lần, đóng thì báo máy chủ xoá hộp quà và tải lại số dư. */
export default function GiftPopup() {
  const { dbUser, billing, syncProfile } = useAuth();
  const { pathname } = useLocation();
  const [closed, setClosed] = useState<string[]>(readSeen);
  const inbox = useMemo(() => (dbUser?.giftInbox || []).filter(g => !closed.includes(g.id)), [dbUser?.giftInbox, closed]);
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setReady(true), 800); return () => window.clearTimeout(t); }, []);
  const show = ready && !!inbox.length && !pathname.startsWith('/admin');

  const close = () => {
    const ids = [...closed, ...inbox.map(g => g.id)].slice(-50);
    setClosed(ids);
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(ids)); } catch { /* ignore */ }
    void billing('/api/user/gifts/seen', {}).then(() => syncProfile()).catch(() => {});
  };
  const lines = inbox.flatMap(g => g.lines);
  const messages = inbox.map(g => g.message).filter(Boolean) as string[];

  return (
    <AnimatePresence>
      {show && (
        <motion.div className="fixed inset-0 z-[131] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}>
          <motion.div role="dialog" aria-modal="true" aria-labelledby="gift-popup-title"
            initial={{ opacity: 0, y: 24, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 24, scale: 0.95 }}
            onClick={e => e.stopPropagation()}
            className="relative w-full max-w-sm rounded-3xl bg-[#121927] border border-[#E89A3C]/40 shadow-2xl text-white overflow-hidden text-center">
            <button type="button" aria-label="Đóng" onClick={close} className="absolute top-3 right-3 p-1.5 rounded-full bg-black/30 text-slate-300 hover:text-white cursor-pointer"><X className="w-5 h-5" /></button>
            <img src="/mail/poko/yatta.png" alt="" width={120} height={120} className="mx-auto mt-6 w-28 h-28 object-contain" />
            <div className="px-6 pb-6">
              <div className="text-[11px] uppercase tracking-wide font-bold text-[#E89A3C] mb-1">Quà từ Poko</div>
              <h2 id="gift-popup-title" className="text-xl font-black mb-3">Bạn vừa nhận quà! 🎁</h2>
              <ul className="space-y-1.5 text-sm text-left bg-white/5 rounded-2xl p-3 mb-3">
                {lines.map((l, i) => <li key={i} className="flex gap-2"><span className="text-[#E89A3C]">✦</span><span className="font-semibold">{l}</span></li>)}
              </ul>
              {messages.map((m, i) => <p key={i} className="text-sm text-slate-300 italic mb-2 whitespace-pre-line">💌 {m}</p>)}
              <p className="text-xs text-slate-400 mb-4">Quà đã được cộng sẵn vào tài khoản của bạn.</p>
              <button type="button" onClick={close} className="w-full rounded-xl bg-[#E89A3C] hover:bg-[#D48628] py-2.5 font-bold cursor-pointer">Nhận quà</button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
