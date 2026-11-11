import * as THREE from 'three';
import { LIFE_PLACES, type LifePlace } from '../../data/lifeStory';
import { FLOORS, bake, plainJa, type Kit } from './life3d';
import type { Season } from './lifeSystems';
import { EXTENT, LOTS, RAIL_Z, ROADS, ROAD_HALF, inLot, lotFrame, onRoad } from './townLayout';
import { HOUSES, TREES, houseTint, place, type TownKit } from './townKit';

// A small Japanese town in muted colours: each place is built for what it is; streets get
// edge lines, crosswalks, utility poles with wires, vending machines, houses with block walls, trees.

type G = THREE.Group;
const GLASS = '#7f9fb3', FRAME = '#d4d2cc';

function windowsRow(k: Kit, p: G, w: number, y: number, z: number, n: number, ww = 1.2, wh = 1.1) {
  const gap = w / n;
  for (let i = 0; i < n; i++) { const x = -w / 2 + gap * (i + 0.5); k.box(p, ww + 0.12, wh + 0.12, 0.06, FRAME, x, y - 0.06, z); k.box(p, ww, wh, 0.08, k.M(GLASS, 0.12), x, y, z + 0.01); }
}
function gable(k: Kit, p: G, w: number, d: number, y: number, c: string, pitch = 0.5) {
  const half = w / 2 + 0.4, len = half / Math.cos(pitch), rise = Math.tan(pitch) * (w / 2);
  for (const s of [-1, 1]) { const r = k.box(p, len, 0.18, d + 0.8, c, s * (w / 4 + 0.1), y + rise / 2 - 0.1, 0); r.rotation.z = -s * pitch; }
  const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, rise)]);
  for (const z of [-d / 2, d / 2 - 0.02]) k.put(p, new THREE.ShapeGeometry(tri), k.M('#d9d2c3'), 0, y, z);
}
const door = (k: Kit, p: G, x: number, z: number, w = 1.6, h = 2.2, c = '#4a4038') => { k.box(p, w + 0.2, h + 0.1, 0.1, FRAME, x, 0, z); k.box(p, w, h, 0.14, c, x, 0, z); };
/** Floating place sign: rounded board in the place colour, Japanese name over the Vietnamese one, with a pointer. */
function placeSign(ja: string, vi: string, color: string) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d')!, W = 512, H = 196, r = 28;
  g.shadowColor = 'rgba(0,0,0,0.35)'; g.shadowBlur = 14; g.shadowOffsetY = 4;
  g.fillStyle = '#1f2937'; g.beginPath(); g.roundRect(8, 8, W - 16, H - 16, r); g.moveTo(W / 2 - 26, H - 9); g.lineTo(W / 2, H + 40); g.lineTo(W / 2 + 26, H - 9); g.fill();
  g.shadowColor = 'transparent';
  g.fillStyle = color; g.beginPath(); g.roundRect(8, 8, 26, H - 16, [r, 0, 0, r]); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#ffffff'; g.font = `bold 76px 'Noto Sans JP','Hiragino Sans',sans-serif`; g.fillText(ja, W / 2 + 12, 78, W - 80);
  g.fillStyle = color; g.font = `bold 36px 'Be Vietnam Pro','Segoe UI',sans-serif`; g.fillText(vi, W / 2 + 12, 146, W - 80);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const signBoard = (k: Kit, p: G, s: string, w: number, h: number, x: number, y: number, z: number, bg = '#f4f1ea', fg = '#2b2b2b', vertical = false) =>
  k.panel(p, w, h, k.text(s, bg, fg, vertical ? { vertical: true, w: 128, h: 512 } : { w: 512, h: Math.round(512 * h / w) }), x, y, z);

function house(k: Kit, p: G, w: number, d: number, seed: number) {
  const walls = ['#d8d0c2', '#c9c2b5', '#e2ddd3', '#bfb5a5', '#cfc8bd'][seed % 5], roof = ['#3f4752', '#5a4a42', '#4a5560', '#6b5a4a'][seed % 4];
  const h = seed % 3 === 0 ? 3 : 5.8;
  k.box(p, w, h, d, walls, 0, 0, 0);
  gable(k, p, w, d, h, roof, 0.45);
  door(k, p, -w / 4, d / 2, 1.1, 2.1, '#6b5a4a');
  windowsRow(k, p, w / 2, 1.2, d / 2, 1, 1.6, 1);
  if (h > 4) windowsRow(k, p, w, 3.9, d / 2, 2, 1.3, 1);
  k.box(p, 0.8, 0.6, 0.3, '#e5e5e2', w / 2 + 0.25, 0.3, d / 4);          // AC unit
  for (const s of [-1, 1]) k.box(p, w / 2 - 1, 1.2, 0.15, '#a8a49c', s * (w / 4 + 0.5), 0, d / 2 + 1.4); // ブロック塀
  k.box(p, 0.9, 0.12, 0.6, '#77706a', -w / 4, 0, d / 2 + 0.6);
}

