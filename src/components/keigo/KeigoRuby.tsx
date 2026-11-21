import React, { createContext, useContext, useEffect, useState } from 'react';
import { KEIGO_FURIGANA } from '../../data/keigoFurigana';

const MARK = /\{([^|{}]+)\|([^{}]+)\}/g;

/** Chuỗi có sẵn furigana: tra bảng sinh sẵn (scripts/gen-keigo-furigana.ts), nếu không có thì giữ nguyên. */
export const withFurigana = (text: string) => KEIGO_FURIGANA[text] ?? text;

/** Bỏ đánh dấu {漢字|よみ} (để đọc to / sao chép). */
export const stripFurigana = (text: string) => text.replace(MARK, '$1');

/** Hiện chữ có furigana. Nhận chuỗi gốc (tra bảng) hoặc chuỗi đã đánh dấu {漢字|よみ}. */
export function R({ text, className }: { text: string; className?: string }) {
  // AI đôi khi viết {謙譲語} thiếu cách đọc: bỏ ngoặc, giữ chữ.
  const src = withFurigana(text).replace(/\{([^|{}]+)\}/g, '$1');
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of src.matchAll(MARK)) {
    if (m.index! > last) out.push(src.slice(last, m.index));
    out.push(<ruby key={m.index}>{m[1]}<rt className="select-none text-[0.58em] font-normal text-[var(--ui-muted)]">{m[2]}</rt></ruby>);
    last = m.index! + m[0].length;
  }
  if (last < src.length) out.push(src.slice(last));
  return <span className={className}>{out}</span>;
}

/** Ẩn / hiện nghĩa tiếng Việt (bản dịch) trong phần Lý thuyết – Tình huống. Nhớ lựa chọn trên máy. */
const ShowViContext = createContext<[boolean, (v: boolean) => void]>([true, () => {}]);
export const useShowVi = () => useContext(ShowViContext);

export function ShowViProvider({ children }: { children: React.ReactNode }) {
  const [show, setShow] = useState(() => { try { return localStorage.getItem('keigo_show_vi') !== '0'; } catch { return true; } });
  useEffect(() => { try { localStorage.setItem('keigo_show_vi', show ? '1' : '0'); } catch { /* ignore */ } }, [show]);
  return <ShowViContext.Provider value={[show, setShow]}>{children}</ShowViContext.Provider>;
}

/** Bản dịch tiếng Việt: ẩn khi người học tắt "Nghĩa". */
export function Vi({ children, className }: { children: React.ReactNode; className?: string }) {
  const [show] = useShowVi();
  return show ? <div className={className}>{children}</div> : null;
}
