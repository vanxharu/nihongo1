import test from 'node:test';
import assert from 'node:assert/strict';
import { isChunkLoadError } from '../src/utils/chunkRecovery';

test('nhận ra lỗi tải chunk sau deploy (Chrome, Safari, Firefox, sai MIME)', () => {
  for (const m of [
    'Failed to fetch dynamically imported module: https://x/assets/Kanji-abc.js',
    'Importing a module script failed.',
    'error loading dynamically imported module',
    'Unable to preload CSS for /assets/a.css',
    "Failed to load module script: Expected a JavaScript-or-Wasm module script but the server responded with a MIME type of \"text/html\"",
  ]) assert.equal(isChunkLoadError(new Error(m)), true, m);
});

test('không nhầm lỗi thường là lỗi chunk', () => {
  assert.equal(isChunkLoadError(new TypeError("Cannot read properties of undefined (reading 'map')")), false);
  assert.equal(isChunkLoadError(null), false);
});
