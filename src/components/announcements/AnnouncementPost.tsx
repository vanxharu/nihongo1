import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { MessageCircle, Pin, Send, ShieldCheck, ThumbsUp, Trash2, Loader2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import UserAvatar from '../UserAvatar';
import { toast } from '../ui/Toasts';
import {
  type Announcement, type AnnouncementComment, type ReactionId,
  REACTIONS, MAX_COMMENT, applyReaction, excerpt, poseUrl, reactionOf, reactionTotal, timeAgo, topReactions,
} from '../../data/announcements';
import { Kicker, MailText, PokoButton } from './PokoCard';
import ReactionIcon from './ReactionIcon';
import { announceUpdate, deleteComment, fetchComments, postComment, react } from './api';

const URL_RE = /(https:\/\/[^\s<>"']+)/g;
/** Chữ thường + xuống dòng, tự biến link https thành link bấm được. Không dùng HTML từ máy chủ. */
export function RichText({ text, className = '' }: { text: string; className?: string }) {
  return (
    <p className={`whitespace-pre-line break-words ${className}`}>
      {text.split(URL_RE).map((part, i) => i % 2
        ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="text-[#e5383b] underline break-all">{part.replace(/^https:\/\//, '').slice(0, 60)}</a>
        : <React.Fragment key={i}>{part}</React.Fragment>)}
    </p>
  );
}

/** Nút "Thích" kiểu Facebook: bấm = thích / bỏ; rê chuột hoặc giữ lâu = chọn cảm xúc khác. */
export function ReactionButton({ a, onChange }: { a: Announcement; onChange: (next: Partial<Announcement>) => void }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const hoverTimer = useRef<number | undefined>(undefined);
  const pressTimer = useRef<number | undefined>(undefined);
  const longPressed = useRef(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const mine = a.myReaction || null;

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  useEffect(() => () => { window.clearTimeout(hoverTimer.current); window.clearTimeout(pressTimer.current); }, []);

  const choose = async (type: ReactionId | null) => {
    setOpen(false);
    if (!user) { toast('Đăng nhập để thả cảm xúc nhé.'); return; }
    if (busy) return;
    const before = { reactions: a.reactions, myReaction: mine };
    const optimistic = { reactions: applyReaction(a.reactions, mine, type), myReaction: type };
    onChange(optimistic);
    setBusy(true);
    const r = await react(a.id, type);
    setBusy(false);
    if (r.success) { onChange({ reactions: r.reactions, myReaction: r.myReaction }); announceUpdate(a.id, { reactions: r.reactions, myReaction: r.myReaction }); }
    else { onChange(before); toast(r.error || 'Không lưu được cảm xúc.'); }
  };

  const current = mine ? reactionOf(mine) : null;
  return (
    <div ref={wrapRef} className="relative flex-1"
      onMouseEnter={e => { if ((e.nativeEvent as any).sourceCapabilities?.firesTouchEvents) return; hoverTimer.current = window.setTimeout(() => setOpen(true), 450); }}
      onMouseLeave={() => { window.clearTimeout(hoverTimer.current); hoverTimer.current = window.setTimeout(() => setOpen(false), 300); }}>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 8, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.9 }}
            className="absolute bottom-full left-0 mb-1 z-20 flex items-end gap-0.5 rounded-full bg-[#ffffff] shadow-[0_2px_12px_rgba(0,0,0,0.25)] px-1.5 py-1"
            role="menu" aria-label="Chọn cảm xúc">
            {REACTIONS.map((r, i) => (
              <motion.button key={r.id} type="button" role="menuitem" aria-label={r.label} onClick={() => choose(r.id)}
                initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.03, type: 'spring', stiffness: 500, damping: 22 }}
                className="group relative w-10 h-10 flex items-center justify-center cursor-pointer origin-bottom transition-transform duration-150 hover:scale-[1.35] hover:-translate-y-1">
                <span className="pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/75 px-2 py-0.5 text-[11px] font-semibold text-white opacity-0 group-hover:opacity-100">{r.label}</span>
                <ReactionIcon id={r.id} size={36} />
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <button type="button" disabled={busy}
        onClick={() => { if (longPressed.current) { longPressed.current = false; return; } void choose(mine ? null : 'like'); }}
        onTouchStart={() => { longPressed.current = false; pressTimer.current = window.setTimeout(() => { longPressed.current = true; setOpen(true); }, 450); }}
        onTouchEnd={() => window.clearTimeout(pressTimer.current)}
        onTouchMove={() => window.clearTimeout(pressTimer.current)}
        onContextMenu={e => e.preventDefault()}
        className={`w-full flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-sm font-semibold hover:bg-[#fff8ec] cursor-pointer select-none ${current ? '' : 'text-[#3b3f5c]'}`} style={current ? { color: current.color } : undefined}>
        {current ? <ReactionIcon id={current.id} size={18} /> : <ThumbsUp className="w-4 h-4" />}
        {current ? current.label : 'Thích'}
      </button>
    </div>
  );
}

/** Dòng tóm tắt "😆❤️ 12 · 3 bình luận". */
export function ReactionSummary({ a, onComments }: { a: Announcement; onComments?: () => void }) {
  const total = reactionTotal(a.reactions);
  if (!total && !a.commentCount) return null;
  return (
    <div className="flex items-center justify-between text-xs text-[#8a8fa8] py-1.5">
      <span className="flex items-center gap-1" title={REACTIONS.filter(r => a.reactions[r.id]).map(r => `${r.label}: ${a.reactions[r.id]}`).join(' · ')}>
        {total > 0 && <><span className="flex -space-x-1">{topReactions(a.reactions).map((r, i) => <ReactionIcon key={r.id} id={r.id} size={18} className="rounded-full ring-2 ring-white" style={{ zIndex: 3 - i }} />)}</span>{total}</>}
      </span>
      {a.commentCount > 0 && <button type="button" onClick={onComments} className="hover:underline cursor-pointer">{a.commentCount} bình luận</button>}
    </div>
  );
}

function Comment({ c, canDelete, onDelete, onReply, highlight, small }: {
  c: AnnouncementComment; canDelete: boolean; onDelete: () => void; onReply?: () => void; highlight?: boolean; small?: boolean;
}) {
  const size = small ? 'w-6 h-6' : 'w-8 h-8';
  // Bình luận cũ của admin từng lưu tên "Poko (Admin)": bỏ phần "(Admin)" vì đã có huy hiệu.
  const clean = (n: string) => n.replace(/\s*\(Admin\)$/, '');
  return (
    <div id={`cmt-${c.id}`} className="flex gap-2 group scroll-mt-24">
      {c.isAdmin
        ? <span className={`relative shrink-0 ${size}`}>
            <UserAvatar avatar={c.avatar} name={c.name} className={`${size} rounded-full ring-2 ring-[#f5b301] ring-offset-1 ring-offset-transparent`} />
            <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#e5383b] flex items-center justify-center ring-2 ring-white" style={{ color: "#fff" }}><ShieldCheck className="w-2.5 h-2.5" /></span>
          </span>
        : <UserAvatar avatar={c.avatar} name={c.name} className={`shrink-0 ${size} rounded-full`} />}
      <div className="min-w-0">
        <div className={`rounded-2xl px-3 py-1.5 transition-shadow ${c.isAdmin ? 'bg-[#eef0fa] border border-[#f5b301]/60' : 'bg-[#eef0fa]'} ${highlight ? 'ring-2 ring-[#e5383b]' : ''}`}>
          <div className="text-xs font-bold text-[#262a4f] flex flex-wrap items-center gap-1.5">
            {c.isAdmin ? clean(c.name) : c.name}
            {c.isAdmin && <span className="inline-flex items-center gap-0.5 rounded-full bg-[#e5383b] px-2 py-0.5 text-[10px] font-black tracking-wide leading-none shadow-sm" style={{ color: "#fff" }}><ShieldCheck className="w-3 h-3" />ADMIN</span>}
          </div>
          <div className="text-sm text-[#3b3f5c]">
            {/* Trả lời một câu trả lời khác: ghi tên người được trả lời như thẻ tên của Facebook. */}
            {c.replyToName && c.replyToId !== c.parentId && <span className="font-bold text-[#e5383b] mr-1">{clean(c.replyToName)}</span>}
            <RichText text={c.text} className="inline" />
          </div>
        </div>
        <div className="flex gap-3 px-3 pt-0.5 text-[11px] text-[#8a8fa8]">
          <span>{timeAgo(c.at)}</span>
          {onReply && <button type="button" onClick={onReply} className="font-bold hover:underline cursor-pointer">Trả lời</button>}
          {canDelete && <button type="button" onClick={onDelete} className="hover:text-rose-400 cursor-pointer inline-flex items-center gap-0.5"><Trash2 className="w-3 h-3" />Xoá</button>}
        </div>
      </div>
    </div>
  );
}

/** Danh sách bình luận (trả lời lồng một tầng dưới bình luận gốc) + ô viết bình luận. */
export function CommentSection({ a, enabled, onCount, autoFocus, focusComment }: {
  a: Announcement; enabled: boolean; onCount: (n: number) => void; autoFocus?: boolean; focusComment?: string;
}) {
  const { user, dbUser } = useAuth();
  const [comments, setComments] = useState<AnnouncementComment[] | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [replyTo, setReplyTo] = useState<AnnouncementComment | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const isAdmin = dbUser?.role === 'admin';
  const canWrite = !!user && (enabled || isAdmin);

  useEffect(() => {
    let live = true;
    void fetchComments(a.id).then(r => { if (!live) return; if (r.success) setComments(r.comments || []); else { setComments([]); toast(r.error || 'Không tải được bình luận.'); } });
    return () => { live = false; };
  }, [a.id, user?.uid]);
  useEffect(() => { if (autoFocus && user) inputRef.current?.focus(); }, [autoFocus, user]);
  // Mở từ chuông thông báo: cuộn tới bình luận đó và nháy viền.
  useEffect(() => {
    if (!focusComment || !comments) return;
    const el = document.getElementById(`cmt-${focusComment}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setFlash(focusComment);
    const t = window.setTimeout(() => setFlash(null), 2500);
    return () => window.clearTimeout(t);
  }, [focusComment, comments]);

  const startReply = (c: AnnouncementComment) => { setReplyTo(c); window.setTimeout(() => inputRef.current?.focus(), 0); };
  const send = async () => {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    const r = await postComment(a.id, t, replyTo?.id);
    setSending(false);
    if (!r.success || !r.comment) { toast(r.error || 'Không gửi được bình luận.'); return; }
    setText('');
    setReplyTo(null);
    setComments(list => [...(list || []), r.comment!]);
    onCount(a.commentCount + 1);
  };
  const remove = async (c: AnnouncementComment) => {
    const r = await deleteComment(a.id, c.id);
    if (!r.success) { toast(r.error || 'Không xoá được.'); return; }
    setComments(list => (list || []).filter(x => x.id !== c.id));
    onCount(Math.max(0, a.commentCount - 1));
  };

  const ids = new Set((comments || []).map(c => c.id));
  const roots = (comments || []).filter(c => !c.parentId || !ids.has(c.parentId));
  const repliesOf = (id: string) => (comments || []).filter(c => c.parentId === id);
  const item = (c: AnnouncementComment, small?: boolean) => (
    <Comment key={c.id} c={c} small={small} highlight={flash === c.id} canDelete={!!c.mine || isAdmin} onDelete={() => void remove(c)}
      onReply={canWrite ? () => startReply(c) : undefined} />
  );

  return (
    <div className="pt-2 border-t-2 border-dashed border-[#f1e3d0] space-y-2">
      {comments === null
        ? <div className="flex justify-center py-2"><Loader2 className="w-4 h-4 animate-spin text-[#8a8fa8]" /></div>
        : comments.length > 0 && (
          <ul className="space-y-2 max-h-96 overflow-y-auto pr-1">
            {roots.map(c => (
              <li key={c.id} className="space-y-1.5">
                {item(c)}
                {repliesOf(c.id).length > 0 && <div className="ml-10 space-y-1.5">{repliesOf(c.id).map(r => item(r, true))}</div>}
              </li>
            ))}
          </ul>
        )}
      {!user ? <p className="text-xs text-[#8a8fa8] text-center py-1">Đăng nhập để bình luận.</p>
        : !canWrite ? <p className="text-xs text-[#8a8fa8] text-center py-1">Bình luận đang tạm tắt.</p>
        : (
          <div>
            {replyTo && (
              <div className="flex items-center gap-1.5 pl-10 pb-1 text-[11px] text-[#8a8fa8]">
                <span>Đang trả lời <b className="text-[#262a4f]">{replyTo.name.replace(/\s*\(Admin\)$/, '')}</b></span>
                <span>·</span>
                <button type="button" onClick={() => setReplyTo(null)} className="font-bold hover:underline cursor-pointer">Huỷ</button>
              </div>
            )}
            <div className="flex items-end gap-2">
              <UserAvatar avatar={dbUser?.avatar} name={dbUser?.name} className="shrink-0 w-8 h-8 rounded-full" />
              <div className="flex-1 flex items-end rounded-2xl bg-[#eef0fa] pl-3 pr-1 py-1">
                <textarea ref={inputRef} rows={1} value={text} maxLength={MAX_COMMENT} placeholder={replyTo ? 'Viết câu trả lời…' : 'Viết bình luận…'}
                  onChange={e => setText(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); }
                    else if (e.key === 'Escape' && replyTo) setReplyTo(null);
                  }}
                  className="flex-1 bg-transparent resize-none outline-none text-sm text-[#262a4f] placeholder:text-[#8a8fa8] py-1 max-h-28" />
                <button type="button" aria-label="Gửi bình luận" disabled={!text.trim() || sending} onClick={() => void send()}
                  className="shrink-0 p-1.5 rounded-full text-[#e5383b] disabled:text-slate-300 cursor-pointer">
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
        )}
    </div>
  );
}

/** Một bài trên bảng tin: nội dung, cảm xúc, bình luận. */
export default function AnnouncementPost({ a, commentsEnabled, onChange, defaultOpen, focusComment }: {
  a: Announcement; commentsEnabled: boolean; onChange: (patch: Partial<Announcement>) => void; defaultOpen?: boolean; focusComment?: string;
}) {
  const [showComments, setShowComments] = useState(!!defaultOpen);
  const [focus, setFocus] = useState(false);
  const [expanded, setExpanded] = useState(a.body.length <= 280);
  const setCount = (n: number) => { onChange({ commentCount: n }); announceUpdate(a.id, { commentCount: n }); };

  return (
    <article id={`ann-${a.id}`} className="rounded-2xl border border-[#262a4f] bg-[#ffffff] text-[#3b3f5c] px-4 pt-3 pb-2 scroll-mt-20">
      <header className="flex items-center gap-3 mb-2">
        <img src={poseUrl(a.pose)} alt="" loading="lazy" className="shrink-0 w-16 h-16 -ml-1" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            <Kicker a={a.kicker ? a : { kicker: 'THÔNG BÁO', tone: 'ink' }} />
            {a.pinned && <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[#e5383b]"><Pin className="w-3 h-3" />Đã ghim</span>}
          </div>
          <h3 className="font-black text-[#262a4f] text-[15px] leading-snug">{a.title}</h3>
          <div className="text-[11px] text-[#8a8fa8]">Poko · {timeAgo(a.createdAt)}</div>
        </div>
      </header>
      <MailText text={expanded ? a.body : excerpt(a.body, 260)} className="text-sm leading-relaxed" />
      {!expanded && <button type="button" onClick={() => setExpanded(true)} className="text-xs font-bold text-[#262a4f] hover:underline cursor-pointer">Xem thêm</button>}
      {a.imageUrl && <img src={a.imageUrl} alt="" loading="lazy" className="mt-2 w-full max-h-80 object-cover rounded-2xl" />}
      {a.linkUrl && <div className="mt-3"><PokoButton a={a} small /></div>}

      <ReactionSummary a={a} onComments={() => setShowComments(s => !s)} />
      <div className="flex border-t-2 border-dashed border-[#f1e3d0] pt-1">
        <ReactionButton a={a} onChange={onChange} />
        <button type="button" onClick={() => { setShowComments(true); setFocus(true); }}
          className="flex-1 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-sm font-semibold text-[#3b3f5c] hover:bg-[#fff8ec] cursor-pointer">
          <MessageCircle className="w-4 h-4" />Bình luận
        </button>
      </div>
      {showComments && <CommentSection a={a} enabled={commentsEnabled} onCount={setCount} autoFocus={focus} focusComment={focusComment} />}
    </article>
  );
}
