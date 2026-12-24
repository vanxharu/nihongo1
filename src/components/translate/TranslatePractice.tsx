import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, BookOpen, CheckCircle2, ChevronRight, Eye, History, Lightbulb, Loader2, MapPin, RotateCcw, Shuffle, Sparkles, Volume2 } from 'lucide-react';
import type { JLPTLevel, UserProfile, VocabularyItem } from '../../types';
import { isDue } from '../../utils/srs';
import { buildTranslateQueue, PASS_SCORE, pushHistory, readHistory, recordSentence, sentenceKey, type Sentence, type SentenceHint, type TranslateAttempt } from '../../utils/dailyReview';
import { TARGET_CHOICES, targetChoice, targetLabel, type TargetChoice } from '../../utils/studyTarget';
import { authHeaders } from '../../utils/authHeaders';
import { speakJapanese } from '../../utils/audio';
import { loadDeck } from '../home/HomeToday';
import { GradeView, fetchAiSentence, pickWord } from '../home/DailyReview';
import { SaveWordHeart } from '../home/SaveWordHeart';
import { useFreeDaily, VipLimitCard } from '../upgrade/VipGate';
import { SENTENCE_TOPICS, type GradeResult } from '../../server/translateGrade';
import { showLearningFeedback } from '../../utils/learningMotion';
import './translatePractice.css';

interface Props { userProfile: UserProfile; updateProfile: (p: Partial<UserProfile>) => void; onStudyReward?: (activity: string, amount: number) => boolean }
type Dir = 'vi-ja' | 'ja-vi';
type Source = 'deck' | 'ai';

const DIR_KEY = 'translate_dir', SOURCE_KEY = 'translate_source', TOPIC_KEY = 'translate_topic';
const read = (k: string) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage blocked */ } };
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime(); };
const scoreTone = (n: number) => n >= 80 ? 'good' : n >= 50 ? 'mid' : 'bad';