/** Every place, built for its function. Local frame: footprint w × d, the front faces +z. */
const BUILD: Record<LifePlace, (k: Kit, p: G, w: number, d: number, h: number) => void> = {
  dorm(k, p, w, d) { // 2-storey アパート with an outside corridor and stairs
    k.box(p, w, 6, d, '#d7cfc0', 0, 0, 0); k.box(p, w + 0.4, 0.3, d + 0.4, '#555c66', 0, 6, 0);
    k.box(p, w, 0.2, 1.4, '#9a9690', 0, 2.95, d / 2 + 0.7); k.box(p, w, 1, 0.08, '#6d737b', 0, 3.15, d / 2 + 1.38);
    for (let i = 0; i < 4; i++) { const x = -w / 2 + 2 + i * 3.6; door(k, p, x, d / 2, 0.9, 2.05, '#7b6d60'); k.box(p, 0.9, 2.05, 0.14, '#7b6d60', x, 3.1, d / 2); k.box(p, 1.2, 0.9, 0.08, k.M(GLASS, 0.1), x + 1.5, 1.2, d / 2 + 0.02); k.box(p, 1.2, 0.9, 0.08, k.M(GLASS, 0.1), x + 1.5, 4.2, d / 2 + 0.02); }
    for (let s = 0; s < 10; s++) k.box(p, 1, 0.3, 0.3, '#7b7f86', w / 2 + 0.6, s * 0.3, d / 2 - s * 0.3 + 0.3); // stairs
    signBoard(k, p, 'さくら寮', 2.6, 0.6, -w / 2 + 1.6, 5.3, d / 2 + 0.02);
    k.box(p, 0.9, 1.8, 0.7, '#c94b3c', w / 2 - 1, 0, d / 2 + 1.7); k.box(p, 0.7, 1, 0.05, k.M('#f2e6c2', 0.5), w / 2 - 1, 0.6, d / 2 + 2.06); // vending machine
  },
  konbini(k, p, w, d, h) {
    k.box(p, w, h, d, '#ecebe6', 0, 0, 0); k.box(p, w + 0.3, 0.25, d + 0.3, '#8d9196', 0, h, 0);
    k.box(p, w - 1, 2.6, 0.1, k.M('#a9c7d6', 0.35), 0, 0.2, d / 2 + 0.02);
    for (const [c, y] of [['#3f8a5a', 3.05], ['#f3f3f0', 3.4], ['#2f5f9a', 3.75]] as const) k.box(p, w, 0.35, 0.12, c, 0, y, d / 2 + 0.06);
    signBoard(k, p, 'コンビニ  24h', 4.5, 0.75, 0, 4.15, d / 2 + 0.14, '#ffffff', '#2f5f9a');
    k.box(p, 2, 2.3, 0.12, k.M('#cfe3ec', 0.4), 0, 0.2, d / 2 + 0.1);
    for (let i = 0; i < 3; i++) k.box(p, 0.5, 0.9, 0.5, '#5b6470', -w / 2 + 0.6 + i * 0.6, 0, d / 2 + 0.6);
    k.box(p, 0.9, 1.8, 0.7, '#2f6fb0', w / 2 - 0.8, 0, d / 2 + 0.6); k.box(p, 0.7, 1, 0.05, k.M('#e9f2f7', 0.5), w / 2 - 0.8, 0.6, d / 2 + 0.96);
  },
  izakaya(k, p, w, d, h) {
    k.box(p, w, h - 1, d, '#5a4030', 0, 0, 0);
    for (let x = -w / 2; x <= w / 2; x += 0.5) k.box(p, 0.06, h - 1, 0.06, '#3d2a1f', x, 0, d / 2 + 0.03);
    gable(k, p, w, d, h - 1, '#2e3238', 0.5);
    k.box(p, 3, 2.2, 0.12, '#c9b48a', 0, 0, d / 2 + 0.05);
    for (let i = 0; i < 4; i++) k.box(p, 0.7, 0.8, 0.03, '#26334f', -1.05 + i * 0.72, 1.45, d / 2 + 0.16); // noren
    for (const s of [-1, 1]) { k.cyl(p, 0.28, 0.28, 0.75, k.M('#d23a2a', 0.7), s * 2.2, 2.0, d / 2 + 0.45, 10); k.box(p, 0.04, 0.4, 0.04, '#222', s * 2.2, 2.75, d / 2 + 0.45); }
    signBoard(k, p, '居酒屋', 0.5, 1.6, -w / 2 + 0.5, 1.2, d / 2 + 0.12, '#f0e6cf', '#1b1b1b', true);
  },
  cityhall(k, p, w, d, h) {
    k.box(p, w, h, d, '#c4c1b8', 0, 0, 0); k.box(p, w + 0.4, 0.4, d + 0.4, '#8a8780', 0, h, 0);
    for (let f = 0; f < 4; f++) windowsRow(k, p, w - 2, 1.0 + f * 3, d / 2, 7, 1.7, 1.6);
    k.box(p, 8, 0.3, 3, '#8a8780', 0, 3, d / 2 + 1.5); for (const s of [-1, 1]) k.box(p, 0.3, 3, 0.3, '#8a8780', s * 3.8, 0, d / 2 + 2.8);
    k.box(p, 5, 2.6, 0.12, k.M('#a7c3d1', 0.3), 0, 0, d / 2 + 0.05);
    signBoard(k, p, 'みどり市役所', 5, 0.9, 0, 3.6, d / 2 + 0.12, '#ffffff', '#2b2b2b');
    k.cyl(p, 0.06, 0.06, 9, '#c9c9c9', w / 2 - 1, 0, d / 2 + 3); k.panel(p, 1.5, 1, k.text('●', '#ffffff', '#c0392b', { w: 192, h: 128, font: 100 }), w / 2 - 0.2, 8.2, d / 2 + 3);
  },
  post(k, p, w, d, h) {
    k.box(p, w, h, d, '#e9e6df', 0, 0, 0); k.box(p, w + 0.3, 0.3, d + 0.3, '#b03a2e', 0, h, 0);
    k.box(p, w, 0.5, 0.1, '#b03a2e', 0, 3.1, d / 2 + 0.04);
    signBoard(k, p, '〒 郵便局', 4, 0.8, 0, 3.75, d / 2 + 0.06, '#ffffff', '#b03a2e');
    k.box(p, 3, 2.5, 0.12, k.M('#a7c3d1', 0.3), 0, 0, d / 2 + 0.04); windowsRow(k, p, w, 1.1, d / 2, 2, 1.4, 1.3);
    k.cyl(p, 0.3, 0.3, 1.2, '#c62828', 2.8, 0, d / 2 + 1.2, 12); k.cyl(p, 0.33, 0.33, 0.12, '#a11f1f', 2.8, 1.2, d / 2 + 1.2, 12); // ポスト
    k.box(p, 0.25, 0.08, 0.05, '#222', 2.8, 0.95, d / 2 + 1.5);
  },
  clinic(k, p, w, d, h) {
    k.box(p, w, h, d, '#eef0ef', 0, 0, 0); k.box(p, w + 0.3, 0.3, d + 0.3, '#7d8a8f', 0, h, 0);
    windowsRow(k, p, w, 1.1, d / 2, 3, 1.6, 1.3); windowsRow(k, p, w, 4.2, d / 2, 4, 1.4, 1.2);
    door(k, p, 0, d / 2, 1.8, 2.3, '#b9d3dc');
    const cross = k.M('#2e9d5c', 0.6); k.box(p, 1.2, 0.35, 0.1, cross, w / 2 - 1.2, 5.6, d / 2 + 0.05); k.box(p, 0.35, 1.2, 0.1, cross, w / 2 - 1.2, 5.18, d / 2 + 0.05);
    signBoard(k, p, 'みどりクリニック\n内科・小児科', 4.2, 1.1, -1.5, 5.3, d / 2 + 0.06, '#ffffff', '#2e6b4a');
  },
  super(k, p, w, d, h) {
    k.box(p, w, h, d, '#e3ded3', 0, 0, 0); k.box(p, w + 0.3, 0.3, d + 0.3, '#8d8478', 0, h, 0);
    k.box(p, w, 1.1, 0.15, '#d36b2a', 0, h - 1.4, d / 2 + 0.05);
    signBoard(k, p, 'スーパー まるや', 7, 0.95, 0, h - 0.85, d / 2 + 0.14, '#d36b2a', '#ffffff');
    k.box(p, w - 4, 2.6, 0.1, k.M('#a9c7d6', 0.35), 0, 0.1, d / 2 + 0.03);
    for (let i = 0; i < 4; i++) { const x = -w / 2 + 1 + i * 0.5; k.box(p, 0.45, 0.85, 0.8, '#9aa1a8', x, 0.15, d / 2 + 1); } // carts
    for (let i = 0; i < 5; i++) { k.box(p, 0.05, 0.9, 1.7, '#3a3f45', w / 2 - 1 - i * 0.7, 0.2, d / 2 + 1.1); k.cyl(p, 0.33, 0.33, 0.04, '#222', w / 2 - 1 - i * 0.7, 0.33, d / 2 + 0.4, 10); } // bicycles
  },
  school(k, p, w, d, h) {
    k.box(p, w, h, d, '#e8e1cf', 0, 0, 0); k.box(p, w + 0.4, 0.3, d + 0.4, '#7c7a72', 0, h, 0);
    windowsRow(k, p, w - 2, 1.1, d / 2, 8, 1.6, 1.5); windowsRow(k, p, w - 2, 5, d / 2, 8, 1.6, 1.5);
    k.cyl(p, 0.7, 0.7, 0.12, '#ffffff', 0, h - 1.2, d / 2 + 0.05, 16).rotation.x = Math.PI / 2;
    door(k, p, 0, d / 2, 2.4, 2.4, '#8aa3b3');
    signBoard(k, p, '日本語教室', 0.5, 2.2, 1.8, 0.4, d / 2 + 0.25, '#ffffff', '#1f2a44', true);
  },
  factory(k, p, w, d, h) {
    k.box(p, w, h - 2, d, '#b9bdbf', 0, 0, 0);
    for (let x = -w / 2; x <= w / 2; x += 0.6) k.box(p, 0.1, h - 2, 0.08, '#a3a8ab', x, 0, d / 2 + 0.04);
    for (let i = 0; i < 4; i++) { const z = -d / 2 + d / 8 + (i * d) / 4, r = k.box(p, w, 0.2, d / 4 / Math.cos(0.5), '#6f767c', 0, h - 1.3, z); r.rotation.x = -0.5; k.box(p, w, 1.9, 0.12, k.M('#cfe0e8', 0.3), 0, h - 2, z + d / 8 - 0.1); }
    k.cyl(p, 0.7, 0.9, 16, '#9d9a94', w / 2 - 3, 0, -d / 2 + 3, 10); k.cyl(p, 0.75, 0.75, 0.6, '#c0392b', w / 2 - 3, 13, -d / 2 + 3, 10);
    k.box(p, 5, 4.5, 0.15, '#7f878c', -6, 0, d / 2 + 0.05); for (let y = 0.3; y < 4.5; y += 0.3) k.box(p, 5, 0.04, 0.05, '#6b7277', -6, y, d / 2 + 0.14);
    door(k, p, 4, d / 2, 1.2, 2.2, '#5a6570');
    signBoard(k, p, 'みどり精工 第二工場', 9, 1, 2, h - 3.2, d / 2 + 0.1, '#ffffff', '#1f3b6b');
    signBoard(k, p, '安全第一', 3, 0.8, 9, 3, d / 2 + 0.1, '#2e7d32', '#ffffff');
    k.box(p, 2.2, 2.3, 5.5, '#e2e2de', -12, 0, d / 2 + 4); k.box(p, 2.2, 1.8, 1.7, '#3d5a80', -12, 0, d / 2 + 7.3); // truck
    for (const z of [d / 2 + 2, d / 2 + 6]) for (const s of [-1, 1]) { const wh = k.cyl(p, 0.42, 0.42, 0.3, '#1b1b1b', -12 + s * 1.05, 0.42, z, 10); wh.rotation.z = Math.PI / 2; wh.position.y = 0.42; }
  },
  shrine(k, p, w, d) {
    k.box(p, w, 0.05, d, k.pattern(FLOORS.gravel, [4, 4]), 0, 0, 0);
    k.box(p, 2, 0.08, d, '#a59f95', 0, 0, 0); // stone path
    const red = '#b3362c';
    const torii = (z: number, s = 1) => { for (const x of [-2.2, 2.2]) k.cyl(p, 0.22 * s, 0.25 * s, 4.6 * s, red, x * s, 0, z, 10); const top = k.box(p, 6.4 * s, 0.32, 0.5, '#2a2a2a', 0, 4.6 * s, z); top.scale.y = 1; k.box(p, 6 * s, 0.3, 0.45, red, 0, 4.3 * s, z); k.box(p, 5.2 * s, 0.22, 0.3, red, 0, 3.6 * s, z); };
    torii(d / 2 - 0.6);
    const hz = -d / 2 + 4.5; // haiden
    k.box(p, 9, 0.8, 6, '#8c8578', 0, 0, hz); for (const x of [-4, -1.3, 1.3, 4]) for (const z of [hz - 2.6, hz + 2.6]) k.cyl(p, 0.18, 0.18, 3, red, x, 0.8, z, 8);
    k.box(p, 8, 2.6, 5, '#e8e1d0', 0, 0.8, hz - 0.3);
    const roof = k.put(p, new THREE.ConeGeometry(7.4, 2.8, 4, 1), k.M('#3b4a3f'), 0, 5.2, hz); roof.rotation.y = Math.PI / 4; roof.scale.set(1.25, 1, 0.9);
    k.cyl(p, 0.12, 0.12, 8.6, '#d7c38f', 0, 3.6, hz + 2.75, 6).rotation.z = Math.PI / 2; // shimenawa
    k.box(p, 1.8, 0.8, 0.9, '#5a4030', 0, 0.8, hz + 3.2); // saisen box
    for (const x of [-4.5, 4.5]) for (const z of [hz + 5, 1.5]) { k.box(p, 0.7, 0.3, 0.7, '#9b968c', x, 0, z); k.cyl(p, 0.15, 0.2, 1, '#9b968c', x, 0.3, z, 6); k.box(p, 0.6, 0.5, 0.6, '#b4afa5', x, 1.3, z); k.put(p, new THREE.ConeGeometry(0.55, 0.45, 4), k.M('#8c877e'), x, 2.02, z); }
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, x = Math.cos(a) * (w / 2 - 1), z = Math.sin(a) * (d / 2 - 1); if (z > d / 2 - 4) continue; k.cyl(p, 0.25, 0.32, 3, '#5a4030', x, 0, z, 6); k.put(p, new THREE.ConeGeometry(1.6, 6, 7), k.M('#2f4f3a'), x, 5.5, z); }
    signBoard(k, p, 'みどり神社', 0.6, 2.4, 3.4, 0.2, d / 2 - 0.2, '#e9e2cf', '#1b1b1b', true);
  },
  station(k, p, w, d, h) {
    k.box(p, w, h - 1.5, d, '#d6d3cb', 0, 0, 0); k.box(p, w + 3, 0.35, d + 3, '#4e5560', 0, h - 1.5, 0);
    k.box(p, 6, 2.8, 0.12, k.M('#a9c7d6', 0.3), 0, 0, d / 2 + 0.05);
    signBoard(k, p, 'みどり駅', 4, 0.9, 0, h - 0.95, d / 2 + 1.55, '#1f3b6b', '#ffffff');
    k.box(p, w + 20, 1, 4, '#a3a19c', 0, 0, -d / 2 - 4); k.box(p, w + 20, 0.05, 0.4, '#e3c34a', 0, 1, -d / 2 - 2.3); // platform + tactile strip
    for (let x = -w / 2 - 8; x < w / 2 + 8; x += 6) { k.cyl(p, 0.1, 0.1, 3, '#7b8189', x, 1, -d / 2 - 4.5, 6); }
    k.box(p, w + 18, 0.2, 3.4, '#5d636b', 0, 4, -d / 2 - 4.2);
    k.box(p, 0.9, 1.8, 0.7, '#2f6fb0', w / 2 + 1, 0, d / 2 + 0.6); k.box(p, 0.7, 1, 0.05, k.M('#e9f2f7', 0.5), w / 2 + 1, 0.6, d / 2 + 0.96);
  },
  airport(k, p, w, d, h) {
    k.box(p, w, h, d, '#d9dde0', 0, 0, 0);
    k.box(p, w - 2, h - 2, 0.15, k.M('#9fbccc', 0.3), 0, 0.5, d / 2 + 0.03);
    for (let x = -w / 2 + 2; x < w / 2; x += 3) k.box(p, 0.15, h - 2, 0.2, '#b9bec2', x, 0.5, d / 2 + 0.1);
    const roof = k.box(p, w + 4, 0.5, d + 4, '#a7adb2', 0, h, 0); roof.rotation.x = 0.04;
    signBoard(k, p, '中部空港  ARRIVALS 到着', 12, 1.1, 0, h - 1.2, d / 2 + 0.2, '#1f2a44', '#ffffff');
    k.cyl(p, 1.2, 1.5, 16, '#cfd4d8', -w / 2 + 3, 0, -d / 2 - 4, 10); k.cyl(p, 2.6, 2, 2.4, k.M('#7fa3b8', 0.3), -w / 2 + 3, 16, -d / 2 - 4, 10); k.cyl(p, 2.8, 2.8, 0.4, '#8e959b', -w / 2 + 3, 18.4, -d / 2 - 4, 10);
  },
  renkon(k, p, w, d) { // 蓮田: muddy pond with dead lotus stalks, embankments, pump shed, blue harvest crates
    const pd = d - 5, pz = -2.5;
    k.box(p, w, 0.12, pd, '#4a3a2a', 0, 0, pz); k.box(p, w - 1, 0.02, pd - 1, k.M('#6b6a5a', 0, 0.55), 0, 0.13, pz); // mud + a sheen of water
    for (const [x, z, bw, bd] of [[0, pz - pd / 2, w, 0.6], [0, pz + pd / 2, w, 0.6], [-w / 2, pz, 0.6, pd], [w / 2, pz, 0.6, pd], [0, pz, 0.5, pd]] as const) k.box(p, bw, 0.4, bd, '#7a6a4f', x, 0, z); // 畦
    let s = 11; const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 90; i++) { const st = k.cyl(p, 0.025, 0.025, 0.9 + r() * 0.6, '#8a6a3a', (r() - 0.5) * (w - 2), 0.1, pz + (r() - 0.5) * (pd - 2), 4); st.rotation.z = (r() - 0.5) * 1.2; st.rotation.x = (r() - 0.5) * 0.8; }
    k.box(p, 3.2, 2.4, 2.4, '#8a9096', -w / 2 + 2.2, 0, d / 2 - 1.4); k.box(p, 3.5, 0.15, 2.8, '#5b6168', -w / 2 + 2.2, 2.4, d / 2 - 1.4); // pump shed
    k.box(p, 0.9, 0.7, 0.6, '#c0392b', -w / 2 + 4.4, 0, d / 2 - 1); const hose = k.cyl(p, 0.05, 0.05, 6, '#2b2b2b', -w / 2 + 6.5, 0.2, d / 2 - 2.6, 5); hose.rotation.z = Math.PI / 2; hose.rotation.y = 0.5;
    for (let i = 0; i < 6; i++) k.box(p, 0.6, 0.35, 0.45, '#2f6fb0', 2 + (i % 3) * 0.65, Math.floor(i / 3) * 0.36, d / 2 - 1.2);
    k.box(p, 1.5, 1.1, 2.6, '#e8e6e1', 6, 0, d / 2 - 1.5); k.box(p, 1.5, 0.7, 1, '#e8e6e1', 6, 1.1, d / 2 - 0.7); k.box(p, 1.4, 0.45, 0.05, k.M('#2e3b48', 0.05), 6, 1.2, d / 2 - 0.19); // 軽トラ
    k.cyl(p, 0.06, 0.06, 2.2, '#6b5a4a', w / 2 - 1.2, 0, d / 2 - 0.5, 5); signBoard(k, p, 'みどり蓮根農園', 2.4, 0.6, w / 2 - 1.2, 1.6, d / 2 - 0.45, '#f4f1ea', '#5a3a1a');
  },
  ichigo(k, p, w, d) { // ビニールハウス: three plastic tunnels with strawberry benches inside, のぼり flags at the front
    const film = k.M('#eef3f5', 0, 0.5), n = 3, tw = w / n, r = tw / 2 - 0.15;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + tw * (i + 0.5), g = new THREE.CylinderGeometry(r, r, d, 14, 1, true, -Math.PI / 2, Math.PI); g.rotateX(-Math.PI / 2);
      k.put(p, g, film, x, 0, 0).scale.y = 1.25;
      const end = new THREE.CircleGeometry(r, 14, 0, Math.PI); for (const z of [-d / 2, d / 2]) k.put(p, end, film, x, 0, z).scale.y = 1.25;
      for (const bx of [-1.2, 1.2]) { k.box(p, 0.5, 0.8, d - 1.5, '#9aa1a8', x + bx, 0, 0); k.box(p, 0.55, 0.25, d - 1.5, '#4f7a46', x + bx, 0.8, 0); for (let j = 0; j < 10; j++) k.ball(p, 0.07, '#d62839', x + bx + (j % 2 ? 0.28 : -0.28), 0.82, -d / 2 + 1.2 + j * (d - 2.4) / 9); }
    }
    for (let i = 0; i < 4; i++) { const x = -w / 2 + 1 + i * 1.3; k.cyl(p, 0.03, 0.03, 2.6, '#bbb', x, 0, d / 2 + 1.2, 4); k.panel(p, 0.5, 1.6, k.text('いちご狩り', '#d62839', '#ffffff', { vertical: true, w: 96, h: 384 }), x + 0.27, 1.75, d / 2 + 1.2); }
    signBoard(k, p, 'みどり いちご園', 3.6, 0.8, w / 2 - 2.6, 1.4, d / 2 + 1.25, '#ffffff', '#d62839');
  },
  suisan(k, p, w, d, h) { // 水産加工場: white plant, loading dock with shutter, styrofoam fish boxes, forklift, reefer truck
    k.box(p, w, h, d, '#eef0f0', 0, 0, 0); k.box(p, w + 0.3, 0.3, d + 0.3, '#2f6fb0', 0, h, 0); k.box(p, w, 0.6, 0.1, '#2f6fb0', 0, h - 1.4, d / 2 + 0.04);
    signBoard(k, p, '北海水産 第一工場', 7, 0.9, 1, h - 2.4, d / 2 + 0.06, '#ffffff', '#1f4f8a');
    k.box(p, 6, 1.1, 2.5, '#9aa0a6', 3.5, 0, d / 2 + 1.2); k.box(p, 4.6, 3.4, 0.12, '#c9ccce', 3.5, 1.1, d / 2 + 0.05); for (let y = 1.3; y < 4.5; y += 0.25) k.box(p, 4.6, 0.03, 0.05, '#aeb2b5', 3.5, y, d / 2 + 0.12);
    for (let i = 0; i < 12; i++) k.box(p, 0.7, 0.3, 0.45, '#f7f7f5', -7 + (i % 3) * 0.75, (Math.floor(i / 3) % 4) * 0.31 + 0.12, d / 2 + 1.4 + Math.floor(i / 12) * 0.5);
    k.box(p, 1.2, 0.12, 1.2, '#a07a4a', -6.25, 0, d / 2 + 1.4);
    k.box(p, 1.1, 1.2, 1.8, '#e3b23c', -2.6, 0, d / 2 + 2); k.box(p, 0.08, 2.2, 0.08, '#333', -2.6, 0, d / 2 + 3); // forklift
    k.box(p, 2.3, 2.6, 6, '#f2f2ef', w / 2 - 1.6, 0.4, d / 2 + 4.2); k.box(p, 2.3, 2, 1.8, '#2f6fb0', w / 2 - 1.6, 0.4, d / 2 + 0.6); // reefer truck
    windowsRow(k, p, w - 8, 3.4, d / 2, 3, 1.4, 0.8);
  },
  genba(k, p, w, d, h) { // 工事現場: concrete frame going up, scaffolding with planks and mesh sheet, tower crane, site fence
    const fh = 3, floors = Math.floor((h - 1) / fh), iw = w - 3, id = d - 3;
    for (let f = 0; f <= floors; f++) k.box(p, iw, 0.3, id, '#a7a9a6', 0, f * fh, 0);
    for (const x of [-iw / 2 + 0.3, 0, iw / 2 - 0.3]) for (const z of [-id / 2 + 0.3, id / 2 - 0.3]) k.box(p, 0.5, floors * fh, 0.5, '#b8bab6', x, 0, z);
    for (const x of [-iw / 2 + 0.3, iw / 2 - 0.3]) k.cyl(p, 0.03, 0.03, 1.6, '#a35a2a', x, floors * fh + 0.3, 0, 4); // rebar sticking up
    const pipe = k.M('#c9ccd0'), plank = k.M('#c7a15a');
    for (const z of [id / 2 + 0.9, id / 2 + 1.9]) for (let x = -iw / 2; x <= iw / 2 + 0.01; x += 1.8) k.cyl(p, 0.035, 0.035, floors * fh + 1.5, pipe, x, 0, z, 5);
    for (let y = 1.8; y < floors * fh + 1.5; y += 1.8) { for (const z of [id / 2 + 0.9, id / 2 + 1.9]) { const b = k.cyl(p, 0.03, 0.03, iw, pipe, 0, y, z, 5); b.rotation.z = Math.PI / 2; b.position.y = y; } k.box(p, iw, 0.05, 0.9, plank, 0, y - 0.05, id / 2 + 1.4); }
    k.box(p, iw / 2, floors * fh - 1.8, 0.03, k.M('#8fae96', 0, 0.55), -iw / 4, 1.8, id / 2 + 2.05); // メッシュシート on half the face
    k.box(p, 1.2, h + 9, 1.2, '#e3b23c', -w / 2 + 1, 0, -d / 2 + 1); const jib = k.box(p, 16, 0.8, 0.8, '#e3b23c', -w / 2 + 6, h + 8.5, -d / 2 + 1); jib.castShadow = true; k.box(p, 2, 1.2, 1.4, '#d9dcd6', -w / 2 + 1, h + 9, -d / 2 + 1);
    for (let x = -w / 2; x < w / 2; x += 2.05) if (Math.abs(x) > 2.6) k.box(p, 2, 2.4, 0.08, '#f0f0ec', x + 1, 0, d / 2 + 3.2); // 仮囲い with a gate gap
    signBoard(k, p, '工事中\nご安全に！', 2.4, 1.4, -4.5, 0.6, d / 2 + 3.26, '#ffffff', '#1f3b6b');
    k.box(p, 0.9, 2.2, 0.9, '#3f7ab0', w / 2 - 1, 0, d / 2 + 1.4); // portable toilet
  },
};

