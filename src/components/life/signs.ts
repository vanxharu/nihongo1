import * as THREE from 'three';
import type { Kit } from './life3d';
import type { LifePlace } from '../../data/lifeStory';
import { RAIL_Z, ROADS, ROAD_HALF } from './townLayout';

// Signs of a Japanese town: shop signboards (看板: light boxes, projecting 袖看板, pole signs, standing boards),
// road signs (道路標識) and street furniture plates. Every sign can be tapped to learn its reading and meaning:
// a sign leaves a marker in the scene graph, collectSignHits() turns the markers into click targets.

type G = THREE.Object3D;
export { SIGN_INFO, signInfo, type SignInfo } from './signData';

/** Leaves a click marker for a sign of w × h facing +z at (x, y, z) in `p`; `double` = readable from behind too. */
export function signMark(p: G, text: string, w: number, h: number, x = 0, y = 0, z = 0, ry = 0, double = false) {
  const o = new THREE.Object3D(); o.position.set(x, y, z); o.rotation.y = ry; o.userData.signMark = { text, w, h, double }; p.add(o);
}
/** Invisible click boxes (userData.sign = text) for every marker under `root`. Call once the scene is laid out. */
export function collectSignHits(root: THREE.Object3D, scene: THREE.Scene) {
  root.updateMatrixWorld(true);
  const hits: THREE.Mesh[] = [];
  root.traverse(o => {
    const s = o.userData.signMark as { text: string; w: number; h: number; double: boolean } | undefined; if (!s) return;
    const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(s.w, 0.5), Math.max(s.h, 0.5), 0.35));
    o.matrixWorld.decompose(m.position, m.quaternion, m.scale); m.visible = false; m.userData.sign = s.text; m.userData.double = s.double; m.userData.keep = true;
    scene.add(m); hits.push(m);
  });
  return hits;
}
const facing = new THREE.Vector3();
/** The sign under the pointer, if its face is turned towards the camera (a sign seen from behind is not readable). */
export function pickSign(ray: THREE.Raycaster, hits: THREE.Object3D[]): { text: string; distance: number } | null {
  for (const h of ray.intersectObjects(hits, false)) {
    if (h.object.userData.double || facing.set(0, 0, 1).applyQuaternion(h.object.quaternion).dot(ray.ray.direction) < -0.15) return { text: h.object.userData.sign, distance: h.distance };
  }
  return null;
}

const FRAME = '#33373d', POLE = '#8b8d8f';
interface KanbanOpt { ry?: number; double?: boolean; frame?: string }
/** A real signboard: framed light box with the text on its face (centre at x, y, z; faces +z). Lit at night. */
export function kanban(k: Kit, p: G, s: string, w: number, h: number, x: number, y: number, z: number, bg = '#f4f1ea', fg = '#2b2b2b', vertical = false, opt: KanbanOpt = {}) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = opt.ry || 0; p.add(g);
  const depth = 0.16;
  k.box(g, w + 0.14, h + 0.14, depth, opt.frame || FRAME, 0, -(h + 0.14) / 2, 0);
  const face = k.text(s, bg, fg, vertical ? { vertical: true, w: 128, h: 512, glow: 0.18 } : { w: 512, h: Math.max(64, Math.round(512 * h / w)), glow: 0.18 });
  face.userData.lit = true;
  k.panel(g, w, h, face, 0, 0, depth / 2 + 0.006);
  if (opt.double) k.panel(g, w, h, face, 0, 0, -depth / 2 - 0.006, Math.PI);
  signMark(g, s, w + 0.14, h + 0.14, 0, 0, 0, 0, !!opt.double);
  return g;
}
/** 袖看板: vertical sign sticking out of the facade at (x, z = facade), readable from both ways along the street. */
export function sode(k: Kit, p: G, s: string, x: number, y: number, z: number, h = 2.2, bg = '#ffffff', fg = '#1f2937') {
  for (const dy of [h / 2 - 0.15, -h / 2 + 0.15]) k.box(p, 0.06, 0.06, 0.5, FRAME, x, y + dy, z + 0.2);
  return kanban(k, p, s, 0.55, h, x, y, z + 0.75, bg, fg, true, { ry: Math.PI / 2, double: true });
}
/** Pole sign by the street: readable from both ways along the street. */
export function poleSign(k: Kit, p: G, s: string, x: number, z: number, H: number, w: number, h: number, bg = '#ffffff', fg = '#1f2937') {
  k.cyl(p, 0.09, 0.12, H - h, POLE, x, 0, z, 8);
  return kanban(k, p, s, w, h, x, H - h / 2, z, bg, fg, false, { ry: Math.PI / 2, double: true });
}
/** Standing board on two posts (bottom edge at `y0`). */
export function standBoard(k: Kit, p: G, s: string, x: number, z: number, w: number, h: number, bg = '#ffffff', fg = '#1f2937', y0 = 0.9, ry = 0) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; p.add(g);
  for (const dx of [-w / 2 + 0.08, w / 2 - 0.08]) k.cyl(g, 0.04, 0.04, y0 + h, POLE, dx, 0, -0.1, 6);
  return kanban(k, g, s, w, h, 0, y0 + h / 2, 0, bg, fg);
}
/** 幟 (nobori): tall narrow banner flag on a pole. */
export function nobori(k: Kit, p: G, s: string, x: number, z: number, bg = '#d62839', fg = '#ffffff') {
  k.cyl(p, 0.03, 0.03, 3, '#d9d9d6', x, 0, z, 5); k.box(p, 0.06, 0.06, 0.06, '#555', x, 0, z);
  const face = k.text(s, bg, fg, { vertical: true, w: 128, h: 512 });
  k.panel(p, 0.55, 2, face, x + 0.3, 1.9, z); k.panel(p, 0.55, 2, face, x + 0.3, 1.9, z - 0.005, Math.PI);
  signMark(p, s, 0.6, 2, x + 0.3, 1.9, z, 0, true);
}