async function call(url: string, body: unknown) {
  const res = await fetch(url, { method: 'POST', headers: await authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error('Đăng nhập để dùng AI chấm điểm.');
  if (!res.ok) throw new Error(data.error || 'AI đang bận, thử lại sau.');
  return data;
}

/** Trang Luyện tập → Dịch câu: câu theo trình độ (câu đến hạn ôn lên trước) hoặc câu AI theo chủ đề, gợi ý, AI chấm, lịch sử. */
export default function TranslatePractice({ userProfile, updateProfile, onStudyReward }: Props) {
  const [level, setLevel] = useState<TargetChoice>(() => targetChoice(userProfile));
  const [dir, setDir] = useState<Dir>(() => read(DIR_KEY) === 'ja-vi' ? 'ja-vi' : 'vi-ja');
  const [source, setSource] = useState<Source>(() => read(SOURCE_KEY) === 'ai' ? 'ai' : 'deck');
  const [topic, setTopic] = useState(() => read(TOPIC_KEY));
  const [deck, setDeck] = useState<VocabularyItem[]>([]);
  const [session, setSession] = useState({ n: 0, sum: 0, pass: 0 });
  const [history, setHistory] = useState<TranslateAttempt[]>(readHistory);
  const map = userProfile.sentenceSrs || {};
  const free = useFreeDaily('translate');
  const jlpt: JLPTLevel = level === 'BIZ' ? userProfile.targetLevel : level;

  useEffect(() => {
    let live = true;
    setDeck([]);
    loadDeck(level).then(d => { if (live) setDeck(d); }).catch(() => {});
    return () => { live = false; };
  }, [level]);

  // Hàng đợi chốt theo bộ từ: chấm xong không xếp lại, để câu đang làm không nhảy.
  const queue = useMemo(() => buildTranslateQueue(deck, map, level), [deck]);
  const dueList = useMemo(() => Object.values(map).filter(r => r.level === level && isDue(r.srs)), [map, level]);
  const today = history.filter(h => h.at >= startOfToday());
  const avg = session.n ? Math.round(session.sum / session.n) : 0;

  // ---- Câu đang làm ----
  const [pos, setPos] = useState(0);
  const [sentence, setSentence] = useState<Sentence>();
  const [answer, setAnswer] = useState('');
  const [grade, setGrade] = useState<GradeResult | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [hint, setHint] = useState({ words: false, grammar: false });
  const [busy, setBusy] = useState<'' | 'load' | 'grade'>('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Tăng mỗi khi đổi câu hoặc gọi AI: trả lời về trễ của lần cũ bị bỏ.
  const runRef = useRef(0);
  const reset = () => { runRef.current++; setBusy(''); setAnswer(''); setGrade(null); setRevealed(false); setHint({ words: false, grammar: false }); setError(''); };
  const loadAi = async () => {
    reset(); setBusy('load');
    const run = runRef.current;
    try {
      const s = await fetchAiSentence(call, jlpt, topic ? undefined : pickWord(queue), level === 'BIZ' ? 'business' : topic || undefined);
      if (run === runRef.current) setSentence(s);
    } catch (e: any) { if (run === runRef.current) setError(e.message); }
    if (run === runRef.current) setBusy('');
  };
  // Đổi trình độ / nguồn câu / chủ đề thì bắt đầu lại.
  useEffect(() => {
    reset(); setPos(0);
    if (source === 'deck') setSentence(queue[0]);
    else if (deck.length) loadAi();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue, source, topic]);

  const next = () => {
    if (source === 'ai') return loadAi();
    reset();
    const i = pos + 1; setPos(i);
    setSentence(queue.length ? queue[i % queue.length] : undefined);
    setTimeout(() => inputRef.current?.focus(), 0);
  };
  const openDue = (s: Sentence) => { reset(); setSentence(s); };

  const record = (s: Sentence, score: number, g: { reference: string }) => {
    updateProfile({ sentenceSrs: recordSentence(userProfile.sentenceSrs, s, score, level) });
    setHistory(h => pushHistory({ ja: s.ja, vi: s.vi, dir, answer: answer.trim(), score, reference: g.reference, level: targetLabel(level), at: Date.now() }, h));
  };

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!sentence || !answer.trim() || busy) return;
    const run = ++runRef.current;
    setBusy('grade'); setError('');
    try {
      const g: GradeResult = await call('/api/ai/translate-grade', { dir, level: jlpt, source: dir === 'vi-ja' ? sentence.vi : sentence.ja, reference: dir === 'vi-ja' ? sentence.ja : sentence.vi, answer });
      if (run !== runRef.current) return; // đã đổi câu / trình độ trong lúc chấm: không gắn điểm vào câu khác
      setGrade(g);
      record(sentence, g.score, g);
      onStudyReward?.(`translate:${sentenceKey(sentence)}`, g.score >= PASS_SCORE ? 10 : 3);
      showLearningFeedback(g.score >= PASS_SCORE ? 'correct' : 'incorrect');
      free.use();
      setSession(x => ({ n: x.n + 1, sum: x.sum + g.score, pass: x.pass + (g.score >= PASS_SCORE ? 1 : 0) }));
    } catch (err: any) { if (run === runRef.current) setError(err.message); }
    if (run === runRef.current) setBusy('');
  };
  // Xem đáp án = chưa dịch được: ôn lại câu này sớm (ghi như lần sai), không tốn lượt AI.
  const reveal = () => {
    if (!sentence) return;
    setRevealed(true);
    updateProfile({ sentenceSrs: recordSentence(userProfile.sentenceSrs, sentence, 0, level) });
  };

  const flipDir = () => { const d: Dir = dir === 'vi-ja' ? 'ja-vi' : 'vi-ja'; setDir(d); save(DIR_KEY, d); reset(); };
  const pickSource = (s: Source) => { setSource(s); save(SOURCE_KEY, s); };
  const pickTopic = (t: string) => { setTopic(t); save(TOPIC_KEY, t); };

  const text = sentence && (dir === 'vi-ja' ? sentence.vi : sentence.ja);
  const refText = sentence && (dir === 'vi-ja' ? sentence.ja : sentence.vi);
  const isDueNow = !!sentence && !!map[sentenceKey(sentence)] && isDue(map[sentenceKey(sentence)].srs);
  const hints: SentenceHint[] = sentence?.hints?.length ? sentence.hints
    : sentence?.word ? [{ word: sentence.word.kanji, reading: sentence.word.hiragana, meaning: sentence.word.meaning }] : [];
  const done = !!grade || revealed;

  return (
    <div className="translate-page">
      <section className="tp-hero">
        <div>
          <div className="tp-kicker">Luyện tập · Dịch câu</div>
          <h1 className="tp-title">Luyện dịch câu</h1>
          <p className="tp-sub">Dịch câu đúng trình độ, AI chấm điểm và chỉ ra từng lỗi để sửa.</p>
        </div>
        <div className="tp-stats">
          <div className="tp-stat"><span>Đến hạn ôn</span><b><RotateCcw size={16} />{dueList.length}</b></div>
          <div className="tp-stat"><span>Hôm nay</span><b>{today.length}<small> câu</small></b></div>
          <div className="tp-stat"><span>Điểm TB</span><b className={session.n ? `tp-${scoreTone(avg)}` : ''}>{session.n ? avg : '—'}</b></div>
        </div>
      </section>

      <section className="tp-card tp-controls" aria-label="Cài đặt luyện dịch">
        <div className="tp-row">
          <span className="tp-label">Trình độ</span>
          <div role="radiogroup" aria-label="Trình độ" className="tp-chips">
            {TARGET_CHOICES.map(c => (
              <button key={c} type="button" role="radio" aria-checked={c === level} className={`tp-chip${c === level ? ' on' : ''}`} onClick={() => setLevel(c)}>{targetLabel(c)}</button>
            ))}
          </div>
        </div>
        <div className="tp-row">
          <span className="tp-label">Chiều dịch</span>
          <button type="button" className="tp-dir" onClick={flipDir} aria-label="Đổi chiều dịch">
            <b>{dir === 'vi-ja' ? 'Việt' : 'Nhật'}</b><ArrowLeftRight size={14} /><b>{dir === 'vi-ja' ? 'Nhật' : 'Việt'}</b>
          </button>
          <span className="tp-label tp-label-2">Nguồn câu</span>
          <div role="radiogroup" aria-label="Nguồn câu" className="tp-seg">
            <button type="button" role="radio" aria-checked={source === 'deck'} className={source === 'deck' ? 'on' : ''} onClick={() => pickSource('deck')}><BookOpen size={14} />Câu mẫu</button>
            <button type="button" role="radio" aria-checked={source === 'ai'} className={source === 'ai' ? 'on' : ''} onClick={() => pickSource('ai')}><Sparkles size={14} />AI theo chủ đề</button>
          </div>
        </div>
        {source === 'ai' && level !== 'BIZ' && (
          <div className="tp-row">
            <span className="tp-label">Chủ đề</span>
            <div role="radiogroup" aria-label="Chủ đề" className="tp-chips">
              <button type="button" role="radio" aria-checked={!topic} className={`tp-chip${!topic ? ' on' : ''}`} onClick={() => pickTopic('')}><Shuffle size={12} /> Theo từ đang học</button>
              {SENTENCE_TOPICS.map(t => (
                <button key={t.id} type="button" role="radio" aria-checked={topic === t.id} className={`tp-chip${topic === t.id ? ' on' : ''}`} onClick={() => pickTopic(t.id)}>{t.label}</button>
              ))}
            </div>
          </div>
        )}
      </section>

      <div className="tp-grid">
        <main className="tp-card tp-drill">
          {free.locked && !done ? <VipLimitCard feature="Luyện dịch" /> : !deck.length || busy === 'load' ? (
            <div className="tp-loading"><Loader2 className="animate-spin" size={18} />{busy === 'load' ? 'AI đang soạn câu đúng trình độ…' : 'Đang tải câu…'}</div>
          ) : !sentence ? (
            <div className="tp-empty">
              <p>{error || 'Bộ từ này chưa có câu mẫu.'}</p>
              <button type="button" className="tp-btn" onClick={() => source === 'ai' ? loadAi() : pickSource('ai')}><Sparkles size={16} />Cho AI soạn câu</button>
            </div>
          ) : (
            <>
              <div className="tp-drill-top">
                <div className="tp-tags">
                  {isDueNow && <span className="tp-tag due"><RotateCcw size={12} />Ôn lại</span>}
                  {sentence.ai ? <span className="tp-tag ai"><Sparkles size={12} />Câu AI{sentence.topic ? ` · ${sentence.topic}` : ''}</span>
                    : <span className="tp-tag"><BookOpen size={12} />Câu mẫu {targetLabel(level)}</span>}
                  {sentence.grammar && hint.grammar && <span className="tp-tag gram" lang="ja">{sentence.grammar.pattern}</span>}
                </div>
                <div className="tp-tools">
                  {dir === 'ja-vi' && <button type="button" className="tp-icon" aria-label="Nghe câu" onClick={() => speakJapanese(sentence.ja)}><Volume2 size={18} /></button>}
                  {sentence.word && <SaveWordHeart word={sentence.word} />}
                </div>
              </div>

              {sentence.context && <p className="tp-context"><MapPin size={14} />{sentence.context}</p>}
              <p className="tp-source" lang={dir === 'ja-vi' ? 'ja' : 'vi'}>{text}</p>

              {hints.length > 0 || sentence.grammar ? (
                <div className="tp-hints">
                  {hints.length > 0 && <button type="button" className={`tp-hint-btn${hint.words ? ' on' : ''}`} aria-expanded={hint.words} onClick={() => setHint(h => ({ ...h, words: !h.words }))}><Lightbulb size={14} />Gợi ý từ</button>}
                  {sentence.grammar && <button type="button" className={`tp-hint-btn${hint.grammar ? ' on' : ''}`} aria-expanded={hint.grammar} onClick={() => setHint(h => ({ ...h, grammar: !h.grammar }))}><BookOpen size={14} />Gợi ý ngữ pháp</button>}
                </div>
              ) : null}
              {(hint.words || hint.grammar) && (
                <div className="tp-hint-box">
                  {hint.words && hints.map((h, i) => (
                    <button key={i} type="button" className="tp-word" onClick={() => speakJapanese(h.reading || h.word)} aria-label={`Nghe ${h.word}`}>
                      <span lang="ja"><b>{h.word}</b>{h.reading && h.reading !== h.word && <small>{h.reading}</small>}</span>
                      <em>{h.meaning}</em>
                    </button>
                  ))}
                  {hint.grammar && sentence.grammar && (
                    <div className="tp-gram"><b lang="ja">{sentence.grammar.pattern}</b><span>{sentence.grammar.meaning}</span></div>
                  )}
                </div>
              )}

              {!done ? (
                <form onSubmit={submit} className="tp-form">
                  <textarea ref={inputRef} value={answer} onChange={e => setAnswer(e.target.value)} rows={3}
                    lang={dir === 'vi-ja' ? 'ja' : 'vi'} aria-label="Bài dịch của bạn"
                    placeholder={dir === 'vi-ja' ? 'Viết câu tiếng Nhật… (gõ bằng bộ gõ tiếng Nhật)' : 'Dịch sang tiếng Việt…'}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} />
                  <div className="tp-actions">
                    <span className="tp-kbd">Enter để chấm · Shift+Enter xuống dòng</span>
                    <button type="button" className="tp-ghost" disabled={!!busy} onClick={reveal}><Eye size={15} />Xem đáp án</button>
                    <button type="button" className="tp-ghost" disabled={!!busy} onClick={next}>Bỏ qua</button>
                    <button type="submit" className="tp-btn" disabled={!!busy || !answer.trim()}>
                      {busy === 'grade' ? <><Loader2 size={16} className="animate-spin" />Đang chấm…</> : <><CheckCircle2 size={16} />Chấm điểm</>}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="tp-result">
                  {grade ? <GradeView grade={grade} answer={answer.trim()} ja={dir === 'vi-ja'} level={jlpt} /> : (
                    <div className="tp-answer">
                      <span>Đáp án</span>
                      <p lang={dir === 'vi-ja' ? 'ja' : 'vi'}>{refText}</p>
                      {dir === 'vi-ja' && sentence.reading && <small lang="ja">{sentence.reading}</small>}
                      {dir === 'vi-ja' && <button type="button" className="tp-icon" aria-label="Nghe đáp án" onClick={() => speakJapanese(sentence.ja)}><Volume2 size={18} /></button>}
                      <em>Câu này sẽ quay lại trong phần ôn ngày mai.</em>
                    </div>
                  )}
                  <div className="tp-actions">
                    <button type="button" className="tp-ghost" onClick={() => { reset(); setTimeout(() => inputRef.current?.focus(), 0); }}><RotateCcw size={15} />Làm lại câu này</button>
                    <button type="button" className="tp-btn" onClick={next} autoFocus>Câu tiếp<ChevronRight size={16} /></button>
                  </div>
                </div>
              )}
              {error && <p role="alert" className="tp-error">{error}</p>}
            </>
          )}
        </main>

        <aside className="tp-side">
          <div className="tp-card tp-panel">
            <h2>Phiên này</h2>
            <div className="tp-session">
              <div><b>{session.n}</b><span>câu đã chấm</span></div>
              <div><b className={session.n ? `tp-${scoreTone(avg)}` : ''}>{session.n ? avg : '—'}</b><span>điểm TB</span></div>
              <div><b className="tp-good">{session.pass}</b><span>đạt ≥{PASS_SCORE}</span></div>
            </div>
          </div>

          <div className="tp-card tp-panel">
            <h2><RotateCcw size={15} />Câu đến hạn ôn <span className="tp-count">{dueList.length}</span></h2>
            {dueList.length ? (
              <ul className="tp-list">
                {dueList.slice(0, 4).map(r => (
                  <li key={r.wordId || r.ja}>
                    <button type="button" onClick={() => openDue({ ja: r.ja, vi: r.vi, word: r.wordId ? deck.find(w => w.id === r.wordId) : undefined })}>
                      <span className="tp-line" lang={dir === 'ja-vi' ? 'ja' : 'vi'}>{dir === 'vi-ja' ? r.vi : r.ja}</span>
                      <ChevronRight size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="tp-muted">Chưa có câu nào đến hạn. Câu dịch dưới {PASS_SCORE} điểm sẽ quay lại vào ngày mai.</p>}
          </div>

          <div className="tp-card tp-panel">
            <h2><History size={15} />Lịch sử gần đây</h2>
            {history.length ? (
              <ul className="tp-list tp-history">
                {history.slice(0, 6).map(h => (
                  <li key={h.at}>
                    <details>
                      <summary>
                        <span className={`tp-score tp-${scoreTone(h.score)}`}>{h.score}</span>
                        <span className="tp-line" lang={h.dir === 'ja-vi' ? 'ja' : 'vi'}>{h.dir === 'vi-ja' ? h.vi : h.ja}</span>
                      </summary>
                      <p><span>Bạn:</span> <span lang={h.dir === 'vi-ja' ? 'ja' : 'vi'}>{h.answer}</span></p>
                      <p><span>Mẫu:</span> <span lang={h.dir === 'vi-ja' ? 'ja' : 'vi'}>{h.reference}</span></p>
                    </details>
                  </li>
                ))}
              </ul>
            ) : <p className="tp-muted">Các câu bạn đã dịch sẽ hiện ở đây kèm điểm.</p>}
          </div>
        </aside>
      </div>
    </div>
  );
}