/** Entrance doors that open as you walk in or out: automatic sliding glass (自動ドア), wooden 引き戸 or a hinged door.
 *  x: centre along the front, w × h: opening, dz: how far in front of the wall the leaves sit. */
type Entry = { x: number; w: number; h: number; kind: 'auto' | 'slide' | 'swing'; c: string; dz?: number };
const ENTRY: Record<LifePlace, ((w: number) => Entry) | null> = {
  dorm: w => ({ x: -w / 2 + 2, w: 0.9, h: 2.05, kind: 'swing', c: '#7b6d60' }),
  konbini: () => ({ x: 0, w: 2, h: 2.3, kind: 'auto', c: GLASS }),
  izakaya: () => ({ x: 0, w: 2.2, h: 1.9, kind: 'slide', c: '#b89a68', dz: 0.13 }),
  cityhall: () => ({ x: 0, w: 3, h: 2.5, kind: 'auto', c: GLASS }),
  post: () => ({ x: 0, w: 2, h: 2.3, kind: 'auto', c: GLASS }),
  clinic: () => ({ x: 0, w: 1.8, h: 2.3, kind: 'auto', c: GLASS }),
  super: () => ({ x: 0, w: 2.6, h: 2.5, kind: 'auto', c: GLASS }),
  school: () => ({ x: 0, w: 2.4, h: 2.4, kind: 'slide', c: '#8aa3b3' }),
  factory: () => ({ x: 4, w: 1.2, h: 2.2, kind: 'swing', c: '#5a6570' }),
  shrine: null, // you walk in under the torii
  renkon: null, genba: null, // open sites: walk straight in
  ichigo: w => ({ x: -w / 2 + w / 6, w: 1.4, h: 2, kind: 'slide', c: '#dfe7ea', dz: 0.05 }),
  suisan: () => ({ x: -4, w: 1.1, h: 2.2, kind: 'swing', c: '#d9dcd6' }),
  station: () => ({ x: 0, w: 2.6, h: 2.6, kind: 'auto', c: GLASS }),
  airport: () => ({ x: 0, w: 3, h: 2.6, kind: 'auto', c: GLASS }),
};
/** A door that eases between shut (0) and open (1); `front` / `inside` are world points to walk through it. */
export interface TownDoor { front: THREE.Vector3; inside: THREE.Vector3; auto: boolean; open: (on: boolean) => void; update: (dt: number) => void }

