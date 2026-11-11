import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Clock, ExternalLink, FileText, Headphones, Pause, Play, RefreshCw, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import type { ExamHistoryRecord } from '../../types';
import { getExamHistory, saveExamAttempt } from '../../utils/examHistoryStorage';
import { useEscape } from '../../hooks/useEscape';
import { gradePaper, newPaperAttempt, paperAttemptFromHistory, paperHistorySnapshot, paperPracticeMinutes, paperSections, PAPER_MODE_LABELS, readPaperAttempt, writePaperAttempt, type N4PaperExam, type PaperMode } from '../../data/n4PaperExams';
import './n4PaperPractice.css';

export default function N4PaperPractice({ exam, mode, onExit, reviewRecord }: { exam: N4PaperExam; mode: PaperMode; onExit: () => void; reviewRecord?: ExamHistoryRecord }) {
  const [attempt, setAttempt] = useState(() => reviewRecord ? paperAttemptFromHistory(exam, reviewRecord) : readPaperAttempt(exam, mode) || newPaperAttempt(exam, mode));
  const [running, setRunning] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [storageOk, setStorageOk] = useState(true);
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null);
  const [pdfError, setPdfError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [width, setWidth] = useState(700);
  const [audioChoice, setAudioChoice] = useState('main');
  const [audioError, setAudioError] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const sections = useMemo(() => paperSections(exam, mode), [exam, mode]);
  const currentSection = sections.find(s => s.id === attempt.selectedSection) || sections[0];
  const grade = useMemo(() => gradePaper(exam, attempt.answers, mode), [exam, attempt.answers, mode]);
  const minutes = paperPracticeMinutes(exam, mode);
  const formatTime = (seconds: number) => `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;

  useEffect(() => {
    if (!reviewRecord) setStorageOk(writePaperAttempt(attempt));
  }, [attempt, reviewRecord]);

  useEffect(() => {
    if (!running || attempt.submitted || reviewRecord) return;
    // Keep one deadline while running; background-tab throttling must not slow the clock.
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
    setRunning(false);
    setConfirmSubmit(false);
    audio.current?.pause();
    if (reviewRecord || attempt.historySaved) return;
    if (!getExamHistory().some(record => record.examSnapshot.sourcePaper?.attemptId === attempt.id)) {
      saveExamAttempt({ examId: exam.id, examTitle: exam.title, level: 'N4', score: grade.correct, totalQuestions: grade.total, percentage: grade.percentage, passed: grade.percentage >= 60, sectionMode: `Đề gốc · ${PAPER_MODE_LABELS[mode]}`, timeSpentSeconds: Math.max(0, minutes * 60 - attempt.remainingSeconds), userAnswers: Object.fromEntries(Object.entries(attempt.answers).map(([id, option]) => [id, option - 1])), examSnapshot: paperHistorySnapshot(exam, attempt) });
    }
    setAttempt(previous => ({ ...previous, historySaved: true }));
  }, [attempt.submitted, attempt.historySaved, attempt.id, reviewRecord, exam, grade, mode, minutes]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setPdfError(false);
    setDocument(null);
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    const task = pdfjs.getDocument({ url: exam.pdfUrl });
    task.promise.then(doc => { if (!cancelled) setDocument(doc); }).catch(() => { if (!cancelled) { setPdfError(true); setLoading(false); } });
    return () => { cancelled = true; void task.destroy(); };
  }, [exam.pdfUrl, reload]);

  useEffect(() => {
    if (!container.current) return;
    const observer = new ResizeObserver(entries => setWidth(Math.max(240, Math.round(entries[0].contentRect.width) - 24)));
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!document || !canvas.current) return;
    let cancelled = false;
    let rendering: RenderTask | undefined;
    setLoading(true);
    setPdfError(false);
    document.getPage(attempt.page).then(page => {
      if (cancelled || !canvas.current) return;
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(width, 960) / base.width * zoom });
      const target = canvas.current;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      target.width = Math.floor(viewport.width * ratio);
      target.height = Math.floor(viewport.height * ratio);
      target.style.width = `${viewport.width}px`;
      target.style.height = `${viewport.height}px`;
      const context = target.getContext('2d');
      if (!context) throw new Error('Canvas unavailable');
      rendering = page.render({ canvasContext: context, viewport, transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0] });
      return rendering.promise;
    }).then(() => { if (!cancelled) setLoading(false); }).catch(error => {
      if (!cancelled && error?.name !== 'RenderingCancelledException') { setPdfError(true); setLoading(false); }
    });
    return () => { cancelled = true; rendering?.cancel(); };
  }, [document, attempt.page, width, zoom]);

  const choose = (id: string, option: number) => {
    if (attempt.submitted) return;
    setAttempt(previous => ({ ...previous, answers: { ...previous.answers, [id]: option } }));
  };
  const goToPage = (page: number) => setAttempt(previous => ({ ...previous, page: Math.max(1, Math.min(exam.pageCount, page)) }));
  const restart = () => { audio.current?.pause(); setRunning(false); setAttempt(newPaperAttempt(exam, mode)); };
  const audioUrl = audioChoice === 'extra' ? exam.extraAudioUrl : exam.audioUrl;
  useEscape(confirmSubmit, () => setConfirmSubmit(false));
  useEffect(() => {
    const player = audio.current;
    return () => player?.pause();
  }, [currentSection?.id, audioUrl]);

  return <section className="n4-paper" aria-label={`Làm ${exam.title}`}>
    <header className="n4-paper-header">
      <button type="button" className="n4-paper-back" onClick={onExit}><ArrowLeft size={17} />Kho đề</button>
      <div className="n4-paper-title"><small>N4 · ĐỀ GỐC · {PAPER_MODE_LABELS[mode]}</small><h1>{exam.title}</h1><span>{grade.total} câu · {reviewRecord ? 'Xem bài đã làm' : storageOk ? 'Tiến độ được tự lưu trên máy này' : 'Trình duyệt chưa lưu được tiến độ'}</span></div>
      <div className="n4-paper-clock"><Clock size={17} /><strong aria-label="Thời gian còn lại">{formatTime(attempt.remainingSeconds)}</strong>{!attempt.submitted && <button type="button" onClick={() => setRunning(value => !value)} aria-label={running ? 'Tạm dừng đồng hồ' : 'Bắt đầu tính giờ'}>{running ? <Pause size={17} /> : <Play size={17} />}<span>{running ? 'Tạm dừng' : 'Tính giờ'}</span></button>}</div>
    </header>

    {!exam.audioUrl && <p className="n4-paper-notice"><Headphones size={17} />Bộ tài liệu này chưa có file nghe. Bài luyện hiện chấm phần từ vựng, ngữ pháp và đọc hiểu.</p>}
    {exam.linkedInteractiveId && <p className="n4-paper-version-note">Bản tài liệu này có thứ tự lựa chọn riêng. Kết quả được chấm theo bảng đáp án đi kèm chính bản đề đang mở.</p>}
    {attempt.submitted && <div className="n4-paper-result" role="status"><div><small>KẾT QUẢ THEO ĐÁP ÁN GỐC</small><strong>{grade.correct}<span> / {grade.total} câu đúng</span></strong><p>{grade.percentage}% đúng · {grade.wrong} câu sai · {grade.unanswered} câu bỏ trống</p></div><div className="n4-paper-result-actions"><a href={`${exam.answerKeyUrl}#page=${exam.answerKeyPage}`} target="_blank" rel="noreferrer">Bảng đáp án gốc<ExternalLink size={14} /></a><a href={exam.scriptUrl} target="_blank" rel="noreferrer">Lời thoại nghe<ExternalLink size={14} /></a>{!reviewRecord && <button type="button" onClick={restart}><RotateCcw size={15} />Làm lại</button>}</div></div>}

    <nav className="n4-paper-sections" aria-label="Phần của đề">{sections.map(section => <button type="button" key={section.id} aria-pressed={currentSection?.id === section.id} onClick={() => setAttempt(previous => ({ ...previous, selectedSection: section.id, page: section.firstPage }))}>{section.title}<span>{section.questions.length}</span></button>)}</nav>

    <div className="n4-paper-workspace">
      <div className="n4-paper-document-panel">
        <div className="n4-paper-document-toolbar">
          <div><button type="button" disabled={attempt.page === 1} onClick={() => goToPage(attempt.page-1)} aria-label="Trang trước"><ChevronLeft size={18} /></button><label>Trang<select aria-label="Chọn trang đề" value={attempt.page} onChange={event => goToPage(Number(event.target.value))}>{Array.from({ length: exam.pageCount }, (_, i) => <option key={i+1} value={i+1}>{i+1}</option>)}</select> / {exam.pageCount}</label><button type="button" disabled={attempt.page === exam.pageCount} onClick={() => goToPage(attempt.page+1)} aria-label="Trang sau"><ChevronRight size={18} /></button></div>
          <div><button type="button" disabled={zoom <= 0.8} onClick={() => setZoom(z => Math.max(0.8, +(z-0.2).toFixed(1)))} aria-label="Thu nhỏ đề"><ZoomOut size={17} /></button><span>{Math.round(zoom*100)}%</span><button type="button" disabled={zoom >= 2} onClick={() => setZoom(z => Math.min(2, +(z+0.2).toFixed(1)))} aria-label="Phóng to đề"><ZoomIn size={17} /></button><a href={`${exam.pdfUrl}#page=${attempt.page}`} target="_blank" rel="noreferrer" aria-label="Mở đề gốc ở tab mới"><ExternalLink size={17} /></a></div>
        </div>
        <div className="n4-paper-document" ref={container}>
          {loading && !pdfError && <div className="n4-paper-loading" role="status">Đang mở trang đề…</div>}
          {pdfError && <div className="n4-paper-error" role="alert"><FileText size={28} /><p>Chưa mở được trang đề.</p><button type="button" onClick={() => setReload(n => n+1)}><RefreshCw size={15} />Thử lại</button><a href={exam.pdfUrl} target="_blank" rel="noreferrer">Mở bản đề ở tab mới</a></div>}
          <canvas ref={canvas} role="img" aria-label={`${exam.title}, trang ${attempt.page}. Có thể mở bản đề gốc ở tab mới để đọc bằng trình xem PDF.`} style={{ display: pdfError ? 'none' : 'block' }} />
        </div>
      </div>

      <aside className="n4-paper-answer-panel" aria-label="Phiếu trả lời">
        <div className="n4-paper-answer-heading"><h2>{attempt.submitted ? 'Đối chiếu đáp án' : 'Phiếu trả lời'}</h2><span>{grade.answered}/{grade.total} đã chọn</span></div>
        <div className="n4-paper-progress"><div style={{ width: `${grade.total ? grade.answered/grade.total*100 : 0}%` }} /></div>
        {currentSection?.id === 'choukai' && audioUrl && <div className="n4-paper-audio"><label><Headphones size={16} />Nghe đề{exam.extraAudioUrl && <select aria-label="Chọn bài nghe" value={audioChoice} onChange={event => { setAudioChoice(event.target.value); setAudioError(false); }}><option value="main">Toàn bộ bài nghe</option><option value="extra">Bổ sung: Mondai 4, câu 2</option></select>}</label><audio key={audioUrl} ref={audio} controls preload="metadata" src={audioUrl} onError={() => setAudioError(true)} />{audioError && <p role="alert">Chưa phát được file nghe. <a href={audioUrl} target="_blank" rel="noreferrer">Mở file nghe</a></p>}</div>}
        <div className="n4-paper-answer-scroll">
          <p className="n4-paper-answer-guide">{currentSection?.title} · Số câu khớp với đề gốc</p>
          {currentSection?.questions.map(question => {
            const chosen = attempt.answers[question.id];
            return <fieldset key={question.id} className="n4-paper-answer-row"><legend><small>M{question.mondai}</small>Câu {question.number}</legend><div>{Array.from({ length: question.optionCount }, (_, i) => i+1).map(option => <button type="button" key={option} disabled={attempt.submitted} aria-label={`${currentSection.title}, Mondai ${question.mondai}, câu ${question.number}, đáp án ${option}`} aria-pressed={chosen === option} className={`${chosen === option ? 'is-selected' : ''} ${attempt.submitted && option === question.correctOption ? 'is-correct' : ''} ${attempt.submitted && chosen === option && option !== question.correctOption ? 'is-wrong' : ''}`} onClick={() => choose(question.id, option)}>{option}</button>)}</div>{attempt.submitted && <span className="n4-paper-question-result">{chosen == null ? 'Bỏ trống' : chosen === question.correctOption ? 'Đúng' : 'Sai'} · Đáp án {question.correctOption}</span>}</fieldset>;
          })}
        </div>
        {!attempt.submitted && <button type="button" className="n4-paper-submit" disabled={!grade.total} onClick={() => setConfirmSubmit(true)}>Nộp bài · Chấm theo đáp án</button>}
      </aside>
    </div>

    {confirmSubmit && <div className="n4-paper-modal-backdrop"><div className="n4-paper-modal" role="dialog" aria-modal="true" aria-labelledby="paper-submit-title"><h2 id="paper-submit-title">Nộp bài để xem kết quả?</h2><p>{grade.unanswered ? `Bạn còn ${grade.unanswered} câu chưa chọn đáp án.` : 'Bạn đã chọn đáp án cho toàn bộ câu hỏi.'}</p><div><button type="button" autoFocus onClick={() => setConfirmSubmit(false)}>Làm tiếp</button><button type="button" className="n4-paper-submit" onClick={() => setAttempt(previous => ({ ...previous, submitted: true }))}>Nộp bài</button></div></div></div>}
  </section>;
}
