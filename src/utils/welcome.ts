// Màn chào mừng: nick mới tạo, hoặc quay lại học sau khi đứt chuỗi. Lưu tạm vào sessionStorage vì màn mừng
// tải sau (lazy), có thể chưa kịp nghe sự kiện 'nihongo:welcome'.
export type Welcome = { kind: 'new'; name?: string } | { kind: 'back'; away: number; lost: number };

const KEY = 'nihongo_welcome_pending_v1';

export function queueWelcome(w: Welcome) {
  try { sessionStorage.setItem(KEY, JSON.stringify(w)); } catch { /* ignore */ }
  window.dispatchEvent(new Event('nihongo:welcome'));
}

export function takeWelcome(): Welcome | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    const w = raw ? JSON.parse(raw) : null;
    return w?.kind === 'new' || w?.kind === 'back' ? w : null;
  } catch { return null; }
}
