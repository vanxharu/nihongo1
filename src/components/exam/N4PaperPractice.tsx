import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Clock, ExternalLink, Headphones, Pause, Play, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { ExamHistoryRecord } from '../../types';
import { getExamHistory, saveExamAttempt } from '../../utils/examHistoryStorage';
import { useEscape } from '../../hooks/useEscape';
import { gradePaper, newPaperAttempt, paperAttemptFromHistory, paperHistorySnapshot, paperPracticeMinutes, paperQuestions, paperSections, PAPER_MODE_LABELS, readPaperAttempt, writePaperAttempt, type N4PaperExam, type PaperMode } from '../../data/n4PaperExams';
import { N4_QUESTION_CONTENT, type N4QuestionImage } from '../../data/n4QuestionContent';
import { loadPaperExplanations, type PaperExplanation } from '../../data/paperExplanations';
import { N4RichRuns, N4RichText } from './N4NativeText';
import { HintNote } from '../shop/HintNote';
import { canHint, hintEliminate } from '../../utils/hint';
import { showLearningFeedback } from '../../utils/learningMotion';
// Nút Gợi ý cần đăng nhập (AuthContext → Firebase): tải sau để trang đề vẫn chạy/test được khi chưa có Firebase.
const HintButton = React.lazy(() => import('../shop/YenShop').then(m => ({ default: m.HintButton })));

function SourceImage({ image, label, onEnlarge }: { image: N4QuestionImage; label: string; onEnlarge: (image: N4QuestionImage) => void }) {
  const [error, setError] = useState(false);
  return error ? <p role="alert">Chưa tải được hình câu hỏi. <button type="button" onClick={() => setError(false)}>Thử lại</button></p> : <button type="button" className="n4-question-image" onClick={() => onEnlarge(image)} aria-label={`Phóng to ${label}`} title="Nhấn để phóng to"><img src={image.url} alt={label} width={image.width} height={image.height} style={{ width: image.width / 1.5 }} onError={() => setError(true)} /><ZoomIn size={15} aria-hidden="true" /></button>;
}

