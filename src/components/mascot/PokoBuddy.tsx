import { useEffect, useRef, useState } from 'react';
import type { LearningFeedback } from '../../utils/learningMotion';
import { isPokoEnabled, pokoIdle, pokoMood, pokoReaction, POKO_SETTING_EVENT, type PokoReaction } from '../../utils/poko';
import { isSoundEnabled, speakJapanese } from '../../utils/audio';
import './pokoBuddy.css';

// Chỗ học: Poko ngồi sẵn ở góc. Nơi khác (trang chủ, đề thi…) Poko chỉ hiện lên lúc có phản ứng để không che bài.
const STUDY_TABS = new Set(['grammar', 'kanji', 'myvocab', 'vocabulary', 'shadowing', 'dictation', 'translate', 'keigo', 'dictionary', 'handwriting', 'notebook']);
const NO_POKO = new Set(['japanese-chat', 'admin']);
const SHOW_MS = 2600;
const IDLE_EVERY_MS = 9000;
const strip = (name: string) => `/mascot/poko/strip/${name}.webp`;

/** Poko phản ứng theo việc học: đúng thì mừng, sai thì động viên, chạm vào thì nhảy và nói một câu tiếng Nhật. */
export default function PokoBuddy({ currentTab }: { currentTab: string }) {
  const [enabled, setEnabled] = useState(isPokoEnabled);
  const [act, setAct] = useState<{ r: PokoReaction; id: number } | null>(null);
  const run = useRef({ right: 0, wrong: 0 });
  const last = useRef<PokoReaction | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const resident = STUDY_TABS.has(currentTab);

  const show = (r: PokoReaction) => {
    last.current = r;
    clearTimeout(timer.current);
    setAct(a => ({ r, id: (a?.id ?? 0) + 1 }));
    timer.current = setTimeout(() => setAct(null), SHOW_MS);
  };

  useEffect(() => {
    const onSetting = (e: Event) => setEnabled((e as CustomEvent<boolean>).detail);
    const onFeedback = (e: Event) => {
      const kind = (e as CustomEvent<{ kind: LearningFeedback }>).detail.kind;
      const next = pokoMood(run.current, kind);
      const n = next.run.right;
      run.current = next.run;
      show(pokoReaction(next.mood, n, last.current));
    };
    window.addEventListener(POKO_SETTING_EVENT, onSetting);
    window.addEventListener('nihongo:learning-feedback', onFeedback);
    return () => {
      window.removeEventListener(POKO_SETTING_EVENT, onSetting);
      window.removeEventListener('nihongo:learning-feedback', onFeedback);
      clearTimeout(timer.current);
    };
  }, []);
  useEffect(() => { run.current = { right: 0, wrong: 0 }; clearTimeout(timer.current); setAct(null); }, [currentTab]);

  // Tải trước ảnh hay dùng để câu trả lời đầu tiên không bị trễ.
  useEffect(() => {
    if (!enabled || !resident || (navigator as any).connection?.saveData) return;
    const t = setTimeout(() => ['yatta', 'fish', 'e', 'muri'].forEach(s => { new Image().src = strip(s); }), 3000);
    return () => clearTimeout(t);
  }, [enabled, resident]);

  // Lúc ngồi chờ: cứ 9 giây cử động một lượt rồi đứng yên. Hiệu ứng CSS lặp mãi bắt máy vẽ liên tục dù hình không đổi.
  const [idleRun, setIdleRun] = useState(0);
  useEffect(() => {
    if (!enabled || !resident || act) return;
    const t = setInterval(() => { if (!document.hidden) setIdleRun(n => n + 1); }, IDLE_EVERY_MS);
    return () => clearInterval(t);
  }, [enabled, resident, act]);

  if (!enabled || NO_POKO.has(currentTab) || (!resident && !act)) return null;

  const tap = () => {
    const r = pokoReaction('tap', 0, last.current);
    show(r);
    if (isSoundEnabled()) speakJapanese(r.ja);
  };

  return (
    <div className={`poko-buddy is-${act?.r.mood ?? 'idle'}`}>
      {/* Bấm chuột không lấy tiêu điểm: phím tắt của bài học (Z, X, Space) vẫn dùng được ngay sau đó. */}
      <button type="button" aria-label="Chạm vào Poko" onMouseDown={e => e.preventDefault()} onClick={tap} className="poko-buddy-body">
        <span key={act ? `a${act.id}` : `i${idleRun}`} className="poko-buddy-strip" style={{ backgroundImage: `url(${strip(act?.r.sprite ?? pokoIdle(currentTab))})` }} />
      </button>
      {/* Kết quả đúng/sai đã được chính bài tập đọc cho trình đọc màn hình; chỉ câu nói khi chạm mới cần đọc. */}
      <p className={act ? 'poko-buddy-bubble' : 'sr-only'} role="status" aria-hidden={act ? act.r.mood !== 'tap' : undefined}>
        {act && <><b lang="ja">{act.r.ja}</b><span>{act.r.vi}</span></>}
      </p>
    </div>
  );
}
