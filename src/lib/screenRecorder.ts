/**
 * Ghi màn hình kèm âm thanh ngay trong trình duyệt (getDisplayMedia + MediaRecorder).
 * Một bộ ghi dùng chung cho cả app: nút ở header desktop và mobile cùng đọc trạng thái ở đây,
 * nên đổi trang hay đổi cỡ cửa sổ giữa chừng vẫn không mất bản ghi.
 * Không tải lên đâu cả: file nằm trong bộ nhớ trình duyệt cho tới khi người dùng tải về.
 */

export type RecorderStatus = 'idle' | 'starting' | 'recording' | 'paused' | 'done';

export interface RecordingResult {
  url: string;
  blob: Blob;
  mimeType: string;
  fileName: string;
  durationMs: number;
  /** Có ghi được âm thanh không (mic hoặc âm thanh tab/hệ thống). */
  hasAudio: boolean;
}

export interface RecorderOptions {
  mic: boolean;
  systemAudio: boolean;
}

export interface RecorderState {
  status: RecorderStatus;
  /** Thời lượng đã ghi (ms), không tính lúc tạm dừng. */
  elapsedMs: number;
  error: string | null;
  /** Cảnh báo không chặn việc ghi, vd. không lấy được mic. */
  warning: string | null;
  result: RecordingResult | null;
  options: RecorderOptions;
}

const MIME_CANDIDATES = [
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

/** Chọn định dạng tốt nhất trình duyệt hỗ trợ; ưu tiên MP4 vì mở được ở mọi nơi. */
export function pickMimeType(isSupported: (t: string) => boolean): string {
  for (const t of MIME_CANDIDATES) {
    try {
      if (isSupported(t)) return t;
    } catch {
      /* một số trình duyệt ném lỗi với chuỗi lạ */
    }
  }
  return '';
}

export function extensionFor(mimeType: string): 'mp4' | 'webm' {
  return mimeType.startsWith('video/mp4') ? 'mp4' : 'webm';
}

export function recordingFileName(mimeType: string, at: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const stamp = `${at.getFullYear()}-${p(at.getMonth() + 1)}-${p(at.getDate())}_${p(at.getHours())}-${p(at.getMinutes())}-${p(at.getSeconds())}`;
  return `nihongo-ghi-man-hinh_${stamp}.${extensionFor(mimeType)}`;
}

export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** Máy tính có hỗ trợ ghi màn hình không. Điện thoại (Android, iOS, app Android) thường không. */
export function isScreenRecordingSupported(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  return (
    typeof navigator.mediaDevices?.getDisplayMedia === 'function' &&
    typeof (window as any).MediaRecorder === 'function'
  );
}

const OPTIONS_KEY = 'nihongo:screen-recorder-options';

function loadOptions(): RecorderOptions {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(OPTIONS_KEY) : null;
    if (raw) {
      const o = JSON.parse(raw);
      return { mic: o.mic !== false, systemAudio: o.systemAudio !== false };
    }
  } catch {
    /* bỏ qua */
  }
  return { mic: true, systemAudio: true };
}

let state: RecorderState = {
  status: 'idle',
  elapsedMs: 0,
  error: null,
  warning: null,
  result: null,
  options: loadOptions(),
};

const listeners = new Set<() => void>();

