import test from 'node:test';
import assert from 'node:assert/strict';
import { lanePoint, neighbours, nextNode } from '../src/components/life/traffic';
import { onRoad } from '../src/components/life/townLayout';

test('cars keep left and only follow streets', () => {
  // heading north (+z) on x = 0: the left lane is at +x
  assert.ok(lanePoint([0, -40], [0, 0], 0.5)[0] > 0);
  // heading east (+x) on z = 0: the left lane is at -z
  assert.ok(lanePoint([-45, 0], [0, 0], 0.5)[1] < 0);
  let prev: [number, number] = [-75, 0], cur: [number, number] = [-45, 0];
  for (let i = 0; i < 200; i++) {
    const n = nextNode(prev, cur, (i * 0.37) % 1);
    assert.ok(neighbours(cur).some(m => m[0] === n[0] && m[1] === n[1]));
    for (let t = 0; t <= 1; t += 0.25) { const [x, z] = lanePoint(cur, n, t); assert.ok(onRoad(x, z), `off road at ${x},${z}`); }
    if (neighbours(cur).length > 1) assert.ok(n[0] !== prev[0] || n[1] !== prev[1], 'no U-turn at junctions');
    prev = cur; cur = n;
  }
});
