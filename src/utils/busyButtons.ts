// Quản trị: nút vừa bấm mà gửi yêu cầu ghi (POST/PUT/PATCH/DELETE) thì bị khoá + hiện vòng xoay tới khi xong,
// bấm thêm lần nữa không chạy lặp. Gắn một lần cho cả trang admin, không phải sửa từng nút.
type BusyTarget = { setAttribute(n: string, v: string): void; removeAttribute(n: string): void };
const CLICK_WINDOW_MS = 1500; // yêu cầu bắt đầu trong khoảng này sau cú bấm được tính cho nút đó

export function wrapFetch(fetchFn: typeof fetch, lastClick: () => { el: BusyTarget; at: number } | null, now = () => Date.now()): typeof fetch {
  const pending = new Map<BusyTarget, number>();
  return (input, init) => {
    const method = String(init?.method || (typeof input === 'object' && 'method' in input ? input.method : 'GET')).toUpperCase();
    const click = lastClick();
    if (method === 'GET' || !click || now() - click.at > CLICK_WINDOW_MS) return fetchFn(input, init);
    const el = click.el;
    pending.set(el, (pending.get(el) || 0) + 1);
    el.setAttribute('aria-busy', 'true');
    const done = () => { const n = (pending.get(el) || 1) - 1; if (n > 0) pending.set(el, n); else { pending.delete(el); el.removeAttribute('aria-busy'); } };
    return fetchFn(input, init).finally(done);
  };
}

/** Gắn cho trang admin; trả hàm gỡ. */
export function installBusyButtons(scope = '.admin-workspace, .admin-overlay') {
  let last: { el: HTMLElement; at: number } | null = null;
  const onClick = (e: Event) => {
    const btn = (e.target as HTMLElement | null)?.closest?.('button') as HTMLElement | null;
    if (!btn || !btn.closest(scope)) return;
    if (btn.getAttribute('aria-busy') === 'true') { e.preventDefault(); e.stopImmediatePropagation(); return; }
    last = { el: btn, at: Date.now() };
  };
  const onSubmit = (e: Event) => {
    const form = e.target as HTMLElement;
    if (form.closest?.(scope) && form.querySelector('button[aria-busy="true"]')) { e.preventDefault(); e.stopImmediatePropagation(); }
  };
  const original = window.fetch;
  window.fetch = wrapFetch(original.bind(window), () => last);
  document.addEventListener('click', onClick, true);
  document.addEventListener('submit', onSubmit, true);
  return () => { window.fetch = original; document.removeEventListener('click', onClick, true); document.removeEventListener('submit', onSubmit, true); };
}
