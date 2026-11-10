import * as THREE from 'three';
import type { LifeJob, LifePlace } from '../../data/lifeStory';
import { FLOORS, type Kit } from './life3d';
import { signMark } from './signs';
import { kput } from './kaykit';
import type { ShopSpec } from './shop3d';

// Interiors at real scale (room 14 × 10 m, camera looks in from +z, exit at the front).
// Each room lists where people stand / sit / work (`spots`, filled in order) and seats the player can use.

export type Pose = 'stand' | 'sit' | 'kneel' | 'work';
/** ap = how far in front of them the player stands to talk (across a counter = further). */
/** meet: where the player sits to talk with someone seated (a cushion beside them, the patient's stool…). */
export interface Spot { x: number; z: number; ry: number; pose: Pose; h?: number; ap?: number; meet?: Seat }
export interface Seat { x: number; z: number; ry: number; h: number; floor?: boolean }
/** raised: floor areas [x0, z0, x1, z1, height] the player steps up onto (座敷). */
/** Something in the room the player walks up to and uses (wardrobe, mirror, clothes rack, styling chair). */
export interface RoomAct { id: string; label: string; x: number; z: number; w: number; d: number; h: number; at: [number, number] }
export interface RoomSpec { acts?: RoomAct[]; raised?: [number, number, number, number, number][]; W: number; D: number; H: number; floor: keyof typeof FLOORS; wall: string | THREE.Material; outdoor?: boolean; spots: Spot[]; seats: Seat[]; bed?: [number, number]; movers?: THREE.Object3D[]; shop?: ShopSpec;
  /** 3D work shift: where the player stands [x, z, facing] and the three spots [x, y, z] where pieces appear. */
  work?: { at: [number, number, number]; slots: [number, number, number][] } }

type G = THREE.Group;
const F = 0, B = Math.PI, L = Math.PI / 2, R = -Math.PI / 2; // facing +z (front), -z (back), +x, -x

// ── furniture ─────────────────────────────────────────────────────────
const chair = (k: Kit, p: G, x: number, z: number, ry: number, c = '#3b5b8a', h = 0.45) => {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; p.add(g);
  k.box(g, 0.46, 0.06, 0.44, c, 0, h - 0.06, 0); k.box(g, 0.46, 0.5, 0.06, c, 0, h, -0.2);
  for (const sx of [-0.2, 0.2]) for (const sz of [-0.18, 0.18]) k.box(g, 0.04, h - 0.06, 0.04, '#555', sx, 0, sz);
};
const stool = (k: Kit, p: G, x: number, z: number, h = 0.72) => { k.cyl(p, 0.2, 0.2, 0.06, '#7a4a2a', x, h - 0.06, z, 10); k.cyl(p, 0.04, 0.05, h - 0.06, '#333', x, 0, z, 6); };
const zabuton = (k: Kit, p: G, x: number, z: number, c = '#7a2e3a', y = 0) => k.box(p, 0.55, 0.08, 0.55, c, x, y, z);
const table = (k: Kit, p: G, w: number, d: number, h: number, c: string, x: number, z: number) => { k.box(p, w, 0.05, d, c, x, h - 0.05, z); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(p, 0.06, h - 0.05, 0.06, c, x + sx * (w / 2 - 0.08), 0, z + sz * (d / 2 - 0.08)); };
const plant = (k: Kit, p: G, x: number, z: number) => { k.cyl(p, 0.22, 0.17, 0.4, '#8a6a4a', x, 0, z, 8); k.ball(p, 0.4, '#4f7a46', x, 0.85, z); k.ball(p, 0.3, '#5b8a50', x + 0.15, 1.15, z); };
const monitor = (k: Kit, p: G, x: number, y: number, z: number, ry = 0) => { const m = k.box(p, 0.5, 0.32, 0.03, k.M('#30475e', 0.4), x, y + 0.12, z, ry); k.box(p, 0.05, 0.12, 0.05, '#333', x, y, z, ry); return m; };
/** Shelf of small coloured goods facing +z (or rotated). */
function goods(k: Kit, p: G, w: number, h: number, x: number, z: number, ry = 0, tiers = 4, two = false, seed = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; p.add(g);
  const d = two ? 0.9 : 0.45; k.box(g, w, h, d, '#e6e4de', 0, 0, 0); k.box(g, w, 0.08, d + 0.1, '#bdbab2', 0, 0, 0);
  const cols = ['#d94f3d', '#e8b04a', '#3f7ab0', '#5aa06a', '#f2f0e8', '#8a5a9a', '#e07a3a', '#2f4a6a'];
  for (let t = 0; t < tiers; t++) { const y = 0.15 + t * (h - 0.2) / tiers; for (const side of two ? [1, -1] : [1]) { k.box(g, w, 0.03, 0.1, '#bdbab2', 0, y, side * (d / 2 + 0.04)); for (let i = 0; i < Math.floor(w / 0.22); i++) { const c = cols[(i * 3 + t * 5 + seed) % cols.length], bh = 0.16 + ((i + t) % 3) * 0.05; k.box(g, 0.17, bh, 0.16, c, -w / 2 + 0.14 + i * 0.22, y + 0.03, side * (d / 2 - 0.05)); } } }
}
function windowWall(k: Kit, p: G, x: number, z: number, w: number, h: number, ry = 0, y = 1) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; p.add(g);
  k.box(g, w + 0.16, h + 0.16, 0.06, '#d4d2cc', 0, y - 0.08, 0.02); k.box(g, w, h, 0.05, k.M('#b9d6e6', 0.55), 0, y, 0.05); k.box(g, 0.05, h, 0.07, '#d4d2cc', 0, y, 0.06);
}
/** Poster / wall sign; tap it in the room to read it (signs.ts). */
const poster = (k: Kit, p: G, s: string, x: number, y: number, z: number, w = 1, h = 0.7, bg = '#f4f1ea', fg = '#2b2b2b', ry = 0) => { signMark(p, s, w, h, x, y, z, ry); return k.panel(p, w, h, k.text(s, bg, fg, { w: 512, h: Math.round(512 * h / w) }), x, y, z, ry); };
const ceilingLights = (k: Kit, p: G, H: number, n = 3) => { for (let i = 0; i < n; i++) for (const x of [-3.5, 3.5]) k.box(p, 1.4, 0.05, 0.35, k.M('#fffaf0', 1.2), x, H - 0.06, -3.5 + i * 3); };

// ── rooms ─────────────────────────────────────────────────────────────
/** One piece for a 3D work shift: `yes` = the one the rule asks for (thick root, red berry, fillet with bones, loose clamp). */
export function workPiece(k: Kit, job: Exclude<LifeJob, 'kojo'>, yes: boolean) {
  const g = new THREE.Group();
  if (job === 'renkon') { // a lotus root lying half in the mud: three joined segments
    const r = yes ? 0.14 : 0.075, c = k.M('#d8c7a0');
    for (let i = 0; i < 3; i++) { const seg = k.put(g, new THREE.SphereGeometry(r, 8, 6), c, (i - 1) * r * 2.6, r * 0.5, 0); seg.scale.set(1.45, 1, 1); }
    k.box(g, r * 7.5, 0.04, r * 2.4, '#3d2f20', 0, 0, 0); // wet mud around it
  } else if (job === 'ichigo') { // a strawberry hanging off the bench, with its calyx
    const berry = k.put(g, new THREE.ConeGeometry(0.11, 0.2, 8), k.M(yes ? '#d62839' : '#efe8cf'), 0, 0.02, 0); berry.rotation.x = Math.PI;
    for (let i = 0; i < 5; i++) { const l = k.box(g, 0.1, 0.02, 0.04, '#3f7a3a', Math.cos(i * 1.26) * 0.06, 0.11, Math.sin(i * 1.26) * 0.06); l.rotation.y = -i * 1.26; }
    k.cyl(g, 0.012, 0.012, 0.2, '#4f7a46', 0, 0.12, 0, 4);
  } else if (job === 'suisan') { // a salmon fillet on the steel table; leftover pin bones show as white lines
    k.box(g, 0.5, 0.07, 0.22, '#f08a5d', 0, 0, 0); k.box(g, 0.5, 0.012, 0.05, '#f7c3a6', 0, 0.07, -0.04);
    if (yes) for (let i = 0; i < 3; i++) { const b = k.box(g, 0.012, 0.02, 0.12, '#ffffff', -0.12 + i * 0.12, 0.07, 0.02); b.rotation.y = 0.3; }
  } else { // a scaffold clamp on the pipe; the loose one hangs crooked with its bolt out
    const body = k.box(g, 0.16, 0.16, 0.16, '#8d949b', 0, -0.08, 0); k.box(g, 0.05, 0.05, yes ? 0.2 : 0.08, '#d7dadd', 0.09, -0.03, yes ? 0.12 : 0.06);
    if (yes) { body.rotation.z = 0.45; k.box(g, 0.03, 0.03, 0.03, '#e3b23c', 0.09, -0.03, 0.24); }
  }
  g.traverse(o => { o.castShadow = true; });
  return g;
}