function setState(patch: Partial<RecorderState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

export function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function getState(): RecorderState {
  return state;
}

export function setOptions(patch: Partial<RecorderOptions>) {
  const options = { ...state.options, ...patch };
  try {
    localStorage.setItem(OPTIONS_KEY, JSON.stringify(options));
  } catch {
    /* bỏ qua */
  }
  setState({ options });
}

// ---- Phần chạy thật (chỉ trong trình duyệt) ----

let recorder: MediaRecorder | null = null;
let streams: MediaStream[] = [];
let audioCtx: AudioContext | null = null;
let chunks: Blob[] = [];
let tick: ReturnType<typeof setInterval> | null = null;
let segmentStart = 0;
let accumulated = 0;
let hasAudio = false;

function stopTick() {
  if (tick) clearInterval(tick);
  tick = null;
}

function startTick() {
  stopTick();
  segmentStart = Date.now();
  tick = setInterval(() => setState({ elapsedMs: accumulated + (Date.now() - segmentStart) }), 250);
}

function releaseDevices() {
  stopTick();
  streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
  streams = [];
  if (audioCtx) {
    audioCtx.close().catch(() => {});
    audioCtx = null;
  }
}

function describeError(err: unknown): string | null {
  const name = (err as any)?.name;
  if (name === 'NotAllowedError' || name === 'AbortError') return null; // người dùng bấm Hủy
  if (name === 'NotFoundError') return 'Không tìm thấy màn hình hoặc cửa sổ để ghi.';
  if (name === 'NotReadableError') return 'Trình duyệt không đọc được màn hình. Hãy đóng app khác đang chia sẻ màn hình rồi thử lại.';
  return 'Không bắt đầu ghi được. Hãy thử lại trên Chrome, Edge hoặc Firefox bản mới trên máy tính.';
}

export async function startRecording(): Promise<void> {
  if (state.status === 'starting' || state.status === 'recording' || state.status === 'paused') return;
  if (!isScreenRecordingSupported()) {
    setState({ error: 'Trình duyệt này không hỗ trợ ghi màn hình. Hãy dùng Chrome, Edge hoặc Firefox trên máy tính.' });
    return;
  }
  discardResult();
  setState({ status: 'starting', error: null, warning: null, elapsedMs: 0 });
  const { mic, systemAudio } = state.options;

  let display: MediaStream;
  try {
    display = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 30 } },
      audio: systemAudio
        ? ({ echoCancellation: false, noiseSuppression: false, autoGainControl: false } as MediaTrackConstraints)
        : false,
      // Chrome: gợi ý chọn tab hiện tại và cho phép ghi âm thanh hệ thống.
      ...({ preferCurrentTab: false, selfBrowserSurface: 'include', systemAudio: systemAudio ? 'include' : 'exclude', surfaceSwitching: 'include' } as any),
    });
  } catch (err) {
    setState({ status: 'idle', error: describeError(err) });
    return;
  }
  streams.push(display);

  let micStream: MediaStream | null = null;
  const warnings: string[] = [];
  if (mic) {
    try {
      micStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streams.push(micStream);
    } catch {
      warnings.push('Không dùng được micro, bản ghi sẽ không có giọng bạn.');
    }
  }
  if (systemAudio && display.getAudioTracks().length === 0) {
    warnings.push('Không có âm thanh tab/hệ thống. Khi chọn màn hình, hãy bật "Chia sẻ âm thanh".');
  }

  // Trộn mic và âm thanh màn hình thành một track, vì MediaRecorder chỉ ghi ổn định một track âm thanh.
  const audioSources = [display, micStream].filter((s): s is MediaStream => !!s && s.getAudioTracks().length > 0);
  let audioTrack: MediaStreamTrack | null = null;
  if (audioSources.length === 1) {
    audioTrack = audioSources[0].getAudioTracks()[0];
  } else if (audioSources.length > 1) {
    try {
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
      audioCtx = new Ctx() as AudioContext;
      const dest = audioCtx.createMediaStreamDestination();
      audioSources.forEach((s) => audioCtx!.createMediaStreamSource(s).connect(dest));
      audioTrack = dest.stream.getAudioTracks()[0] ?? null;
    } catch {
      audioTrack = audioSources[0].getAudioTracks()[0];
    }
  }
  hasAudio = !!audioTrack;

  const videoTrack = display.getVideoTracks()[0];
  const combined = new MediaStream(audioTrack ? [videoTrack, audioTrack] : [videoTrack]);
  const mimeType = pickMimeType((t) => MediaRecorder.isTypeSupported(t));

  try {
    recorder = new MediaRecorder(combined, {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: 3_000_000,
      audioBitsPerSecond: 128_000,
    });
  } catch {
    releaseDevices();
    setState({ status: 'idle', error: 'Trình duyệt không tạo được bản ghi video.' });
    return;
  }

  chunks = [];
  accumulated = 0;
  const startedAt = new Date();
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };
  recorder.onstop = () => {
    const finalType = recorder?.mimeType || mimeType || 'video/webm';
    const durationMs = state.elapsedMs;
    releaseDevices();
    recorder = null;
    if (chunks.length === 0) {
      setState({ status: 'idle', error: 'Bản ghi trống, hãy thử lại.' });
      return;
    }
    const blob = new Blob(chunks, { type: finalType.split(';')[0] });
    chunks = [];
    setState({
      status: 'done',
      result: {
        url: URL.createObjectURL(blob),
        blob,
        mimeType: finalType,
        fileName: recordingFileName(finalType, startedAt),
        durationMs,
        hasAudio,
      },
    });
  };
  // Người dùng bấm "Dừng chia sẻ" của trình duyệt.
  videoTrack.addEventListener('ended', () => stopRecording());

  recorder.start(1000);
  startTick();
  setState({ status: 'recording', warning: warnings.length ? warnings.join(' ') : null });
}

export function pauseRecording() {
  if (recorder?.state !== 'recording') return;
  recorder.pause();
  accumulated += Date.now() - segmentStart;
  stopTick();
  setState({ status: 'paused', elapsedMs: accumulated });
}

export function resumeRecording() {
  if (recorder?.state !== 'paused') return;
  recorder.resume();
  startTick();
  setState({ status: 'recording' });
}

export function stopRecording() {
  if (!recorder || recorder.state === 'inactive') return;
  if (recorder.state === 'recording') accumulated += Date.now() - segmentStart;
  stopTick();
  setState({ elapsedMs: accumulated });
  recorder.stop();
}

export function discardResult() {
  if (state.result) URL.revokeObjectURL(state.result.url);
  setState({ result: null, status: state.status === 'done' ? 'idle' : state.status });
}

export function clearMessages() {
  setState({ error: null, warning: null });
}

export function downloadResult() {
  const r = state.result;
  if (!r) return;
  const a = document.createElement('a');
  a.href = r.url;
  a.download = r.fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

if (typeof window !== 'undefined') {
  // Rời trang khi đang ghi sẽ mất bản ghi: hỏi lại.
  window.addEventListener('beforeunload', (e) => {
    if (state.status === 'recording' || state.status === 'paused' || state.status === 'done') {
      e.preventDefault();
      e.returnValue = '';
    }
  });
}
