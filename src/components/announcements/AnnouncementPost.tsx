import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { MessageCircle, Pin, Send, ThumbsUp, Trash2, Loader2, ExternalLink } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import UserAvatar from '../UserAvatar';
import { toast } from '../ui/Toasts';
import {
  type Announcement, type AnnouncementComment, type ReactionId,
  REACTIONS, MAX_COMMENT, applyReaction, reactionOf, reactionTotal, timeAgo, topReactions,
} from '../../data/announcements';
import { announceUpdate, deleteComment, fetchComments, postComment, react } from './api';

const URL_RE = /(https:\/\/[^\s<>"']+)/g;
/** Chữ thường + xuống dòng, tự biến link https thành link bấm được. Không dùng HTML từ máy chủ. */
export function RichText({ text, className = '' }: { text: string; className?: string }) {
  return (
    <p className={`whitespace-pre-line break-words ${className}`}>
      {text.split(URL_RE).map((part, i) => i % 2
        ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="text-sky-400 underline break-all">{part.replace(/^https:\/\//, '').slice(0, 60)}</a>
        : <React.Fragment key={i}>{part}</React.Fragment>)}
    </p>
  );
}

/** Nút link của thông báo: đường dẫn trong web thì chuyển trang, https thì mở tab mới. */
export function AnnouncementLink({ a, onGo }: { a: Announcement; onGo?: () => void }) {
  const navigate = useNavigate();
  if (!a.linkUrl) return null;
  const internal = a.linkUrl.startsWith('/');
  const cls = 'inline-flex items-center gap-1.5 rounded-xl bg-[#E89A3C] hover:bg-[#f0a84f] text-slate-900 font-bold text-sm px-4 py-2 cursor-pointer';
  return internal
    ? <button type="button" className={cls} onClick={() => { onGo?.(); navigate(a.linkUrl!); }}>{a.linkLabel || 'Xem ngay'}</button>
    : <a className={cls} href={a.linkUrl} target="_blank" rel="noopener noreferrer" onClick={onGo}>{a.linkLabel || 'Xem ngay'} <ExternalLink className="w-3.5 h-3.5" /></a>;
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
            className="absolute bottom-full left-0 mb-2 z-20 flex gap-1 rounded-full bg-[#0d1322] border border-[#1b253b] shadow-2xl px-2 py-1.5"
            role="menu" aria-label="Chọn cảm xúc">
            {REACTIONS.map(r => (
              <button key={r.id} type="button" role="menuitem" title={r.label} aria-label={r.label} onClick={() => choose(r.id)}
                className={`text-2xl leading-none w-9 h-9 rounded-full flex items-center justify-center hover:scale-125 transition-transform cursor-pointer ${mine === r.id ? 'bg-white/10' : ''}`}>
                {r.emoji}
              </button>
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
        className={`w-full flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-sm font-semibold hover:bg-white/5 cursor-pointer select-none ${current ? 'text-[#E89A3C]' : 'text-slate-300'}`}>
        {current ? <span className="text-base leading-none">{current.emoji}</span> : <ThumbsUp className="w-4 h-4" />}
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
    <div className="flex items-center justify-between text-xs text-slate-400 py-1.5">
      <span className="flex items-center gap-1" title={REACTIONS.filter(r => a.reactions[r.id]).map(r => `${r.emoji} ${a.reactions[r.id]}`).join('  ')}>
        {total > 0 && <><span className="flex -space-x-1">{topReactions(a.reactions).map(r => <span key={r.id} className="text-sm leading-none">{r.emoji}</span>)}</span>{total}</>}
      </span>
      {a.commentCount > 0 && <button type="button" onClick={onComments} className="hover:underline cursor-pointer">{a.commentCount} bình luận</button>}
    </div>
  );
}

function Comment({ c, canDelete, onDelete }: { c: AnnouncementComment; canDelete: boolean; onDelete: () => void }) {
  return (
    <li className="flex gap-2 group">
      {c.isAdmin
        ? <span className="shrink-0 w-8 h-8 rounded-full bg-[#E89A3C] text-slate-900 font-black text-xs flex items-center justify-center">NG</span>
        : <UserAvatar avatar={c.avatar} name={c.name} className="shrink-0 w-8 h-8 rounded-full" />}
      <div className="min-w-0">
        <div className="rounded-2xl bg-white/[0.06] px-3 py-1.5">
          <div className="text-xs font-bold text-white flex items-center gap-1">{c.name}{c.isAdmin && <span className="text-[10px] font-semibold text-[#E89A3C]">✓ Admin</span>}</div>
          <RichText text={c.text} className="text-sm text-slate-200" />
        </div>
        <div className="flex gap-3 px-3 pt-0.5 text-[11px] text-slate-500">
          <span>{timeAgo(c.at)}</span>
          {canDelete && <button type="button" onClick={onDelete} className="hover:text-rose-400 cursor-pointer inline-flex items-center gap-0.5"><Trash2 className="w-3 h-3" />Xoá</button>}
        </div>
      </div>
    </li>
  );
}

/** Danh sách bình luận + ô viết bình luận. */
export function CommentSection({ a, enabled, onCount, autoFocus }: { a: Announcement; enabled: boolean; onCount: (n: number) => void; autoFocus?: boolean }) {
  const { user, dbUser } = useAuth();
  const [comments, setComments] = useState<AnnouncementComment[] | null>(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const isAdmin = dbUser?.role === 'admin';

  useEffect(() => {
    let live = true;
    void fetchComments(a.id).then(r => { if (!live) return; if (r.success) setComments(r.comments || []); else { setComments([]); toast(r.error || 'Không tải được bình luận.'); } });
    return () => { live = false; };
  }, [a.id, user?.uid]);
  useEffect(() => { if (autoFocus && user) inputRef.current?.focus(); }, [autoFocus, user]);

  const send = async () => {
    const t = text.trim();
    if (!t || sending) return;
    setSending(true);
    const r = await postComment(a.id, t);
    setSending(false);
    if (!r.success || !r.comment) { toast(r.error || 'Không gửi được bình luận.'); return; }
    setText('');
    setComments(list => [...(list || []), r.comment!]);
    onCount(a.commentCount + 1);
  };
  const remove = async (c: AnnouncementComment) => {
    const r = await deleteComment(a.id, c.id);
    if (!r.success) { toast(r.error || 'Không xoá được.'); return; }
    setComments(list => (list || []).filter(x => x.id !== c.id));
    onCount(Math.max(0, a.commentCount - 1));
  };

  return (
    <div className="pt-2 border-t border-white/5 space-y-2">
      {comments === null
        ? <div className="flex justify-center py-2"><Loader2 className="w-4 h-4 animate-spin text-slate-500" /></div>
        : comments.length > 0 && (
          <ul className="space-y-2 max-h-80 overflow-y-auto pr-1">
            {comments.map(c => <Comment key={c.id} c={c} canDelete={!!c.mine || isAdmin} onDelete={() => void remove(c)} />)}
          </ul>
        )}
      {!user ? <p className="text-xs text-slate-500 text-center py-1">Đăng nhập để bình luận.</p>
        : !enabled && !isAdmin ? <p className="text-xs text-slate-500 text-center py-1">Bình luận đang tạm tắt.</p>
        : (
          <div className="flex items-end gap-2">
            <UserAvatar avatar={dbUser?.avatar} name={dbUser?.name} className="shrink-0 w-8 h-8 rounded-full" />
            <div className="flex-1 flex items-end rounded-2xl bg-white/[0.06] pl-3 pr-1 py-1">
              <textarea ref={inputRef} rows={1} value={text} maxLength={MAX_COMMENT} placeholder="Viết bình luận…"
                onChange={e => setText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }}
                className="flex-1 bg-transparent resize-none outline-none text-sm text-white placeholder:text-slate-500 py-1 max-h-28" />
              <button type="button" aria-label="Gửi bình luận" disabled={!text.trim() || sending} onClick={() => void send()}
                className="shrink-0 p-1.5 rounded-full text-[#E89A3C] disabled:text-slate-600 cursor-pointer">
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}
    </div>
  );
}

/** Một bài trên bảng tin: nội dung, cảm xúc, bình luận. */
export default function AnnouncementPost({ a, commentsEnabled, onChange, defaultOpen }: {
  a: Announcement; commentsEnabled: boolean; onChange: (patch: Partial<Announcement>) => void; defaultOpen?: boolean;
}) {
  const [showComments, setShowComments] = useState(!!defaultOpen);
  const [focus, setFocus] = useState(false);
  const [expanded, setExpanded] = useState(a.body.length <= 280);
  const setCount = (n: number) => { onChange({ commentCount: n }); announceUpdate(a.id, { commentCount: n }); };

  return (
    <article id={`ann-${a.id}`} className="rounded-2xl bg-[#121927] border border-[#1b253b] px-4 pt-3 pb-2 scroll-mt-20">
      <header className="flex items-center gap-2.5 mb-2">
        <span className="shrink-0 w-9 h-9 rounded-full bg-[#E89A3C]/15 border border-[#E89A3C]/40 flex items-center justify-center text-lg">{a.emoji || '📢'}</span>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-bold text-white leading-tight">NihonGo! <span className="text-[11px] font-normal text-[#E89A3C]">✓</span></div>
          <div className="text-[11px] text-slate-500 flex items-center gap-1">
            {timeAgo(a.createdAt)}
            {a.pinned && <span className="inline-flex items-center gap-0.5 text-amber-400"><Pin className="w-3 h-3" />Đã ghim</span>}
          </div>
        </div>
      </header>
      <h3 className="font-bold text-white text-[15px] leading-snug mb-1">{a.title}</h3>
      <RichText text={expanded ? a.body : `${a.body.slice(0, 260).trimEnd()}…`} className="text-sm text-slate-300" />
      {!expanded && <button type="button" onClick={() => setExpanded(true)} className="text-xs font-semibold text-slate-400 hover:underline cursor-pointer">Xem thêm</button>}
      {a.imageUrl && <img src={a.imageUrl} alt="" loading="lazy" className="mt-2 w-full max-h-80 object-cover rounded-xl border border-white/5" />}
      {a.linkUrl && <div className="mt-2"><AnnouncementLink a={a} /></div>}

      <ReactionSummary a={a} onComments={() => setShowComments(s => !s)} />
      <div className="flex border-t border-white/5 pt-1">
        <ReactionButton a={a} onChange={onChange} />
        <button type="button" onClick={() => { setShowComments(true); setFocus(true); }}
          className="flex-1 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-sm font-semibold text-slate-300 hover:bg-white/5 cursor-pointer">
          <MessageCircle className="w-4 h-4" />Bình luận
        </button>
      </div>
      {showComments && <CommentSection a={a} enabled={commentsEnabled} onCount={setCount} autoFocus={focus} />}
    </article>
  );
}
