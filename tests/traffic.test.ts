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

test('a car stops for a person standing in its lane and drives on when the way is clear', async () => {
  const THREE = await import('three');
  const { Car } = await import('../src/components/life/traffic');
  const kit = { M: () => new THREE.MeshStandardMaterial(), box: () => new THREE.Mesh(), cyl: () => new THREE.Mesh() } as never;
  const car = new Car(kit, '#fff', [-75, 0], 1);
  for (let i = 0; i < 60; i++) car.update(0.05); // get going
  const p = car.root.position, f = new THREE.Vector3(Math.sin(car.root.rotation.y), 0, Math.cos(car.root.rotation.y));
  const person = p.clone().addScaledVector(f, 5);
  for (let i = 0; i < 60; i++) car.update(0.05, [person]);
  assert.ok(car.root.position.distanceTo(person) > 1, 'did not run the person over');
  const stopped = car.root.position.clone(); car.update(0.05, [person]);
  assert.ok(car.root.position.distanceTo(stopped) < 0.05, 'waits while blocked');
  for (let i = 0; i < 40; i++) car.update(0.05);
  assert.ok(car.root.position.distanceTo(stopped) > 2, 'drives on');
});
