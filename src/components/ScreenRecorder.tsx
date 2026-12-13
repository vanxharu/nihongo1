import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Circle, Download, Mic, MicOff, Pause, Play, RotateCcw, Square, Video, Volume2, VolumeX, X } from 'lucide-react';
import {
  clearMessages,
  discardResult,
  downloadResult,
  formatDuration,
  getState,
  isScreenRecordingSupported,
  pauseRecording,
  resumeRecording,
  setOptions,
  startRecording,
  stopRecording,
  subscribe,
} from '../lib/screenRecorder';

function useRecorder() {
  return useSyncExternalStore(subscribe, getState, getState);
}

/** Nút ghi màn hình trên header. Ẩn hẳn khi trình duyệt không hỗ trợ (điện thoại, app Android). */
export function ScreenRecorderButton() {
  const s = useRecorder();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const supported = isScreenRecordingSupported();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!supported) return null;

  const active = s.status === 'recording' || s.status === 'paused';

  if (active) {
    return (
      <div className="flex items-center gap-1 px-1.5 py-1 rounded-xl bg-red-950/60 border border-red-500/50 text-red-100 text-xs font-bold shrink-0" role="group" aria-label="Đang ghi màn hình">
        <span className={`w-2 h-2 rounded-full bg-red-500 ${s.status === 'recording' ? 'animate-pulse' : 'opacity-50'}`} aria-hidden />
        <span className="font-mono tabular-nums min-w-[2.75rem] text-center" aria-live="off">{formatDuration(s.elapsedMs)}</span>
        {s.status === 'recording' ? (
          <button type="button" onClick={pauseRecording} className="p-1 rounded-lg hover:bg-red-900/70 cursor-pointer" title="Tạm dừng" aria-label="Tạm dừng ghi">
            <Pause className="w-3.5 h-3.5" />
          </button>
        ) : (
          <button type="button" onClick={resumeRecording} className="p-1 rounded-lg hover:bg-red-900/70 cursor-pointer" title="Ghi tiếp" aria-label="Ghi tiếp">
            <Play className="w-3.5 h-3.5" />
          </button>
        )}
        <button type="button" onClick={stopRecording} className="p-1 rounded-lg bg-red-600 hover:bg-red-500 text-white cursor-pointer" title="Dừng ghi" aria-label="Dừng ghi">
          <Square className="w-3.5 h-3.5" fill="currentColor" />
        </button>
      </div>
    );
  }

  return (
    <div ref={wrap} className="relative shrink-0">
      <button
        type="button"
        id="btn-screen-recorder"
        onClick={() => { clearMessages(); setOpen((o) => !o); }}
        disabled={s.status === 'starting'}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Ghi màn hình"
        title="Ghi màn hình"
        className="p-1.5 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800/80 border border-transparent hover:border-slate-700 transition-colors cursor-pointer disabled:opacity-50"
      >
        <Video className="w-4 h-4" />
      </button>

      {open && (
        <div role="dialog" aria-label="Ghi màn hình" className="absolute right-0 top-full mt-2 w-72 z-[90] rounded-2xl bg-[#121831] border border-[#2A3358] shadow-2xl p-4 text-slate-100">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-black">Ghi màn hình</p>
            <button type="button" onClick={() => setOpen(false)} className="p-1 rounded-lg hover:bg-slate-800 cursor-pointer" aria-label="Đóng">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2">
            <OptionRow
              on={s.options.mic}
              onToggle={() => setOptions({ mic: !s.options.mic })}
              iconOn={<Mic className="w-4 h-4" />}
              iconOff={<MicOff className="w-4 h-4" />}
              label="Micro (giọng bạn)"
            />
            <OptionRow
              on={s.options.systemAudio}
              onToggle={() => setOptions({ systemAudio: !s.options.systemAudio })}
              iconOn={<Volume2 className="w-4 h-4" />}
              iconOff={<VolumeX className="w-4 h-4" />}
              label="Âm thanh tab / máy tính"
            />
          </div>

          <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
            Trình duyệt sẽ hỏi bạn chọn tab, cửa sổ hay cả màn hình. Muốn có tiếng của bài học, hãy bật <b className="text-slate-200">Chia sẻ âm thanh</b> ở bảng đó. Video chỉ lưu trên máy bạn.
          </p>

          {s.error && <p className="mt-2 text-[11px] text-red-300">{s.error}</p>}

          <button
            type="button"
            onClick={() => { setOpen(false); void startRecording(); }}
            className="mt-3 w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-bold cursor-pointer"
          >
            <Circle className="w-3.5 h-3.5" fill="currentColor" /> Bắt đầu ghi
          </button>
        </div>
      )}
    </div>
  );
}

