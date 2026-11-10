import test from 'node:test';
import assert from 'node:assert/strict';
import { LOTS, keepSide, lotBoxes, lotFrame, onRoad, pathTo, route, walkPath, type V2 } from '../src/components/life/townLayout';

test('lots do not overlap each other or the streets', () => {
  const boxes = lotBoxes();
  boxes.forEach((a, i) => boxes.forEach((b, j) => { if (i < j) assert.ok(a[2] <= b[0] || b[2] <= a[0] || a[3] <= b[1] || b[3] <= a[1], `lots ${i} & ${j} overlap`); }));
  for (const [x0, z0, x1, z1] of boxes) for (let x = x0 + 0.5; x < x1; x += 1) for (let z = z0 + 0.5; z < z1; z += 1) assert.ok(!onRoad(x, z), `lot on road at ${x},${z}`);
});

test('paths follow the streets: every leg is axis-aligned and stays on a road', () => {
  const places = Object.keys(LOTS) as (keyof typeof LOTS)[];
  for (const a of places) for (const b of places) {
    const p = walkPath(a, b);
    assert.deepEqual(p[p.length - 1], lotFrame(LOTS[b]).door);
    for (let i = 1; i < p.length - 1; i++) {
      const [u, v] = [p[i], p[i + 1]] as [V2, V2];
      if (i + 1 === p.length - 1) continue; // last leg: street → door
      assert.ok(u[0] === v[0] || u[1] === v[1], `${a}->${b} diagonal leg`);
      for (let s = 0; s <= 1; s += 0.1) assert.ok(onRoad(u[0] + (v[0] - u[0]) * s, u[1] + (v[1] - u[1]) * s, 0.01), `${a}->${b} leaves road`);
    }
  }
  // shortest: same street → straight along it
  assert.deepEqual(route([-20, 0], [20, 0]), [[-20, 0], [0, 0], [20, 0]]);
  assert.ok(pathTo([10, -3], 'konbini').length >= 2);
});

test('pedestrians keep to the right-hand edge of the street', () => {
  const p = keepSide([[-20, 0], [0, 0], [0, -20]]); // east, then turn north-ish (−z)
  assert.deepEqual(p[0], [-20, 3]);           // heading +x: right is +z
  for (const [x, z] of p) assert.ok(onRoad(x, z), `off road at ${x},${z}`);
  assert.ok(Math.abs(p[1][0]) === 3 && Math.abs(p[1][1]) === 3, 'corner is offset on both legs');
});
