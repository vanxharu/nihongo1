// Site-wide password gate (Vercel Routing Middleware, runs before every page, asset and API call).
// On when the SITE_PASSWORD environment variable is set; without it the site stays open.
// shortcut: one shared password and no attempt counter, switch to per-account login if more than one person needs access.

const COOKIE = 'site_auth';
const LOGIN = '/__site-login';
const pass = () => new Response(null, { headers: { 'x-middleware-next': '1' } }); // what next() from @vercel/functions returns

async function token(password: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('nihongo-site-v1'));
  return [...new Uint8Array(mac)].map(b => b.toString(16).padStart(2, '0')).join('');
}
// Compare without leaking where the first difference is.
function same(a: string, b: string) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return diff === 0;
}
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// Only same-site paths, so the login form cannot be used to bounce to another site.
const safeNext = (v: string | null) => (v && /^\/(?!\/|\\)/.test(v) && !v.startsWith(LOGIN) ? v : '/');

function page(next: string, error = '') {
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>NihonGo · Riêng tư</title>
<style>body{margin:0;min-height:100dvh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#0f172a;color:#e2e8f0}form{width:min(90vw,340px);padding:24px;border-radius:16px;background:#1e293b}h1{font-size:18px;margin:0 0 4px}p{font-size:13px;color:#94a3b8;margin:0 0 16px}label{font-size:13px;display:block;margin-bottom:6px}input{width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid #475569;background:#0f172a;color:inherit;font-size:16px}button{width:100%;margin-top:12px;padding:12px;border:0;border-radius:10px;background:#f59e0b;color:#0f172a;font-weight:700;font-size:15px;cursor:pointer}.e{color:#fca5a5;margin:10px 0 0}</style></head>
<body><form method="post" action="${LOGIN}"><h1>Trang riêng tư</h1><p>Nhập mật khẩu để vào NihonGo.</p><input type="hidden" name="next" value="${esc(next)}"><label for="p">Mật khẩu</label><input id="p" name="password" type="password" autocomplete="current-password" required autofocus>${error ? `<p class="e" role="alert">${esc(error)}</p>` : ''}<button type="submit">Vào trang</button></form></body></html>`;
  return new Response(html, { status: 401, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
}

export default async function middleware(request: Request) {
  const password = process.env.SITE_PASSWORD;
  const url = new URL(request.url);
  if (!password) return url.pathname === LOGIN ? new Response('SITE_PASSWORD chưa được đặt: trang đang mở công khai.', { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } }) : pass();

  // Telegram gọi webhook chat hỗ trợ không có cookie; route tự kiểm secret riêng.
  if (url.pathname === '/api/telegram/webhook') return pass();
  const expected = await token(password);
  const cookie = (request.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) || '';
  const authed = same(cookie, expected);

  if (url.pathname === LOGIN) {
    if (request.method !== 'POST') return authed ? Response.redirect(new URL('/', url), 303) : page('/');
    const form = await request.formData().catch(() => null);
    const next = safeNext(form && typeof form.get('next') === 'string' ? (form.get('next') as string) : null);
    const given = form && typeof form.get('password') === 'string' ? (form.get('password') as string) : '';
    if (!same(given, password)) {
      await new Promise(r => setTimeout(r, 700)); // slows guessing a little
      return page(next, 'Mật khẩu không đúng.');
    }
    return new Response(null, { status: 303, headers: { location: next, 'cache-control': 'no-store', 'set-cookie': `${COOKIE}=${expected}; Path=/; Max-Age=${60 * 60 * 24 * 30}; HttpOnly; Secure; SameSite=Lax` } });
  }
  if (authed) return pass();
  // Pages get the form; scripts, images, audio and API calls get a bare 401.
  if (request.method === 'GET' && (request.headers.get('accept') || '').includes('text/html')) return page(safeNext(url.pathname + url.search));
  return new Response('Unauthorized', { status: 401, headers: { 'cache-control': 'no-store' } });
}
