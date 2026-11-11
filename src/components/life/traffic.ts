import * as THREE from 'three';
import type { Kit } from './life3d';
import { EXTENT, ROADS } from './townLayout';

// Small cars driving on the left (Japan), picking a random way at each intersection, steering smoothly into turns.

type N = [number, number];
const LANE = 1.4; // pedestrians keep to the street edge at 3 m, so they stay clear of the lane

/** Neighbouring intersections / street ends along the grid. */
export function neighbours([x, z]: N): N[] {
  const out: N[] = [];
  if (ROADS.h.includes(z)) { const xs = [-EXTENT, ...ROADS.v, EXTENT]; const i = xs.indexOf(x); if (i > 0) out.push([xs[i - 1], z]); if (i >= 0 && i < xs.length - 1) out.push([xs[i + 1], z]); }
  if (ROADS.v.includes(x)) { const zs = [-EXTENT, ...ROADS.h, EXTENT]; const i = zs.indexOf(z); if (i > 0) out.push([x, zs[i - 1]]); if (i >= 0 && i < zs.length - 1) out.push([x, zs[i + 1]]); }
  return out;
}
/** Next node: any way but back, unless it's a dead end. */
export function nextNode(prev: N, cur: N, r: number): N {
  const all = neighbours(cur), fwd = all.filter(n => n[0] !== prev[0] || n[1] !== prev[1]);
  const list = fwd.length ? fwd : all;
  return list[Math.floor(r * list.length) % list.length];
}
/** Point on the left lane of segment a→b, `t` along it. */
export function lanePoint(a: N, b: N, t: number): N {
  const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1, lx = dz / len, lz = -dx / len; // left of travel
  return [a[0] + dx * t + lx * LANE, a[1] + dz * t + lz * LANE];
}

function carModel(k: Kit, color: string, taxi = false, body: THREE.Object3D | null = null) {
  const g = new THREE.Group(), glass = k.M('#2e3b48', 0.05);
  if (body) { // Quaternius car: the model plus our own head / brake lights (they glow at night and when braking)
    const b = body.clone(true), bb = new THREE.Box3().setFromObject(body); b.position.y = -bb.min.y; g.add(b);
    const zf = bb.max.z - 0.02, zr = bb.min.z + 0.02, y = 0.62;
    for (const sx of [-0.55, 0.55]) { k.box(g, 0.3, 0.12, 0.05, k.M('#fff3c4', 0.2), sx, y, zf); k.box(g, 0.3, 0.1, 0.05, k.M('#c0392b', 0.2), sx, y, zr); }
    g.traverse(o => { o.castShadow = true; });
    return g;
  }
  k.box(g, 1.5, 0.75, 3.4, color, 0, 0.35, 0);
  k.box(g, 1.4, 0.65, 1.9, color, 0, 1.1, -0.25); k.box(g, 1.42, 0.5, 1.7, glass, 0, 1.17, -0.25);
  k.box(g, 1.3, 0.45, 0.06, glass, 0, 1.15, 0.72).rotation.x = -0.35;
  for (const sx of [-0.55, 0.55]) { k.box(g, 0.3, 0.14, 0.05, k.M('#fff3c4', 0.2), sx, 0.75, 1.71); k.box(g, 0.3, 0.12, 0.05, k.M('#c0392b', 0.2), sx, 0.8, -1.71); }
  for (const sx of [-0.72, 0.72]) for (const sz of [-1.1, 1.1]) { const w = k.cyl(g, 0.3, 0.3, 0.22, '#1b1b1b', sx, 0, sz, 10); w.rotation.z = Math.PI / 2; w.position.y = 0.3; }
  if (taxi) { k.box(g, 0.5, 0.22, 0.25, k.M('#f5c542', 0.3), 0, 1.43, -0.2); k.box(g, 1.52, 0.1, 3.42, '#e8c35a', 0, 0.62, 0); }
  g.traverse(o => { o.castShadow = true; });
  return g;
}

export class Car {
  root: THREE.Group;
  private prev: N; private cur: N; private next: N;
  private seed: number;
  private v = 0;
  constructor(k: Kit, color: string, start: N, seed: number, taxi = false, private speed = 9, body: THREE.Object3D | null = null) {
    this.root = carModel(k, color, taxi, body); this.seed = seed;
    this.prev = start; this.cur = neighbours(start)[0]; this.next = nextNode(this.prev, this.cur, this.rand());
    const [x, z] = lanePoint(this.prev, this.cur, 0.1); this.root.position.set(x, 0, z);
    this.root.rotation.y = Math.atan2(this.cur[0] - this.prev[0], this.cur[1] - this.prev[1]);
  }
  private rand() { this.seed = (this.seed * 9301 + 49297) % 233280; return this.seed / 233280; }
  /** Brakes for people just ahead in its lane, and for a car ahead going the same way (crossing cars are ignored so two can't block each other forever). */
  update(dt: number, people: THREE.Vector3[] = [], cars: Car[] = []) {
    // aim at a point a few metres ahead on the lane; when close to the junction, aim into the next street (smooth turn)
    const p = this.root.position, [cx, cz] = lanePoint(this.prev, this.cur, 1);
    const toCorner = Math.hypot(cx - p.x, cz - p.z);
    let aim: N;
    if (toCorner < 5) {
      const after = lanePoint(this.cur, this.next, 0); aim = lanePoint(this.cur, this.next, Math.min(1, 5 / Math.max(1, Math.hypot(this.next[0] - this.cur[0], this.next[1] - this.cur[1]))));
      if (Math.hypot(after[0] - p.x, after[1] - p.z) < 3.5 || toCorner < 1.2) { this.prev = this.cur; this.cur = this.next; this.next = nextNode(this.prev, this.cur, this.rand()); }
    } else aim = [cx, cz];
    const want = Math.atan2(aim[0] - p.x, aim[1] - p.z);
    let d = want - this.root.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.root.rotation.y += Math.max(-2.2 * dt, Math.min(2.2 * dt, d));
    const fx = Math.sin(this.root.rotation.y), fz = Math.cos(this.root.rotation.y);
    const inLane = (o: THREE.Vector3, reach: number) => { const rx = o.x - p.x, rz = o.z - p.z, ahead = rx * fx + rz * fz; return ahead > 0.5 && ahead < reach && Math.abs(rx * fz - rz * fx) < 1.3; };
    const blocked = people.some(o => inLane(o, 7)) || cars.some(c => c !== this && Math.cos(c.root.rotation.y - this.root.rotation.y) > 0.5 && inLane(c.root.position, 6));
    const target = blocked ? 0 : this.speed * (Math.abs(d) > 0.4 ? 0.55 : 1); // stop for people / the car ahead, slow down in turns
    this.v += (target - this.v) * Math.min(1, dt * (blocked ? 6 : 1.5));
    p.x += fx * this.v * dt; p.z += fz * this.v * dt;
  }
}
