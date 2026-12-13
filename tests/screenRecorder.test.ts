import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extensionFor, formatDuration, isScreenRecordingSupported, pickMimeType, recordingFileName } from '../src/lib/screenRecorder';

test('pickMimeType prefers MP4, falls back to WebM, then empty', () => {
  assert.equal(pickMimeType(() => true), 'video/mp4;codecs=avc1,mp4a.40.2');
  assert.equal(pickMimeType((t) => t.startsWith('video/webm')), 'video/webm;codecs=vp9,opus');
  assert.equal(pickMimeType(() => false), '');
  assert.equal(pickMimeType(() => { throw new Error('x'); }), '');
});

test('file name and extension follow the container', () => {
  assert.equal(extensionFor('video/mp4;codecs=avc1'), 'mp4');
  assert.equal(extensionFor('video/webm'), 'webm');
  const at = new Date(2026, 11, 13, 9, 5, 7);
  assert.equal(recordingFileName('video/webm', at), 'nihongo-ghi-man-hinh_2026-12-13_09-05-07.webm');
});

test('formatDuration', () => {
  assert.equal(formatDuration(0), '00:00');
  assert.equal(formatDuration(65_400), '01:05');
  assert.equal(formatDuration(3_725_000), '1:02:05');
});

test('not supported outside a browser', () => {
  assert.equal(isScreenRecordingSupported(), false);
});
