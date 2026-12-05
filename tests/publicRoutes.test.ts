import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicPath, publicPageDescription, publicPageTitle } from '../src/routes/publicRoutes';

test('only the N5 grammar pages are public', () => {
  for (const p of ['/jlpt/n5/grammar', '/jlpt/N5/grammar/', '/bunpo/1', '/bunpo/25']) assert.equal(isPublicPath(p), true, p);
  for (const p of ['/', '/bunpo', '/bunpo/26', '/bunpo/0', '/bunpo/1a', '/jlpt/n4/grammar', '/admin', '/tango', '/bunpo/1/../../admin']) assert.equal(isPublicPath(p), false, p);
  assert.match(publicPageDescription('/bunpo/7')!, /bài 7/);
  assert.equal(publicPageDescription('/tango'), null);
  assert.equal(publicPageTitle('/bunpo/3'), 'Ngữ pháp JLPT N5 – Bài 3');
});
