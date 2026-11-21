import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Loader2, Send, Sparkles, Trash2, X } from 'lucide-react';
import { R, withFurigana } from './KeigoRuby';

/** Ngữ cảnh (dòng tình huống, cách nói ✗/✓) → gắn furigana từng đoạn đã có trong bảng. */
const furiganaContext = (text: string) => text.split('\n').map(line => {
  const whole = withFurigana(line);
  if (whole !== line) return whole;
  const m = /^(【\d+】 |✗ |✓ )?(.*)$/.exec(line)!;
  return (m[1] || '') + m[2].split(' / ').map(withFurigana).join(' / ');
}).join('\n');

type Turn = { role: 'user' | 'ai'; text: string; error?: boolean };
interface Ask { (draft: string, context?: string): void }

const AskContext = createContext<Ask>(() => {});
/** Mở trợ lý với câu hỏi soạn sẵn (và nội dung đang xem làm ngữ cảnh). */
export const useAskKeigoAi = () => useContext(AskContext);

const QUICK = [
  'Phân biệt 尊敬語 và 謙譲語 thật dễ hiểu, kèm mẹo nhớ.',
  'Kiểm tra câu của tôi: 先生がおっしゃられました。',
  'Đổi sang kính ngữ khi nói với khách hàng: 社長はいま会議中です。',
  '伺う và 参る khác nhau thế nào?',
];

export function AskKeigoAiButton({ draft, context, label = 'Hỏi AI', solid }: { draft: string; context?: string; label?: string; solid?: boolean }) {
  const ask = useAskKeigoAi();
  return (
    <button type="button" onClick={() => ask(draft, context)}
      className={solid
        ? 'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[var(--ui-primary)] px-2.5 py-1.5 text-xs font-bold text-[var(--ui-on-primary)]'
        : 'inline-flex items-center gap-1 rounded-full border border-[var(--ui-line)] px-2.5 py-1 text-xs font-semibold text-[var(--ui-primary)] hover:border-[var(--ui-primary)]'}>
      <Sparkles className="h-3.5 w-3.5" />{label}
    </button>
  );
}

