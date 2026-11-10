import test from 'node:test';
import assert from 'node:assert/strict';
import { tooFast } from '../src/server/rateLimit';

test('tooFast allows max requests per window, then blocks until reset', () => {
  const t = 1_000_000;
  for (let i = 0; i < 3; i++) assert.equal(tooFast('ip-a', 3, t), false);
  assert.equal(tooFast('ip-a', 3, t + 10), true);
  assert.equal(tooFast('ip-b', 3, t + 10), false); // other IPs are separate
  assert.equal(tooFast('ip-a', 3, t + 60_001), false); // new window
});
