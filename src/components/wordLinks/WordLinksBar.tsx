import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Loader2, Network, X } from 'lucide-react';
import type { VocabularyItem } from '../../types';
import type { WordLinkEntry, WordLinkSnippet } from '../../utils/wordLinks';
import { highlightRange, kanjiChars } from '../../utils/wordLinks';
import type { KanjiInfo } from '../../data/kanjiDictionary';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { entryOf, KIND_META, loadWordLinksDetail, loadWordLinksIndex, type LinkKind } from './wordLinksData';

type Detail = { snippets: WordLinkSnippet[]; kanji: Record<string, KanjiInfo> };

function useWordEntry(id: string) {
  const [entry, setEntry] = useState<WordLinkEntry | undefined>();
  useEffect(() => {
    let alive = true;
    loadWordLinksIndex().then(ix => { if (alive) setEntry(ix.w[id]); }).catch(() => { /* mạng lỗi: chỉ còn kanji */ });
    return () => { alive = false; };
  }, [id]);
  return entry;
}

function useDetail(active: boolean) {
  const [detail, setDetail] = useState<Detail | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!active || detail) return;
    let alive = true;
    loadWordLinksDetail().then(d => { if (alive) setDetail(d); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [active, detail]);
  return { detail, failed };
}

/** Câu tiếng Nhật với từ đang học được tô đậm. */
export function HighlightedJp({ word, text }: { word: VocabularyItem; text: string }) {
  const range = useMemo(() => highlightRange(word, text), [word, text]);
  if (!range) return <span lang="ja">{text}</span>;
  return (
    <span lang="ja">
      {text.slice(0, range[0])}
      <mark className="bg-amber-400/25 text-amber-200 rounded px-0.5">{text.slice(range[0], range[1])}</mark>
      {text.slice(range[1])}
    </span>
  );
}