/** Extra signs around each place (building frame: footprint w × d, front = +z, door from ENTRY). */
export function placeSigns(k: Kit, p: G, id: LifePlace, w: number, d: number, h: number) {
  const f = d / 2, plate = (s: string, pw: number, ph: number, x: number, y: number, bg = '#ffffff', fg = '#1f2937') => kanban(k, p, s, pw, ph, x, y, f + 0.09, bg, fg);
  switch (id) {
    case 'konbini':
      poleSign(k, p, 'コンビニ  24h', -w / 2 + 2, f + 1.3, 6, 2.6, 1.1, '#ffffff', '#2f5f9a');
      plate('ATM', 1, 0.45, -w / 2 + 1.1, 2.55, '#1f5fa8', '#ffffff'); plate('お酒・たばこ', 1.7, 0.45, w / 2 - 2.6, 2.55, '#ffffff', '#b03a2e');
      sode(k, p, '24時間営業', w / 2 - 0.3, 3.2, f, 2.2, '#2f5f9a', '#ffffff');
      break;
    case 'izakaya': sode(k, p, '営業中', w / 2 - 0.5, 2.6, f, 1.5, '#b03a2e', '#ffffff'); nobori(k, p, '生ビール', w / 2 + 0.3, f + 1.4, '#f2c230', '#1b1b1b'); break;
    case 'cityhall': plate('受付 8:30〜17:15', 2.6, 0.5, -3.6, 1.7); standBoard(k, p, '避難場所\n市役所', -w / 2 + 1.6, f + 1.3, 1.8, 1, '#1f7a4a', '#ffffff', 1.4); plate('駐輪場', 1.3, 0.45, w / 2 - 1.4, 1.5, '#1f5fa8', '#ffffff'); break;
    case 'post': plate('ゆうちょ銀行 ATM', 2.4, 0.5, -w / 2 + 1.5, 2.6, '#1f7a4a', '#ffffff'); sode(k, p, '郵便局', w / 2 - 0.4, 3.1, f, 1.8, '#b03a2e', '#ffffff'); break;
    case 'clinic': sode(k, p, '内科', -w / 2 + 0.4, 3.4, f, 1.4, '#2e6b4a', '#ffffff'); plate('診療時間\n9:00〜12:00\n15:00〜18:00', 1.5, 1.1, w / 2 - 1.3, 1.7); plate('休診日 木・日', 1.5, 0.4, w / 2 - 1.3, 0.85, '#fff5c2', '#b03a2e'); break;
    case 'super':
      poleSign(k, p, 'P 駐車場', w / 2 + 0.3, f + 1.3, 5.5, 2.2, 1, '#1f5fa8', '#ffffff');
      plate('営業時間\n9:00〜21:00', 1.7, 0.9, -w / 2 + 1.4, 1.9); plate('駐輪場', 1.3, 0.45, w / 2 - 1.2, 1.5, '#1f5fa8', '#ffffff');
      for (const x of [-4.6, -3.4]) nobori(k, p, '本日特売', x, f + 1.6);
      break;
    case 'school': plate('入口', 0.9, 0.45, -2.2, 2.3, '#1f7a4a', '#ffffff'); break;
    case 'factory': plate('関係者以外\n立入禁止', 1.6, 0.8, 6.2, 1.7, '#ffffff', '#b03a2e'); plate('受付', 0.9, 0.4, 4, 2.65, '#1f3b6b', '#ffffff'); break;
    case 'station': plate('きっぷうりば', 2.2, 0.5, -5, 2.6, '#1f7a4a', '#ffffff'); standBoard(k, p, 'バスのりば', w / 2 - 1.6, f + 1.3, 1.8, 0.6, '#1f5fa8', '#ffffff', 1.7); standBoard(k, p, 'タクシーのりば', -w / 2 + 3.4, f + 1.3, 2.2, 0.6, '#f2c230', '#1b1b1b', 1.7); break;
    case 'airport': standBoard(k, p, 'タクシーのりば', w / 2 - 3, f + 1.3, 2.4, 0.7, '#f2c230', '#1b1b1b', 1.8); standBoard(k, p, 'バスのりば', -w / 2 + 3, f + 1.3, 2, 0.7, '#1f5fa8', '#ffffff', 1.8); break;
    case 'dorm': standBoard(k, p, 'ゴミ置き場', w / 2 - 1.2, f + 1.3, 1.5, 0.5, '#ffffff', '#1f7a4a', 0.9); plate('駐輪場', 1.3, 0.45, w / 2 - 3, 1.5, '#1f5fa8', '#ffffff'); break;
    case 'renkon': standBoard(k, p, '足元注意', -w / 2 + 2, f + 0.4, 1.5, 0.55, '#f6c700', '#1b1b1b'); break;
    case 'ichigo': standBoard(k, p, '直売所', 0.5, f + 1.3, 1.4, 0.6, '#ffffff', '#d62839', 1.2); break;
    case 'suisan': plate('搬入口', 1.4, 0.5, 4.5, 3.2, '#1f4f8a', '#ffffff'); plate('土足厳禁', 1.3, 0.45, -5.6, 1.8, '#ffffff', '#b03a2e'); break;
    case 'genba': kanban(k, p, '立入禁止', 1.6, 0.6, 4.2, 1.6, f + 3.34, '#ffffff', '#b03a2e'); kanban(k, p, '頭上注意', 1.6, 0.6, 6.4, 1.6, f + 3.34, '#f6c700', '#1b1b1b'); break; // on the site fence
    case 'fukuya': plate('営業時間\n10:00〜20:00', 1.6, 0.8, w / 2 - 1.1, 3.4); nobori(k, p, 'セール', -w / 2 + 0.2, f + 1.4, '#d62839', '#ffffff'); break;
    case 'biyoin': plate('カット 3,200円\nカラー 4,800円', 1.9, 0.8, -1.9, 3.05, '#ffffff', '#2b2b2b'); standBoard(k, p, '予約優先', -w / 2 + 1, f + 1.3, 1.3, 0.5, '#2b2b2b', '#ffffff', 0.6); break;
    default: break;
  }
}

