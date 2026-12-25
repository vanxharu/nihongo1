import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MessageCircle, Send, X, Loader2 } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { lastSeenText } from '../data/leaderboard';
import UserAvatar from './UserAvatar';

// Cửa sổ chat nhỏ với admin. Tin gửi về Telegram của admin; admin trả lời trên Telegram, tin hiện ở đây.
// Không có kết nối realtime (Vercel serverless): mở cửa sổ thì hỏi tin mới mỗi 4 giây, đóng thì chỉ hỏi số chưa đọc mỗi phút.

type Msg = { id: string; from: 'user' | 'admin'; text: string; at: number; pending?: boolean };
const MAX = 1000;
const OPEN_POLL = 4000, CLOSED_POLL = 60000;
const time = (at: number) => new Date(at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
const day = (at: number) => new Date(at).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });

export default function SupportChat() {
  const { user, dbUser } = useAuth();
  const isAdmin = dbUser?.role === 'admin';
  const { pathname } = useLocation();
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [unread, setUnread] = useState(0);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [admin, setAdmin] = useState<{ seenAt: string | null; avatar: string; frame: string } | null>(null);
  const lastAt = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const uid = user?.uid;

  const merge = useCallback((incoming: Msg[]) => {
    if (!incoming.length) return;
    setMessages(prev => {
      const seen = new Set(prev.map(m => m.id));
      const next = [...prev, ...incoming.filter(m => !seen.has(m.id))].sort((a, b) => a.at - b.at);
      lastAt.current = Math.max(lastAt.current, ...next.filter(m => !m.pending).map(m => m.at));
      return next;
    });
  }, []);

  // Đổi tài khoản: xoá tin của người trước.
  useEffect(() => { setMessages([]); lastAt.current = 0; setUnread(0); }, [uid]);

  const poll = useCallback(async (mode: 'peek' | 'full') => {
    try {
      const q = mode === 'peek' ? 'peek=1' : `read=1${lastAt.current ? `&after=${lastAt.current}` : ''}`;
      const r = await fetch(`/api/support/messages?${q}${isAdmin ? '&admin=1' : ''}`, { cache: 'no-store' });
      if (!r.ok) return;
      const j = await r.json();
      setEnabled(!!j.enabled);
      if (j.admin) setAdmin(j.admin);
      if (mode === 'peek') setUnread(Number(j.unread) || 0);
      else { merge(Array.isArray(j.messages) ? j.messages : []); setUnread(0); }
    } catch { /* mạng chập chờn: lần sau hỏi lại */ }
  }, [merge, isAdmin]);

  // Hỏi định kỳ; tạm dừng khi tab bị ẩn.
  useEffect(() => {
    let stop = false;
    const tick = async () => { if (!stop && document.visibilityState === 'visible') await poll(open && uid ? 'full' : 'peek'); };
    if (open && uid && !lastAt.current) { setLoading(true); void poll('full').finally(() => setLoading(false)); } else void tick();
    const id = window.setInterval(tick, open && uid ? OPEN_POLL : CLOSED_POLL);
    const onVis = () => { if (document.visibilityState === 'visible') void tick(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { stop = true; window.clearInterval(id); document.removeEventListener('visibilitychange', onVis); };
  }, [open, uid, poll]);

  useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [messages, open]);
  useEffect(() => { if (open && uid) window.setTimeout(() => inputRef.current?.focus(), 150); }, [open, uid]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const send = async () => {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true); setError('');
    const temp: Msg = { id: `tmp-${Date.now()}`, from: 'user', text: t, at: Date.now(), pending: true };
    setMessages(m => [...m, temp]); setText('');
    try {
      const r = await fetch('/api/support/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: t, page: pathname }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.message) throw new Error(j.error || 'Không gửi được tin nhắn. Vui lòng thử lại.');
      setMessages(m => m.filter(x => x.id !== temp.id));
      merge([j.message]);
    } catch (e) {
      setMessages(m => m.filter(x => x.id !== temp.id));
      setText(t);
      setError(e instanceof Error ? e.message : 'Không gửi được tin nhắn.');
    } finally { setSending(false); }
  };

  const seen = admin?.seenAt ? lastSeenText(admin.seenAt) : '';
  const online = seen === 'Đang online';

  if (!enabled || pathname.startsWith('/admin')) return null;

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.section
            key="support-chat"
            role="dialog"
            aria-label="Chat với admin"
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.18 }}
            className="fixed z-[115] right-3 left-3 sm:left-auto sm:right-6 bottom-[8.5rem] xl:bottom-24 sm:w-[360px] h-[min(520px,calc(100dvh-11rem))] flex flex-col rounded-2xl overflow-hidden bg-[#121624] border border-[#E89A3C]/40 shadow-2xl shadow-black/50 text-slate-100"
          >
            <header className="flex items-center gap-3 px-4 py-3 bg-[#1B223C] border-b border-white/5">
              {admin?.avatar
                ? <UserAvatar avatar={admin.avatar} name="Admin" className={`w-9 h-9 rounded-full shrink-0 ${admin.frame ? `lb-frame-${admin.frame}` : ''}`} />
                : <span className="w-9 h-9 rounded-full bg-[#E89A3C] text-white flex items-center justify-center shrink-0"><MessageCircle className="w-5 h-5" /></span>}
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-bold text-amber-100">Chat với admin</h2>
                <p className="text-[11px] text-slate-400">Trả lời ngay lập tức</p>
                {seen && (
                  <p className={`flex items-center gap-1.5 text-[11px] ${online ? 'font-bold text-emerald-400' : 'text-slate-400'}`}>
                    <span aria-hidden className={`w-2 h-2 rounded-full ${online ? 'bg-emerald-400' : 'bg-slate-500'}`} />
                    {online ? 'Admin đang online' : `Admin online ${seen}`}
                  </p>
                )}
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Đóng chat" className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"><X className="w-5 h-5" /></button>
            </header>

            {!uid ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-center">
                <p className="text-sm text-slate-300">Đăng nhập để nhắn tin với admin. Câu trả lời sẽ hiện ngay trong cửa sổ này.</p>
                <button type="button" onClick={() => window.dispatchEvent(new Event('nihongo:open-login'))} className="px-4 py-2 rounded-xl bg-[#E89A3C] hover:bg-[#D48628] text-white text-sm font-bold cursor-pointer">Đăng nhập</button>
              </div>
            ) : (
              <>
                <div ref={listRef} className="flex-1 overflow-y-auto px-3 py-3 space-y-2" aria-live="polite">
                  <Bubble mine={false} text="Xin chào! Bạn cần hỗ trợ gì về bài học, tài khoản hay VIP? Cứ nhắn ở đây, admin sẽ trả lời sớm nhất có thể." />
                  {loading && <div className="flex justify-center py-2"><Loader2 className="w-4 h-4 animate-spin text-slate-500" /></div>}
                  {messages.map((m, i) => (
                    <React.Fragment key={m.id}>
                      {(i === 0 || day(messages[i - 1].at) !== day(m.at)) && <p className="text-center text-[10px] text-slate-500 pt-1">{day(m.at)}</p>}
                      <Bubble mine={m.from === 'user'} text={m.text} meta={m.pending ? 'Đang gửi…' : time(m.at)} />
                    </React.Fragment>
                  ))}
                </div>
                {error && <p role="alert" className="px-4 pb-1 text-xs text-rose-400">{error}</p>}
                <form className="flex items-end gap-2 p-3 border-t border-white/5 bg-[#161B2E]" onSubmit={e => { e.preventDefault(); void send(); }}>
                  <textarea
                    ref={inputRef}
                    value={text}
                    onChange={e => setText(e.target.value.slice(0, MAX))}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
                    rows={1}
                    maxLength={MAX}
                    placeholder="Nhập tin nhắn…"
                    aria-label="Tin nhắn cho admin"
                    className="flex-1 resize-none max-h-28 min-h-[40px] px-3 py-2 rounded-xl bg-[#0d1624] border border-slate-700 focus:border-[#E89A3C] outline-none text-sm text-slate-100 placeholder:text-slate-500"
                  />
                  <button type="submit" disabled={!text.trim() || sending} aria-label="Gửi" className="w-10 h-10 shrink-0 rounded-xl bg-[#E89A3C] hover:bg-[#D48628] disabled:opacity-40 text-white flex items-center justify-center cursor-pointer disabled:cursor-default">
                    {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </button>
                </form>
              </>
            )}
          </motion.section>
        )}
      </AnimatePresence>

      <button
        type="button"
        id="btn-support-chat"
        onClick={() => setOpen(o => !o)}
        aria-label={open ? 'Đóng chat với admin' : `Chat với admin${unread ? ` (${unread} tin mới)` : ''}`}
        aria-expanded={open}
        className="fixed z-[115] bottom-20 xl:bottom-6 right-4 sm:right-6 w-12 h-12 rounded-full bg-[#E89A3C] hover:bg-[#D48628] text-white shadow-xl shadow-amber-950/40 flex items-center justify-center cursor-pointer transition-transform active:scale-95"
      >
        {open ? <X className="w-5 h-5" /> : <MessageCircle className="w-5 h-5" />}
        {!open && unread > 0 && <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-rose-500 text-[11px] font-bold leading-5 text-center">{unread > 9 ? '9+' : unread}</span>}
      </button>
    </>
  );
}

function Bubble({ mine, text, meta }: { mine: boolean; text: string; meta?: string }) {
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[82%] px-3 py-2 rounded-2xl text-sm whitespace-pre-wrap break-words ${mine ? 'bg-[#E89A3C] text-white rounded-br-md' : 'bg-[#242E52] text-slate-100 rounded-bl-md'}`}>
        {!mine && <span className="block text-[10px] font-bold text-amber-300 mb-0.5">Admin</span>}
        {text}
        {meta && <span className={`block text-[10px] mt-0.5 text-right ${mine ? 'text-white/70' : 'text-slate-400'}`}>{meta}</span>}
      </div>
    </div>
  );
}