export default function N4PaperPractice({ exam, mode, onExit, reviewRecord }: { exam: N4PaperExam; mode: PaperMode; onExit: () => void; reviewRecord?: ExamHistoryRecord }) {
  const [explanations, setExplanations] = useState<Record<string, PaperExplanation>>({});
  const [attempt, setAttempt] = useState(() => reviewRecord ? paperAttemptFromHistory(exam, reviewRecord) : readPaperAttempt(exam, mode) || newPaperAttempt(exam, mode));
  const [running, setRunning] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [storageOk, setStorageOk] = useState(true);
  const [audioError, setAudioError] = useState(false);
  const [enlarged, setEnlarged] = useState<N4QuestionImage | null>(null);
  const [zoom, setZoom] = useState(1);
  const audio = useRef<HTMLAudioElement>(null);
  const questionHeading = useRef<HTMLHeadingElement>(null);
  const imageTrigger = useRef<HTMLElement | null>(null);
  const sections = useMemo(() => paperSections(exam, mode), [exam, mode]);
  const questions = useMemo(() => paperQuestions(exam, mode), [exam, mode]);
  const currentIndex = Math.max(0, questions.findIndex(q => q.id === attempt.questionId));
  const question = questions[currentIndex];
  const content = question ? N4_QUESTION_CONTENT[question.id] : undefined;
  const currentSection = sections.find(s => s.id === question?.section) || sections[0];
  const grade = useMemo(() => gradePaper(exam, attempt.answers, mode), [exam, attempt.answers, mode]);
  const minutes = paperPracticeMinutes(exam, mode);
  const formatTime = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
  const supplemental = question?.section === 'choukai' && question.mondai === 4 && question.number === 2 && exam.extraAudioUrl;
  const audioUrl = supplemental || exam.audioUrl;

  useEffect(() => { if (!reviewRecord) setStorageOk(writePaperAttempt(attempt)); }, [attempt, reviewRecord]);
  useEffect(() => { if (attempt.submitted) loadPaperExplanations(exam.id).then(setExplanations); }, [attempt.submitted, exam.id]);
  useEffect(() => {
    if (!running || attempt.submitted || reviewRecord) return;
    const deadline = Date.now() + attempt.remainingSeconds * 1000;
    const tick = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setAttempt(previous => previous.submitted ? previous : { ...previous, remainingSeconds: left, submitted: left === 0 });
      if (left === 0) setRunning(false);
    };
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [running, exam.id, mode, reviewRecord, attempt.submitted]);
  useEffect(() => {
    if (!attempt.submitted) return;
    setRunning(false); setConfirmSubmit(false); audio.current?.pause();
    if (reviewRecord || attempt.historySaved) return;
    showLearningFeedback('milestone');
    document.querySelector('.n4-paper-result')?.scrollIntoView({ block: 'center' }); // nộp từ cuối trang vẫn thấy điểm ngay
    if (!getExamHistory().some(record => record.examSnapshot.sourcePaper?.attemptId === attempt.id)) {
      const snapshot = paperHistorySnapshot(exam, attempt);
      snapshot.questions = snapshot.questions.map(q => {
        const c = N4_QUESTION_CONTENT[q.id];
        return c ? { ...q, question: c.question, options: c.options, imageUrl: c.images[0]?.url } : q;
      });
      saveExamAttempt({ examId: exam.id, examTitle: exam.title, level: 'N4', score: grade.correct, totalQuestions: grade.total, percentage: grade.percentage, passed: grade.percentage >= 60, sectionMode: `Trắc nghiệm · ${PAPER_MODE_LABELS[mode]}`, timeSpentSeconds: Math.max(0, minutes * 60 - attempt.remainingSeconds), userAnswers: Object.fromEntries(Object.entries(attempt.answers).map(([id, option]) => [id, option - 1])), examSnapshot: snapshot });
    }
    setAttempt(previous => ({ ...previous, historySaved: true }));
  }, [attempt.submitted, attempt.historySaved, attempt.id, reviewRecord, exam, grade, mode, minutes]);
  useEffect(() => {
    const player = audio.current;
    setAudioError(false);
    return () => player?.pause();
  }, [currentSection?.id, audioUrl]);
  useEffect(() => { if (attempt.questionId) { questionHeading.current?.focus({ preventScroll: true }); questionHeading.current?.scrollIntoView({ block: 'start' }); } }, [attempt.questionId]);
  useEscape(confirmSubmit, () => setConfirmSubmit(false));
  const closeImage = () => { setEnlarged(null); imageTrigger.current?.focus(); };
  useEscape(Boolean(enlarged), closeImage);
  const enlarge = (image: N4QuestionImage) => { imageTrigger.current = document.activeElement as HTMLElement; setZoom(1); setEnlarged(image); };
  const jump = (id: string) => {
    const q = questions.find(item => item.id === id);
    if (!q) return;
    setAttempt(previous => ({ ...previous, questionId: id, selectedSection: q.section, page: N4_QUESTION_CONTENT[id]?.sourcePage || previous.page }));
  };
  const choose = (option: number) => {
    if (attempt.submitted || !question) return;
    setAttempt(previous => ({ ...previous, answers: { ...previous.answers, [question.id]: option } }));
  };
  const hinted = (question && attempt.hinted?.[question.id]) || [];
  const applyHint = () => {
    if (!question) return;
    const q = question;
    setAttempt(previous => {
      const gone = hintEliminate(q.optionCount, q.correctOption - 1, previous.hinted?.[q.id] || []);
      const answers = { ...previous.answers };
      if (answers[q.id] != null && gone.includes(answers[q.id] - 1)) delete answers[q.id]; // đáp án đang chọn vừa bị loại
      return { ...previous, answers, hinted: { ...previous.hinted, [q.id]: gone } };
    });
    loadPaperExplanations(exam.id).then(e => setExplanations(old => ({ ...e, ...old })));
  };
  const restart = () => { audio.current?.pause(); setRunning(false); setAttempt(newPaperAttempt(exam, mode)); };

  if (!question || !content) return <section className="n4-paper"><button type="button" data-back onClick={onExit}>Quay lại kho đề</button><p>Chưa mở được nội dung câu hỏi.</p></section>;
  const chosen = attempt.answers[question.id];
  return <section className="n4-paper" aria-label={`Làm ${exam.title}`}>
    <header className="n4-paper-header">
      <button type="button" className="n4-paper-back" data-back onClick={onExit}><ArrowLeft size={17} />Kho đề</button>
      <div className="n4-paper-title"><small>N4 · TRẮC NGHIỆM TỪNG CÂU</small><h1>{exam.title}</h1><span>{grade.total} câu · {reviewRecord ? 'Xem bài đã làm' : storageOk ? 'Tiến độ được tự lưu trên máy này' : 'Trình duyệt chưa lưu được tiến độ'}</span></div>
      <div className="n4-paper-clock"><Clock size={17} /><strong aria-label="Thời gian còn lại">{formatTime(attempt.remainingSeconds)}</strong>{!attempt.submitted && <button type="button" onClick={() => setRunning(value => !value)} aria-label={running ? 'Tạm dừng đồng hồ' : 'Bắt đầu tính giờ'}>{running ? <Pause size={17} /> : <Play size={17} />}<span>{running ? 'Tạm dừng' : 'Tính giờ'}</span></button>}</div>
    </header>
    {!exam.audioUrl && <p className="n4-paper-notice"><Headphones size={17} />Bộ tài liệu này chưa có file nghe. Bài luyện hiện chấm phần từ vựng, ngữ pháp và đọc hiểu.</p>}
    {attempt.submitted && <div className="n4-paper-result" role="status"><div><small>KẾT QUẢ THEO ĐÁP ÁN GỐC</small><strong>{grade.correct}<span> / {grade.total} câu đúng</span></strong><p>{grade.percentage}% đúng · {grade.wrong} câu sai · {grade.unanswered} câu bỏ trống</p></div><div className="n4-paper-result-actions"><a href={`${exam.answerKeyUrl}#page=${exam.answerKeyPage}`} target="_blank" rel="noreferrer">Bảng đáp án gốc<ExternalLink size={14} /></a><a href={exam.scriptUrl} target="_blank" rel="noreferrer">Lời thoại nghe<ExternalLink size={14} /></a>{!reviewRecord && <button type="button" onClick={restart}><RotateCcw size={15} />Làm lại</button>}</div></div>}
    <nav className="n4-paper-sections" aria-label="Phần của đề">{sections.map(section => <button type="button" key={section.id} aria-pressed={currentSection?.id === section.id} onClick={() => jump(section.questions[0].id)}>{section.title}<span>{section.questions.length}</span></button>)}</nav>
    <div className="n4-question-layout">
      <div className="n4-question-main">
        <header className="n4-question-heading"><div><span>{currentSection.title} · Mondai {question.mondai} · Số {question.number} trong đề</span><h2 ref={questionHeading} tabIndex={-1}>Câu {currentIndex + 1}<small> / {questions.length}</small></h2></div><a href={`${exam.pdfUrl}#page=${content.sourcePage}`} target="_blank" rel="noreferrer" aria-label="Đối chiếu câu hỏi với đề gốc"><ExternalLink size={16} /><span>Đề gốc</span></a></header>
        {currentSection.id === 'choukai' && audioUrl && <div className="n4-paper-audio"><label><Headphones size={16} />{supplemental ? 'Bài nghe bổ sung · Mondai 4, câu 2' : 'Audio toàn đề'}</label><audio key={audioUrl} ref={audio} controls preload="metadata" src={audioUrl} onError={() => setAudioError(true)} />{!supplemental && <p>Bài nghe phát liên tục theo thứ tự câu trong đề.</p>}{audioError && <p role="alert">Chưa phát được file nghe. <a href={audioUrl} target="_blank" rel="noreferrer">Mở file nghe</a></p>}</div>}
        {content.contextBlocks.length > 0 && <details className="n4-question-context" open key={`${question.section}:${JSON.stringify(content.contextBlocks[0])}`}><summary>Đoạn văn / thông tin dùng cho câu hỏi</summary><div><N4RichText blocks={content.contextBlocks} renderImage={(im,i) => <SourceImage image={im} label={`Hình / bảng cho đoạn đọc, phần ${i+1}`} onEnlarge={enlarge} />} /></div></details>}
        <div className="n4-question-prompt" key={question.id}><N4RichText blocks={content.promptBlocks} renderImage={(im,i) => <SourceImage image={im} label={`Hình minh họa cho câu hỏi${i ? ` (phần ${i+1})` : ''}`} onEnlarge={enlarge} />} /></div>
        {!attempt.submitted && canHint(content.options.length, hinted) && <div className="n4-question-hint"><React.Suspense fallback={null}><HintButton label="Gợi ý: loại 2 đáp án sai" className="n4-hint-button" onUse={applyHint} /></React.Suspense></div>}
        {!attempt.submitted && <HintNote eliminated={hinted} reasons={explanations[question.id]?.o} className="n4-hint-note" />}
        <fieldset className="n4-question-options"><legend>Chọn một đáp án</legend>{content.options.map((option, i) => {
          const n = i+1; const gone = !attempt.submitted && hinted.includes(i); const correct = attempt.submitted && n === question.correctOption; const wrong = attempt.submitted && chosen === n && !correct;
          return <label key={`${question.id}:${n}`} className={`${chosen === n ? 'is-selected' : ''} ${correct ? 'is-correct' : ''} ${wrong ? 'is-wrong' : ''} ${gone ? 'is-eliminated' : ''}`}><input type="radio" name={`answer-${question.id}`} value={n} checked={chosen === n} disabled={attempt.submitted || gone} onChange={() => choose(n)} aria-label={`Đáp án ${n}: ${option}`} /><span className="n4-option-number">{n}</span><span className="n4-option-text" lang={question.section === 'choukai' || content.visualChoices ? 'vi' : 'ja'}>{content.optionRuns[i]?.length ? <N4RichRuns runs={content.optionRuns[i]} /> : option}</span>{correct && <Check size={20} aria-label="Đáp án đúng" />}{wrong && <X size={20} aria-label="Đáp án sai" />}</label>;
        })}</fieldset>
        {attempt.submitted && explanations[question.id] && <div className="n4-question-explanation"><p>{explanations[question.id].e}</p><ol>{explanations[question.id].o.map((t, k) => <li key={k} className={k + 1 === question.correctOption ? 'is-correct' : ''}><b>{k + 1}.</b> {k + 1 === question.correctOption ? '✔ ' : '✘ '}{t}</li>)}</ol></div>}
        {attempt.submitted && <p className="n4-question-feedback" role="status">{chosen == null ? 'Bạn chưa trả lời câu này.' : chosen === question.correctOption ? 'Bạn trả lời đúng.' : `Bạn chọn đáp án ${chosen}.`} Đáp án đúng: <strong>{question.correctOption}. {content.options[question.correctOption-1]}</strong></p>}
        <footer className="n4-question-navigation"><button type="button" disabled={currentIndex === 0} onClick={() => jump(questions[currentIndex-1].id)}><ChevronLeft size={18} />Câu trước</button><span>{currentIndex+1} / {questions.length}</span>{currentIndex < questions.length-1 ? <button type="button" className="n4-question-next" onClick={() => jump(questions[currentIndex+1].id)}>Câu tiếp<ChevronRight size={18} /></button> : !attempt.submitted ? <button type="button" className="n4-question-next" onClick={() => setConfirmSubmit(true)}>Nộp bài<Check size={18} /></button> : <button type="button" onClick={onExit}>Kho đề<ChevronRight size={18} /></button>}</footer>
      </div>
      <aside className="n4-question-palette" aria-label="Danh sách câu hỏi"><div className="n4-paper-answer-heading"><h2>Tiến độ làm bài</h2><span>{grade.answered}/{grade.total} đã chọn</span></div><div className="n4-paper-progress"><div style={{ width: `${grade.answered/grade.total*100}%` }} /></div><div className="n4-question-palette-body">{sections.map(section => <div key={section.id}><h3>{section.title}</h3><div className="n4-question-numbers">{questions.filter(q => q.section === section.id).map(q => { const n=questions.indexOf(q)+1; const answer=attempt.answers[q.id]; return <button type="button" key={q.id} aria-label={`Câu ${n}, ${answer == null ? 'chưa trả lời' : attempt.submitted ? answer === q.correctOption ? 'đúng' : 'sai' : 'đã chọn đáp án'}`} aria-current={question.id === q.id ? 'step' : undefined} className={`${answer != null ? 'is-answered' : ''} ${attempt.submitted ? answer == null ? 'is-unanswered' : answer === q.correctOption ? 'is-correct' : 'is-wrong' : ''}`} onClick={() => jump(q.id)}>{n}</button>; })}</div></div>)}</div><p className="n4-question-palette-note">Chọn số câu để xem hoặc sửa đáp án.</p>{!attempt.submitted && <button type="button" className="n4-paper-submit" onClick={() => setConfirmSubmit(true)}>Nộp bài · Chấm điểm</button>}</aside>
    </div>
    {confirmSubmit && <div className="n4-paper-modal-backdrop"><div className="n4-paper-modal" role="dialog" aria-modal="true" aria-labelledby="paper-submit-title"><h2 id="paper-submit-title">Nộp bài để xem kết quả?</h2><p>{grade.unanswered ? `Bạn còn ${grade.unanswered} câu chưa chọn đáp án.` : 'Bạn đã chọn đáp án cho toàn bộ câu hỏi.'}</p><div><button type="button" autoFocus onClick={() => setConfirmSubmit(false)}>Làm tiếp</button><button type="button" className="n4-paper-submit" onClick={() => setAttempt(previous => ({ ...previous, submitted: true }))}>Nộp bài</button></div></div></div>}
    {enlarged && <div className="n4-paper-modal-backdrop"><div className="n4-question-lightbox" role="dialog" aria-modal="true" aria-label="Phóng to nội dung đề"><div><button type="button" disabled={zoom <= 0.75} onClick={() => setZoom(z => Math.max(.75,z-.25))} aria-label="Thu nhỏ"><ZoomOut size={20} /></button><span>{Math.round(zoom*100)}%</span><button type="button" disabled={zoom >= 3} onClick={() => setZoom(z => Math.min(3,z+.25))} aria-label="Phóng to"><ZoomIn size={20} /></button><button type="button" autoFocus onClick={closeImage} aria-label="Đóng ảnh"><X size={20} /></button></div><div className="n4-question-lightbox-scroll"><img src={enlarged.url} alt="Nội dung câu hỏi phóng to từ bản đề gốc" style={{ width: enlarged.width / 1.5 * zoom, maxWidth: 'none' }} /></div></div></div>}
  </section>;
}