export const ROOMS: Record<LifePlace, (k: Kit, p: G) => RoomSpec> = {
  renkon(k, p) { // in the lotus pond: mud, dead stalks, a bank to stand on, the pump hose
    k.box(p, 16, 0.3, 1.6, '#7a6a4f', 0, 0, 4.2); // 畦 (bank) at the front
    k.panel(p, 15, 7, k.M('#6b6a5a', 0, 0.45), 0, 0.03, -0.5).rotation.x = -Math.PI / 2;
    let s = 5; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 70; i++) { const x = (r() - 0.5) * 15, z = -4.5 + r() * 7.5; if (Math.abs(x) < 1.6 && z > -2.6 && z < 0.6) continue; const st = k.cyl(p, 0.02, 0.025, 0.7 + r() * 0.7, '#8a6a3a', x, 0, z, 4); st.rotation.z = (r() - 0.5) * 1.3; }
    k.box(p, 0.9, 0.7, 0.6, '#c0392b', 6.4, 0.3, 4.2); const hose = k.cyl(p, 0.05, 0.05, 6, '#2b2b2b', 3.2, 0.06, 1.6, 5); hose.rotation.x = Math.PI / 2; hose.rotation.z = 0.9; hose.position.y = 0.06;
    for (let i = 0; i < 4; i++) k.box(p, 0.6, 0.35, 0.45, '#2f6fb0', -6.5 + i * 0.65, 0.3, 4.4);
    return { W: 16, D: 11, H: 0, floor: 'mud', wall: '', outdoor: true, spots: [{ x: -4.5, z: 3.9, ry: F, pose: 'stand' }, { x: 3.6, z: -1.6, ry: B, pose: 'work' }, { x: 2.2, z: 3.9, ry: F, pose: 'stand' }], seats: [], work: { at: [0, -0.7, B], slots: [[-1, 0.04, -1.9], [0, 0.04, -2.1], [1, 0.04, -1.9]] } };
  },
  ichigo(k, p) { // inside the greenhouse: raised benches of strawberries, film walls, a fan, heat warning
    const film = k.M('#f3f6f7', 0, 0.6);
    for (const z of [-3.4, -1.4, 0.6]) { k.box(p, 11, 0.85, 0.55, '#9aa1a8', 0, 0, z); k.box(p, 11, 0.18, 0.6, '#4f7a46', 0, 0.85, z); for (let i = 0; i < 26; i++) if (z !== 0.6 || Math.abs(-5.2 + i * 0.42) > 1.5) k.ball(p, 0.06, i % 4 ? '#d62839' : '#efe8cf', -5.2 + i * 0.42, 0.8, z + 0.33); }
    for (let i = 0; i < 5; i++) { const rib = k.put(p, new THREE.TorusGeometry(7, 0.03, 4, 24, Math.PI), k.M('#c9ccd0'), 0, 0, -4.5 + i * 2.2); rib.scale.y = 0.48; }
    k.cyl(p, 0.45, 0.45, 0.15, '#5b6168', -6.5, 2.4, -2, 12).rotation.z = Math.PI / 2;
    k.panel(p, 1.2, 0.8, k.text('熱中症注意\nこまめに水分！', '#fff5c2', '#c0392b', { w: 384, h: 256 }), 6.9, 1.6, -1, -Math.PI / 2); signMark(p, '熱中症注意\nこまめに水分！', 1.2, 0.8, 6.9, 1.6, -1, -Math.PI / 2);
    k.box(p, 0.5, 0.9, 0.4, '#3f7ab0', 6, 0, 3.6); k.box(p, 0.55, 0.06, 0.45, '#2f5f9a', 6, 0.9, 3.6); // water cooler
    return { W: 14, D: 10, H: 3.3, floor: 'gravel', wall: film, spots: [{ x: -4.2, z: 2.6, ry: F, pose: 'stand' }, { x: 3.2, z: -0.75, ry: B, pose: 'work' }, { x: 2, z: 2.8, ry: F, pose: 'stand' }], seats: [], work: { at: [0, 1.55, B], slots: [[-0.55, 0.78, 0.95], [0, 0.78, 0.95], [0.55, 0.78, 0.95]] } };
  },
  suisan(k, p) { // the cutting room: steel tables, a belt carrying fillets, ice boxes, hygiene posters
    const movers: THREE.Object3D[] = [];
    k.box(p, 11, 0.85, 0.9, '#9aa1a8', 0, 0, -3.4); k.box(p, 11, 0.04, 0.75, '#e9ecef', 0, 0.85, -3.4);
    for (let i = 0; i < 6; i++) { const f = k.box(p, 0.5, 0.07, 0.22, '#f08a5d', -5 + i * 2, 0.89, -3.4); f.userData.keep = true; movers.push(f); }
    for (const x of [-3.6, 0, 3.6]) { k.box(p, 2.6, 0.04, 0.9, '#d7dadd', x, 0.88, -0.6); for (const sx of [-1.2, 1.2]) for (const sz of [-0.38, 0.38]) k.box(p, 0.05, 0.88, 0.05, '#aeb2b5', x + sx, 0, -0.6 + sz); }
    for (let i = 0; i < 4; i++) k.box(p, 0.7, 0.4, 0.5, '#f7f7f5', -6 + i * 0.75, 0, 3.8);
    poster(k, p, '衛生第一', -3, 2.6, -4.95, 2.4, 0.7, '#ffffff', '#1f4f8a');
    poster(k, p, '手洗い・消毒\nわすれずに！', 3.5, 2.4, -4.95, 1.8, 1, '#e0f2fe', '#0c4a6e');
    ceilingLights(k, p, 3.4, 3);
    return { W: 14, D: 10, H: 3.4, floor: 'tile', wall: '#f1f3f4', movers, spots: [{ x: -5.2, z: 1.8, ry: F, pose: 'stand' }, { x: 3.6, z: 0.15, ry: B, pose: 'work' }, { x: 5.2, z: 2.6, ry: R, pose: 'stand' }], seats: [], work: { at: [0, 0.25, B], slots: [[-0.6, 0.9, -0.55], [0, 0.9, -0.6], [0.6, 0.9, -0.55]] } };
  },
  genba(k, p) { // a bay of scaffolding in front of the concrete frame; pipes, cones and the KY board
    const pipe = k.M('#c9ccd0');
    k.box(p, 14, 3.4, 0.4, '#b8bab6', 0, 0, -4.4); k.box(p, 14, 0.3, 4, '#a7a9a6', 0, 3.4, -3); // concrete wall + slab
    for (let x = -5.4; x <= 5.41; x += 1.8) for (const z of [-2.6, -1.5]) k.cyl(p, 0.035, 0.035, 3.6, pipe, x, 0, z, 5);
    for (const y of [1.25, 3]) for (const z of [-2.6, -1.5]) { const b = k.cyl(p, 0.03, 0.03, 11, pipe, 0, y, z, 5); b.rotation.z = Math.PI / 2; b.position.y = y; }
    k.box(p, 11, 0.05, 1.1, '#c7a15a', 0, 1.8, -2.05);
    for (let i = 0; i < 8; i++) { const b = k.cyl(p, 0.035, 0.035, 4, pipe, -5.5, 0.05 + (i % 4) * 0.08, 3.4 + Math.floor(i / 4) * 0.08, 5); b.rotation.x = Math.PI / 2; }
    for (const [x, z] of [[-6, 2], [6, 2], [6, -0.5]] as const) { k.cyl(p, 0.03, 0.22, 0.7, '#f97316', x, 0, z, 8); k.box(p, 0.4, 0.04, 0.4, '#1f2937', x, 0, z); }
    k.box(p, 1.6, 1.1, 0.06, '#f8fafc', 4.6, 0.9, 3.9); k.panel(p, 1.5, 1, k.text('KY活動\n危険 → 対策 ヨシ！', '#f8fafc', '#1f3b6b', { w: 384, h: 256 }), 4.6, 1.45, 3.94, 0); signMark(p, 'KY活動\n危険 → 対策 ヨシ！', 1.5, 1, 4.6, 1.45, 3.94);
    return { W: 14, D: 10, H: 0, floor: 'gravel', wall: '', outdoor: true, spots: [{ x: -4, z: 2.4, ry: F, pose: 'stand' }, { x: 3.6, z: -0.7, ry: B, pose: 'work' }, { x: 2, z: 2.6, ry: F, pose: 'stand' }], seats: [], work: { at: [0, -0.55, B], slots: [[-0.9, 1.25, -1.42], [0, 1.25, -1.42], [0.9, 1.25, -1.42]] } };
  },
  konbini(k, p) {
    // drinks fridge along the back wall, two gondolas, counter with register and hot-snack case
    k.box(p, 7, 2.2, 0.8, '#d9dcdf', -3, 0, -4.55);
    for (let i = 0; i < 6; i++) { k.box(p, 1.1, 1.9, 0.05, k.M('#cde3ee', 0.25, 0.45), -6.05 + i * 1.18, 0.1, -4.12); for (let t = 0; t < 4; t++) for (let b = 0; b < 4; b++) k.cyl(p, 0.05, 0.05, 0.28, ['#e04a3a', '#f2f0e8', '#3a8a5a', '#e8a33a', '#3a6ab0'][(i + t + b) % 5], -6.45 + i * 1.18 + b * 0.25, 0.2 + t * 0.45, -4.4, 6); }
    goods(k, p, 4, 1.45, -3, -1.6, 0, 3, true, 1); goods(k, p, 4, 1.45, -3, 1.0, 0, 3, true, 4);
    k.box(p, 3.6, 1, 0.8, '#ecebe6', 4.2, 0, -1.8); k.box(p, 3.6, 0.06, 0.9, '#c9c6be', 4.2, 1, -1.8);
    k.box(p, 0.4, 0.3, 0.35, '#333', 3.4, 1.06, -1.85); monitor(k, p, 3.4, 1.36, -1.85, B);
    k.box(p, 1.1, 0.6, 0.6, k.M('#f2c27a', 0.5, 0.75), 5.2, 1.06, -1.85);
    goods(k, p, 3.6, 2, 4.2, -4.5, 0, 6, false, 7);
    k.box(p, 3, 0.05, 0.5, '#bdbab2', -5, 0.95, 3.9); stool(k, p, -5.8, 3.4); stool(k, p, -4.4, 3.4);
    poster(k, p, 'からあげ 220円', 4.2, 2.4, -4.2, 1.6, 0.5, '#d94f3d', '#ffffff');
    ceilingLights(k, p, 3);
    return { W: 14, D: 10, H: 3, floor: 'tile', wall: '#f1f0ec', spots: [{ x: 4.2, z: -2.75, ry: F, pose: 'stand', ap: 2 }, { x: -0.6, z: -0.3, ry: R, pose: 'stand' }, { x: 1.2, z: 2.6, ry: B, pose: 'stand' }], seats: [{ x: -5.8, z: 3.2, ry: B, h: 0.72 }, { x: -4.4, z: 3.2, ry: B, h: 0.72 }],
      shop: { shelf: [-4.2, -3, -1.8].flatMap(x => [[x, 1.45, -1.6, x, -0.45], [x, 1.45, 1, x, 2.1]] as [number, number, number, number, number][]), till: [4.3, -0.7, B], counter: [4.3, 1.06, -1.7] } };
  },
  factory(k, p) {
    // conveyor with parts moving on it, two machines, crates, safety signs, break bench
    const movers: THREE.Object3D[] = [];
    k.box(p, 11, 0.85, 1.1, '#5b646c', 0, 0, -1.2); k.box(p, 11, 0.06, 0.9, '#22262a', 0, 0.85, -1.2);
    for (let x = -5; x <= 5; x += 1) k.box(p, 0.1, 0.85, 1.2, '#3d444a', x, 0, -1.2);
    for (let i = 0; i < 6; i++) { const part = k.box(p, 0.35, 0.18, 0.35, '#b8bec4', -5 + i * 2, 0.91, -1.2); part.userData.keep = true; movers.push(part); }
    for (const x of [-4.5, 4.5]) { k.box(p, 2.4, 2.1, 1.8, '#d9dcd6', x, 0, -4); k.box(p, 1, 0.7, 0.05, k.M('#9fc0d0', 0.3, 0.7), x - 0.4, 0.9, -3.08); k.box(p, 0.5, 0.35, 0.05, k.M('#35c46a', 0.8), x + 0.7, 1.2, -3.08); k.box(p, 2.4, 0.15, 1.82, '#e3c34a', x, 2.1, -4); }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) k.box(p, 0.6, 0.4, 0.45, '#2f6fb0', 6 + j * 0.65, i * 0.42, 2);
    k.box(p, 1.2, 0.14, 1, '#a07a4a', -6, 0, 1.2); for (let i = 0; i < 3; i++) k.box(p, 1, 0.35, 0.8, '#c9a46a', -6, 0.14 + i * 0.36, 1.2);
    for (const z of [0.2, 3.2]) k.panel(p, 14, 0.1, k.M('#e3c34a'), 0, 0.012, z).rotation.x = -Math.PI / 2;
    poster(k, p, '安全第一', 0, 3.4, -4.95, 3, 0.8, '#2e7d32', '#ffffff');
    poster(k, p, '整理・整頓・清掃', 4.6, 3.4, -4.95, 3, 0.6, '#ffffff', '#1f3b6b');
    poster(k, p, '指差し確認\nヨシ！', -6.94, 2.2, -1, 1.4, 1, '#fff5c2', '#b03a2e', L);
    k.box(p, 2, 0.45, 0.5, '#6b7280', -5.5, 0, 3.8);
    ceilingLights(k, p, 4.5, 3);
    return { W: 14, D: 10, H: 4.5, floor: 'concrete', wall: '#c9cdd0', movers, spots: [{ x: 1.5, z: 1.3, ry: F, pose: 'stand' }, { x: -2, z: -0.25, ry: B, pose: 'work', ap: 1.3 }, { x: 4.3, z: 1.6, ry: R, pose: 'stand' }, { x: 2.4, z: -0.25, ry: B, pose: 'work' }], seats: [{ x: -6, z: 3.8, ry: B, h: 0.45 }, { x: -5, z: 3.8, ry: B, h: 0.45 }] };
  },
  dorm(k, p) {
    // 6-tatami room: futon, kotatsu with cushions, TV, small kitchen, window with curtains
    if (!kput(p, 'furniture/bed_single_A', -4.8, -3.3)) { k.box(p, 2, 0.18, 2.6, '#e8e4dc', -4.8, 0, -3.3); k.box(p, 1.9, 0.12, 1.6, '#7c95b5', -4.8, 0.18, -2.8); k.box(p, 0.8, 0.14, 0.45, '#f3f1ec', -4.8, 0.18, -4.25); }
    kput(p, 'furniture/lamp_table', -3.4, -4.5); kput(p, 'furniture/pictureframe_large_A', -4.8, -4.99, 0, 1, 1.75); // KayKit: bed, bedside lamp, picture
    kput(p, 'furniture/rug_oval_A', 0, -1.4, 0, 1, 0.01); kput(p, 'furniture/shelf_B_large_decorated', 2.5, -4.99, 0, 1, 1.7);
    kput(p, 'furniture/armchair_pillows', 5.6, 0.6, -Math.PI / 2); kput(p, 'furniture/cactus_medium_A', 6.4, 1.8);
    k.box(p, 1.2, 0.35, 0.9, '#7a4a2a', 0, 0, -1.4); k.box(p, 1.5, 0.04, 1.2, '#a65a3a', 0, 0.35, -1.4);
    zabuton(k, p, 0, -0.35); zabuton(k, p, 1.05, -1.4); zabuton(k, p, -1.05, -1.4, '#3a5a7a');
    k.box(p, 1.6, 0.5, 0.45, '#5a4030', 2.5, 0, -4.6); k.box(p, 1.3, 0.75, 0.06, '#151515', 2.5, 0.5, -4.6);
    k.box(p, 2.4, 0.9, 0.6, '#d7d4cc', 5.6, 0, -4.6); k.box(p, 0.5, 0.05, 0.4, '#9aa1a8', 5.2, 0.9, -4.6); k.box(p, 0.6, 1.4, 0.6, '#ecebe6', 6.5, 0, -2.8);
    windowWall(k, p, -1.2, -4.96, 2.4, 1.3, 0, 1);
    for (const s of [-1, 1]) k.box(p, 0.5, 1.6, 0.06, '#c96a4a', -1.2 + s * 1.45, 0.85, -4.86);
    k.box(p, 2.2, 0.15, 1.2, '#9a8e7e', 5.5, 0, 3.8); for (const x of [5, 5.6, 6.1]) k.box(p, 0.12, 0.08, 0.28, '#333', x, 0.15, 3.8);
    poster(k, p, 'ゴミ出し\n月・木：燃えるゴミ\n水：ペットボトル', -6.94, 1.6, 1, 1.4, 1.1, '#ffffff', '#1f2937', L);
    k.box(p, 0.6, 0.06, 0.6, k.M('#fffaf0', 1.1), 0, 2.94, -1.4);
    // wardrobe (洋服だんす) with a rail of clothes, and a standing mirror (姿見) beside it: change clothes / look at yourself
    k.box(p, 0.75, 2, 1.7, '#8a6a4a', -6.6, 0, 2.9); k.box(p, 0.04, 1.86, 0.8, '#a07a55', -6.21, 0.07, 2.48); k.box(p, 0.04, 1.86, 0.8, '#a07a55', -6.21, 0.07, 3.32); for (const z of [2.82, 2.98]) k.box(p, 0.04, 0.22, 0.03, '#d9b45a', -6.18, 0.95, z);
    k.box(p, 0.06, 1.6, 0.56, '#5a4030', -6.86, 0.1, 4.35); k.box(p, 0.02, 1.48, 0.46, k.M('#cfe3ea', 0.35), -6.82, 0.16, 4.35); k.box(p, 0.3, 0.1, 0.5, '#5a4030', -6.75, 0, 4.35);
    return { W: 14, D: 10, H: 3, floor: 'tatami', wall: '#efe7d6', bed: [-4.8, -2.8],
      acts: [{ id: 'closet', label: 'クローゼット', x: -6.5, z: 2.9, w: 1, d: 1.7, h: 2, at: [-5.3, 2.9] }, { id: 'mirror', label: '鏡', x: -6.75, z: 4.35, w: 0.5, d: 0.6, h: 1.7, at: [-5.6, 4.3] }], spots: [{ x: -2.6, z: 2.4, ry: F, pose: 'stand' }, { x: 2.8, z: 2.6, ry: F, pose: 'stand' }, { x: 1.05, z: -1.4, ry: R, pose: 'kneel', ap: 0.9 }], seats: [{ x: 0, z: -0.35, ry: B, h: 0.1, floor: true }, { x: -1.05, z: -1.4, ry: L, h: 0.1, floor: true }] };
  },
  station(k, p) {
    for (let i = 0; i < 5; i++) { const x = -3 + i * 1.5; k.box(p, 0.3, 1, 1.8, '#9aa1a8', x, 0, -1.2); k.box(p, 0.25, 0.08, 0.3, k.M(i % 2 ? '#35c46a' : '#3a8ad0', 0.8), x, 1, -0.4); }
    for (const x of [-6, -5]) { k.box(p, 0.9, 1.7, 0.6, '#2f5f9a', x, 0, -4.6); k.box(p, 0.6, 0.45, 0.04, k.M('#9fd0e8', 0.6), x, 1, -4.28); }
    k.box(p, 6, 0.8, 0.12, '#151515', 0, 2.3, -4.9); k.panel(p, 5.8, 0.7, k.text('普通 名古屋 10:15   快速 岐阜 10:22', '#151515', '#ffb02e', { w: 1024, h: 96, glow: 0.8 }), 0, 2.7, -4.82); signMark(p, '普通 名古屋 10:15   快速 岐阜 10:22', 5.8, 0.7, 0, 2.7, -4.82);
    k.box(p, 3, 2.4, 0.12, '#dcd8cf', 5.4, 0, -3); k.box(p, 1.6, 0.9, 0.05, k.M('#b9d6e6', 0.4, 0.6), 5.4, 1, -2.93); poster(k, p, 'きっぷうりば\nみどりの窓口', 5.4, 2.1, -2.92, 1.8, 0.5, '#2e7d32', '#ffffff');
    for (const x of [-4.5, 4.5]) { k.box(p, 2.4, 0.06, 0.5, '#8a6a4a', x, 0.45, 3.4); for (const s of [-1, 1]) k.box(p, 0.06, 0.45, 0.4, '#555', x + s * 1.1, 0, 3.4); }
    k.panel(p, 14, 0.3, k.M('#e3c34a'), 0, 0.012, 0.6).rotation.x = -Math.PI / 2;
    for (const x of [-6.5, 6.5]) k.box(p, 0.5, 3, 0.5, '#c4c1b8', x, 0, 1);
    poster(k, p, '駅 Station', 0, 3.4, -4.95, 3, 0.6, '#1f3b6b', '#ffffff');
    ceilingLights(k, p, 3.6, 3);
    return { W: 14, D: 10, H: 3.6, floor: 'lino', wall: '#e3e1db', spots: [{ x: 5.4, z: -3.6, ry: F, pose: 'stand', ap: 1.6 }, { x: -2.5, z: 2.2, ry: R, pose: 'stand' }, { x: 2.5, z: 2.4, ry: L, pose: 'stand' }], seats: [{ x: -5, z: 3.4, ry: F, h: 0.45 }, { x: -4, z: 3.4, ry: F, h: 0.45 }, { x: 4, z: 3.4, ry: F, h: 0.45 }] };
  },
  cityhall(k, p) {
    k.box(p, 11, 1, 0.8, '#d7d3c9', 0, 0, -2.6); k.box(p, 11, 0.05, 0.9, '#a8a49a', 0, 1, -2.6);
    ['1番 転入・転出', '2番 国民健康保険', '3番 マイナンバー'].forEach((s, i) => { const x = -3.6 + i * 3.6; poster(k, p, s, x, 2.4, -2.55, 2.6, 0.45, '#1f3b6b', '#ffffff'); k.box(p, 0.06, 0.6, 0.06, '#888', x, 2.6, -2.6); });
    for (const x of [-3.6, 0, 3.6]) { table(k, p, 1.4, 0.7, 0.72, '#b8b2a5', x, -4.2); monitor(k, p, x, 0.72, -4.3, F); chair(k, p, x, -3.6, B, '#555'); }
    k.box(p, 0.5, 1.3, 0.4, '#e3e1db', -6, 0, 2.6); k.box(p, 0.3, 0.2, 0.05, k.M('#d94f3d', 0.6), -6, 1, 2.82); poster(k, p, '番号札', -6, 1.6, 2.81, 0.6, 0.25, '#ffffff', '#d94f3d');
    for (let i = 0; i < 4; i++) for (const z of [0.6, 1.8]) chair(k, p, -1.5 + i * 0.6 + (z > 1 ? 0 : 0), z, B);
    for (let i = 0; i < 4; i++) chair(k, p, 2.5 + i * 0.6, 0.6, B);
    plant(k, p, 6.3, 3.6); plant(k, p, -6.3, -0.5);
    poster(k, p, 'みどり市役所 市民課', 0, 3.4, -4.95, 4, 0.55, '#ffffff', '#1f3b6b');
    ceilingLights(k, p, 3.6, 3);
    return { W: 14, D: 10, H: 3.6, floor: 'lino', wall: '#ece9e1', spots: [{ x: -3.6, z: -3.4, ry: F, pose: 'stand', ap: 1.6 }, { x: 5, z: 2.8, ry: R, pose: 'stand' }, { x: 3.6, z: -3.4, ry: F, pose: 'stand', ap: 1.6 }, { x: -0.3, z: 1.8, ry: B, pose: 'sit', h: 0.45 }], seats: [{ x: -1.5, z: 0.6, ry: B, h: 0.45 }, { x: -0.9, z: 0.6, ry: B, h: 0.45 }, { x: 2.5, z: 0.6, ry: B, h: 0.45 }] };
  },
  clinic(k, p) {
    k.box(p, 3, 1, 0.7, '#e8f1f2', -4.8, 0, -3); k.box(p, 3, 0.05, 0.8, '#b8c9cc', -4.8, 1, -3); poster(k, p, '受付', -4.8, 2.1, -2.62, 1, 0.4, '#2e9d5c', '#ffffff');
    k.box(p, 3, 0.45, 0.8, '#5b8fa8', -4, 0, 2.6); k.box(p, 3, 0.5, 0.15, '#5b8fa8', -4, 0.45, 2.95);
    table(k, p, 1.3, 0.7, 0.72, '#d7d3c9', 4.2, -3.8); monitor(k, p, 4.4, 0.72, -3.95, F); chair(k, p, 4.2, -3.1, -0.9, '#333'); chair(k, p, 3.2, -2.3, 2.24, '#5b8fa8');
    k.box(p, 0.8, 0.65, 1.9, '#f4f4f2', 6.2, 0, -1.8); k.box(p, 0.8, 0.12, 0.4, '#e3edf3', 6.2, 0.65, -2.5);
    k.box(p, 0.04, 1.9, 2.6, k.M('#cfe7ea', 0, 0.8), 2.4, 0.1, -1.2); k.box(p, 0.05, 0.05, 2.6, '#999', 2.4, 2, -1.2);
    goods(k, p, 2, 1.8, 0.5, -4.6, 0, 4, false, 2);
    poster(k, p, '手洗い・うがい\nマスク着用', -6.94, 1.7, 0, 1.3, 1, '#ffffff', '#2e6b4a', L);
    kput(p, 'furniture/lamp_standing', -6.1, 2.7); kput(p, 'furniture/pictureframe_medium', 6.99, 2.5, -Math.PI / 2, 1, 1.7); kput(p, 'furniture/rug_rectangle_stripes_A', -4, 1.4, 0, 1, 0.01);
    plant(k, p, -6.4, 3.8);
    ceilingLights(k, p, 3, 3);
    return { W: 14, D: 10, H: 3, floor: 'lino', wall: '#f2f5f5', spots: [{ x: 4.2, z: -3.1, ry: -0.9, pose: 'sit', h: 0.45, meet: { x: 3.2, z: -2.3, ry: 2.24, h: 0.45 } }, { x: -4.8, z: -3.7, ry: F, pose: 'stand', ap: 1.6 }, { x: -3.2, z: 2.5, ry: B, pose: 'sit', h: 0.45 }], seats: [{ x: 3.2, z: -2.3, ry: 2.24, h: 0.45 }, { x: -4.8, z: 2.5, ry: B, h: 0.45 }] };
  },
  super(k, p) {
    for (let i = 0; i < 3; i++) goods(k, p, 5, 1.6, -5.4 + i * 2.6, -1.4, L, 4, true, i * 3);
    for (let i = 0; i < 4; i++) { // vegetable stands: KayKit crates of carrots, tomatoes, onions and potatoes
      const x = -5.8 + i * 1.4;
      if (kput(p, (['restaurant/crate_carrots', 'restaurant/crate_tomatoes', 'restaurant/crate_onions', 'restaurant/crate_potatoes'] as const)[i], x, 3.4, 0, 0.62, 0.5)) { k.box(p, 1.2, 0.5, 0.9, '#a07a4a', x, 0, 3.4); continue; }
      k.box(p, 1.2, 0.7, 0.9, '#a07a4a', x, 0, 3.4); for (let j = 0; j < 9; j++) k.ball(p, 0.11, ['#d94f3d', '#e8b04a', '#5aa06a', '#8a5a9a'][i], x - 0.4 + (j % 3) * 0.4, 0.8, 3.1 + Math.floor(j / 3) * 0.3);
    }
    for (const x of [3, 5.4]) { k.box(p, 1.6, 0.9, 0.7, '#ecebe6', x, 0, 1.6); k.box(p, 1.6, 0.04, 0.5, '#2a2a2a', x, 0.9, 1.6); monitor(k, p, x + 0.6, 0.94, 1.4, L); }
    k.box(p, 4, 0.9, 1.1, '#e9eef0', 4.2, 0, -4.2); k.box(p, 4, 0.05, 1.1, k.M('#cfe7f2', 0.2, 0.55), 4.2, 0.9, -4.2);
    poster(k, p, '野菜', -5, 2.6, 4.9, 1.2, 0.5, '#5aa06a', '#ffffff', B);
    poster(k, p, '本日の特売！ たまご 198円', 0, 3.2, -4.95, 4.4, 0.6, '#d94f3d', '#ffffff');
    for (let i = 0; i < 4; i++) k.box(p, 0.5, 0.25, 0.35, '#c0392b', 6.3, i * 0.26, 3.6);
    ceilingLights(k, p, 3.6, 3);
    return { W: 14, D: 10, H: 3.6, floor: 'tile', wall: '#f1eee8', spots: [{ x: 3, z: 0.8, ry: F, pose: 'stand', ap: 2 }, { x: -2.8, z: -3.6, ry: L, pose: 'stand' }, { x: 5.6, z: -3, ry: B, pose: 'stand' }], seats: [],
      shop: { shelf: [-5.4, -2.8, -0.2].flatMap(x => [[x, 1.6, -2.6, x + 1, -2.6], [x, 1.6, -0.2, x + 1, -0.2]] as [number, number, number, number, number][]), till: [3, 2.7, B], counter: [3, 0.94, 1.6] } };
  },
  post(k, p) {
    k.box(p, 10, 1.05, 0.7, '#e2ddd3', 0, 0, -2.6); k.box(p, 10, 0.05, 0.8, '#b9b2a4', 0, 1.05, -2.6);
    for (let i = 0; i < 5; i++) k.box(p, 0.03, 1, 0.9, k.M('#dceaf0', 0.2, 0.5), -4 + i * 2, 1.1, -2.6);
    for (const x of [-3, 1]) { table(k, p, 1.4, 0.7, 0.72, '#b8b2a5', x, -4.2); monitor(k, p, x, 0.72, -4.3, F); }
    k.box(p, 3, 2, 0.4, '#c9a46a', -5.2, 0, -4.7); for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) k.box(p, 0.4, 0.28, 0.05, '#a07a4a', -6.4 + j * 0.48, 0.15 + i * 0.36, -4.48);
    for (const z of [0, 1.2]) { k.box(p, 0.8, 1.6, 0.7, '#9aa1a8', 6.4, 0, z); k.box(p, 0.05, 0.4, 0.5, k.M('#7fbde0', 0.7), 5.98, 1, z); }
    poster(k, p, 'ゆうちょATM', 6.94, 2.1, 0.6, 1.6, 0.4, '#2e7d32', '#ffffff', R);
    poster(k, p, '〒 郵便・貯金・送金', 0, 2.9, -4.95, 4, 0.55, '#b03a2e', '#ffffff');
    k.box(p, 2.4, 0.06, 0.5, '#8a6a4a', -4.5, 0.45, 3.4); for (const s of [-1, 1]) k.box(p, 0.06, 0.45, 0.4, '#555', -4.5 + s * 1.1, 0, 3.4);
    table(k, p, 1.6, 0.6, 1, '#d7d3c9', 3.5, 2.6);
    ceilingLights(k, p, 3, 3);
    return { W: 14, D: 10, H: 3, floor: 'lino', wall: '#f0ece4', spots: [{ x: -1, z: -3.2, ry: F, pose: 'stand', ap: 1.6 }, { x: 3, z: -3.2, ry: F, pose: 'stand', ap: 1.6 }, { x: 3.5, z: 2, ry: F, pose: 'stand' }], seats: [{ x: -5, z: 3.4, ry: F, h: 0.45 }, { x: -4, z: 3.4, ry: F, h: 0.45 }] };
  },
  izakaya(k, p) {
    k.box(p, 8, 1.05, 0.7, '#8a5a35', 1, 0, -3); k.box(p, 8.2, 0.07, 0.85, '#b07a45', 1, 1.05, -3);
    k.box(p, 8, 1.8, 0.35, '#5a3a24', 1, 1.2, -4.8); for (let t = 0; t < 2; t++) for (let i = 0; i < 18; i++) k.cyl(p, 0.06, 0.07, 0.32, ['#2a5a3a', '#6a3a2a', '#e8e0c8', '#2a3a5a'][(i + t) % 4], -2.6 + i * 0.42, 1.55 + t * 0.6, -4.6, 6);
    ['焼き鳥', '枝豆', '生ビール', '刺身', '唐揚げ', 'お茶漬け'].forEach((s, i) => k.panel(p, 0.32, 1.1, k.text(s, '#f3ead2', '#1b1b1b', { vertical: true, w: 96, h: 384 }), -2.4 + i * 0.5, 3.0, -4.6) && signMark(p, s, 0.4, 1.1, -2.4 + i * 0.5, 3.0, -4.6));
    for (let i = 0; i < 6; i++) stool(k, p, -2 + i * 1.2, -2.2, 0.72);
    k.box(p, 6, 0.4, 4.2, '#c9b77a', -4, 0, 2.1); k.box(p, 6.1, 0.06, 4.3, '#5a3a24', -4, 0.4, 2.1); // 座敷
    for (const x of [-5.5, -2.5]) { k.box(p, 1.4, 0.32, 0.9, '#6a4428', x, 0.4, 2.1); for (const sx of [-0.45, 0.45]) for (const z of [1.25, 2.95]) zabuton(k, p, x + sx, z, '#3a4a6a', 0.46); }
    for (let i = 0; i < 5; i++) { k.cyl(p, 0.22, 0.22, 0.5, k.M('#d23a2a', 0.8), -4 + i * 2.4, 2.4, -1.5, 10); k.box(p, 0.02, 0.4, 0.02, '#222', -4 + i * 2.4, 2.9, -1.5); }
    // KayKit dishes on the counter and on the 座敷 tables, a pot of stew at the end of the counter
    for (let i = 0; i < 6; i++) kput(p, (['restaurant/food_stew', 'restaurant/bowl', 'restaurant/food_dinner'] as const)[i % 3], -2 + i * 1.2, -2.85, i, 0.45, 1.12);
    kput(p, 'restaurant/pot_A_stew', 4.4, -3.05, 0, 0.6, 1.12);
    for (const x of [-5.5, -2.5]) { kput(p, 'restaurant/food_dinner', x - 0.3, 2.1, 0, 0.5, 0.72); kput(p, 'restaurant/food_stew', x + 0.35, 2.1, 1, 0.5, 0.72); }
    k.box(p, 1.6, 1.4, 0.04, '#26334f', 5.6, 1.4, -4.85); poster(k, p, '本日のおすすめ\nぶり大根', 3.4, 2.1, -4.6, 1.2, 0.8, '#1b1b1b', '#f3ead2');
    return { raised: [[-7, 0, -1, 4.2, 0.46]], W: 14, D: 10, H: 3.4, floor: 'wood', wall: '#6a4a33', spots: [{ x: 1, z: -3.9, ry: F, pose: 'work', ap: 1.8 }, { x: -2.95, z: 1.25, ry: F, pose: 'kneel', h: 0.46, meet: { x: -2.05, z: 1.25, ry: F, h: 0.46, floor: true } }, { x: -5.05, z: 2.95, ry: B, pose: 'kneel', h: 0.46, meet: { x: -5.95, z: 2.95, ry: B, h: 0.46, floor: true } }, { x: 0.4, z: -2.2, ry: B, pose: 'sit', h: 0.72 }], seats: [{ x: -2.05, z: 1.25, ry: F, h: 0.46, floor: true }, { x: -5.95, z: 2.95, ry: B, h: 0.46, floor: true }, { x: 2.8, z: -2.2, ry: B, h: 0.72 }, { x: 4, z: -2.2, ry: B, h: 0.72 }] };
  },
  shrine(k, p) {
    const red = '#b3362c';
    k.box(p, 2, 0.06, 10, '#a59f95', 0, 0, 0);
    const tz = 5; for (const x of [-2.3, 2.3]) k.cyl(p, 0.2, 0.24, 4.2, red, x, 0, tz, 10); k.box(p, 6.2, 0.3, 0.5, '#2a2a2a', 0, 4.2, tz); k.box(p, 5.8, 0.28, 0.45, red, 0, 3.92, tz); k.box(p, 5, 0.2, 0.3, red, 0, 3.3, tz);
    k.box(p, 8, 0.7, 4, '#8c8578', 0, 0, -4.6); for (const x of [-3.6, -1.2, 1.2, 3.6]) k.cyl(p, 0.16, 0.16, 2.8, red, x, 0.7, -2.8, 8); k.box(p, 7.4, 2.4, 2.6, '#e8e1d0', 0, 0.7, -5);
    const roof = k.put(p, new THREE.ConeGeometry(6.2, 2.4, 4), k.M('#3b4a3f'), 0, 4.6, -4.4); roof.rotation.y = Math.PI / 4; roof.scale.set(1.3, 1, 0.75);
    k.cyl(p, 0.1, 0.1, 7.2, '#d7c38f', 0, 3.2, -2.75, 6).rotation.z = Math.PI / 2; k.box(p, 1.6, 0.7, 0.8, '#5a4030', 0, 0.7, -2.4);
    k.cyl(p, 0.03, 0.03, 2, '#d7c38f', 0.8, 1.2, -2.6, 4); k.ball(p, 0.16, '#d9b45a', 0.8, 3.15, -2.6);
    for (const x of [-4.2, 4.2]) { k.box(p, 0.6, 0.3, 0.6, '#9b968c', x, 0, 1.6); k.cyl(p, 0.14, 0.18, 0.9, '#9b968c', x, 0.3, 1.6, 6); k.box(p, 0.55, 0.45, 0.55, '#b4afa5', x, 1.2, 1.6); k.put(p, new THREE.ConeGeometry(0.5, 0.4, 4), k.M('#8c877e'), x, 1.85, 1.6); }
    // お守り授与所 (miko's booth) and festival stalls
    k.box(p, 3, 2.3, 1.6, '#e8e1d0', -5.2, 0, -1.6); k.box(p, 3.3, 0.2, 1.9, '#3b4a3f', -5.2, 2.3, -1.6); k.box(p, 2.4, 0.9, 0.05, k.M('#ffffff', 0.3, 0.3), -5.2, 1, -0.79); k.box(p, 3, 0.9, 0.5, '#b8a88a', -5.2, 0, -0.55);
    for (let i = 0; i < 8; i++) k.box(p, 0.12, 0.2, 0.05, ['#d94f3d', '#e8b04a', '#3f7ab0', '#5aa06a'][i % 4], -6.3 + i * 0.3, 0.92, -0.45);
    poster(k, p, 'お守り・おみくじ', -5.2, 2.0, -0.76, 1.8, 0.35, '#ffffff', '#b3362c');
    for (const [z, c, s] of [[0, '#d94f3d', 'たこ焼き'], [-3, '#3f7ab0', 'かき氷']] as const) { const x = 5.2; k.box(p, 2.4, 0.9, 1.2, '#c9a46a', x, 0, z); for (let i = 0; i < 6; i++) k.box(p, 0.4, 0.05, 1.6, i % 2 ? '#ffffff' : c, x - 1 + i * 0.4, 2.2, z); for (const sx of [-1.1, 1.1]) for (const sz of [-0.7, 0.7]) k.box(p, 0.06, 2.2, 0.06, '#5a4030', x + sx, 0, z + sz); poster(k, p, s, x, 0.55, z + 0.62, 1.6, 0.4, '#ffffff', c); }
    for (let i = 0; i < 9; i++) k.cyl(p, 0.16, 0.16, 0.32, k.M(i % 2 ? '#f3ead2' : '#d23a2a', 0.8), -6 + i * 1.5, 3.3, 2.2, 8);
    k.box(p, 1.8, 1.4, 0.15, '#8a6a4a', 3.2, 0, -1.2); for (let i = 0; i < 10; i++) k.box(p, 0.18, 0.14, 0.02, '#e0c48a', 2.5 + (i % 5) * 0.32, 0.9 + Math.floor(i / 5) * 0.3, -1.1); // 絵馬
    for (let i = 0; i < 10; i++) { const a = Math.PI * (0.05 + (i / 9) * 0.9), x = Math.cos(a) * 9, z = -Math.sin(a) * 7 - 1; k.cyl(p, 0.25, 0.3, 3, '#5a4030', x, 0, z, 6); k.put(p, new THREE.ConeGeometry(1.5, 5.5, 7), k.M('#2f4f3a'), x, 5.6, z); }
    return { W: 16, D: 11, H: 0, floor: 'gravel', wall: '', outdoor: true, spots: [{ x: -5.2, z: -1.3, ry: F, pose: 'stand', ap: 1.7 }, { x: 5.2, z: -1.05, ry: F, pose: 'work', ap: 1.9 }, { x: 1.6, z: 1, ry: L, pose: 'stand' }, { x: 5.2, z: -4.05, ry: F, pose: 'stand' }], seats: [] };
  },
  school(k, p) {
    k.box(p, 5, 1.6, 0.05, '#f7f7f4', 0, 1, -4.92); k.panel(p, 4.8, 1.5, k.text('日本語教室\n今日の文型：〜てもいいですか', '#f7f7f4', '#1f3b6b', { w: 1024, h: 320 }), 0, 1.8, -4.88); signMark(p, '日本語教室\n今日の文型：〜てもいいですか', 4.8, 1.5, 0, 1.8, -4.88); k.box(p, 5, 0.06, 0.12, '#999', 0, 0.98, -4.86);
    table(k, p, 1.4, 0.7, 0.75, '#b8956a', 0, -3.2);
    const seats: Seat[] = [];
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) { const x = -3.9 + c * 2.6, z = -0.9 + r * 2.1; table(k, p, 1.1, 0.55, 0.7, '#c9a46a', x, z); chair(k, p, x, z + 0.55, B, '#6b7f5a'); seats.push({ x, z: z + 0.55, ry: B, h: 0.45 }); }
    for (const z of [-2.5, 0, 2.5]) windowWall(k, p, 6.96, z, 1.8, 1.4, R, 1);
    k.cyl(p, 0.3, 0.3, 0.06, '#ffffff', -4.5, 2.4, -4.9, 16).rotation.x = Math.PI / 2;
    const kana = 'あいうえお\nかきくけこ\nさしすせそ\nたちつてと'; poster(k, p, kana, -6.94, 1.7, 0, 1.6, 1.6, '#fffaf0', '#7a2e3a', L);
    plant(k, p, 6.3, 4);
    for (const x of [-4.6, 4.6]) kput(p, 'furniture/cabinet_medium_decorated', x, -4.66); // KayKit bookcases
    ceilingLights(k, p, 3, 3);
    return { W: 14, D: 10, H: 3, floor: 'wood', wall: '#efeadc', spots: [{ x: 0, z: -4.1, ry: F, pose: 'stand', ap: 1.6 }, { x: 4.1, z: 1.75, ry: B, pose: 'sit', h: 0.45 }, { x: -1.3, z: -0.35, ry: B, pose: 'sit', h: 0.45 }], seats: seats.filter((_, i) => i !== 6 && i !== 1) };
  },
  airport(k, p) {
    for (let i = 0; i < 6; i++) windowWall(k, p, -6 + i * 2.4, -4.95, 2.2, 2.6, 0, 0.3);
    k.box(p, 8, 1.05, 0.8, '#d9dde0', 1, 0, -2.6); k.box(p, 8, 0.05, 0.9, '#9aa1a8', 1, 1.05, -2.6);
    k.box(p, 4, 1, 0.12, '#151515', -4, 2.6, -2.6); k.panel(p, 3.8, 0.9, k.text('到着 ARRIVALS\nJL 750 ハノイ 定刻', '#151515', '#ffb02e', { w: 768, h: 192, glow: 0.8 }), -4, 3.1, -2.53); signMark(p, '到着 ARRIVALS\nJL 750 ハノイ 定刻', 3.8, 0.9, -4, 3.1, -2.53);
    for (const x of [-3.5, 3.5]) { k.box(p, 3, 0.06, 0.55, '#3d5a80', x, 0.45, 2.2); for (const s of [-1, 1]) k.box(p, 0.06, 0.45, 0.45, '#555', x + s * 1.4, 0, 2.2); }
    for (const [x, c] of [[-1.2, '#c0392b'], [-0.6, '#2f6fb0'], [5.6, '#5aa06a']] as const) { k.box(p, 0.45, 0.65, 0.28, c, x, 0, 0.4); k.box(p, 0.04, 0.35, 0.04, '#333', x, 0.65, 0.4); }
    poster(k, p, 'ようこそ日本へ\nWelcome to Japan', 4, 3.2, -4.9, 4, 0.9, '#ffffff', '#1f3b6b');
    plant(k, p, 6.4, 3.8); plant(k, p, -6.4, 3.8);
    ceilingLights(k, p, 4.2, 3);
    return { W: 14, D: 10, H: 4.2, floor: 'tile', wall: '#e6e9ec', spots: [{ x: -0.6, z: 0.9, ry: F, pose: 'stand' }, { x: 2.5, z: -3.3, ry: F, pose: 'stand', ap: 1.6 }, { x: 3.5, z: 2.1, ry: F, pose: 'sit', h: 0.45 }], seats: [{ x: -4, z: 2.1, ry: F, h: 0.45 }, { x: -3, z: 2.1, ry: F, h: 0.45 }, { x: 2.6, z: 2.1, ry: F, h: 0.45 }] };
  },
  fukuya(k, p) { // 服屋: racks of clothes, shelves of folded shirts, fitting room with a curtain, till by the door
    const cols = ['#31507a', '#a8553f', '#2f6f5f', '#8a8f98', '#f1f1ee', '#6b5a48', '#b39a74', '#2c3038', '#c9788f', '#3a5068'];
    const rack = (x: number, z: number, n: number, seed: number) => {
      for (const sx of [-1, 1]) k.cyl(p, 0.03, 0.03, 1.6, '#b9bcc0', x + sx * (n * 0.11 + 0.1), 0, z, 6);
      k.box(p, n * 0.22 + 0.2, 0.04, 0.04, '#b9bcc0', x, 1.58, z);
      for (let i = 0; i < n; i++) k.box(p, 0.16, 0.8 + ((i + seed) % 3) * 0.12, 0.42, cols[(i * 3 + seed) % cols.length], x - (n - 1) * 0.11 + i * 0.22, 1.5 - (0.8 + ((i + seed) % 3) * 0.12), z);
    };
    rack(-3.6, -1.2, 12, 1); rack(-3.6, 1.2, 12, 4); rack(1.2, -1.2, 10, 7); rack(1.2, 1.2, 10, 2);
    k.box(p, 6, 2.1, 0.5, '#e6e1d6', -3.6, 0, -4.7); for (let t = 0; t < 4; t++) for (let i = 0; i < 9; i++) k.box(p, 0.5, 0.14, 0.36, cols[(i + t * 3) % cols.length], -6.2 + i * 0.65, 0.25 + t * 0.5, -4.6);
    poster(k, p, '紳士服', -5, 2.6, -4.95, 1.4, 0.4, '#1f3b6b', '#ffffff'); poster(k, p, '婦人服', -2.2, 2.6, -4.95, 1.4, 0.4, '#b0457a', '#ffffff');
    // fitting room: two walls, a curtain half drawn, a mirror inside
    k.box(p, 0.08, 2.3, 1.8, '#d9d3c6', 3.9, 0, -4.1); k.box(p, 0.08, 2.3, 1.8, '#d9d3c6', 5.9, 0, -4.1); k.box(p, 2.08, 0.1, 0.08, '#8a6a4a', 4.9, 2.3, -3.2);
    k.box(p, 1.1, 2.1, 0.05, '#c9788f', 4.45, 0.15, -3.2); k.box(p, 0.9, 1.7, 0.03, k.M('#cfe3ea', 0.35), 4.9, 0.3, -4.9);
    poster(k, p, '試着室', 4.9, 2.6, -3.15, 1.2, 0.35, '#ffffff', '#b0457a');
    k.box(p, 2.4, 1, 0.8, '#e6e1d6', 5.2, 0, 2.4); k.box(p, 2.4, 0.05, 0.9, '#b9b2a4', 5.2, 1, 2.4); k.box(p, 0.5, 0.3, 0.4, '#3a3a3a', 5.6, 1.05, 2.4);
    poster(k, p, 'レジ', 5.2, 0.6, 1.97, 0.8, 0.35, '#1f3b6b', '#ffffff', B);
    for (const [x, c] of [[-6.2, '#31507a'], [-5.4, '#a8553f']] as const) { k.cyl(p, 0.16, 0.19, 0.7, c, x, 0.9, 3.9, 8); k.cyl(p, 0.12, 0.14, 0.75, '#3a3a3a', x, 0.15, 3.9, 8); k.ball(p, 0.12, '#e8e2d6', x, 1.74, 3.9, 1); k.box(p, 0.5, 0.15, 0.5, '#d9d3c6', x, 0, 3.9); }
    plant(k, p, 6.3, 4.2); ceilingLights(k, p, 3, 3);
    kput(p, 'furniture/armchair_pillows', 6.3, -1.6, -Math.PI / 2); kput(p, 'furniture/rug_rectangle_stripes_A', 0.8, 3.4, 0, 1, 0.01); kput(p, 'furniture/cactus_medium_A', -6.4, -3.6);
    return { W: 14, D: 10, H: 3, floor: 'wood', wall: '#f3ede4', spots: [{ x: 5.2, z: 3.4, ry: B, pose: 'stand', ap: 2 }, { x: -1, z: 3.2, ry: F, pose: 'stand' }], seats: [],
      acts: [{ id: 'clothes', label: '服を見る', x: -1.3, z: 1.2, w: 7.6, d: 0.5, h: 1.6, at: [-1.3, 0.1] }, { id: 'fitting', label: '試着室', x: 4.9, z: -4, w: 1.9, d: 1.7, h: 2.2, at: [4.9, -2.6] }] };
  },
  biyoin(k, p) { // 美容院: two styling chairs in front of mirrors, shampoo basin, reception desk, waiting bench with magazines
    for (const z of [-2.6, 0.2]) {
      k.box(p, 0.06, 1.5, 1.3, k.M('#cfe3ea', 0.35), -6.9, 0.8, z); k.box(p, 0.1, 1.62, 1.42, '#3a3a3a', -6.95, 0.74, z); k.box(p, 0.5, 0.06, 1.5, '#e6e1d6', -6.7, 0.75, z);
      k.cyl(p, 0.28, 0.32, 0.12, '#3a3a3a', -5.6, 0, z, 10); k.cyl(p, 0.06, 0.06, 0.4, '#b9bcc0', -5.6, 0.1, z, 6); k.box(p, 0.6, 0.12, 0.6, '#2b2b2b', -5.6, 0.48, z); k.box(p, 0.1, 0.7, 0.6, '#2b2b2b', -5.3, 0.55, z);
      for (let i = 0; i < 3; i++) k.cyl(p, 0.04, 0.04, 0.2, ['#c9788f', '#3f7ab0', '#e8b04a'][i], -6.7, 0.81, z - 0.45 + i * 0.15, 6);
    }
    k.box(p, 0.9, 0.9, 0.7, '#f1f1ee', -5.8, 0, 3.4); k.box(p, 0.5, 0.12, 0.5, k.M('#b9d6e6', 0.2), -5.8, 0.9, 3.4); k.box(p, 0.6, 0.5, 1.5, '#2b2b2b', -4.6, 0, 3.4); // シャンプー台 + reclining seat
    poster(k, p, 'シャンプー台', -6.94, 2.2, 3.4, 1.4, 0.35, '#ffffff', '#2b2b2b', L);
    k.box(p, 2.2, 1.05, 0.7, '#e6e1d6', 4.6, 0, 2.2); k.box(p, 2.2, 0.05, 0.8, '#2b2b2b', 4.6, 1.05, 2.2); monitor(k, p, 5, 1.1, 2.2, B);
    k.box(p, 2.6, 0.45, 0.6, '#c9a46a', 4.6, 0, -4.5); k.box(p, 2.6, 0.5, 0.1, '#c9a46a', 4.6, 0.45, -4.78); table(k, p, 0.8, 0.5, 0.4, '#8a6a4a', 4.6, -3.5);
    for (let i = 0; i < 3; i++) k.box(p, 0.22, 0.02, 0.3, ['#d94f3d', '#3f7ab0', '#e8b04a'][i], 4.35 + i * 0.25, 0.4, -3.5);
    poster(k, p, 'ヘアカタログ', 4.6, 1.7, -4.95, 1.6, 0.4, '#ffffff', '#2b2b2b');
    poster(k, p, 'カット 3,200円\nカラー 4,800円', 0.5, 2.2, -4.95, 2.4, 0.9, '#2b2b2b', '#ffffff');
    windowWall(k, p, -2.5, -4.96, 2.4, 1.3, 0, 1); plant(k, p, 6.3, 4.2); plant(k, p, -6.3, -4.3); ceilingLights(k, p, 3, 3);
    kput(p, 'furniture/lamp_standing', 6.4, -4.4); kput(p, 'furniture/cactus_medium_A', 2.8, -4.5); kput(p, 'furniture/pictureframe_large_A', 6.99, -1, -Math.PI / 2, 1, 1.8); kput(p, 'furniture/rug_oval_A', 4.6, -3.6, 0, 0.8, 0.01);
    return { W: 14, D: 10, H: 3, floor: 'wood', wall: '#f5f3ee', spots: [{ x: -4.4, z: -1.2, ry: F, pose: 'stand' }, { x: 4.6, z: 1.3, ry: B, pose: 'stand' }], seats: [{ x: 4.2, z: -4.5, ry: F, h: 0.45 }],
      acts: [{ id: 'salon', label: 'カット・カラー', x: -5.6, z: -2.6, w: 1, d: 1, h: 1.3, at: [-4.7, -2.6] }] };
  },
};
