import React, { lazy, Suspense, useEffect, useState } from 'react';
import { handleOptionalChunkError, hardReload, isChunkLoadError, newBuildAvailable, reloadOnce, UPDATE_EVENT } from './chunkRecovery';

/**
 * Robust lazy loading with automatic retry for dynamic imports.
 * Handles network hiccups, dev server restarts, and stale deployment chunks.
 */
export function lazyWithRetry<T extends React.ComponentType<any>>(
  componentImport: () => Promise<{ default: T }>,
  retries = 3,
  interval = 800
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    let lastError: unknown = null;
    for (let i = 0; i < retries; i++) {
      try {
        return await componentImport();
      } catch (error) {
        lastError = error;
        // Sau mỗi lần deploy, tab đang mở vẫn trỏ tới các file JS cũ (đã bị xoá). Có bản mới thì nạp lại trang ngay:
        // chỉ xảy ra lúc chuyển sang mục mới (mục đó không hiện được nếu không nạp lại), nên không làm mất bài đang làm.
        if (i === 0 && isChunkLoadError(error) && await newBuildAvailable() && reloadOnce()) return new Promise<never>(() => {});
        if (i < retries - 1) await new Promise((resolve) => setTimeout(resolve, interval * (i + 1)));
      }
    }
    if (isChunkLoadError(lastError)) console.warn('[NIHON] Dynamic module failed after retries.', lastError);
    throw lastError;
  });
}

export interface AppErrorBoundaryProps {
  children?: React.ReactNode;
  fallbackTitle?: string;
  onReset?: () => void;
  /** Khung ngoài cùng: lỗi tải chunk thì tự nạp lại trang một lần (ứng dụng đã dừng hẳn, không còn gì để mất). */
  autoRecover?: boolean;
}

export interface AppErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  reloading?: boolean;
}

export class AppErrorBoundary extends React.Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  public override state: AppErrorBoundaryState = {
    hasError: false,
    error: null
  };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    (window as any).nihongoAppStarted?.();
    console.error('AppErrorBoundary caught an error:', error, errorInfo);
    if (this.props.autoRecover && isChunkLoadError(error) && reloadOnce()) this.setState({ reloading: true });
  }

  handleRetry = () => {
    this.setState({ reloading: true });
    this.props.onReset?.();
    // Nạp lại thật sự: bỏ qua index.html đã lưu, lấy bản mới nhất từ máy chủ.
    void hardReload();
  };

  override render() {
    if (this.state.hasError) {
      const stale = isChunkLoadError(this.state.error);
      const { reloading } = this.state;
      const offline = stale && navigator.onLine === false;
      return (
        <div role="alert" className="flex-1 flex flex-col items-center justify-center p-8 text-center min-h-[400px]">
          <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-2xl mb-4 shadow-lg">
            {reloading ? '🔄' : '⚠️'}
          </div>
          <h3 className="text-xl font-bold mb-2" style={{ color: 'var(--ui-ink, #283149)' }}>
            {offline ? 'Bạn đang mất mạng' : reloading ? 'Đang tải phiên bản mới…' : (this.props.fallbackTitle || 'Không thể tải mô-đun bài học')}
          </h3>
          <p className="text-sm max-w-md mb-6 leading-relaxed" style={{ color: 'var(--ui-muted, #5f5a55)' }}>
            {offline
              ? 'Mục này chưa được lưu trong máy. Hãy kết nối mạng rồi bấm nút bên dưới.'
              : stale
              ? 'Ứng dụng vừa được cập nhật nên trang đang mở cần nạp lại để lấy bản mới. Bấm nút bên dưới để tải lại.'
              : 'Đã có sự gián đoạn khi nạp tài nguyên dữ liệu đề thi / bài học. Bạn có thể bấm nút thử lại bên dưới để nạp lại ngay.'}
          </p>
          <button
            type="button"
            onClick={this.handleRetry}
            disabled={reloading}
            className="px-5 py-2.5 bg-gradient-to-r from-indigo-500 to-indigo-600 hover:from-indigo-600 hover:to-indigo-700 disabled:opacity-70 text-white text-sm font-bold rounded-xl shadow-lg shadow-indigo-500/25 transition-all cursor-pointer active:scale-95"
          >
            {reloading ? 'Đang tải lại…' : '🔄 Tải lại trang'}
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

/** Khung cho phần phụ (toast, cửa sổ, nút chat…): lỗi thì ẩn phần đó, không làm sập cả ứng dụng. */
class OptionalBoundary extends React.Component<{ children?: React.ReactNode }, { failed: boolean }> {
  public override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override componentDidCatch(error: Error) {
    console.warn('[NIHON] Optional widget failed to load:', error);
    void handleOptionalChunkError(error);
  }
  override render() { return this.state.failed ? null : this.props.children; }
}

export function OptionalChunk({ children }: { children?: React.ReactNode }) {
  return <OptionalBoundary><Suspense fallback={null}>{children}</Suspense></OptionalBoundary>;
}

/** Banner nhỏ khi phát hiện bản cập nhật mới: người dùng tự bấm tải lại, không mất bài đang làm. */
export function UpdateAvailableBanner() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(true);
    window.addEventListener(UPDATE_EVENT, on);
    return () => window.removeEventListener(UPDATE_EVENT, on);
  }, []);
  if (!show) return null;
  return (
    <div role="status" className="fixed left-1/2 -translate-x-1/2 bottom-[5.5rem] xl:bottom-6 z-[140] flex items-center gap-3 rounded-2xl bg-[#283149] text-white px-4 py-3 shadow-2xl text-sm max-w-[92vw]">
      <span>Đã có phiên bản mới của ứng dụng.</span>
      <button type="button" onClick={() => void hardReload()} className="shrink-0 rounded-lg bg-[#E89A3C] hover:bg-[#D48628] px-3 py-1.5 font-bold cursor-pointer">Tải lại</button>
      <button type="button" aria-label="Để sau" onClick={() => setShow(false)} className="shrink-0 text-slate-300 hover:text-white cursor-pointer">✕</button>
    </div>
  );
}
