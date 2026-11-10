// Town plan (1 unit = 1 m): a grid of streets; every place sits on a lot facing one street.
// Pure data + routing (no three.js) so it can be unit-tested.
import type { LifePlace } from '../../data/lifeStory';

export type V2 = [number, number];
export const ROAD_HALF = 3.5;
export const EXTENT = 75; // streets run from -EXTENT to EXTENT
export const ROADS = { h: [-40, 0, 40], v: [-45, 0, 45] }; // z of east–west streets, x of north–south streets
export const RAIL_Z = 62;

/** A lot beside a street: `at` = the street line, `pos` = position along it, `side` = which side, w along the street, d depth, h height. */
export interface Lot { road: 'h' | 'v'; at: number; pos: number; side: 1 | -1; w: number; d: number; h: number }
const SETBACK = 2;

export const LOTS: Record<LifePlace, Lot> = {
  dorm: { road: 'h', at: 0, pos: -27, side: -1, w: 16, d: 9, h: 6.4 },
  konbini: { road: 'h', at: 0, pos: -31, side: 1, w: 12, d: 10, h: 4.6 },
  izakaya: { road: 'h', at: 0, pos: -15, side: 1, w: 8, d: 8, h: 4.4 },
  cityhall: { road: 'h', at: 0, pos: 20, side: -1, w: 20, d: 14, h: 13 },
  post: { road: 'h', at: 0, pos: 36, side: -1, w: 9, d: 9, h: 5 },
  clinic: { road: 'h', at: 0, pos: 13, side: 1, w: 10, d: 9, h: 7 },
  super: { road: 'h', at: 0, pos: 31, side: 1, w: 17, d: 14, h: 6 },
  school: { road: 'h', at: -40, pos: -22, side: 1, w: 22, d: 12, h: 8 },
  factory: { road: 'h', at: -40, pos: 22, side: -1, w: 32, d: 22, h: 9 },
  shrine: { road: 'h', at: 40, pos: -22, side: -1, w: 18, d: 18, h: 7 },
  station: { road: 'h', at: 40, pos: 20, side: 1, w: 22, d: 9, h: 6 },
  airport: { road: 'v', at: -45, pos: -20, side: -1, w: 30, d: 20, h: 9 },
  // suburb east of the town: the workplaces of the other jobs
  renkon: { road: 'h', at: -40, pos: 62, side: -1, w: 22, d: 18, h: 2 },
  ichigo: { road: 'h', at: -40, pos: 62, side: 1, w: 18, d: 12, h: 4 },
  genba: { road: 'h', at: 0, pos: 62, side: 1, w: 16, d: 12, h: 11 },
  suisan: { road: 'h', at: 40, pos: 62, side: 1, w: 18, d: 11, h: 6 },
  // shops for the player's own look
  fukuya: { road: 'h', at: 0, pos: -11, side: -1, w: 9, d: 8, h: 5 },
  biyoin: { road: 'h', at: 40, pos: 12, side: -1, w: 8, d: 8, h: 4.5 },
};

/** Where the building stands, its door, the street point in front, and its rotation (the front faces the street). */
export function lotFrame(l: Lot) {
  const off = ROAD_HALF + SETBACK + l.d / 2, door = ROAD_HALF + 1.2;
  return l.road === 'h'
    ? { center: [l.pos, l.at + l.side * off] as V2, door: [l.pos, l.at + l.side * door] as V2, street: [l.pos, l.at] as V2, ry: l.side > 0 ? Math.PI : 0 }
    : { center: [l.at + l.side * off, l.pos] as V2, door: [l.at + l.side * door, l.pos] as V2, street: [l.at, l.pos] as V2, ry: -l.side * Math.PI / 2 };
}

/** Footprints (with a margin) of every lot, for keeping filler houses and trees off them. */
export function lotBoxes(margin = 0) {
  return Object.values(LOTS).map(l => {
    const { center: [x, z] } = lotFrame(l), [hw, hd] = l.road === 'h' ? [l.w / 2, l.d / 2] : [l.d / 2, l.w / 2];
    return [x - hw - margin, z - hd - margin, x + hw + margin, z + hd + margin] as const;
  });
}
export const onRoad = (x: number, z: number, pad = 0) => ROADS.h.some(c => Math.abs(z - c) < ROAD_HALF + pad && Math.abs(x) <= EXTENT) || ROADS.v.some(c => Math.abs(x - c) < ROAD_HALF + pad && Math.abs(z) <= EXTENT);
export const inLot = (x: number, z: number, margin = 0) => lotBoxes(margin).some(([a, b, c, d]) => x > a && x < c && z > b && z < d);

