import React, { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookOpen, Check, ChevronDown, ExternalLink, Eye, EyeOff, HandHeart, MessagesSquare, Volume2, X } from 'lucide-react';
import {
  KEIGO_CONFUSIONS, KEIGO_DECISION, KEIGO_LINE_VI, KEIGO_RULES, KEIGO_SITUATIONS, KEIGO_SOURCE, KEIGO_TIPS, KEIGO_TYPES, KEIGO_VERBS, VERB_COLUMNS,
  type KeigoExample,
} from '../../data/keigo';
import { AskKeigoAiButton, KeigoAssistantProvider } from './KeigoAssistant';
import { R, ShowViProvider, Vi, useShowVi } from './KeigoRuby';
import { speakable } from '../../utils/keigoSpeech';
import { speakJapanese } from '../../utils/audio';
import VocabularyPractice from '../VocabularyPractice';
import { useFreeDaily, VipLimitCard } from '../upgrade/VipGate';
import type { UserProfile, VocabularyItem } from '../../types';

const card = 'rounded-2xl border border-[var(--ui-line)] bg-[var(--ui-surface)]';
const say = (text: string) => speakJapanese(speakable(text));

function Speak({ text, small }: { text: string; small?: boolean }) {
  return (
    <button type="button" onClick={e => { e.stopPropagation(); say(text); }} aria-label="Nghe"
      className={`inline-grid shrink-0 place-items-center rounded-full text-[var(--ui-primary)] hover:bg-[var(--ui-tint)] ${small ? 'h-6 w-6' : 'h-8 w-8'}`}>
      <Volume2 className={small ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
    </button>
  );
}

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex rounded-full border border-[var(--ui-line)] bg-[var(--ui-soft)] p-0.5 text-xs font-bold">
      {options.map(o => (
        <button key={o.id} type="button" role="tab" aria-selected={value === o.id} onClick={() => onChange(o.id)}
          className={`rounded-full px-3 py-1.5 transition-colors ${value === o.id ? 'bg-[var(--ui-primary)] text-[var(--ui-on-primary)]' : 'text-[var(--ui-muted)] hover:text-[var(--ui-ink)]'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function ExampleLine({ ex, tone }: { ex: KeigoExample; tone?: 'good' | 'bad' }) {
  const mark = tone === 'good' ? <Check className="mt-1 h-4 w-4 shrink-0 text-[var(--ui-success)]" /> : tone === 'bad' ? <X className="mt-1 h-4 w-4 shrink-0 text-[var(--ui-error)]" /> : null;
  return (
    <li className="flex items-start gap-2">
      {mark}
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-1">
          <span lang="ja" className={`font-jp text-[15px] leading-loose ${tone === 'bad' ? 'text-[var(--ui-error)]' : ''}`}><R text={ex.ja} /></span>
          {tone !== 'bad' && <Speak text={ex.ja} small />}
        </div>
        {ex.plain && <div lang="ja" className="font-jp text-xs leading-loose text-[var(--ui-muted)]">thường: <R text={ex.plain} /></div>}
        <Vi className="text-[13px] text-[var(--ui-muted)]"><R text={ex.vi} /></Vi>
      </div>
    </li>
  );
}

function Theory() {
  const [part, setPart] = useState<'loai' | 'nham' | 'quy-tac' | 'bang'>('nham');
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto [scrollbar-width:none]">
        <Seg<'loai' | 'nham' | 'quy-tac' | 'bang'> label="Phần lý thuyết" value={part} onChange={setPart}
          options={[{ id: 'nham', label: 'Dễ nhầm & mẹo' }, { id: 'loai', label: '5 loại' }, { id: 'quy-tac', label: 'Quy tắc' }, { id: 'bang', label: 'Bảng động từ' }]} />
      </div>
      {part === 'loai' && <Types />}
      {part === 'nham' && <Confusions />}
      {part === 'quy-tac' && <Rules />}
      {part === 'bang' && <VerbTable />}
    </div>
  );
}

function Confusions() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <section className={`${card} space-y-3 p-4`}>
        <h2 className="font-bold">3 câu tự hỏi trước khi nói</h2>
        <ol className="space-y-2.5">
          {KEIGO_DECISION.map((d, i) => (
            <li key={d.q} className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--ui-primary)] text-xs font-bold text-[var(--ui-on-primary)]">{i + 1}</span>
              <div className="min-w-0 space-y-1 text-sm">
                <div className="font-semibold"><R text={d.q} /></div>
                <div className="leading-loose"><span className="font-semibold text-[var(--ui-success)]">→ </span><R text={d.yes} /></div>
                <div className="leading-loose text-[var(--ui-muted)]"><span className="font-semibold">→ </span><R text={d.no} /></div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <h2 className="pt-1 text-base font-bold">Mẹo nhớ</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {KEIGO_TIPS.map(t => (
          <section key={t.title} className={`${card} space-y-2 p-4`}>
            <h3 className="font-bold leading-loose text-[var(--ui-primary)]"><R text={t.title} className="font-jp" /></h3>
            <p className="text-sm leading-loose"><R text={t.body} /></p>
            <ul className="space-y-1.5">{t.examples.map(ex => <ExampleLine key={ex.ja} ex={ex} />)}</ul>
          </section>
        ))}
      </div>

      <h2 className="pt-1 text-base font-bold">Các cặp dễ nhầm</h2>
      {KEIGO_CONFUSIONS.map(c => {
        const isOpen = open === c.id;
        return (
          <section key={c.id} className={card}>
            <button type="button" onClick={() => setOpen(isOpen ? null : c.id)} aria-expanded={isOpen} className="flex w-full items-center gap-2 p-4 text-left">
              <span lang="ja" className="flex-1 font-jp text-[15px] font-semibold leading-loose"><R text={c.pair[0]} /> <span className="text-[var(--ui-muted)]">vs</span> <R text={c.pair[1]} /></span>
              <span className="text-[11px] text-[var(--ui-muted)]">{c.ref}</span>
              <ChevronDown className={`h-5 w-5 shrink-0 text-[var(--ui-muted)] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            {isOpen && (
              <div className="space-y-3 border-t border-[var(--ui-line)] p-4 pt-3 text-sm">
                <div className="grid gap-2 sm:grid-cols-2">
                  {c.pair.map((p, i) => (
                    <div key={p} className="rounded-xl bg-[var(--ui-soft)] p-3">
                      <div lang="ja" className="font-jp font-bold leading-loose"><R text={p} /></div>
                      <div className="leading-loose text-[var(--ui-muted)]"><R text={c.who[i]} /></div>
                    </div>
                  ))}
                </div>
                <p className="leading-loose"><span className="font-semibold">Vì sao dễ nhầm: </span><R text={c.trap} /></p>
                <p className="leading-loose"><span className="font-semibold text-[var(--ui-primary)]">Cách nhớ: </span><R text={c.fix} /></p>
                <ul className="space-y-2">
                  <ExampleLine ex={c.good} tone="good" />
                  {c.bad && <ExampleLine ex={c.bad} tone="bad" />}
                </ul>
                <AskKeigoAiButton label="Hỏi AI thêm ví dụ" draft={`Cho tôi thêm 3 ví dụ phân biệt ${c.pair[0]} và ${c.pair[1]}, kèm giải thích ngắn.`} context={`${c.pair[0]} vs ${c.pair[1]}: ${c.who.join(' / ')}`} />
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Types() {
  const [open, setOpen] = useState<string | null>(KEIGO_TYPES[0].id);
  return (
    <div className="space-y-3">
      <p className="text-sm leading-loose text-[var(--ui-muted)]">
        <R text="『{敬語|けいご}の{指針|ししん}』 chia kính ngữ thành 5 loại. Cách chia 3 loại quen thuộc ({尊敬語|そんけいご}・{謙譲語|けんじょうご}・{丁寧語|ていねいご}) vẫn dùng được: {謙譲語|けんじょうご} được tách thành Ⅰ và Ⅱ, {丁寧語|ていねいご} tách ra {美化語|びかご}." />
      </p>
      {KEIGO_TYPES.map(t => {
        const isOpen = open === t.id;
        return (
          <section key={t.id} className={card}>
            <button type="button" onClick={() => setOpen(isOpen ? null : t.id)} aria-expanded={isOpen}
              className="flex w-full items-center gap-3 p-4 text-left">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span lang="ja" className="font-jp text-lg font-bold leading-loose"><R text={t.name} /></span>
                  <span className="text-sm font-semibold">{t.vi}</span>
                </div>
                <div lang="ja" className="font-jp text-xs leading-loose text-[var(--ui-muted)]"><R text={t.pattern} /></div>
              </div>
              <ChevronDown className={`h-5 w-5 shrink-0 text-[var(--ui-muted)] transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>
            {isOpen && (
              <div className="space-y-3 border-t border-[var(--ui-line)] p-4 pt-3">
                <div>
                  <p lang="ja" className="font-jp text-[15px] font-semibold leading-loose"><R text={t.definition} /></p>
                  <Vi className="text-sm leading-loose text-[var(--ui-muted)]"><R text={t.definitionVi} /></Vi>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {t.words.map(w => (
                    <button key={w} type="button" onClick={() => say(w)} lang="ja"
                      className="rounded-full border border-[var(--ui-line)] px-2.5 py-1 font-jp text-sm leading-loose hover:border-[var(--ui-primary)]"><R text={w} /></button>
                  ))}
                </div>
                <ul className="space-y-2">{t.examples.map(ex => <ExampleLine key={ex.ja} ex={ex} />)}</ul>
                <ul className="list-disc space-y-1 pl-5 text-sm leading-loose">{t.points.map(p => <li key={p}><R text={p} /></li>)}</ul>
                <div className="text-[11px] text-[var(--ui-muted)]">指針 trang {t.page}</div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Rules() {
  return (
    <div className="space-y-3">
      {KEIGO_RULES.map(r => (
        <section key={r.id} className={`${card} space-y-2 p-4`}>
          <h3 className="font-bold leading-loose"><R text={r.title} className="font-jp" /></h3>
          <p className="text-sm leading-loose"><R text={r.vi} /></p>
          <ul className="space-y-2">
            {r.good.map(ex => <ExampleLine key={ex.ja} ex={ex} tone="good" />)}
            {r.bad.map(ex => <ExampleLine key={ex.ja} ex={ex} tone="bad" />)}
          </ul>
          <div className="text-[11px] text-[var(--ui-muted)]">指針 trang {r.page}</div>
        </section>
      ))}
    </div>
  );
}

function VerbTable() {
  return (
    <div className="space-y-3">
      <p className="text-sm leading-loose text-[var(--ui-muted)]"><R text="Các dạng đặc biệt ({特定形|とくていけい}) phải học thuộc. Chạm vào chữ để nghe." /></p>
      {(
        <div className={`${card} overflow-x-auto`}>
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs text-[var(--ui-muted)]">
              <tr className="border-b border-[var(--ui-line)]">
                <th className="p-3 font-semibold">Thường</th>
                {VERB_COLUMNS.map(c => <th key={c.key} className="p-3 font-semibold leading-loose"><R text={c.name} className="font-jp" /><br />{c.vi}</th>)}
              </tr>
            </thead>
            <tbody>
              {KEIGO_VERBS.map(v => (
                <tr key={v.id} className="border-b border-[var(--ui-line)] last:border-0 align-top">
                  <td className="p-3">
                    <div lang="ja" className="font-jp text-[15px] font-semibold leading-loose"><R text={v.plain} /></div>
                    <Vi className="text-xs text-[var(--ui-muted)]">{v.vi}</Vi>
                  </td>
                  {VERB_COLUMNS.map(c => (
                    <td key={c.key} className="p-3">
                      {v[c.key].length ? v[c.key].map(x => (
                        <button key={x.ja} type="button" onClick={() => say(x.kana)} className="block text-left hover:text-[var(--ui-primary)]">
                          <span lang="ja" className="font-jp text-[15px] leading-loose"><R text={x.ja} /></span>
                        </button>
                      )) : <span className="text-[var(--ui-muted)]">—</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="space-y-1 border-t border-[var(--ui-line)] p-3 text-xs text-[var(--ui-muted)]">
            {KEIGO_VERBS.filter(v => v.note).map(v => <li key={v.id} className="leading-loose"><R text={v.plain} className="font-jp" />: <R text={v.note!} /></li>)}
            <li>Ô "—": không có dạng đặc biệt, dùng dạng chung (お……になる / お……する / ……いたす) nếu phù hợp.</li>
          </ul>
        </div>
      )}
    </div>
  );
}

function Situations() {
  const groups = useMemo(() => [...new Set(KEIGO_SITUATIONS.map(s => s.group))], []);
  const [group, setGroup] = useState<string>('all');
  const list = KEIGO_SITUATIONS.filter(s => group === 'all' || s.group === group);
  return (
    <div className="space-y-3">
      <div className="-mx-3 flex gap-1.5 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {['all', ...groups].map(g => (
          <button key={g} type="button" onClick={() => setGroup(g)}
            className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-bold ${group === g ? 'border-transparent bg-[var(--ui-primary)] text-[var(--ui-on-primary)]' : 'border-[var(--ui-line)] text-[var(--ui-muted)]'}`}>
            {g === 'all' ? `Tất cả ${KEIGO_SITUATIONS.length}` : <R text={g} />}
          </button>
        ))}
      </div>
      {list.map(s => (
        <section key={s.id} className={`${card} space-y-2.5 p-4`}>
          <div className="flex items-start gap-2">
            <span className="mt-1.5 rounded-md bg-[var(--ui-tint)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--ui-primary)]">{s.ref}</span>
            <p lang="ja" className="flex-1 font-jp text-[15px] font-semibold leading-loose"><R text={s.ja} /></p>
          </div>
          <Vi className="text-sm leading-loose text-[var(--ui-muted)]"><R text={s.vi} /></Vi>
          <ul className="space-y-1.5">
            {s.bad && (
              <li className="flex items-start gap-2">
                <X className="mt-2 h-4 w-4 shrink-0 text-[var(--ui-error)]" />
                <div className="min-w-0 flex-1">
                  <span lang="ja" className="font-jp text-[15px] leading-loose text-[var(--ui-error)]"><R text={s.bad} /></span>
                  {KEIGO_LINE_VI[s.bad] && <Vi className="text-[13px] text-[var(--ui-muted)]">{KEIGO_LINE_VI[s.bad]}</Vi>}
                </div>
              </li>
            )}
            {s.good.map(g => (
              <li key={g} className="flex items-start gap-2">
                <Check className="mt-2 h-4 w-4 shrink-0 text-[var(--ui-success)]" />
                <div className="min-w-0 flex-1">
                  <span lang="ja" className="font-jp text-[15px] leading-loose"><R text={g} /></span>
                  {KEIGO_LINE_VI[g] && <Vi className="text-[13px] text-[var(--ui-muted)]">{KEIGO_LINE_VI[g]}</Vi>}
                </div>
                <Speak text={g} small />
              </li>
            ))}
          </ul>
          <p className="rounded-xl bg-[var(--ui-soft)] p-3 text-sm leading-loose"><R text={s.explain} /></p>
          <AskKeigoAiButton draft="Giải thích tình huống này kỹ hơn và cho tôi thêm một tình huống tương tự để luyện." context={`${s.ref} ${s.ja}\n${s.bad ? `✗ ${s.bad}\n` : ''}✓ ${s.good.join(' / ')}`} />
        </section>
      ))}
    </div>
  );
}

type Guide = 'ly-thuyet' | 'tinh-huong';

function ViToggle() {
  const [show, setShow] = useShowVi();
  return (
    <button type="button" onClick={() => setShow(!show)} aria-pressed={show} title={show ? 'Ẩn nghĩa tiếng Việt' : 'Hiện nghĩa tiếng Việt'}
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-xs font-bold ${show ? 'border-[var(--ui-line)] text-[var(--ui-muted)]' : 'border-[var(--ui-primary)] text-[var(--ui-primary)]'}`}>
      {show ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />} Nghĩa
    </button>
  );
}

function GuideDrawer({ guide, onChange, onClose }: { guide: Guide; onChange: (g: Guide) => void; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[205] flex justify-end bg-black/30" onClick={e => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Lý thuyết kính ngữ"
        className="flex h-full w-full max-w-2xl flex-col border-l border-[var(--ui-line)] bg-[var(--ui-surface)] shadow-2xl">
        <div className="flex items-center gap-2 border-b border-[var(--ui-line)] bg-[var(--ui-surface)] px-3 py-2.5">
          <Seg<Guide> label="Phần" value={guide} onChange={onChange}
            options={[{ id: 'ly-thuyet', label: 'Lý thuyết' }, { id: 'tinh-huong', label: `Tình huống ${KEIGO_SITUATIONS.length}` }]} />
          <span className="flex-1" />
          <ViToggle />
          <button type="button" onClick={onClose} aria-label="Đóng" className="grid h-9 w-9 place-items-center rounded-full text-[var(--ui-muted)] hover:bg-[var(--ui-soft)]"><X className="h-5 w-5" /></button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-3 sm:p-4">
          {guide === 'ly-thuyet' ? <Theory /> : <Situations />}
          <Credits />
        </div>
      </div>
    </div>
  );
}

function Credits() {
  return (
    <footer className="space-y-1 px-1 text-[11px] leading-relaxed text-[var(--ui-muted)]">
      <p lang="ja" className="font-jp leading-loose"><R text={KEIGO_SOURCE.credit} /></p>
      <p>
        Nguồn: {KEIGO_SOURCE.publisher} · <a href={KEIGO_SOURCE.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline">PDF gốc <ExternalLink className="h-3 w-3" /></a>
        {' '}· Điều khoản: <a href={KEIGO_SOURCE.terms} target="_blank" rel="noreferrer" className="underline">文部科学省ウェブサイト利用規約</a> (tương thích CC BY 4.0).
        {' '}Một số câu ví dụ trên thẻ lấy từ <a href="https://tatoeba.org" target="_blank" rel="noreferrer" className="underline">Tatoeba</a> (CC BY 2.0 FR, ghi số câu và tác giả ở từng thẻ).
        {' '}Nghĩa, bản dịch và giải thích tiếng Việt do app biên soạn.
      </p>
    </footer>
  );
}

export default function KeigoPage({ userProfile, updateProfile, onEarnXp }: {
  userProfile: UserProfile; updateProfile: (updated: Partial<UserProfile>) => void; onEarnXp: (amount: number) => void;
}) {
  const [params, setParams] = useSearchParams();
  const guide = (['ly-thuyet', 'tinh-huong'] as Guide[]).find(g => g === params.get('xem')) ?? null;
  const setGuide = (g: Guide | null) => setParams(prev => { const next = new URLSearchParams(prev); if (g) next.set('xem', g); else next.delete('xem'); return next; }, { replace: true });
  const [item, setItem] = useState<VocabularyItem | null>(null);
  const free = useFreeDaily('keigo', true);
  const { use } = free;
  // Mỗi thẻ mới hiện ra tính là 1 câu.
  const onItemChange = useCallback((v: VocabularyItem | null) => { setItem(v); if (v) use(); }, [use]);
  const card = item ? { label: item.kanji, context: `Thẻ kính ngữ: ${item.kanji}（${item.hiragana}）— ${item.meaning}\nVí dụ: ${item.exampleSentence}\n${item.notes || ''}` } : undefined;

  return (
    <KeigoAssistantProvider card={card}>
      <div className="mx-auto flex flex-wrap w-full max-w-5xl items-center gap-1.5 px-3 pt-3 sm:gap-2 sm:px-4">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--ui-tint)] text-[var(--ui-primary)]"><HandHeart className="h-4 w-4" /></span>
        <h1 className="mr-auto min-w-0 truncate text-base font-bold max-[419px]:sr-only"><span className="hidden sm:inline">Kính ngữ </span><span lang="ja" className="font-jp">敬語</span></h1>
        <button type="button" onClick={() => setGuide('ly-thuyet')} className="inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap rounded-full border border-[var(--ui-line)] px-2.5 py-1.5 text-xs font-bold hover:border-[var(--ui-primary)]"><BookOpen className="h-3.5 w-3.5" /> Lý thuyết</button>
        <button type="button" onClick={() => setGuide('tinh-huong')} className="inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap rounded-full border border-[var(--ui-line)] px-2.5 py-1.5 text-xs font-bold hover:border-[var(--ui-primary)]"><MessagesSquare className="h-3.5 w-3.5" /> Tình huống</button>
        <AskKeigoAiButton draft="" label="Hỏi AI" solid />
      </div>
      {free.locked ? <VipLimitCard feature="Kính ngữ" /> : <VocabularyPractice keigoMode userProfile={userProfile} updateProfile={updateProfile} onEarnXp={onEarnXp} onItemChange={onItemChange} />}
      {guide && <ShowViProvider><GuideDrawer guide={guide} onChange={setGuide} onClose={() => setGuide(null)} /></ShowViProvider>}
    </KeigoAssistantProvider>
  );
}
