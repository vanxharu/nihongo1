// Khôi phục khi file JS/CSS của bản cũ không còn trên máy chủ (sau mỗi lần deploy lên Vercel).
//
// Tab đang mở (hoặc Chrome Android khôi phục tab từ bộ nhớ) vẫn chạy index-*.js cũ, nên khi mở mục mới
// nó xin các chunk /assets/*-HASH.js đã bị xoá → "Failed to fetch dynamically imported module".
// Cách chữa duy nhất là nạp lại trang để lấy index.html mới (chunk mới).

const CHUNK_ERROR_RE = /Failed to fetch dynamically imported module|dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading (?:CSS )?chunk [\w-]+ failed|Unable to preload CSS|Failed to load module script|is not a valid JavaScript MIME type|ChunkLoadError/i;

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const e = error as { name?: string; message?: string };
  return CHUNK_ERROR_RE.test(`${e.name || ''} ${e.message || String(error)}`);
}

/** Có bản deploy mới không: so file index-*.js đang chạy với index.html mới nhất trên máy chủ. */
export async function newBuildAvailable(): Promise<boolean> {
  try {
    const current = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/index-"]')?.getAttribute('src');
    if (!current) return false;
    // URL riêng + no-store: service worker (kể cả bản cũ) không thể trả index.html đã lưu.
    const res = await fetch(`/index.html?__build=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return false;
    const html = await res.text();
    return html.includes('/assets/index-') && !html.includes(current);
  } catch { return false; }
}

/** Xoá index.html đã lưu trong service worker, nhờ nó kiểm tra bản mới, rồi nạp lại trang bỏ qua bộ nhớ đệm. */
export async function hardReload(): Promise<void> {
  // Mất mạng: xoá index.html đã lưu sẽ làm app không mở lại được cho tới khi có mạng.
  if (navigator.onLine === false) { window.location.reload(); return; }
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.race([Promise.all(regs.map(r => r.update().catch(() => {}))), new Promise(r => setTimeout(r, 1500))]);
    }
  } catch { /* ignore */ }
  try {
    if ('caches' in window) {
      for (const name of await caches.keys()) {
        if (!name.startsWith('jpstudy-pwa') && !name.startsWith('jpstudy-content')) continue;
        const cache = await caches.open(name);
        await Promise.all(['/', '/index.html'].map(p => cache.delete(p).catch(() => false)));
      }
    }
  } catch { /* ignore */ }
  const url = new URL(window.location.href);
  url.searchParams.set('_r', String(Date.now()));
  window.location.replace(url.toString());
}

const RELOAD_KEY = 'chunk-reload-at';
/** Tự nạp lại một lần; nếu vừa nạp lại (< 30 giây) mà vẫn lỗi thì thôi, để người dùng bấm nút. */
export function reloadOnce(): boolean {
  if (navigator.onLine === false) return false; // nạp lại lúc mất mạng không lấy được bản mới
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < 30000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch { /* storage bị chặn: vẫn nạp lại một lần */ }
  void hardReload();
  return true;
}

/** Bỏ tham số _r do hardReload thêm vào để thanh địa chỉ gọn lại. Gọi trước khi router đọc URL. */
export function cleanReloadParam(): void {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('_r')) return;
    url.searchParams.delete('_r');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  } catch { /* ignore */ }
}

export const UPDATE_EVENT = 'nihongo:update-available';
let updateAnnounced = false;
/** Báo cho banner "Có bản cập nhật" (không tự nạp lại để khỏi mất bài đang làm). */
export function announceUpdate(): void {
  if (updateAnnounced) return;
  updateAnnounced = true;
  window.dispatchEvent(new CustomEvent(UPDATE_EVENT));
}

/** Một chunk không phải trang chính (toast, cửa sổ, nút chat…) tải lỗi: nếu có bản mới thì hiện banner. */
export async function handleOptionalChunkError(error: unknown): Promise<void> {
  if (!isChunkLoadError(error)) return;
  if (await newBuildAvailable()) announceUpdate();
}