/** Shortest path along street centre lines between two points that lie on streets (Dijkstra over the intersections). */
export function route(from: V2, to: V2): V2[] {
  const nodes: V2[] = [from, to];
  for (const z of ROADS.h) for (const x of ROADS.v) nodes.push([x, z]);
  const lines: { axis: 0 | 1; c: number }[] = [...ROADS.h.map(c => ({ axis: 1 as const, c })), ...ROADS.v.map(c => ({ axis: 0 as const, c }))];
  const adj = nodes.map(() => [] as { j: number; w: number }[]);
  for (const { axis, c } of lines) {
    const on = nodes.map((n, i) => [n, i] as const).filter(([n]) => Math.abs(n[axis] - c) < 1e-6).sort((a, b) => a[0][1 - axis] - b[0][1 - axis]);
    for (let k = 1; k < on.length; k++) { const [a, i] = on[k - 1], [b, j] = on[k], w = Math.abs(a[1 - axis] - b[1 - axis]); adj[i].push({ j, w }); adj[j].push({ j: i, w }); }
  }
  const dist = nodes.map(() => Infinity), prev = nodes.map(() => -1), seen = new Set<number>();
  dist[0] = 0;
  while (seen.size < nodes.length) {
    let u = -1; for (let i = 0; i < nodes.length; i++) if (!seen.has(i) && (u < 0 || dist[i] < dist[u])) u = i;
    if (dist[u] === Infinity) break;
    seen.add(u); for (const { j, w } of adj[u]) if (dist[u] + w < dist[j]) { dist[j] = dist[u] + w; prev[j] = u; }
  }
  if (dist[1] === Infinity) return [from, to];
  const out: V2[] = []; for (let i = 1; i >= 0; i = prev[i]) out.unshift(nodes[i]);
  return out.filter((p, i) => i === 0 || p[0] !== out[i - 1][0] || p[1] !== out[i - 1][1]);
}

/** Door → street → … → street → door. */
export function walkPath(a: LifePlace, b: LifePlace): V2[] {
  const A = lotFrame(LOTS[a]), B = lotFrame(LOTS[b]);
  return a === b ? [B.door] : [A.door, ...route(A.street, B.street), B.door];
}

/** Closest point on any street centre line. */
export function nearestStreet([x, z]: V2): V2 {
  const cl = (v: number) => Math.max(-EXTENT, Math.min(EXTENT, v));
  const c: V2[] = [...ROADS.h.map(h => [cl(x), h] as V2), ...ROADS.v.map(v => [v, cl(z)] as V2)];
  return c.sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z))[0];
}

/** From anywhere (e.g. mid-walk) to a place's door, along the streets. */
export function pathTo(pos: V2, b: LifePlace): V2[] {
  const B = lotFrame(LOTS[b]), s = nearestStreet(pos);
  return [s, ...route(s, B.street).slice(1), B.door];
}

/** Walk along the right-hand edge of the street (no pavements in small Japanese streets), not down the middle.
 *  Every street point is pushed `off` metres to the right of travel; corners combine both legs. The door stays put. */
export function keepSide(path: V2[], off = 3): V2[] {
  const right = (a: V2, b: V2): V2 => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return l ? [-dz / l, dx / l] : [0, 0]; };
  return path.map((p, i) => {
    if (i === path.length - 1 && !onRoad(p[0], p[1])) return p;
    const rin = i > 0 ? right(path[i - 1], p) : null, rout = i < path.length - 1 ? right(p, path[i + 1]) : null;
    const same = rin && rout && Math.abs(rin[0] - rout[0]) < 1e-6 && Math.abs(rin[1] - rout[1]) < 1e-6;
    const r: V2 = same || !rin ? rout! : !rout ? rin : [rin[0] + rout[0], rin[1] + rout[1]];
    return [p[0] + r[0] * off, p[1] + r[1] * off];
  });
}
