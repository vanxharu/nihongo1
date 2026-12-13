import React from 'react';

/** Ghi chú sau khi dùng Gợi ý: đáp án nào đã bị loại và (nếu có lời giải soạn sẵn) vì sao sai. Không nói đáp án đúng. */
export function HintNote({ eliminated, reasons, className = '' }: { eliminated: number[]; reasons?: (string | undefined)[]; className?: string }) {
  if (!eliminated.length) return null;
  const sorted = [...eliminated].sort((a, b) => a - b);
  const explained = sorted.filter(i => reasons?.[i]?.trim());
  return (
    <div className={`hint-note rounded-xl px-3 py-2 text-sm leading-relaxed ${className}`} role="status"
      style={{ background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.45)', borderRadius: 12, padding: '8px 12px', lineHeight: 1.7 }}>
      <p className="font-bold">💡 Gợi ý: đã loại đáp án {sorted.map(i => i + 1).join(' và ')}, đáp án đúng nằm trong {sorted.length > 1 ? 'hai' : 'các'} đáp án còn lại.</p>
      {explained.length > 0 && <ul className="mt-1 space-y-0.5">{explained.map(i => <li key={i}><b>{i + 1}.</b> {reasons![i]}</li>)}</ul>}
    </div>
  );
}
