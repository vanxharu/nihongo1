import test from 'node:test';
import assert from 'node:assert/strict';
import { NavGrid } from '../src/components/life/navGrid';

test('path goes around furniture and every leg stays on free floor', () => {
  const g = new NavGrid(14, 10);
  g.block(-3, -1, 3, 1); // a counter across the middle
  const p = g.path([0, 4], [0, -4]);
  assert.ok(p.length >= 2, 'needs at least one corner');
  let a: [number, number] = [0, 4];
  for (const b of p.slice(0, -1)) { assert.ok(g.clear(a, b), `leg ${a} → ${b} crosses furniture`); a = b; }
  assert.deepEqual(p[p.length - 1], [0, -4]);
});

test('open floor is one straight leg; a blocked target is reached by a last short step', () => {
  const g = new NavGrid(14, 10);
  assert.deepEqual(g.path([-5, 3], [5, -3]), [[5, -3]]);
  g.block(4.8, -0.2, 5.2, 0.2, 0.3); // a chair
  const p = g.path([0, 0], [5, 0]);
  assert.deepEqual(p[p.length - 1], [5, 0]);
  assert.ok(p.length >= 2 && g.free(...p[p.length - 2]));
});
