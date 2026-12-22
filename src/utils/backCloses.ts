// Nút Quay lại của Android: đóng cửa sổ đang mở (hoặc rời bài đang làm) thay vì rời cả trang.
// Chrome gọi CloseWatcher khi người dùng bấm Quay lại; trình duyệt không có CloseWatcher thì giữ như cũ.

const LAYERS = '[role="dialog"],.fixed.inset-0:not(.pointer-events-none)';
const CLOSE_LABEL = /^(đóng(?! băng).*|hủy|huỷ|để sau|bỏ qua|(quay lại )?làm tiếp|✕|×)$/i;

export const isCloseLabel = (label: string) => CLOSE_LABEL.test(label.trim());

const visible = (el: HTMLElement) => el.isConnected && el.getClientRects().length > 0;

function topLayer(): HTMLElement | null {
  const last = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].filter(visible).pop() ?? null;
  return last(LAYERS) ?? last('[data-back]'); // data-back: nút rời một màn hình con không có địa chỉ riêng
}

function close(el: HTMLElement): void {
  if (el.hasAttribute('data-back')) { el.click(); return; }
  const box = el.closest<HTMLElement>('.fixed.inset-0') ?? el;
  const button = [...box.querySelectorAll<HTMLElement>('button')]
    .find(b => visible(b) && isCloseLabel(b.getAttribute('aria-label') || b.title || b.textContent || ''));
  if (button) { button.click(); return; }
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  setTimeout(() => { if (visible(box)) box.click(); }, 400); // cửa sổ chỉ đóng khi chạm ra ngoài (400ms: chờ hiệu ứng đóng)
}

export function installBackCloses(): void {
  const Watcher = (window as any).CloseWatcher;
  if (!Watcher || !window.matchMedia('(pointer:coarse)').matches) return;
  let watcher: any = null, watched: HTMLElement | null = null, frame = 0;
  const sync = () => {
    frame = 0;
    const el = topLayer();
    if (el === watched) return; // cả khi đã thử đóng mà không được: lần bấm sau quay lại trang như thường
    watcher?.destroy();
    watcher = null;
    watched = el;
    if (!el) return;
    watcher = new Watcher();
    watcher.onclose = () => { watcher = null; close(el); };
  };
  new MutationObserver(() => { frame ||= requestAnimationFrame(sync); })
    .observe(document.body, { childList: true, subtree: true });
}
