import React from 'react';
import type { ReactionId } from '../../data/announcements';

// Icon cảm xúc tròn, vẽ bằng SVG (không dùng emoji hệ thống để máy nào cũng giống nhau).
function Face({ children, id }: { children: React.ReactNode; id: string }) {
  return (
    <>
      <defs>
        <linearGradient id={`rf-face-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FEEA70" /><stop offset="1" stopColor="#F69B30" /></linearGradient>
      </defs>
      <circle cx="16" cy="16" r="16" fill={`url(#rf-face-${id})`} />
      {children}
    </>
  );
}

const ICONS: Record<ReactionId, (id: string) => React.ReactNode> = {
  like: id => (<>
    <defs><linearGradient id={`rf-like-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#18AFFF" /><stop offset="1" stopColor="#0062DF" /></linearGradient></defs>
    <circle cx="16" cy="16" r="16" fill={`url(#rf-like-${id})`} />
    <path fill="#fff" d="M9.2 14.4h2.6c.5 0 .9.4.9.9v7.4c0 .5-.4.9-.9.9H9.2c-.5 0-.9-.4-.9-.9v-7.4c0-.5.4-.9.9-.9Zm4.4 8.3v-7.6c1.7-1 3.2-3 3.6-5.1.1-.8.4-1.6 1.3-1.6 1.4 0 2 1.7 1.6 3.3l-.5 1.9h3.4c1.3 0 2.2 1.2 1.9 2.4l-1.3 5.6c-.3 1.1-1.2 1.9-2.4 1.9h-5.6c-.8 0-1.5-.3-2-.8Z" />
  </>),
  love: id => (<>
    <defs><linearGradient id={`rf-love-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FF6680" /><stop offset="1" stopColor="#E61739" /></linearGradient></defs>
    <circle cx="16" cy="16" r="16" fill={`url(#rf-love-${id})`} />
    <path fill="#fff" d="M16 24.2c-.3 0-.6-.1-.8-.3-3.9-3.2-7-5.8-7-9.2 0-2.4 1.8-4.3 4.1-4.3 1.6 0 2.9.9 3.7 2.2.8-1.3 2.1-2.2 3.7-2.2 2.3 0 4.1 1.9 4.1 4.3 0 3.4-3.1 6-7 9.2-.2.2-.5.3-.8.3Z" />
  </>),
  care: id => (<Face id={id}>
    <ellipse cx="11.5" cy="12.5" rx="1.4" ry="1.8" fill="#262c38" /><ellipse cx="20.5" cy="12.5" rx="1.4" ry="1.8" fill="#262c38" />
    <path d="M12 17.2c1.2 1.3 2.5 1.8 4 1.8s2.8-.5 4-1.8" stroke="#262c38" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    <path fill="#E61739" d="M16 30c-.2 0-.4-.1-.5-.2-2.6-2.1-4.6-3.8-4.6-6 0-1.6 1.2-2.8 2.7-2.8 1 0 1.9.6 2.4 1.4.5-.8 1.4-1.4 2.4-1.4 1.5 0 2.7 1.2 2.7 2.8 0 2.2-2 3.9-4.6 6-.1.1-.3.2-.5.2Z" />
    <path fill="#F69B30" stroke="#E0791A" strokeWidth=".6" d="M5.5 19.5c2 1.6 4.4 2.6 6 3.2l-1 3.2c-2.4-.8-4.6-2.3-6-4.2Zm21 0c-2 1.6-4.4 2.6-6 3.2l1 3.2c2.4-.8 4.6-2.3 6-4.2Z" />
  </Face>),
  haha: id => (<Face id={id}>
    <path d="M8.6 11.2l3.6 1.8-3.6 1.8M23.4 11.2l-3.6 1.8 3.6 1.8" stroke="#262c38" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M7.8 17.5h16.4c0 4.6-3.7 8.2-8.2 8.2s-8.2-3.6-8.2-8.2Z" fill="#262c38" />
    <path d="M11.3 24c1.3 1 2.9 1.6 4.7 1.6s3.4-.6 4.7-1.6c-1.2-1.4-2.9-2.2-4.7-2.2s-3.5.8-4.7 2.2Z" fill="#F55065" />
  </Face>),
  wow: id => (<Face id={id}>
    <path d="M8.5 9.2c.9-1.4 2.6-2 4-1.6M23.5 9.2c-.9-1.4-2.6-2-4-1.6" stroke="#262c38" strokeWidth="1.4" fill="none" strokeLinecap="round" />
    <ellipse cx="11.3" cy="13.3" rx="1.7" ry="2.3" fill="#262c38" /><ellipse cx="20.7" cy="13.3" rx="1.7" ry="2.3" fill="#262c38" />
    <ellipse cx="16" cy="22.3" rx="3.4" ry="4.3" fill="#262c38" />
  </Face>),
  sad: id => (<Face id={id}>
    <path d="M8.6 11.2c1.3-.3 2.7-1.2 3.4-2.5M23.4 11.2c-1.3-.3-2.7-1.2-3.4-2.5" stroke="#262c38" strokeWidth="1.4" fill="none" strokeLinecap="round" />
    <ellipse cx="11.6" cy="15" rx="1.6" ry="1.9" fill="#262c38" /><ellipse cx="20.4" cy="15" rx="1.6" ry="1.9" fill="#262c38" />
    <path d="M12.2 23.6c1-.9 2.3-1.4 3.8-1.4s2.8.5 3.8 1.4" stroke="#262c38" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    <path fill="#4FA6FF" d="M9.6 18.2c.9 1.3 1.4 2.2 1.4 2.9 0 .8-.6 1.4-1.4 1.4s-1.4-.6-1.4-1.4c0-.7.5-1.6 1.4-2.9Z" />
  </Face>),
  angry: id => (<>
    <defs><linearGradient id={`rf-angry-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#E04300" /><stop offset=".6" stopColor="#F4A142" /><stop offset="1" stopColor="#FFD972" /></linearGradient></defs>
    <circle cx="16" cy="16" r="16" fill={`url(#rf-angry-${id})`} />
    <path d="M8.4 13.6l5.2 1.6M23.6 13.6l-5.2 1.6" stroke="#262c38" strokeWidth="1.6" strokeLinecap="round" />
    <ellipse cx="12" cy="17.4" rx="1.5" ry="1.4" fill="#262c38" /><ellipse cx="20" cy="17.4" rx="1.5" ry="1.4" fill="#262c38" />
    <path d="M12.6 24.4c1-.6 2.1-.9 3.4-.9s2.4.3 3.4.9" stroke="#262c38" strokeWidth="1.6" fill="none" strokeLinecap="round" />
  </>),
};

let seq = 0;
/** Icon cảm xúc tròn. size theo px. */
export default function ReactionIcon({ id, size = 18, className = '', style }: { id: ReactionId; size?: number; className?: string; style?: React.CSSProperties }) {
  const uid = React.useMemo(() => `r${++seq}`, []);
  return <svg viewBox="0 0 32 32" width={size} height={size} className={className} style={{ position: 'relative', ...style }} aria-hidden="true">{ICONS[id](uid)}</svg>;
}
