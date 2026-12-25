import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, CheckCircle2, ChevronRight, Flame, HandHeart, Languages, PenLine, Play, RotateCcw } from 'lucide-react';
import { GrammarItem, JLPTLevel, UserProfile } from '../../types';
import { LESSON_THEMES_MAP } from '../grammarData';
import { deduplicateGrammars, getGrammarStatusWithAliases } from '../../utils/grammarDeduplicator';
import { vocabResume } from '../../utils/theoryResume';
import './theoryHub.css';

/** Trang mở đầu của Lý thuyết: học tiếp, 4 phần (Ngữ pháp, Từ vựng, Kanji, Kính ngữ) và lưới bài Ngữ pháp theo cấp. */
interface Props {
  level: JLPTLevel;
  userProfile: UserProfile;
  grammars: GrammarItem[];
  dueGrammars: GrammarItem[];
  onSelectLevel: (level: JLPTLevel) => void;
  onSelectLesson: (lessonNumber: number) => void;
  onStartReview: () => void;
}

const LEVELS: JLPTLevel[] = ['N5', 'N4', 'N3'];
const lessonRange = (level: JLPTLevel) => level === 'N4' ? [26, 50] : level === 'N5' ? [1, 25] : [1, 20];
const shortTheme = (t: string) => t.replace(/\s*\(.*$/, '');

const SECTIONS = [
  { id: 'grammar', path: '/bunpo', label: 'Ngữ pháp', desc: 'Mẫu câu theo bài', icon: BookOpen, cls: 'g' },
  { id: 'vocabulary', path: '/tango', label: 'Từ vựng', desc: 'Tango theo chủ đề', icon: Languages, cls: 'v' },
  { id: 'kanji', path: '/kanji', label: 'Kanji', desc: 'Âm đọc, từ ghép, viết Hán', icon: PenLine, cls: 'k' },
  { id: 'keigo', path: '/kinh-ngu', label: 'Kính ngữ', desc: 'Tôn kính, khiêm nhường', icon: HandHeart, cls: 'kg' },
] as const;

export default function TheoryHub({ level, userProfile, grammars, dueGrammars, onSelectLevel, onSelectLesson, onStartReview }: Props) {
  const isDone = (g: GrammarItem) => {
    const s = getGrammarStatusWithAliases(userProfile.grammarStatus, g);
    if (!s) return false;
    if (typeof s === 'boolean') return s;
    return Boolean(s.correctCount > 0 || s.state === 'mastered' || s.state === 'learned');
  };

  const levels = useMemo(() => LEVELS.filter(l => l === level || grammars.some(g => g.level === l)), [grammars, level]);
  const levelGrammars = useMemo(() => deduplicateGrammars(grammars.filter(g => g.level === level)), [grammars, level]);
  const themes = LESSON_THEMES_MAP[level] || {};
  const lessons = useMemo(() => {
    const [start, end] = lessonRange(level);
    const out: { n: number; items: GrammarItem[]; done: number }[] = [];
    for (let n = start; n <= end; n++) {
      const items = levelGrammars.filter(g => g.lessonNumber === n);
      out.push({ n, items, done: items.filter(isDone).length });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelGrammars, level, userProfile.grammarStatus]);

  const total = levelGrammars.length;
  const doneTotal = lessons.reduce((s, l) => s + l.done, 0);
  const pct = total ? Math.round((doneTotal / total) * 100) : 0;
  // Học tiếp: bài đầu tiên còn mẫu chưa học, và mẫu chưa học đầu tiên của bài đó.
  const current = lessons.find(l => l.items.length && l.done < l.items.length) || null;
  const nextPoint = current?.items.find(g => !isDone(g));
  const name = (userProfile.name || '').trim().split(/\s+/).pop();
  // Tiếp tục resumes Từ vựng when that was studied last; /tango reopens its lesson, card and mode.
  const vocab = vocabResume(userProfile.lastPosition, userProfile.targetLevel);
  const navigate = useNavigate();

  return (
    <div className="theory-hub">
      <section className="th-hero">
        <div className="th-hero-main">
          <div className="th-kicker">Lý thuyết</div>
          <h1 className="th-title">{name ? `Chào ${name}, hôm nay học tiếp nhé!` : 'Hôm nay học tiếp nhé!'}</h1>
          {vocab ? (
            <div className="th-continue">
              <span className="th-ico v"><Languages size={22} /></span>
              <div className="th-continue-text">
                <div className="th-muted-sm">Tiếp tục · Từ vựng {vocab.level} · {vocab.modeName}</div>
                <div className="th-continue-name" lang="ja">{vocab.lessonName || 'Bài từ vựng'}</div>
              </div>
              <button type="button" className="th-btn" onClick={() => navigate('/tango')}><Play size={16} />{vocab.exercise ? 'Làm bài tiếp' : 'Học tiếp'}</button>
            </div>
          ) : current && (
            <div className="th-continue">
              <span className="th-ico g"><BookOpen size={22} /></span>
              <div className="th-continue-text">
                <div className="th-muted-sm">Tiếp tục · Ngữ pháp {level} · Bài {current.n}</div>
                <div className="th-continue-name" lang="ja">{nextPoint?.structure || shortTheme(themes[current.n] || `Bài ${current.n}`)}</div>
                <div className="th-bar"><i style={{ width: `${Math.round((current.done / current.items.length) * 100)}%` }} /></div>
              </div>
              <button type="button" className="th-btn" onClick={() => onSelectLesson(current.n)}><Play size={16} />Học tiếp</button>
            </div>
          )}
        </div>
        <div className="th-stats">
          <div className="th-stat"><span className="th-muted-sm">Chuỗi ngày</span><b><Flame size={18} className="th-flame" />{userProfile.streak || 0}</b></div>
          <button type="button" className="th-stat" onClick={onStartReview} disabled={!dueGrammars.length} title={dueGrammars.length ? `Ôn ngay: ${dueGrammars[0].structure}` : 'Chưa có mẫu đến hạn ôn'}>
            <span className="th-muted-sm">Ngữ pháp cần ôn</span><b><RotateCcw size={16} />{dueGrammars.length}</b>
          </button>
        </div>
      </section>

      <nav className="th-cats" aria-label="Các phần lý thuyết">
        {SECTIONS.map(s => {
          const Icon = s.icon;
          const on = s.id === 'grammar';
          return (
            <Link key={s.id} to={s.path} className={`th-card th-cat${on ? ' on' : ''}`} aria-current={on ? 'page' : undefined}>
              <span className={`th-ico ${s.cls}`}><Icon size={20} /></span>
              <span className="th-cat-name">{s.label}</span>
              <span className="th-cat-desc">{s.desc}</span>
              {on ? (
                <>
                  <span className="th-cat-row"><span>{doneTotal}/{total} mẫu {level}</span><span>{pct}%</span></span>
                  <span className="th-bar"><i style={{ width: `${Math.max(pct, 2)}%` }} /></span>
                </>
              ) : (
                <span className="th-cat-open">Mở <ChevronRight size={14} /></span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="th-sec">
        <h2>Ngữ pháp {level} · {lessons.length} bài</h2>
        <div className="th-levels" role="group" aria-label="Cấp độ">
          {levels.map(l => (
            <button key={l} type="button" className={`th-chip${l === level ? ' on' : ''}`} aria-pressed={l === level} onClick={() => onSelectLevel(l)}>{l}</button>
          ))}
        </div>
      </div>

      <div className="th-path">
        {lessons.map(({ n, items, done }) => {
          const complete = items.length > 0 && done === items.length;
          const cur = current?.n === n;
          return (
            // A real link: keyboard users can reach it and search engines can follow it to the lesson page.
            <a key={n} href={`/bunpo/${n}${level === 'N3' ? '?cap=N3' : ''}`} className={`th-card th-tile${complete ? ' done' : ''}${cur ? ' cur' : ''}`}
              onClick={(e) => { e.preventDefault(); onSelectLesson(n); }}>
              <span className="th-tile-top">
                <span className="th-no" lang="ja">第{n}課</span>
                {complete ? <CheckCircle2 size={16} className="th-ok" aria-label="Đã học xong" /> : cur ? <span className="th-badge">Đang học</span> : null}
              </span>
              <span className="th-tile-name">{shortTheme(themes[n] || `Bài ${n}`)}</span>
              <span className="th-tile-foot">
                {items.length > 0 && items.length <= 6
                  ? <span className="th-mini" aria-hidden="true">{items.map((g, i) => <i key={g.id} className={i < done ? 'f' : ''} />)}</span>
                  : <span className="th-bar th-bar-sm"><i style={{ width: `${items.length ? Math.round((done / items.length) * 100) : 0}%` }} /></span>}
                <span>{items.length ? `${done}/${items.length} mẫu` : 'Chưa có mẫu'}</span>
              </span>
            </a>
          );
        })}
      </div>
    </div>
  );
}
