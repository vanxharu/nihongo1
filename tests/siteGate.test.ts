import test from 'node:test';
import assert from 'node:assert/strict';
import middleware from '../middleware';

const req = (path: string, init: RequestInit = {}) => new Request(`https://example.test${path}`, init);
const login = (password: string, next = '/') => req('/__site-login', { method: 'POST', body: new URLSearchParams({ password, next }), headers: { 'content-type': 'application/x-www-form-urlencoded' } });

test('site gate: open without SITE_PASSWORD, locked with it', async () => {
  delete process.env.SITE_PASSWORD;
  assert.equal((await middleware(req('/exams/a.png'))).headers.get('x-middleware-next'), '1');

  process.env.SITE_PASSWORD = 'đúng-mật-khẩu';
  try {
    const page = await middleware(req('/jlpt?x=1', { headers: { accept: 'text/html' } }));
    assert.equal(page.status, 401);
    assert.match(await page.text(), /name="next" value="\/jlpt\?x=1"/);
    for (const path of ['/audio/n4_2012_p1_q1.mp3', '/api/tts', '/assets/index.js']) assert.equal((await middleware(req(path))).status, 401, path);
    assert.equal((await middleware(req('/', { headers: { cookie: 'site_auth=' + 'a'.repeat(64) } }))).status, 401);

    assert.equal((await middleware(login('sai'))).status, 401);
    const ok = await middleware(login('đúng-mật-khẩu', '/jlpt'));
    assert.equal(ok.status, 303);
    assert.equal(ok.headers.get('location'), '/jlpt');
    const cookie = ok.headers.get('set-cookie')!;
    assert.match(cookie, /HttpOnly; Secure; SameSite=Lax/);
    assert.equal((await middleware(req('/api/tts', { headers: { cookie: cookie.split(';')[0] } }))).headers.get('x-middleware-next'), '1');
    // the form never redirects off-site
    assert.equal((await middleware(login('đúng-mật-khẩu', '//evil.test'))).headers.get('location'), '/');
    assert.equal((await middleware(login('đúng-mật-khẩu', 'https://evil.test'))).headers.get('location'), '/');
  } finally { delete process.env.SITE_PASSWORD; }
});