function SnippetCard({ s, word, onOpen }: { s: WordLinkSnippet; word: VocabularyItem; onOpen: (url: string) => void }) {
  const meta = KIND_META[s.k];
  return (
    <div className={`rounded-lg border ${meta.ring} p-2.5 flex flex-col gap-1`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className={`text-xs font-bold ${meta.text} break-words`} lang="ja">{s.t}</div>
          <div className="text-[11px] text-slate-400">{s.s}</div>
        </div>
        <button type="button" onClick={() => onOpen(s.u)}
          className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-slate-100 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-md px-2 py-1">
          Mở bài đầy đủ <ArrowRight className="w-3 h-3" />
        </button>
      </div>
      <div className="text-sm text-slate-100 leading-relaxed"><HighlightedJp word={word} text={s.jp} /></div>
      {s.vi && <div className="text-xs text-slate-400 leading-snug">{s.vi}</div>}
    </div>
  );
}

function KanjiCard({ ch, info, onOpen }: { ch: string; info?: KanjiInfo; onOpen?: (ch: string) => void }) {
  return (
    <div className={`rounded-lg border ${KIND_META.k.ring} p-2.5 flex items-center gap-3`}>
      <span lang="ja" className="text-3xl font-bold text-white leading-none w-10 text-center">{ch}</span>
      <div className="min-w-0 flex-1">
        {info ? (
          <>
            <div className="text-xs font-bold text-pink-300 uppercase">{info.han_viet} <span className="normal-case text-slate-300 font-medium">· {info.meaning}</span></div>
            <div lang="ja" className="text-[11px] text-slate-400 break-words">
              {info.onyomi && <span><b className="text-sky-300">音</b> {info.onyomi}</span>}
              {info.onyomi && info.kunyomi && <span className="mx-1 text-slate-600">|</span>}
              {info.kunyomi && <span><b className="text-amber-300">訓</b> {info.kunyomi}</span>}
            </div>
          </>
        ) : <div className="text-xs text-slate-400">Chưa có trong từ điển kanji, mở chi tiết để xem cách viết.</div>}
      </div>
      {onOpen && (
        <button type="button" onClick={() => onOpen(ch)}
          className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-slate-100 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-md px-2 py-1">
          Chi tiết Kanji <ArrowRight className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}

/** Danh sách xem trước của một loại liên kết. */
function KindPreview({ kind, word, entry, detail, failed, kanji, onOpenUrl, onSelectKanji }: {
  kind: LinkKind; word: VocabularyItem; entry?: WordLinkEntry; detail: Detail | null; failed: boolean; kanji: string[];
  onOpenUrl: (url: string) => void; onSelectKanji?: (ch: string) => void;
}) {
  if (failed) return <div className="text-xs text-rose-300">Không tải được nội dung liên kết, hãy thử lại sau.</div>;
  if (!detail) return <div className="flex items-center gap-2 text-xs text-slate-400"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang tải…</div>;
  if (kind === 'k') return <div className="flex flex-col gap-2">{kanji.map(ch => <KanjiCard key={ch} ch={ch} info={detail.kanji[ch]} onOpen={onSelectKanji} />)}</div>;
  const { total, ids } = entryOf(entry, kind);
  return (
    <div className="flex flex-col gap-2">
      {ids.map(i => detail.snippets[i] && <SnippetCard key={i} s={detail.snippets[i]} word={word} onOpen={onOpenUrl} />)}
      {total > ids.length && <div className="text-[11px] text-slate-400">Và {total - ids.length} bài khác có từ này.</div>}
    </div>
  );
}

function useLinkCounts(word: VocabularyItem, entry?: WordLinkEntry) {
  const kanji = useMemo(() => kanjiChars(word.kanji || ''), [word.kanji]);
  const counts: Record<LinkKind, number> = { k: kanji.length, g: entryOf(entry, 'g').total, r: entryOf(entry, 'r').total, d: entryOf(entry, 'd').total };
  return { kanji, counts };
}

/** Hàng nút liên kết ở cuối thẻ từ: bấm để xem trước, hoặc mở sơ đồ. */
export default function WordLinksBar({ word, onSelectKanji }: { word: VocabularyItem; onSelectKanji?: (ch: string) => void }) {
  const entry = useWordEntry(word.id);
  const { kanji, counts } = useLinkCounts(word, entry);
  const [open, setOpen] = useState<LinkKind | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const { detail, failed } = useDetail(open !== null || mapOpen);
  const navigate = useNavigate();
  const kinds = (['k', 'g', 'r', 'd'] as LinkKind[]).filter(k => counts[k] > 0);
  if (!kinds.length) return null;
  const openUrl = (url: string) => { setMapOpen(false); navigate(url); window.scrollTo({ top: 0 }); };
  const selectKanji = onSelectKanji ? (ch: string) => { setMapOpen(false); onSelectKanji(ch); } : undefined;

  return (
    <div className="border-t border-slate-700/70 bg-[#1E212E] px-3 py-2 flex flex-col gap-2 w-full" onClick={e => e.stopPropagation()}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-bold text-slate-400 mr-0.5">Liên kết:</span>
        {kinds.map(k => {
          const meta = KIND_META[k];
          const active = open === k;
          return (
            <button key={k} type="button" aria-expanded={active} onClick={() => setOpen(active ? null : k)}
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold transition-colors ${active ? `${meta.ring} ${meta.text}` : 'border-slate-700 text-slate-300 hover:border-slate-500'}`}>
              <span lang="ja" style={{ color: meta.color }}>{meta.short}</span>{meta.label}
              <span className="text-slate-400 font-mono">{counts[k]}</span>
            </button>
          );
        })}
        <button type="button" onClick={() => setMapOpen(true)}
          className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-300 hover:bg-amber-500/20">
          <Network className="w-3 h-3" /> Xem sơ đồ
        </button>
      </div>
      {open && <KindPreview kind={open} word={word} entry={entry} detail={detail} failed={failed} kanji={kanji} onOpenUrl={openUrl} onSelectKanji={selectKanji} />}
      {mapOpen && createPortal(
        <WordLinksMap word={word} entry={entry} kanji={kanji} counts={counts} detail={detail} failed={failed}
          onClose={() => setMapOpen(false)} onOpenUrl={openUrl} onSelectKanji={selectKanji} />,
        document.body,
      )}
    </div>
  );
}

// ── Sơ đồ mạng nhện ─────────────────────────────────────────────────────────
const W = 720, H = 500, CX = W / 2, CY = H / 2;
const MAP_LEAVES = 5;
/** Bề rộng ước lượng của nhãn: chữ Nhật ~ 1 em, chữ Latin ~ 0.6 em. */
const labelWidth = (s: string, size: number) => [...s].reduce((w, ch) => w + (/[\u3000-\u9fff\uff00-\uffef]/.test(ch) ? size : size * 0.6), 0) + 18;
const BRANCH_ANGLE: Record<LinkKind, number> = { k: -135, g: -45, r: 45, d: 135 };
const rad = (deg: number) => (deg * Math.PI) / 180;
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

type Leaf = { key: string; kind: LinkKind; label: string; x: number; y: number; snippet?: number; kanji?: string };

function WordLinksMap({ word, entry, kanji, counts, detail, failed, onClose, onOpenUrl, onSelectKanji }: {
  word: VocabularyItem; entry?: WordLinkEntry; kanji: string[]; counts: Record<LinkKind, number>; detail: Detail | null; failed: boolean;
  onClose: () => void; onOpenUrl: (url: string) => void; onSelectKanji?: (ch: string) => void;
}) {
  const dialogRef = useDialogFocus<HTMLDivElement>(true, onClose);
  const [picked, setPicked] = useState<Leaf | null>(null);
  const kinds = (['k', 'g', 'r', 'd'] as LinkKind[]).filter(k => counts[k] > 0);

  const { branches, leaves } = useMemo(() => {
    const branches = kinds.map(k => ({ kind: k, x: CX + 120 * Math.cos(rad(BRANCH_ANGLE[k])), y: CY + 125 * Math.sin(rad(BRANCH_ANGLE[k])) }));
    const leaves: Leaf[] = [];
    for (const k of kinds) {
      const items: Omit<Leaf, 'x' | 'y'>[] = k === 'k'
        ? kanji.slice(0, MAP_LEAVES).map(ch => ({ key: `k${ch}`, kind: k, label: ch, kanji: ch }))
        : entryOf(entry, k).ids.slice(0, MAP_LEAVES).map(id => ({ key: `${k}${id}`, kind: k, label: detail?.snippets[id] ? leafLabel(detail.snippets[id]) : '…', snippet: id }));
      const spread = Math.min(66, 17 * Math.max(items.length - 1, 0));
      items.forEach((it, i) => {
        const a = BRANCH_ANGLE[k] + (items.length > 1 ? -spread / 2 + (spread * i) / (items.length - 1) : 0);
        const r = i % 2 ? 244 : 214;
        leaves.push({ ...it, x: CX + r * Math.cos(rad(a)) * 1.22, y: CY + r * Math.sin(rad(a)) * 0.88 });
      });
    }
    return { branches, leaves };
  }, [kinds.join(), kanji, entry, detail]);

  const title = word.kanji || word.hiragana;
  const pickedSnippet = picked?.snippet !== undefined ? detail?.snippets[picked.snippet] : undefined;

  return (
    <div className="fixed inset-0 z-[130] bg-black/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4" onClick={onClose}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label={`Sơ đồ liên kết của từ ${title}`}
        className="w-full max-w-3xl max-h-[95vh] overflow-y-auto rounded-2xl border border-slate-700 bg-[#171A26] shadow-2xl"
        onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700/70">
          <div className="min-w-0">
            <div className="text-sm font-bold text-slate-100">Sơ đồ liên kết · <span lang="ja">{title}</span></div>
            <div className="text-[11px] text-slate-400">Bấm vào một nhánh để xem trước, rồi mở bài đầy đủ ở tab kia.</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng sơ đồ" className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"><X className="w-5 h-5" /></button>
        </div>

        <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[620px] mx-auto block h-auto select-none" role="group" aria-label="Sơ đồ">
          {branches.map(b => (
            <line key={`c${b.kind}`} x1={CX} y1={CY} x2={b.x} y2={b.y} stroke={KIND_META[b.kind].color} strokeOpacity={0.55} strokeWidth={2.5} />
          ))}
          {leaves.map(l => {
            const b = branches.find(x => x.kind === l.kind)!;
            return <line key={`l${l.key}`} x1={b.x} y1={b.y} x2={l.x} y2={l.y} stroke={KIND_META[l.kind].color} strokeOpacity={0.35} strokeWidth={1.5} />;
          })}
          <g>
            <circle cx={CX} cy={CY} r={56} fill="#3A2F1A" stroke="#F59E0B" strokeWidth={2} />
            <text x={CX} y={CY - 4} textAnchor="middle" fontSize={title.length > 4 ? 20 : 28} fontWeight={700} fill="#fff" lang="ja">{clip(title, 7)}</text>
            <text x={CX} y={CY + 22} textAnchor="middle" fontSize={13} fill="#cbd5e1">{clip(word.meaning || '', 14)}</text>
          </g>
          {branches.map(b => (
            <g key={`b${b.kind}`}>
              <circle cx={b.x} cy={b.y} r={40} fill="#171A26" stroke={KIND_META[b.kind].color} strokeWidth={2} />
              <text x={b.x} y={b.y - 6} textAnchor="middle" fontSize={18} fontWeight={700} fill={KIND_META[b.kind].color} lang="ja">{KIND_META[b.kind].short}</text>
              <text x={b.x} y={b.y + 11} textAnchor="middle" fontSize={11} fill="#e2e8f0">{KIND_META[b.kind].label}</text>
              <text x={b.x} y={b.y + 24} textAnchor="middle" fontSize={10} fill="#94a3b8">{counts[b.kind]} {b.kind === 'k' ? 'chữ' : 'bài'}</text>
            </g>
          ))}
          {leaves.map(l => {
            const active = picked?.key === l.key;
            const label = l.kind === 'k' ? l.label : clip(l.label, 7);
            const size = l.kind === 'k' ? 20 : 14;
            const w = l.kind === 'k' ? 40 : Math.max(56, labelWidth(label, size));
            return (
              <g key={l.key} role="button" tabIndex={0} aria-label={`${KIND_META[l.kind].label}: ${l.label}`} className="cursor-pointer outline-none"
                onClick={() => setPicked(l)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPicked(l); } }}>
                <rect x={l.x - w / 2} y={l.y - 17} width={w} height={34} rx={17}
                  fill={active ? KIND_META[l.kind].color : '#1E2233'} fillOpacity={active ? 0.3 : 1}
                  stroke={KIND_META[l.kind].color} strokeWidth={active ? 2 : 1} />
                <text x={l.x} y={l.y + size * 0.36} textAnchor="middle" fontSize={size} fill="#f1f5f9" lang="ja">{label}</text>
              </g>
            );
          })}
        </svg>

        <div className="px-4 pb-4 min-h-[88px]">
          {failed ? <div className="text-xs text-rose-300">Không tải được nội dung liên kết, hãy thử lại sau.</div>
            : !detail ? <div className="flex items-center gap-2 text-xs text-slate-400"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang tải…</div>
            : picked?.kanji ? <KanjiCard ch={picked.kanji} info={detail.kanji[picked.kanji]} onOpen={onSelectKanji} />
            : pickedSnippet ? <SnippetCard s={pickedSnippet} word={word} onOpen={onOpenUrl} />
            : <div className="text-xs text-slate-400 text-center pt-3">Chọn một ô ở ngoài cùng để xem câu có từ <span lang="ja" className="text-slate-200">{title}</span>.</div>}
        </div>
      </div>
    </div>
  );
}

/** Nhãn ngắn trên sơ đồ: mẫu ngữ pháp, hoặc phần tiếng Nhật của tên bài đọc, hoặc "Bài nghe". */
function leafLabel(s: WordLinkSnippet) {
  if (s.k === 'g') return s.t.replace(/^[^぀-ヿ一-鿿〜～]*/, '') || s.t;
  if (s.k === 'r') return (s.t.includes(' — ') ? s.t.split(' — ').pop()! : s.t.split('·').pop()!).trim() || s.t;
  return s.t;
}
