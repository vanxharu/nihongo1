import test from 'node:test';
import assert from 'node:assert/strict';
import { cspKey } from '../src/server/cspReports';

test('cspKey keeps directive, blocked origin and page path only', () => {
  assert.deepEqual(cspKey({ 'violated-directive': 'img-src https://a', 'blocked-uri': 'https://evil.test/p.png?token=secret', 'document-uri': 'https://x.app/bunpo/1?u=me' }),
    { directive: 'img-src', blocked: 'https://evil.test', page: '/bunpo/1' });
  assert.deepEqual(cspKey({ effectiveDirective: 'script-src-elem', blockedURL: 'inline', documentURL: 'https://x.app/' }), { directive: 'script-src-elem', blocked: 'inline', page: '/' });
  assert.equal(cspKey({ 'violated-directive': '<script>' }), null);
  assert.equal(cspKey(null), null);
});