// ── road signs ─────────────────────────────────────────────────────────
type Draw = (g: CanvasRenderingContext2D) => void;
const plates = new WeakMap<Kit, Map<string, [THREE.Material, THREE.Material]>>();
/** Sign plate cut to a shape: [front, grey back] materials drawn on a 256² canvas. */
function shaped(k: Kit, key: string, path: Draw, face: Draw) {
  let map = plates.get(k); if (!map) plates.set(k, map = new Map());
  const hit = map.get(key); if (hit) return hit;
  const make = (draw: Draw, glow: number) => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
    g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle'; draw(g);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.5, roughness: 0.7, emissive: glow ? '#ffffff' : '#000', emissiveMap: glow ? t : null, emissiveIntensity: glow });
    if (glow) m.userData.lit = true;
    return m;
  };
  const pair: [THREE.Material, THREE.Material] = [make(g => { path(g); g.save(); g.clip(); face(g); g.restore(); }, 0.1), make(g => { path(g); g.fillStyle = '#9ea3a8'; g.fill(); }, 0)];
  map.set(key, pair); return pair;
}
const poly = (pts: [number, number][]): Draw => g => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
const circle: Draw = g => { g.beginPath(); g.arc(128, 128, 122, 0, Math.PI * 2); g.closePath(); };
const TRI = poly([[128, 246], [6, 22], [250, 22]]), DIAMOND = poly([[128, 6], [250, 128], [128, 250], [6, 128]]), PENTA = poly([[128, 6], [250, 92], [250, 250], [6, 250], [6, 92]]);
const fill = (g: CanvasRenderingContext2D, c: string) => { g.fillStyle = c; g.fillRect(0, 0, 256, 256); };
const word = (g: CanvasRenderingContext2D, s: string, c: string, size: number, y: number) => { g.fillStyle = c; g.font = `900 ${size}px 'Noto Sans JP','Hiragino Sans',sans-serif`; g.fillText(s, 128, y, 236); };
const RED = '#d7262b', BLUE = '#1c3f94';
const SHAPES: Record<string, [Draw, Draw]> = {
  '止まれ': [TRI, g => { fill(g, RED); g.strokeStyle = '#fff'; g.lineWidth = 12; poly([[128, 222], [30, 36], [226, 36]])(g); g.stroke(); word(g, '止まれ', '#fff', 60, 92); }],
  '徐行': [TRI, g => { fill(g, '#fff'); g.strokeStyle = RED; g.lineWidth = 34; TRI(g); g.stroke(); word(g, '徐行', BLUE, 62, 96); }],
  '最高速度 40': [circle, g => { fill(g, '#fff'); g.strokeStyle = RED; g.lineWidth = 34; g.beginPath(); g.arc(128, 128, 105, 0, Math.PI * 2); g.stroke(); word(g, '40', BLUE, 112, 136); }],
  '駐車禁止': [circle, g => { fill(g, BLUE); g.strokeStyle = RED; g.lineWidth = 30; g.beginPath(); g.arc(128, 128, 107, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.moveTo(52, 52); g.lineTo(204, 204); g.stroke(); }],
  '横断歩道': [PENTA, g => {
    fill(g, '#1556a8'); g.fillStyle = '#fff'; poly([[128, 44], [226, 222], [30, 222]])(g); g.fill();
    g.fillStyle = '#1556a8'; g.beginPath(); g.arc(128, 104, 13, 0, Math.PI * 2); g.fill(); // walker
    g.strokeStyle = '#1556a8'; g.lineWidth = 12; g.lineCap = 'round';
    for (const [a, b, c, d] of [[128, 120, 124, 164], [124, 164, 104, 204], [124, 164, 150, 204], [126, 134, 100, 152], [126, 134, 154, 148]]) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
  }],
  '踏切あり': [DIAMOND, g => { fill(g, '#f6c700'); g.strokeStyle = '#1b1b1b'; g.lineWidth = 12; poly([[128, 22], [234, 128], [128, 234], [22, 128]])(g); g.stroke(); word(g, '踏切', '#1b1b1b', 70, 132); }],
  '学校あり': [DIAMOND, g => { fill(g, '#f6c700'); g.strokeStyle = '#1b1b1b'; g.lineWidth = 12; poly([[128, 22], [234, 128], [128, 234], [22, 128]])(g); g.stroke(); word(g, '学校', '#1b1b1b', 70, 132); }],
  'バス停': [circle, g => { fill(g, '#fff'); g.strokeStyle = '#e5762b'; g.lineWidth = 30; g.beginPath(); g.arc(128, 128, 107, 0, Math.PI * 2); g.stroke(); word(g, 'バス停', '#1b1b1b', 56, 132); }],
};
type Plate = string | { text: string; w: number; h: number; bg: string; fg: string };
/** A sign post at (x, z) facing `ry`: plates stacked from the top (named shapes or text plates). */
function post(k: Kit, p: G, x: number, z: number, ry: number, list: Plate[], H = 3.1, size = 0.95) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; p.add(g);
  k.cyl(g, 0.045, 0.045, H, '#c9c9c9', 0, 0, 0, 6);
  let top = H - 0.02;
  for (const it of list) {
    if (typeof it === 'string') {
      const [front, back] = shaped(k, it, ...SHAPES[it]);
      k.panel(g, size, size, front, 0, top - size / 2, 0.055); k.panel(g, size, size, back, 0, top - size / 2, 0.035, Math.PI);
      signMark(g, it, size, size, 0, top - size / 2, 0.06); top -= size + 0.06;
    } else {
      const m = k.text(it.text, it.bg, it.fg, { w: 512, h: Math.max(64, Math.round(512 * it.h / it.w)), glow: 0.1 }); m.userData.lit = true;
      k.box(g, it.w, it.h, 0.03, '#9ea3a8', 0, top - it.h, 0.035); k.panel(g, it.w, it.h, m, 0, top - it.h / 2, 0.056);
      signMark(g, it.text, it.w, it.h, 0, top - it.h / 2, 0.06); top -= it.h + 0.06;
    }
  }
}
const STREET_H: Record<number, string> = { [-40]: '北通り', 0: '中央通り', 40: '駅前通り' };
const STREET_V: Record<number, string> = { [-45]: '西通り', 0: '本町通り', 45: '東通り' };
const name = (s: string): Plate => ({ text: s, w: 1.5, h: 0.4, bg: '#1556a8', fg: '#ffffff' });
const aux = (s: string): Plate => ({ text: s, w: 1.1, h: 0.36, bg: '#ffffff', fg: '#1b1b1b' });