function makeDoor(k: Kit, g: G, d: number, e: Entry): TownDoor {
  const z = d / 2 + (e.dz ?? 0.2), glass = e.c === GLASS, mat = (glass ? k.M(GLASS, 0.15) : k.M(e.c)).clone(); // own copy: other windows share the cached material
  mat.transparent = glass; mat.opacity = glass ? 0.55 : 1;
  k.box(g, e.w, e.h, 0.02, '#2a2420', e.x, 0, z - 0.03); // dark opening behind the leaves (baked)
  const leaves = new THREE.Group(); leaves.userData.keep = true; g.add(leaves);
  const parts: [THREE.Object3D, number][] = [];
  if (e.kind === 'swing') {
    const hinge = new THREE.Group(); hinge.position.set(e.x - e.w / 2, 0, z); leaves.add(hinge);
    k.box(hinge, e.w, e.h, 0.06, mat, e.w / 2, 0, 0); k.box(hinge, 0.06, 0.04, 0.12, '#c9c9c9', e.w - 0.12, 1.0, 0.05); // leaf + handle
    parts.push([hinge, 0]);
  } else for (const s of [-1, 1]) { // two halves part to the sides
    const half = new THREE.Group(); half.position.set(e.x + s * e.w / 4, 0, z + (s > 0 ? 0.03 : 0)); leaves.add(half);
    k.box(half, e.w / 2, e.h, 0.05, mat, 0, 0, 0);
    if (glass) for (const y of [0, e.h - 0.06]) k.box(half, e.w / 2, 0.06, 0.07, '#b9bcbf', 0, y, 0); // aluminium rails
    else k.box(half, 0.05, e.h, 0.07, '#5a4030', s * (e.w / 4 - 0.03), 0, 0);
    parts.push([half, s]);
  }
  let v = 0, target = 0;
  const toWorld = (lz: number) => g.localToWorld(new THREE.Vector3(e.x, 0, lz)).setY(0);
  g.updateMatrixWorld(true);
  return {
    front: toWorld(d / 2 + 0.9), inside: toWorld(d / 2 - 1.2), auto: e.kind === 'auto',
    open: on => { target = on ? 1 : 0; },
    update: dt => {
      if (v === target) return;
      v += Math.sign(target - v) * Math.min(Math.abs(target - v), dt * (e.kind === 'auto' ? 1.8 : 1.3));
      const ease = v * v * (3 - 2 * v);
      for (const [o, s] of parts) {
        if (s === 0) o.rotation.y = -1.7 * ease; // hinged door swings out toward the street
        else o.position.x = e.x + s * (e.w / 4 + (e.w / 2 - 0.05) * ease);
      }
    },
  };
}