function OptionRow({ on, onToggle, iconOn, iconOff, label }: { on: boolean; onToggle: () => void; iconOn: React.ReactNode; iconOff: React.ReactNode; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${on ? 'bg-[#1B223C] border-[#E89A3C]/50 text-amber-100' : 'bg-slate-900/60 border-slate-800 text-slate-400'}`}
    >
      {on ? iconOn : iconOff}
      <span className="flex-1 text-left">{label}</span>
      <span className={`w-8 h-4 rounded-full relative transition-colors ${on ? 'bg-[#E89A3C]' : 'bg-slate-700'}`} aria-hidden>
        <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${on ? 'left-[1.125rem]' : 'left-0.5'}`} />
      </span>
    </button>
  );
}

/** Cửa sổ xem lại sau khi dừng ghi, render một lần trong App. Cũng hiện cảnh báo/lỗi khi đang ghi. */
export function ScreenRecorderResult() {
  const s = useRecorder();
  const closeBtn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!s.result) return;
    closeBtn.current?.focus();
  }, [s.result]);

  useEffect(() => {
    if (!s.warning) return;
    const t = setTimeout(clearMessages, 9000);
    return () => clearTimeout(t);
  }, [s.warning]);

  const close = () => {
    if (s.result && !window.confirm('Đóng sẽ xóa bản ghi này nếu bạn chưa tải về. Tiếp tục?')) return;
    discardResult();
  };

  return (
    <>
      {s.warning && (s.status === 'recording' || s.status === 'paused') && (
        <div role="status" className="fixed top-14 right-4 z-[110] max-w-xs rounded-2xl bg-[#1B223C] border border-amber-500/50 text-amber-100 text-xs font-semibold px-4 py-3 shadow-2xl flex gap-2">
          <span className="flex-1">{s.warning}</span>
          <button type="button" onClick={clearMessages} aria-label="Đóng thông báo" className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {s.status === 'idle' && s.error && !s.result && (
        <div role="alert" className="fixed top-14 right-4 z-[110] max-w-xs rounded-2xl bg-red-950/90 border border-red-500/50 text-red-100 text-xs font-semibold px-4 py-3 shadow-2xl flex gap-2">
          <span className="flex-1">{s.error}</span>
          <button type="button" onClick={clearMessages} aria-label="Đóng thông báo" className="cursor-pointer"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {s.result && (
        <div className="fixed inset-0 z-[130] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onKeyDown={(e) => e.key === 'Escape' && close()}>
          <div role="dialog" aria-modal="true" aria-labelledby="screen-rec-title" className="w-full max-w-3xl rounded-3xl bg-[#121831] border border-[#2A3358] shadow-2xl p-5 text-slate-100">
            <div className="flex items-center justify-between mb-3 gap-3">
              <div className="min-w-0">
                <h2 id="screen-rec-title" className="text-base font-black">Bản ghi màn hình</h2>
                <p className="text-[11px] text-slate-400">
                  {formatDuration(s.result.durationMs)} · {(s.result.blob.size / 1024 / 1024).toFixed(1)} MB · {s.result.fileName.endsWith('.mp4') ? 'MP4' : 'WebM'}
                  {!s.result.hasAudio && ' · không có âm thanh'}
                </p>
              </div>
              <button ref={closeBtn} type="button" onClick={close} className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer" aria-label="Đóng">
                <X className="w-5 h-5" />
              </button>
            </div>

            <video src={s.result.url} controls playsInline className="w-full max-h-[60vh] rounded-2xl bg-black" />

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => { discardResult(); void startRecording(); }}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm font-bold cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> Ghi lại
              </button>
              <button
                type="button"
                onClick={downloadResult}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-[#E89A3C] hover:bg-[#D48628] text-white text-sm font-bold cursor-pointer"
              >
                <Download className="w-4 h-4" /> Tải về
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
