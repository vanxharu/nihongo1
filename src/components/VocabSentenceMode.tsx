import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { VocabularyItem } from '../types';
import { convertRomajiToHiragana } from '../utils/romajiInput';
import { useRomajiField } from '../hooks/useRomajiField';
import { useKeepAboveKeyboard } from '../hooks/useKeepAboveKeyboard';
import { showLearningFeedback } from '../utils/learningMotion';

// Bỏ khoảng trắng và dấu câu để so sánh câu người học gõ với câu mẫu.
const norm = (s: string) => s.replace(/[\s。、．，,.!！?？「」『』・〜~]/g, '');
const clean = (s: string) => s.replace(/〈する〉/g, '').replace(/[(（][^)）]*[)）]/g, '').replace(/[～〜~\s]/g, '');

/**
 * Chỗ trống trong câu ví dụ: chính từ đang học (viết bằng chữ Hán hoặc kana) nếu nó xuất hiện nguyên dạng.
 * Từ đã chia (食べました) không tách chắc chắn được nên khi đó người học gõ cả câu.
 */
export function findBlank(sentence: string, item: Pick<VocabularyItem, 'kanji' | 'hiragana'>): { before: string; word: string; after: string } | null {
  for (const w of [clean(item.kanji || ''), clean(item.hiragana || '')]) {
    if (!w) continue;
    const at = sentence.indexOf(w);
    if (at >= 0 && w.length < norm(sentence).length) return { before: sentence.slice(0, at), word: w, after: sentence.slice(at + w.length) };
  }
  return null;
}

/** Luyện câu: điền từ đang học vào chỗ trống của câu ví dụ (gõ romaji tự đổi sang kana); nếu không tách được thì gõ cả câu. */
export default function VocabSentenceMode({ item, tools, onNext }: { item: VocabularyItem; tools?: React.ReactNode; onNext: () => void }) {
  const field = useRomajiField();
  const actionsRef = useKeepAboveKeyboard<HTMLDivElement>();
  const text = field.text;
  const [res, setRes] = useState<'ok' | 'bad' | 'shown' | null>(null);
  const composing = useRef(false);
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { field.set(''); setRes(null); }, [item]);
  const answer = item.exampleSentence || '';
  const kana = item.exampleReading || '';
  const blank = useMemo(() => findBlank(answer, item), [answer, item]);
  const done = res === 'ok' || res === 'shown';
  useEffect(() => { if (done) nextRef.current?.focus(); }, [done]);

  if (!answer || !item.exampleTranslation) {
    return (
      <div className="w-full max-w-lg mx-auto text-center space-y-3">
        <p className="text-sm text-slate-500">Từ này chưa có câu ví dụ.</p>
        {tools}
        <button onClick={onNext} className="px-5 py-2 rounded-xl bg-slate-900 text-white text-sm font-bold">Từ tiếp</button>
      </div>
    );
  }

  const check = () => {
    const t = norm(convertRomajiToHiragana(text, true));
    if (!t) return;
    const ok = blank
      ? t === norm(blank.word) || t === norm(clean(item.hiragana || '')) || t === norm(clean(item.kanji || ''))
      : t === norm(answer) || (!!kana && t === norm(kana));
    showLearningFeedback(ok ? 'correct' : 'incorrect');
    setRes(ok ? 'ok' : 'bad');
  };
  const onChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => { field.props.onChange(e); if (res === 'bad') setRes(null); };
  const onEnter = (e: React.KeyboardEvent) => {
    field.props.onKeyDown(e);
    // Enter của bộ gõ tiếng Nhật (đang chọn chữ) không phải là nộp bài.
    if (e.key !== 'Enter' || e.shiftKey || composing.current || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (done) onNext(); else check();
  };
  const fieldCls = `rounded-xl border-2 text-slate-900 ${res === 'ok' ? 'border-emerald-500 bg-emerald-50' : res === 'bad' ? 'border-rose-400 bg-rose-50' : 'border-slate-300 bg-white'}`;
  const inputProps = {
    value: field.props.value, disabled: done, lang: 'ja', autoFocus: true, autoCapitalize: 'off', autoCorrect: 'off', autoComplete: 'off', spellCheck: false,
    onCompositionStart: () => { composing.current = true; },
    onCompositionEnd: () => { composing.current = false; },
    onKeyDown: onEnter,
  };

  return (
    <div className="w-full max-w-lg mx-auto space-y-4">
      <div className="text-center space-y-1">
        <span className="text-xs text-slate-500 font-mono font-bold uppercase tracking-wide">{blank ? 'Điền từ vào chỗ trống:' : 'Viết câu tiếng Nhật:'}</span>
        <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">{item.exampleTranslation}</h3>
        {tools}
      </div>

      {blank ? (
        <p lang="ja" className="text-center text-xl leading-[2.4] text-slate-900 dark:text-white">
          {blank.before}
          {done
            ? <span className={`mx-1 rounded-md px-1.5 font-bold ${res === 'ok' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>{blank.word}</span>
            : <input key={item.id} {...inputProps} onChange={onChange} aria-label="Từ còn thiếu"
                style={{ width: `calc(${Math.max(3, (item.hiragana || blank.word).length)}em + 20px)` }}
                className={`mx-1 h-10 px-2 text-center align-middle text-lg ${fieldCls}`} />}
          {blank.after}
        </p>
      ) : (
        <textarea key={item.id} {...inputProps} rows={2} onChange={onChange} placeholder="Gõ romaji (tự đổi sang kana) hoặc dùng bàn phím tiếng Nhật"
          className={`w-full p-3 text-lg ${fieldCls}`} />
      )}
      {!done && field.preview && <p lang="ja" className="-mt-2 text-center text-lg text-slate-700 dark:text-slate-200">→ {field.preview}</p>}

      <div className="text-sm text-slate-500 text-center">
        Gợi ý: <b>{item.meaning}</b>{!blank && <> — dùng từ <b lang="ja">{item.kanji || item.hiragana}</b></>}
      </div>

      {res === 'bad' && <p className="text-sm text-rose-600 font-bold">Chưa đúng, thử lại hoặc xem đáp án.</p>}
      {res === 'ok' && <p className="text-sm text-emerald-700 font-bold">Chính xác!</p>}
      {done && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-center" lang="ja">
          <div className="text-lg font-bold text-slate-900">{answer}</div>
          {kana && kana !== answer && <div className="text-sm text-slate-600">{kana}</div>}
        </div>
      )}
      <div ref={actionsRef} className="flex gap-2">
        {!done && <button onClick={() => setRes('shown')} className="px-4 py-2.5 rounded-xl border text-sm font-bold text-slate-700 bg-white">Xem đáp án</button>}
        {done
          ? <button ref={nextRef} onClick={onNext} className="flex-1 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold">Từ tiếp <span className="hidden sm:inline font-normal opacity-70">(Enter)</span></button>
          : <button disabled={!text.trim()} onClick={check} className="flex-1 py-2.5 rounded-xl bg-amber-600 disabled:opacity-40 text-white text-sm font-bold">Kiểm tra <span className="hidden sm:inline font-normal opacity-80">(Enter)</span></button>}
      </div>
      {!done && <button onClick={onNext} className="w-full text-xs text-slate-500 underline">Bỏ qua</button>}
    </div>
  );
}