/** Street-light globes glow at night: a faint emissive the town's night lighting picks up. */
const lampTints = new Map<string, THREE.Material>();
const lampTint = (m: THREE.MeshStandardMaterial) => {
  if (m.name !== 'Light' && m.name !== 'Glass') return undefined;
  if (!lampTints.has(m.name)) { const t = m.clone(); t.color.set(m.name === 'Light' ? '#fff3c4' : '#f4efe0'); t.emissive.set('#fff3c4'); t.emissiveIntensity = 0.06; lampTints.set(m.name, t); }
  return lampTints.get(m.name);
};
const GROUND: Record<Season, [string, string, string]> = { spring: ['#7d9466', '#718a5b', '#88a072'], summer: ['#6f8f55', '#64824b', '#7b9c5f'], autumn: ['#8f8a5a', '#857a4c', '#9c8f62'], winter: ['#dfe4e8', '#cfd6dc', '#eef1f3'] };
const CROWN: Record<Season, string[]> = { spring: ['#e7b7c4', '#557a4a', '#4a6b45'], summer: ['#4f7a3f', '#557a4a', '#3f6b38'], autumn: ['#c8642c', '#d9932f', '#a8432a'], winter: ['#e9eef2', '#dfe6ea', '#6b5a4a'] };

/** Builds the whole town; returns click targets per place and the moving train. With `kit`, filler houses, trees and street lights come from the Quaternius models. */
export function buildTown(k: Kit, scene: THREE.Scene, season: Season = 'spring', kit: TownKit | null = null) {
  const stat = new THREE.Group(); scene.add(stat);
  const [g0, g1, g2] = GROUND[season];
  const ground = k.panel(stat, 300, 300, k.pattern(g => { g.fillStyle = g0; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 1500; i++) { g.fillStyle = Math.random() < 0.5 ? g1 : g2; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 4); } }, [60, 60]), 0, 0, 0); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  // streets: asphalt, white edge lines, crosswalks at intersections
  const asphalt = k.M('#4a4e54'), line = k.M('#e9e9e4');
  for (const z of ROADS.h) { const r = k.panel(stat, EXTENT * 2 + 7, ROAD_HALF * 2, asphalt, 0, 0.02, z); r.rotation.x = -Math.PI / 2; for (const s of [-1, 1]) { const l = k.panel(stat, EXTENT * 2, 0.15, line, 0, 0.03, z + s * (ROAD_HALF - 0.5)); l.rotation.x = -Math.PI / 2; } }
  for (const x of ROADS.v) { const r = k.panel(stat, ROAD_HALF * 2, EXTENT * 2 + 7, asphalt, x, 0.021, 0); r.rotation.x = -Math.PI / 2; for (const s of [-1, 1]) { const l = k.panel(stat, 0.15, EXTENT * 2, line, x + s * (ROAD_HALF - 0.5), 0.031, 0); l.rotation.x = -Math.PI / 2; } }
  for (const z of ROADS.h) for (const x of ROADS.v) for (const [dx, dz, rot] of [[0, ROAD_HALF + 1.6, 0], [0, -ROAD_HALF - 1.6, 0], [ROAD_HALF + 1.6, 0, 1], [-ROAD_HALF - 1.6, 0, 1]] as const)
    for (let i = -2; i <= 2; i++) { const s = k.panel(stat, rot ? 2.2 : 0.5, rot ? 0.5 : 2.2, line, x + dx + (rot ? 0 : i * 1.1), 0.035, z + dz + (rot ? i * 1.1 : 0)); s.rotation.x = -Math.PI / 2; }
  // rail line
  k.box(stat, 300, 0.3, 5, '#7d766c', 0, 0, RAIL_Z); for (const s of [-0.75, 0.75]) k.box(stat, 300, 0.12, 0.1, '#55585c', 0, 0.3, RAIL_Z + s);
  for (let x = -150; x < 150; x += 1.2) k.box(stat, 0.25, 0.08, 2.4, '#5a4a3a', x, 0.28, RAIL_Z);

  // places
  const hits: THREE.Object3D[] = [];
  const doors: Partial<Record<LifePlace, TownDoor>> = {};
  for (const [id, l] of Object.entries(LOTS) as [LifePlace, typeof LOTS[LifePlace]][]) {
    const f = lotFrame(l), g = new THREE.Group(); g.position.set(f.center[0], 0, f.center[1]); g.rotation.y = f.ry; stat.add(g);
    k.box(g, l.w + 1, 0.06, l.d + 3.5, '#a7a59f', 0, 0, 0.9);
    BUILD[id](k, g, l.w, l.d, l.h);
    const entry = ENTRY[id]; if (entry) doors[id] = makeDoor(k, g, l.d, entry(l.w));
    const hit = new THREE.Mesh(new THREE.BoxGeometry(l.w + 1, l.h + 2, l.d + 2), k.M('#000')); hit.position.set(f.center[0], (l.h + 2) / 2, f.center[1]); hit.rotation.y = f.ry; hit.visible = false; hit.userData.place = id; scene.add(hit); hits.push(hit);
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: placeSign(plainJa(LIFE_PLACES[id].ja), LIFE_PLACES[id].name, LIFE_PLACES[id].color), depthTest: false }));
    sign.scale.set(6.4, 3.2, 1); sign.position.set(f.center[0], l.h + 3.4, f.center[1]); sign.renderOrder = 3; sign.userData.place = id; scene.add(sign); hits.push(sign);
  }

  // filler houses along the streets, utility poles + wires, trees
  let seed = 3;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const poles: THREE.Vector3[][] = [];
  for (const z of ROADS.h) for (const side of [-1, 1]) {
    const row: THREE.Vector3[] = [];
    for (let x = -EXTENT + 6; x < EXTENT - 4; x += 11) {
      const hz = z + side * (ROAD_HALF + 7.5);
      if (!ROADS.v.some(v => Math.abs(v - x) < 10) && !inLot(x, hz, 5) && Math.abs(hz - RAIL_Z) > 8 && !onRoad(x, hz, 5)) {
        const g = new THREE.Group(); g.position.set(x, 0, hz); g.rotation.y = side > 0 ? Math.PI : 0; stat.add(g); const n = Math.floor(rnd() * 100);
        if (kit) { place(kit, HOUSES[n % HOUSES.length], g, 0, 0, 0, { fit: 7.5, tint: houseTint(n) }); for (const s of [-1, 1]) k.box(g, 3, 1.2, 0.15, '#a8a49c', s * 2.5, 0, 5.4); /* ブロック塀 */ } else house(k, g, 8, 8, n);
      }
      const pz = z + side * (ROAD_HALF + 0.6);
      if (side > 0 && !ROADS.v.some(v => Math.abs(v - x) < 5)) { k.cyl(stat, 0.13, 0.17, 8.5, '#8b8d8f', x, 0, pz, 6); k.box(stat, 1.4, 0.12, 0.12, '#6d6f71', x, 7.6, pz); if (!kit) { k.box(stat, 0.9, 0.08, 0.3, '#6d6f71', x + 0.3, 6.95, pz - 0.6); k.box(stat, 0.7, 0.06, 0.24, k.M("#fff3c4", 0.06), x + 0.3, 6.89, pz - 0.6); /* street lamp */ } row.push(new THREE.Vector3(x, 7.6, pz)); }
      if (kit && side < 0 && !ROADS.v.some(v => Math.abs(v - x) < 6) && Math.round((x + EXTENT) / 11) % 2 === 0) place(kit, 'Streetlight_Single', stat, x + 2, pz, 0, { scale: 4.2, tint: lampTint });
    }
    if (row.length) poles.push(row);
  }
  const wire = k.M('#2b2b2b');
  for (const row of poles) for (let i = 1; i < row.length; i++) for (const dx of [-0.6, 0.6]) {
    const a = row[i - 1].clone().setX(row[i - 1].x).add(new THREE.Vector3(0, 0, dx)), b = row[i].clone().add(new THREE.Vector3(0, 0, dx));
    if (b.x - a.x > 15) continue;
    const len = a.distanceTo(b), m = k.put(stat, new THREE.CylinderGeometry(0.015, 0.015, len, 3), wire, (a.x + b.x) / 2, a.y + 0.1, a.z); m.rotation.z = Math.PI / 2; m.castShadow = false;
  }
  for (let i = 0; i < 160; i++) {
    const x = (rnd() - 0.5) * 220, z = (rnd() - 0.5) * 200;
    if (onRoad(x, z, 4) || inLot(x, z, 4) || Math.abs(z - RAIL_Z) < 5) continue;
    if (ROADS.h.some(h => Math.abs(z - h) < ROAD_HALF + 12) && Math.abs(x) < EXTENT) continue; // keep street fronts for houses
    const pick = rnd(), s = 0.8 + rnd() * 0.6, crown = season === 'spring' ? (pick < 0.3 ? CROWN.spring[0] : CROWN.spring[pick < 0.65 ? 1 : 2]) : CROWN[season][Math.floor(pick * 3)];
    if (kit && !(season === 'spring' && pick < 0.35)) { const list = TREES[season], name = list[Math.floor(rnd() * list.length)]; place(kit, name, stat, x, z, rnd() * 6.28, { scale: (name.startsWith('Bush') ? 1.6 : 2.6) * s }); continue; } // spring keeps its cherry trees
    k.cyl(stat, 0.15 * s, 0.22 * s, 2.2 * s, '#5d4636', x, 0, z, 5);
    k.ball(stat, 1.6 * s, crown, x, 3 * s, z, 0).scale.y = 0.85;
  }
  // traffic lights on two corners of every crossing
  if (kit) for (const z of ROADS.h) for (const x of ROADS.v) for (const [sx, sz, ry] of [[1, 1, Math.PI], [-1, -1, 0]] as const) place(kit, 'TrafficLight_2', stat, x + sx * (ROAD_HALF + 0.8), z + sz * (ROAD_HALF + 0.8), ry + Math.PI / 2, { scale: 4.4 });
  bake(stat);

  // train (keeps its own meshes so it can move)
  const train = new THREE.Group(); train.userData.keep = true;
  for (let i = 0; i < 3; i++) {
    const car = new THREE.Group(); car.position.x = i * 19; train.add(car);
    k.box(car, 18.5, 3.2, 2.9, '#dcdcd8', 0, 0.5, 0); k.box(car, 18.5, 0.3, 2.95, '#2f6f4f', 0, 1.3, 0); k.box(car, 17, 0.9, 2.95, k.M('#4d6a7a', 0.15), 0, 2.1, 0);
    for (const x of [-6, 6]) for (const s of [-1, 1]) { const w = k.cyl(car, 0.45, 0.45, 0.2, '#222', x, 0.45, s * 1.2, 10); w.rotation.x = Math.PI / 2; w.position.y = 0.45; }
  }
  train.position.set(-200, 0.3, RAIL_Z); scene.add(train);
  return { hits, train, doors };
}
