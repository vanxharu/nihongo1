import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import fs from 'node:fs';
import { createRequire } from 'node:module';

// Reloading the app must not re-download learning entries this device already holds at the same version.
const output = 'node_modules/.cache/cloud-learning-skip-test.cjs';
fs.mkdirSync('node_modules/.cache', { recursive: true });
await build({
  entryPoints: ['src/utils/cloudLearningState.ts'], outfile: output, bundle: true,
  platform: 'node', format: 'cjs', packages: 'external',
  plugins: [{ name: 'offline-fixture', setup(builder) {
    builder.onResolve({ filter: /offlineLearning$/ }, () => ({ path: 'offline', namespace: 'fixture' }));
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const backupLearning = async () => {}; export const restoreLearning = async () => ({});' }));
  } }]
});

const store: any = {};
Object.defineProperties(store, {
  getItem: { value: (k: string) => (Object.hasOwn(store, k) ? store[k] : null) },
  setItem: { value: (k: string, v: string) => { store[k] = String(v); } },
  removeItem: { value: (k: string) => { delete store[k]; } },
});
const g = globalThis as any;
g.localStorage = store;
g.window = { setInterval: (f: any, ms: number) => { const t = setInterval(f, ms); t.unref(); return t; }, clearInterval, dispatchEvent: () => true };
g.document = { addEventListener() {}, removeEventListener() {}, hidden: false };
const { connectCloudLearning } = createRequire(import.meta.url)('../' + output);
const user = { uid: 'u1', getIdToken: async () => 't' };

test('reload skips unchanged entries and downloads changed ones', async () => {
  let version = 100, text = 'abc', parts = 0;
  g.fetch = async (url: string) => {
    if (url.startsWith('/api/user/learning-state/part')) { parts++; return new Response(JSON.stringify({ text })); }
    return new Response(JSON.stringify({ entries: [{ key: 'srs_n4', count: 1, updatedAt: version }] }));
  };
  await connectCloudLearning(user);
  assert.equal(parts, 1);
  assert.equal(store.getItem('srs_n4'), 'abc');

  await connectCloudLearning(user); // same version, same local copy
  assert.equal(parts, 1);

  version = 200; text = 'abcd'; // another device saved a newer version
  await connectCloudLearning(user);
  assert.equal(parts, 2);
  assert.equal(store.getItem('srs_n4'), 'abcd');
});
