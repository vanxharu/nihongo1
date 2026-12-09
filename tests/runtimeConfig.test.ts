import test from 'node:test';
import assert from 'node:assert/strict';
import { runtimeConfigView } from '../src/server/runtimeConfig';

test('runtimeConfigView masks secrets and shows plain settings', () => {
  process.env.GROQ_API_KEY = 'gsk_supersecretvalue1234';
  process.env.BANK_ID = 'vcb';
  delete process.env.CRON_SECRET;
  const view = Object.fromEntries(runtimeConfigView().map(i => [i.key, i]));
  assert.equal(view.GROQ_API_KEY.value, '••••1234');
  assert.equal(view.GROQ_API_KEY.source, 'env');
  assert.ok(!JSON.stringify(runtimeConfigView()).includes('supersecret'));
  assert.equal(view.BANK_ID.value, 'vcb');
  assert.equal(view.CRON_SECRET.source, '');
});