/** card: thẻ đang học trên màn hình (để hỏi nhanh về thẻ đó). */
export function KeigoAssistantProvider({ children, card }: { children: React.ReactNode; card?: { label: string; context: string } }) {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [context, setContext] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const abort = useRef<AbortController | null>(null);

  const ask: Ask = (text, ctx) => { setDraft(text); setContext(ctx); setOpen(true); };

  useEffect(() => { if (open) setTimeout(() => input.current?.focus(), 50); }, [open]);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' }); }, [turns, busy]);
  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const send = async (text = draft, ctx = context) => {
    const q = text.trim();
    if (!q || busy) return;
    const history = [...turns.filter(t => !t.error), { role: 'user' as const, text: q }];
    setTurns(t => [...t, { role: 'user', text: q }]);
    setDraft('');
    setBusy(true);
    abort.current = new AbortController();
    try {
      const res = await fetch('/api/keigo/assist', {
        method: 'POST', signal: abort.current.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history, context: ctx }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || typeof data?.reply !== 'string') throw new Error(data?.error || 'Trợ lý AI chưa trả lời được. Vui lòng thử lại.');
      setTurns(t => [...t, { role: 'ai', text: data.reply }]);
    } catch (e: any) {
      if (e?.name !== 'AbortError') setTurns(t => [...t, { role: 'ai', text: e?.message || 'Lỗi kết nối.', error: true }]);
    } finally { setBusy(false); }
  };

  return (
    <AskContext.Provider value={ask}>
      {children}
      {open && (
        <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/30 md:items-stretch md:justify-end" onClick={e => e.target === e.currentTarget && setOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label="Trợ lý AI kính ngữ"
            className="flex h-[85vh] w-full flex-col rounded-t-3xl border border-[var(--ui-line)] bg-[var(--ui-surface)] shadow-2xl md:h-full md:max-w-md md:rounded-none md:rounded-l-3xl">
            <div className="flex items-center gap-2 border-b border-[var(--ui-line)] px-4 py-3">
              <Sparkles className="h-5 w-5 text-[var(--ui-primary)]" />
              <div className="min-w-0 flex-1">
                <div className="font-bold">Trợ lý kính ngữ</div>
                <div className="text-[11px] text-[var(--ui-muted)]">Giải thích, sửa câu, đổi câu sang 敬語. AI có thể sai, nên đối chiếu với phần Lý thuyết.</div>
              </div>
              {turns.length > 0 && <button type="button" onClick={() => { abort.current?.abort(); setTurns([]); setContext(undefined); setBusy(false); }} aria-label="Xoá cuộc trò chuyện" className="grid h-9 w-9 place-items-center rounded-full text-[var(--ui-muted)] hover:bg-[var(--ui-soft)]"><Trash2 className="h-4 w-4" /></button>}
              <button type="button" onClick={() => setOpen(false)} aria-label="Đóng" className="grid h-9 w-9 place-items-center rounded-full text-[var(--ui-muted)] hover:bg-[var(--ui-soft)]"><X className="h-5 w-5" /></button>
            </div>

            <div ref={list} className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
              {!turns.length && (
                <div className="space-y-2">
                  <p className="text-sm text-[var(--ui-muted)]">Hỏi bất cứ điều gì về kính ngữ, hoặc dán một câu để AI kiểm tra. Gợi ý:</p>
                  {card && (
                    <button type="button" onClick={() => { setContext(card.context); send(`Giải thích thẻ ${card.label}: dùng khi nào, ai làm hành động, dễ nhầm với gì, kèm 2 ví dụ.`, card.context); }}
                      className="block w-full rounded-xl border border-[var(--ui-primary)] px-3 py-2 text-left text-sm font-semibold text-[var(--ui-primary)]">
                      Giải thích thẻ đang học: <span lang="ja" className="font-jp">{card.label}</span>
                    </button>
                  )}
                  {QUICK.map(q => (
                    <button key={q} type="button" onClick={() => send(q)} lang="vi"
                      className="block w-full rounded-xl border border-[var(--ui-line)] px-3 py-2 text-left text-sm hover:border-[var(--ui-primary)]">{q}</button>
                  ))}
                </div>
              )}
              {context && (
                <div className="rounded-xl bg-[var(--ui-soft)] px-3 py-2 text-xs text-[var(--ui-muted)]">
                  <span className="font-semibold">Đang hỏi về:</span> <span className="whitespace-pre-wrap font-jp leading-loose" lang="ja"><R text={furiganaContext(context)} /></span>
                </div>
              )}
              {turns.map((t, i) => (
                <div key={i} className={t.role === 'user' ? 'flex justify-end' : ''}>
                  <div className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm leading-loose ${t.role === 'user' ? 'bg-[var(--ui-primary)] text-[var(--ui-on-primary)]' : t.error ? 'bg-[var(--ui-error-soft)] text-[var(--ui-error)]' : 'bg-[var(--ui-soft)]'}`}>
                    <R text={t.text} />
                  </div>
                </div>
              ))}
              {busy && <div className="flex items-center gap-2 text-sm text-[var(--ui-muted)]"><Loader2 className="h-4 w-4 animate-spin" /> Đang suy nghĩ…</div>}
            </div>

            <form onSubmit={e => { e.preventDefault(); send(); }} className="flex items-end gap-2 border-t border-[var(--ui-line)] p-3">
              <textarea ref={input} value={draft} onChange={e => setDraft(e.target.value)} rows={2} maxLength={1500}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
                placeholder="Nhập câu hỏi hoặc câu tiếng Nhật cần kiểm tra…"
                className="min-h-[44px] flex-1 resize-none rounded-xl border border-[var(--ui-line)] bg-transparent px-3 py-2 text-sm outline-none focus:border-[var(--ui-primary)]" />
              <button type="submit" disabled={busy || !draft.trim()} aria-label="Gửi"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[var(--ui-primary)] text-[var(--ui-on-primary)] disabled:opacity-40"><Send className="h-4 w-4" /></button>
            </form>
          </div>
        </div>
      )}
    </AskContext.Provider>
  );
}
