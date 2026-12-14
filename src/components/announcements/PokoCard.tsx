import React from 'react';
import { useNavigate } from 'react-router-dom';
import { type Announcement, TONES, isTone, poseUrl } from '../../data/announcements';

// Giao diện thông báo giống mail "Thư của Poko": thẻ trắng viền đậm, sticker Poko, nhãn màu, nút mực có gạch đỏ.
export const INK = '#262a4f', RED = '#e5383b', CREAM = '#fff8ec';

const URL_RE = /(https:\/\/[^\s<>"']+)/g;
function inline(text: string, key: string) {
  // **đậm** trước, rồi link https trong từng mảnh.
  return text.split(/\*\*(.+?)\*\*/g).map((part, i) => {
    const pieces = part.split(URL_RE).map((p, j) => j % 2
      ? <a key={j} href={p} target="_blank" rel="noopener noreferrer" className="text-[#e5383b] underline break-all">{p.replace(/^https:\/\//, '').slice(0, 60)}</a>
      : <React.Fragment key={j}>{p}</React.Fragment>);
    return i % 2 ? <b key={`${key}-${i}`} className="text-[#262a4f]">{pieces}</b> : <React.Fragment key={`${key}-${i}`}>{pieces}</React.Fragment>;
  });
}

/** Nội dung kiểu mail: dòng trống = đoạn, "- " = gạch đầu dòng, **đậm**, link https bấm được. Không dùng HTML. */
export function MailText({ text, className = '' }: { text: string; className?: string }) {
  return (
    <div className={`break-words ${className}`}>
      {text.split(/\n{2,}/).map((block, b) => {
        const lines = block.split('\n');
        if (lines.every(l => /^- /.test(l))) return <ul key={b} className="list-disc pl-5 mb-3 last:mb-0 space-y-0.5">{lines.map((l, i) => <li key={i}>{inline(l.slice(2), `${b}-${i}`)}</li>)}</ul>;
        return <p key={b} className="mb-3 last:mb-0">{lines.map((l, i) => <React.Fragment key={i}>{i > 0 && <br />}{inline(l, `${b}-${i}`)}</React.Fragment>)}</p>;
      })}
    </div>
  );
}

export function Kicker({ a, className = '' }: { a: Pick<Announcement, 'kicker' | 'tone'>; className?: string }) {
  if (!a.kicker) return null;
  const t = TONES[isTone(a.tone) ? a.tone : 'red'];
  return <span className={`inline-block rounded-full px-3 py-1 text-[10px] font-black tracking-[0.15em] ${className}`} style={{ background: t.bg, color: t.fg }}>{a.kicker}</span>;
}

/** Nút mực gạch đỏ như mail. Đường dẫn trong web thì chuyển trang, https thì mở tab mới. */
export function PokoButton({ a, onGo, small }: { a: Pick<Announcement, 'linkUrl' | 'linkLabel'>; onGo?: () => void; small?: boolean }) {
  const navigate = useNavigate();
  if (!a.linkUrl) return null;
  const cls = `poko-ink inline-block rounded-2xl bg-[#262a4f] text-white font-bold border-b-4 border-[#e5383b] hover:brightness-125 active:translate-y-px cursor-pointer ${small ? 'px-5 py-2 text-sm' : 'px-8 py-3 text-base'}`;
  const label = `${a.linkLabel || 'Xem ngay'} →`;
  return a.linkUrl.startsWith('/')
    ? <button type="button" className={cls} onClick={() => { onGo?.(); navigate(a.linkUrl!); }}>{label}</button>
    : <a className={cls} href={a.linkUrl} target="_blank" rel="noopener noreferrer" onClick={onGo}>{label}</a>;
}

/** Thẻ đầy đủ (cửa sổ khi mở web, xem trước trong admin). */
export function PokoLetter({ a, onGo, footer, meta, compact }: { a: Partial<Announcement> & Pick<Announcement, 'title' | 'body'>; onGo?: () => void; footer?: React.ReactNode; meta?: string; compact?: boolean }) {
  return (
    <div className="rounded-[26px] border-2 border-[#262a4f] bg-[#ffffff] text-[#3b3f5c] px-5 sm:px-6 pt-4 pb-4 text-[15px] leading-relaxed">
      <div className={`text-center border-b-2 border-dashed border-[#f1e3d0] ${compact ? 'pb-2 mb-2' : 'pb-3 mb-3'}`}>
        <img src="/mail/poko/logo.png" alt="PokoNihongo" width={120} className={`mx-auto h-auto ${compact ? 'w-[104px]' : 'w-[120px]'}`} />
      </div>
      <img src={a.imageUrl || poseUrl(a.pose)} alt="" className={a.imageUrl ? `w-full object-cover rounded-2xl mb-3 ${compact ? 'max-h-40' : 'max-h-52'}` : compact ? 'mx-auto w-24 h-24 sm:w-28 sm:h-28 mb-1' : 'mx-auto w-36 h-36 sm:w-40 sm:h-40 mb-2'} />
      <div className="text-center">
        <Kicker a={a} className="mb-2" />
        {meta && <div className="text-[11px] text-[#8a8fa8] mb-1">{meta}</div>}
        <h2 id="ann-popup-title" className="text-xl sm:text-[22px] font-black leading-snug text-[#262a4f] mb-3">{a.title}</h2>
      </div>
      <MailText text={a.body} />
      {a.linkUrl && <div className="text-center mt-5"><PokoButton a={a} onGo={onGo} /></div>}
      {footer}
    </div>
  );
}