/** Road signs of the whole town, in world coordinates (cars keep left: a driver's signs stand on the left side). */
export function roadSigns(k: Kit, p: G) {
  const o = ROAD_HALF + 0.9;
  for (const z of ROADS.h) for (const x of ROADS.v) {
    // side streets (north–south) stop at the east–west streets
    post(k, p, x + o, z - o, Math.PI, ['止まれ', name(STREET_V[x])]);
    post(k, p, x - o, z + o, 0, ['止まれ', name(STREET_V[x])]);
    post(k, p, x - o, z - o, -Math.PI / 2, ['横断歩道', name(STREET_H[z])]);
    post(k, p, x + o, z + o, Math.PI / 2, ['横断歩道', name(STREET_H[z])]);
  }
  for (const z of ROADS.h) {
    post(k, p, -9, z - o, -Math.PI / 2, ['最高速度 40', '駐車禁止']);
    post(k, p, 7, z + o, Math.PI / 2, ['最高速度 40', '駐車禁止']);
  }
  // school zone, shrine approach, level crossings
  post(k, p, -39.5, -40 + o, Math.PI / 2, ['学校あり', aux('通学路')]);
  post(k, p, -34, 40 - o, -Math.PI / 2, ['徐行']);
  for (const x of ROADS.v) post(k, p, x + o, RAIL_Z - 7, Math.PI, ['踏切あり', aux('踏切注意')]);
  // bus stops
  post(k, p, 30.8, -o, 0, ['バス停', aux('市役所前')], 2.6, 0.8);
  post(k, p, 33.5, 40 + o, Math.PI, ['バス停', aux('みどり駅前')], 2.6, 0.8);
  // blue guide boards at the edges of town
  for (const [s, x, z, ry] of [['みどり駅 →\n市役所 ↑\n空港 ←', -60, -o - 0.8, -Math.PI / 2], ['工業団地 →\n空港 ↑\nみどり駅 ←', 58, -o - 0.8, Math.PI / 2]] as const) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; p.add(g);
    for (const dx of [-1.2, 1.2]) k.cyl(g, 0.07, 0.07, 5.4, '#c9c9c9', dx, 0, -0.1, 6);
    kanban(k, g, s, 3.4, 1.9, 0, 4.4, 0, '#1556a8', '#ffffff', false, { frame: '#e9e9e4' });
  }
}
