import test from 'node:test';
import assert from 'node:assert/strict';
import { wrapFetch } from '../src/utils/busyButtons';

const button = () => { const attrs: Record<string, string> = {}; return { attrs, setAttribute: (n: string, v: string) => { attrs[n] = v; }, removeAttribute: (n: string) => { delete attrs[n]; } }; };

test('a write request right after a click marks that button busy until it settles', async () => {
  const el = button(); let release!: () => void;
  const fake = (() => new Promise<Response>(r => { release = () => r(new Response('{}')); })) as typeof fetch;
  const f = wrapFetch(fake, () => ({ el, at: 1000 }), () => 1200);
  const p = f('/api/x', { method: 'POST' });
  assert.equal(el.attrs['aria-busy'], 'true');
  release(); await p;
  assert.equal(el.attrs['aria-busy'], undefined);
});

test('GET requests and stale clicks do not mark buttons', async () => {
  const el = button();
  const fake = (async () => new Response('{}')) as typeof fetch;
  await wrapFetch(fake, () => ({ el, at: 1000 }), () => 1200)('/api/x');
  await wrapFetch(fake, () => ({ el, at: 1000 }), () => 9000)('/api/x', { method: 'POST' });
  assert.deepEqual(el.attrs, {});
});

test('busy flag is cleared even when the request fails', async () => {
  const el = button();
  const fake = (async () => { throw new Error('net'); }) as typeof fetch;
  await assert.rejects(wrapFetch(fake, () => ({ el, at: 0 }), () => 10)('/api/x', { method: 'DELETE' }));
  assert.deepEqual(el.attrs, {});
});
