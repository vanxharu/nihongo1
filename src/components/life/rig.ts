import * as THREE from 'three';
import type { LifePlace } from '../../data/lifeStory';
import type { Kit } from './life3d';
import type { HairStyle } from './lifeWardrobe';

// Low-poly people with real proportions (~1.7 m): jointed hips/knees/shoulders/elbows/neck,
// outfits by profession, and procedural animation (walk, run, sit, kneel, bow, talk, work) blended per joint.

type Outfit = 'winter' | 'casual' | 'suit' | 'work' | 'cardigan' | 'coat' | 'uniform' | 'samue' | 'miko' | 'yukata' | 'happi' | 'apron' | 'blouse';
/** scale: height relative to 1.70 m; girth: build (1 = average). The rest of the extras are things the player can wear. */
export interface Look {
  outfit: Outfit; top: string; bottom: string; shoes?: string; hair: string; style: HairStyle; skin?: string;
  female?: boolean; old?: boolean; glasses?: boolean; hat?: 'helmet' | 'cap' | 'band' | 'beanie' | 'straw'; hatColor?: string; accent?: string; long?: boolean; umbrella?: string;
  scale?: number; girth?: number; short?: boolean; skirt?: boolean; collar?: boolean; hood?: boolean; stripes?: boolean; mask?: boolean; scarf?: string; bag?: string;
}

const SKIN = '#e3b48f';
const BASE: Record<string, Look> = {
  me: { outfit: 'casual', top: '#3b4a5e', bottom: '#2f3d55', hair: '#1c1a19', style: 'short', long: true },
  tanaka: { outfit: 'suit', top: '#2c3646', bottom: '#2c3646', hair: '#1c1a19', style: 'short', glasses: true, accent: '#7a2e2e', long: true },
  kanri: { outfit: 'cardigan', top: '#6b7f5a', bottom: '#5c5148', hair: '#9b9690', style: 'bun', female: true, old: true },
  yamamoto: { outfit: 'casual', top: '#7a6a52', bottom: '#3a3a3a', hair: '#26221f', style: 'short' },
  sato: { outfit: 'casual', top: '#c9b8a6', bottom: '#3f4c63', hair: '#4a3125', style: 'pony', female: true, long: true },
  tenin: { outfit: 'apron', top: '#e9e4da', bottom: '#2f3540', hair: '#3a2a20', style: 'bob', female: true, accent: '#3f7a52' },
  fukuten: { outfit: 'blouse', top: '#e8e2d6', bottom: '#2f3540', hair: '#5a3a2a', style: 'pony', female: true, long: true },
  biyoshi: { outfit: 'apron', top: '#2b2b2b', bottom: '#2b2b2b', hair: '#a9793f', style: 'spiky', accent: '#3a3a3a', long: true },
  tonari: { outfit: 'cardigan', top: '#8a5a4a', bottom: '#4a4540', hair: '#c8c4be', style: 'thin', female: true, old: true },
  shokuin: { outfit: 'suit', top: '#f1f1ee', bottom: '#3b3f46', hair: '#1c1a19', style: 'short', glasses: true, accent: '#3b5b8a' },
  isha: { outfit: 'coat', top: '#f4f4f2', bottom: '#4b5563', hair: '#2a2622', style: 'short', glasses: true, long: true },
  ekiin: { outfit: 'uniform', top: '#1f2b46', bottom: '#1f2b46', hair: '#1c1a19', style: 'short', hat: 'cap', long: true },
  kyokuin: { outfit: 'uniform', top: '#4b6a8f', bottom: '#2f3540', hair: '#2a2420', style: 'bun', female: true },
  tencho: { outfit: 'samue', top: '#2b3445', bottom: '#2b3445', hair: '#1c1a19', style: 'short', hat: 'band', long: true },
  miko: { outfit: 'miko', top: '#f6f5f1', bottom: '#b3262a', hair: '#141414', style: 'long', female: true, long: true },
  sensei: { outfit: 'blouse', top: '#b46d7a', bottom: '#4d4a5c', hair: '#5a3a2a', style: 'long', female: true, long: true },
  senpai: { outfit: 'casual', top: '#0f766e', bottom: '#33404f', hair: '#1c1a19', style: 'short' },
  shacho: { outfit: 'suit', top: '#4a4e57', bottom: '#4a4e57', hair: '#a7a39c', style: 'thin', old: true, accent: '#2b4a7a', long: true },
};
const WORK: Partial<Look> = { outfit: 'work', top: '#8ea0ad', bottom: '#8ea0ad', hat: 'helmet', long: true };
/** Work gear per workplace: chest waders in the lotus pond, apron in the greenhouse, white hygiene coat at the fish plant, tobi wear + helmet on site. */
const GEAR: Partial<Record<LifePlace, Partial<Look>>> = {
  factory: WORK,
  renkon: { outfit: 'work', top: '#3e5a3a', bottom: '#3e5a3a', shoes: '#2a3a28', hat: 'cap', long: true },
  ichigo: { outfit: 'apron', top: '#f1ede4', bottom: '#4b5563', accent: '#d62839', hat: 'cap', long: true },
  suisan: { outfit: 'coat', top: '#f5f6f7', bottom: '#f5f6f7', shoes: '#f2f2f2', hat: 'cap', long: true },
  genba: { outfit: 'work', top: '#7a7f5a', bottom: '#5a5f3e', hat: 'helmet', long: true },
};

/** Clothes depend on where the person is (factory gear at work, yukata at the festival, plain clothes at the izakaya…). */
/** Outdoors the weather dresses people: a coat and scarf in winter, an umbrella in rain / snow. */
export type Env = { season?: 'spring' | 'summer' | 'autumn' | 'winter'; weather?: 'clear' | 'rain' | 'snow' };
export function dressFor(l: Look, env: Env = {}, seed = 0): Look {
  let out = l;
  if (env.season === 'winter' && (l.outfit === 'casual' || l.outfit === 'suit')) out = { ...out, outfit: 'winter', top: ['#3b3f46', '#5a4a3a', '#2f4058', '#6b3a3a'][seed % 4], long: true };
  if (env.weather === 'rain' || env.weather === 'snow') out = { ...out, umbrella: ['#2f6fb0', '#c0392b', '#e8e6e1', '#3a3a3a', '#5aa06a'][seed % 5] };
  return out;
}
export const isFemale = (who: string) => !!BASE[who]?.female;
/** mine: the player's own body and clothes (from the wardrobe); work gear still goes over it at the workplaces. */
export function lookFor(who: string, place: LifePlace | 'town', env?: Env, mine?: Look): Look {
  if (who === 'me' && mine) {
    const gear = place !== 'town' ? GEAR[place] : undefined;
    const l: Look = gear ? { ...mine, ...gear, scarf: '', bag: undefined, short: false, skirt: false, hood: false, collar: false, stripes: false, hatColor: undefined } : mine;
    return env && (place === 'town' || place === 'shrine') && (env.weather === 'rain' || env.weather === 'snow') ? { ...l, umbrella: '#2f6fb0' } : l;
  }
  if (env && (place === 'town' || place === 'shrine') && !(place === 'shrine' && ['sato', 'tenin', 'miko'].includes(who))) return dressFor(lookFor(who, place), env, who.length);
  const b = BASE[who] || { ...BASE.me, top: '#6b7280' };
  if (place !== 'town' && GEAR[place] && ['me', 'yamamoto', 'sato', 'senpai'].includes(who)) return { ...b, ...GEAR[place] };
  if (place === 'shrine' && who === 'sato') return { ...b, outfit: 'yukata', top: '#2f4a7a', bottom: '#2f4a7a', accent: '#e8c35a', long: true };
  if (place === 'shrine' && who === 'tenin') return { ...b, outfit: 'happi', top: '#b03a2e', hat: 'band' };
  if (place === 'super' && who === 'tenin') return { ...b, accent: '#c2410c' };
  if (place === 'izakaya' && who === 'yamamoto') return { ...b, top: '#5a6b7d' };
  return b;
}

/** Random everyday passer-by. */
export function passerby(seed: number): Look {
  const r = (n: number) => ((seed * 9301 + 49297 * (n + 1)) % 233280) / 233280;
  const tops = ['#4b5563', '#7c6f64', '#365b6d', '#8a6b5a', '#5b6b4a', '#a3a3a3', '#2f3a4a', '#9b8a74'];
  const female = r(1) < 0.5;
  return { outfit: r(2) < 0.25 ? 'suit' : 'casual', top: tops[Math.floor(r(3) * tops.length)], bottom: r(4) < 0.5 ? '#2f3540' : '#55524c', hair: r(5) < 0.2 ? '#a7a39c' : '#221d1a', style: female ? (r(6) < 0.5 ? 'long' : 'bun') : 'short', female, old: r(5) < 0.2, accent: '#6b3a3a', long: r(7) < 0.6 };
}

type Mode = 'idle' | 'walk' | 'run' | 'sit' | 'kneel' | 'work' | 'ride';

/** ママチャリ: the everyday Japanese city bike with a front basket. Front is +z; the seat sits over the rider's hips. */
export function makeBike(k: Kit, color = '#9fb7c9') {
  const g = new THREE.Group(), frame = k.M(color), dark = k.M('#262626'), metal = k.M('#b9bcbf');
  const wheels: THREE.Mesh[] = [];
  for (const z of [-0.75, 0.35]) {
    const w = k.put(g, new THREE.TorusGeometry(0.31, 0.035, 6, 18), dark, 0, 0.33, z); w.rotation.y = Math.PI / 2; wheels.push(w);
    const hub = k.cyl(w, 0.03, 0.03, 0.08, metal, 0, 0, 0, 6); hub.rotation.x = Math.PI / 2; hub.position.y = 0;
    for (let i = 0; i < 3; i++) { const sp = k.box(w, 0.6, 0.012, 0.012, metal, 0, 0, 0); sp.position.y = 0; sp.rotation.z = (i * Math.PI) / 3; } // spokes (turn with the wheel)
  }
  const bar = (len: number, x: number, y: number, z: number, rx: number) => { const b = k.cyl(g, 0.025, 0.025, len, frame, x, 0, z, 6); b.position.y = y; b.geometry.translate(0, -len / 2, 0); b.rotation.x = rx; return b; };
  bar(0.62, 0, 0.82, -0.12, 0.25);   // seat tube
  bar(0.85, 0, 0.36, -0.08, -1.45);  // low step-through tube to the front fork
  bar(0.62, 0, 0.98, 0.42, 0.25);    // fork / head tube
  bar(0.5, 0, 0.36, -0.08, 1.75);    // chain stay to the rear axle
  k.box(g, 0.14, 0.05, 0.24, dark, 0, 0.84, -0.2);          // saddle
  k.box(g, 0.56, 0.03, 0.03, metal, 0, 1.0, 0.3);           // handlebar
  k.box(g, 0.32, 0.2, 0.26, k.M('#c9ccce'), 0, 0.78, 0.6);  // front basket
  k.box(g, 0.2, 0.03, 0.4, metal, 0, 0.66, -0.75);          // rear rack
  k.box(g, 0.12, 0.08, 0.04, k.M('#fff3c4', 0.25), 0, 0.8, 0.5); // lamp
  g.traverse(o => { o.castShadow = true; });
  g.position.z = 0.2;
  g.userData.wheels = wheels;
  return g;
}
const J = ['spine', 'neck', 'head', 'shL', 'shR', 'elL', 'elR', 'hipL', 'hipR', 'knL', 'knR'] as const;
type JointName = typeof J[number];

export class Person {
  root = new THREE.Group();
  private hips = new THREE.Group();
  private j = {} as Record<JointName, THREE.Group>;
  private mouth!: THREE.Mesh;
  mode: Mode = 'idle';
  seatH = 0.45;
  private phase = 0;
  private bowT = 0;
  private talkUntil = -1;
  private now = 0;
  private heading = 0;
  private path: THREE.Vector3[] = [];
  private speed = 0;
  private bike: THREE.Group | null = null;
  private arrive?: () => void;
  private seed = Math.random() * 10;
  look: Look;

  constructor(kit: Kit, look: Look) { this.look = look; this.build(kit, look); }

  /** (Re)build the body for a look: the wardrobe, the hairdresser and the shop's fitting room call this to change the person in place. */
  build(kit: Kit, look: Look) {
    this.look = look;
    this.root.remove(this.hips); this.hips = new THREE.Group(); this.j = {} as Record<JointName, THREE.Group>;
    const { M, box, cyl, put } = kit, L = look, f = !!L.female;
    const skin = new THREE.MeshStandardMaterial({ color: L.skin || SKIN, roughness: 0.75 }); // smooth: faceted skin reads as stubble
    const top = M(L.top), bot = M(L.bottom), shoe = M(L.shoes || '#1f1d1b'), hair = M(L.hair);
    const g = (parent: THREE.Object3D, x: number, y: number, z: number) => { const o = new THREE.Group(); o.position.set(x, y, z); parent.add(o); return o; };
    const limb = (parent: THREE.Object3D, rt: number, rb: number, len: number, m: THREE.Material, seg = 7) => put(parent, new THREE.CylinderGeometry(rt, rb, len, seg), m, 0, -len / 2, 0);
    this.root.add(this.hips); this.hips.position.y = 0.95;
    const s = L.scale ?? (f ? 0.94 : 1), girth = L.girth ?? 1, bare = L.outfit === 'blouse' || !!L.skirt || !!L.short; this.root.scale.setScalar(s);

    // pelvis + legs
    box(this.hips, f ? 0.34 : 0.32, 0.2, 0.2, bot, 0, -0.15, 0);
    for (const side of [-1, 1] as const) {
      const hip = g(this.hips, side * 0.09, -0.07, 0);
      limb(hip, 0.078, 0.064, 0.43, bot);
      const knee = g(hip, 0, -0.43, 0);
      limb(knee, 0.062, 0.05, 0.41, bare ? skin : bot);
      box(knee, 0.095, 0.07, 0.25, shoe, 0, -0.47, 0.045);
      this.j[side < 0 ? 'hipL' : 'hipR'] = hip; this.j[side < 0 ? 'knL' : 'knR'] = knee;
    }
    // robes / skirts hang from the pelvis
    if (L.outfit === 'miko') cyl(this.hips, 0.19, 0.3, 0.86, bot, 0, -0.9, 0, 9);
    if (L.outfit === 'yukata') cyl(this.hips, 0.18, 0.22, 0.86, top, 0, -0.9, 0, 9);
    if (L.outfit === 'blouse' || L.skirt) cyl(this.hips, 0.17, 0.25, 0.56, bot, 0, -0.62, 0, 9);
    if (L.outfit === 'coat' || L.outfit === 'winter') { const c = cyl(this.hips, 0.19, 0.23, 0.5, top, 0, -0.55, 0, 8); c.scale.z = 0.75; }
    if (L.outfit === 'apron' || L.outfit === 'samue') box(this.hips, 0.32, 0.5, 0.02, M(L.outfit === 'samue' ? '#151515' : L.accent || '#3f7a52'), 0, -0.55, 0.115);

    // torso
    const spine = g(this.hips, 0, 0.04, 0); this.j.spine = spine;
    const torso = put(spine, new THREE.CylinderGeometry(f ? 0.165 : 0.19, f ? 0.15 : 0.155, 0.52, 8), top, 0, 0.26, 0); torso.scale.z = 0.62;
    if (L.outfit === 'suit') { box(spine, 0.08, 0.16, 0.01, M('#f3f3f0'), 0, 0.33, 0.118); box(spine, 0.03, 0.17, 0.012, M(L.accent || '#7a2e2e'), 0, 0.31, 0.124); }
    if (L.outfit === 'work') { box(spine, 0.08, 0.05, 0.01, M('#f3f3f0'), 0.08, 0.38, 0.118); box(spine, 0.34, 0.04, 0.24, M('#5c6b75'), 0, 0.0, 0); }
    if (L.outfit === 'apron') box(spine, 0.3, 0.42, 0.02, M(L.accent || '#3f7a52'), 0, 0.02, 0.115);
    if (L.outfit === 'yukata' || L.outfit === 'miko') { const obi = cyl(spine, 0.17, 0.17, 0.12, M(L.outfit === 'miko' ? '#b3262a' : L.accent || '#e8c35a'), 0, -0.02, 0, 9); obi.scale.z = 0.65; }
    if (L.outfit === 'happi') box(spine, 0.36, 0.06, 0.25, M('#f3f3f0'), 0, 0.02, 0);
    if (L.outfit === 'coat') { const st = put(spine, new THREE.TorusGeometry(0.1, 0.008, 4, 10, Math.PI), M('#222'), 0, 0.44, 0.06); st.rotation.x = Math.PI / 2 + 0.3; }
    if (L.outfit === 'uniform') box(spine, 0.05, 0.03, 0.01, M('#d9b45a'), -0.08, 0.4, 0.118);
    if (L.collar) for (const sx of [-1, 1]) { const c = box(spine, 0.07, 0.035, 0.03, M('#f3f3f0'), sx * 0.045, 0.475, 0.085); c.rotation.z = sx * 0.5; }
    if (L.hood) box(spine, 0.22, 0.17, 0.08, top, 0, 0.36, -0.14);
    if (L.stripes) for (const y of [0.1, 0.22, 0.34]) box(spine, 0.375, 0.04, 0.24, M(L.accent || '#f1f1ee'), 0, y, 0);
    if (L.bag) { box(spine, 0.27, 0.34, 0.13, M(L.bag), 0, 0.1, -0.18); for (const sx of [-1, 1]) box(spine, 0.035, 0.36, 0.25, M(L.bag), sx * 0.13, 0.12, -0.02); }

    // arms
    for (const side of [-1, 1] as const) {
      const sh = g(spine, side * (f ? 0.185 : 0.215), 0.47, 0);
      const wide = L.outfit === 'miko' || L.outfit === 'yukata';
      limb(sh, wide ? 0.075 : 0.056, wide ? 0.07 : 0.048, 0.29, top);
      const el = g(sh, 0, -0.29, 0);
      limb(el, wide ? 0.08 : 0.046, wide ? 0.085 : 0.04, 0.26, L.long || wide ? top : skin);
      box(el, 0.06, 0.09, 0.035, skin, 0, -0.33, 0);
      this.j[side < 0 ? 'shL' : 'shR'] = sh; this.j[side < 0 ? 'elL' : 'elR'] = el;
    }

    // neck + head
    const neck = g(spine, 0, 0.5, 0); this.j.neck = neck;
    cyl(neck, 0.05, 0.056, 0.1, skin, 0, 0, 0, 6);
    const head = g(neck, 0, 0.08, 0); this.j.head = head;
    const skull = put(head, new THREE.IcosahedronGeometry(0.108, 3), skin, 0, 0.12, 0); skull.scale.set(0.9, 1.12, 1);
    box(head, 0.026, 0.045, 0.035, new THREE.MeshStandardMaterial({ color: new THREE.Color(L.skin || SKIN).multiplyScalar(0.9), roughness: 0.75 }), 0, 0.085, 0.1);
    for (const sx of [-1, 1]) {
      box(head, 0.03, 0.016, 0.01, M('#2a2420'), sx * 0.038, 0.125, 0.096);
      box(head, 0.036, 0.009, 0.01, hair, sx * 0.038, 0.152, 0.096);
      box(head, 0.022, 0.045, 0.03, skin, sx * 0.1, 0.105, 0);
    }
    this.mouth = box(head, 0.042, 0.009, 0.01, M('#8a4a3a'), 0, 0.048, 0.094);
    if (L.glasses) { for (const sx of [-1, 1]) box(head, 0.045, 0.03, 0.006, M('#3a3a3a', 0, 0.55), sx * 0.04, 0.115, 0.104); box(head, 0.03, 0.006, 0.006, M('#3a3a3a'), 0, 0.128, 0.105); }
    // hair
    if (L.hat !== 'helmet' && L.hat !== 'cap') {
      const buzz = L.style === 'buzz';
      const cap = put(head, new THREE.SphereGeometry(buzz ? 0.111 : 0.118, 9, 6, 0, Math.PI * 2, 0, Math.PI * (L.style === 'thin' ? 0.38 : buzz ? 0.5 : 0.55)), hair, 0, 0.13, -0.008);
      cap.scale.set(buzz ? 0.92 : 0.95, L.style === 'thin' ? 1 : buzz ? 1.1 : 1.12, buzz ? 1.02 : 1.07); cap.rotation.x = -0.18;
    }
    if (L.style === 'bob') box(head, 0.225, 0.15, 0.19, hair, 0, 0.03, -0.035);
    if (L.style === 'spiky' && !L.hat) for (const [x, z] of [[0, 0.03], [-0.05, 0], [0.05, 0], [0, -0.05], [-0.04, 0.05], [0.04, 0.05]]) { const sp = put(head, new THREE.ConeGeometry(0.03, 0.09, 4), hair, x, 0.265, z); sp.rotation.x = 0.25 - z * 4; }
    if (L.mask) box(head, 0.105, 0.07, 0.014, M('#f4f6f7'), 0, 0.02, 0.097);
    if (L.style === 'long') box(head, 0.2, 0.26, 0.06, hair, 0, -0.06, -0.075);
    if (L.style === 'bun') put(head, new THREE.IcosahedronGeometry(0.05, 0), hair, 0, 0.2, -0.1);
    if (L.style === 'pony') { const p = cyl(head, 0.03, 0.02, 0.2, hair, 0, -0.02, -0.12, 6); p.rotation.x = 0.3; }
    if (L.outfit === 'miko') box(head, 0.06, 0.03, 0.02, M('#f6f5f1'), 0, 0.08, -0.115);
    if (L.hat === 'helmet') { const h = put(head, new THREE.SphereGeometry(0.135, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M('#e8e2d0'), 0, 0.13, 0); h.scale.y = 1.05; cyl(head, 0.15, 0.15, 0.012, M('#e8e2d0'), 0, 0.13, 0.01, 10); box(head, 0.06, 0.02, 0.005, M('#2e7d32'), 0, 0.2, 0.128); }
    if (L.hat === 'beanie') { const b = put(head, new THREE.SphereGeometry(0.126, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.52), M(L.hatColor || '#8a3a3a'), 0, 0.135, -0.006); b.scale.y = 1.18; cyl(head, 0.127, 0.127, 0.035, M(L.hatColor || '#8a3a3a'), 0, 0.13, -0.006, 10); put(head, new THREE.IcosahedronGeometry(0.03, 0), M('#f3f3f0'), 0, 0.3, -0.006); }
    if (L.hat === 'straw') { cyl(head, 0.21, 0.21, 0.012, M(L.hatColor || '#d9c08a'), 0, 0.185, 0, 14); cyl(head, 0.11, 0.122, 0.085, M(L.hatColor || '#d9c08a'), 0, 0.19, 0, 12); cyl(head, 0.124, 0.124, 0.02, M('#5a3a2a'), 0, 0.195, 0, 12); }
    if (L.hat === 'cap') { cyl(head, 0.125, 0.12, 0.07, L.hatColor ? M(L.hatColor) : top, 0, 0.19, 0, 10); box(head, 0.13, 0.012, 0.08, M('#151515'), 0, 0.19, 0.11); cyl(head, 0.127, 0.127, 0.015, M('#d9b45a'), 0, 0.2, 0, 10); }
    if (L.hat === 'band') cyl(head, 0.118, 0.118, 0.025, M('#f3f3f0'), 0, 0.17, 0, 10);
    if (L.scarf || (L.outfit === 'winter' && L.scarf === undefined)) { const sc = cyl(spine, 0.11, 0.12, 0.09, M(L.scarf || ['#b03a2e', '#d9b45a', '#e8e6e1'][L.top.length % 3]), 0, 0.46, 0, 9); sc.scale.z = 0.8; if (L.scarf) box(spine, 0.07, 0.2, 0.03, M(L.scarf), 0.07, 0.27, 0.115); } // scarf
    if (L.umbrella) { cyl(spine, 0.012, 0.012, 1.1, M('#2b2b2b'), 0.16, 0.25, 0.12, 4); const u = put(spine, new THREE.ConeGeometry(0.55, 0.3, 8), M(L.umbrella), 0.16, 1.45, 0.12); u.castShadow = true; } // umbrella over the head
    if (L.old) spine.rotation.x = 0.12;
    head.traverse(o => { o.castShadow = false; }); // hair/glasses shadows on the face read as a beard
    // build: wider or slimmer body, the head keeps its size
    if (girth !== 1) { const gz = 1 + (girth - 1) * 1.25; this.hips.scale.set(girth, 1, gz); neck.scale.set(1 / girth, 1, 1 / gz); }
  }

  /** Blend pose targets per joint; call once per frame. */
  update(dt: number, t: number) {
    this.now = t;
    // follow path
    if (this.path.length) {
      const to = this.path[0], d = to.clone().sub(this.root.position); d.y = 0;
      const dist = d.length(), step = this.speed * dt;
      if (dist <= step) { this.root.position.copy(to); this.path.shift(); if (!this.path.length) { this.mode = 'idle'; const cb = this.arrive; this.arrive = undefined; cb?.(); } }
      else { this.root.position.addScaledVector(d.normalize(), step); this.heading = Math.atan2(d.x, d.z); this.phase += (step / (this.mode === 'run' ? 2.3 : this.mode === 'ride' ? 3.2 : 1.35)) * Math.PI * 2; if (this.bike) for (const w of this.bike.userData.wheels) w.rotation.z -= step / 0.33; }
    }
    // turn smoothly toward heading
    let dy = this.heading - this.root.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.root.rotation.y += dy * (1 - Math.exp(-dt * 10));

    const T: Record<JointName, number> = { spine: 0, neck: 0, head: 0, shL: 0, shR: 0, elL: -0.12, elR: -0.12, hipL: 0, hipR: 0, knL: 0, knR: 0 };
    let hipsY = 0.95, twist = 0, headY = 0;
    const ph = this.phase, run = this.mode === 'run';
    switch (this.bike && this.mode === 'idle' ? 'ride' : this.mode) {
      case 'walk': case 'run': {
        const a = run ? 0.85 : 0.5, kn = run ? 1.5 : 0.85;
        T.hipL = -Math.sin(ph) * a; T.hipR = Math.sin(ph) * a;
        T.knL = kn * Math.max(0, Math.cos(ph)) + 0.08; T.knR = kn * Math.max(0, -Math.cos(ph)) + 0.08;
        T.shL = Math.sin(ph) * a * 0.75; T.shR = -Math.sin(ph) * a * 0.75;
        T.elL = T.elR = run ? -1.35 : -0.25;
        T.spine = run ? 0.16 : 0.03; twist = Math.sin(ph) * (run ? 0.12 : 0.07);
        hipsY = 0.95 - (run ? 0.05 : 0.02) + Math.abs(Math.cos(ph)) * (run ? 0.06 : 0.03);
        break;
      }
      case 'sit': hipsY = this.seatH + 0.14; T.hipL = T.hipR = -1.5; T.knL = T.knR = 1.5; T.shL = T.shR = -0.35; T.elL = T.elR = -0.95; T.spine = 0.04; break;
      case 'ride': { // seated on the saddle, pedalling, hands on the bar
        const p = this.mode === 'ride' ? Math.sin(ph) : 0.6;
        hipsY = 0.97; T.spine = 0.28; T.head = -0.2;
        T.hipL = -0.95 - 0.35 * p; T.hipR = -0.95 + 0.35 * p; T.knL = 1.05 + 0.5 * p; T.knR = 1.05 - 0.5 * p;
        T.shL = T.shR = -0.95; T.elL = T.elR = -0.25;
        break;
      }
      case 'kneel': hipsY = 0.36; T.hipL = T.hipR = -1.4; T.knL = T.knR = 2.75; T.shL = T.shR = -0.3; T.elL = T.elR = -0.9; T.spine = 0.02; break;
      case 'work': T.shL = -0.95 + Math.sin(t * 4 + this.seed) * 0.18; T.shR = -0.95 - Math.sin(t * 4 + this.seed) * 0.18; T.elL = T.elR = -0.75; T.head = 0.35; T.spine = 0.12; break;
      default: T.spine = Math.sin(t * 1.5 + this.seed) * 0.015; headY = Math.sin(t * 0.35 + this.seed) * 0.35 * Math.max(0, Math.sin(t * 0.13 + this.seed)); T.shL = 0.04; T.shR = 0.04;
    }
    if (this.look.old) T.spine += 0.12;
    // bow (お辞儀): bend at the hips, arms straight along the body
    if (this.bowT > 0) {
      this.bowT = Math.max(0, this.bowT - dt);
      const k = Math.sin(Math.PI * (1 - this.bowT / 1.1));
      T.spine += 0.6 * k; T.head += 0.15 * k; if (this.mode === 'idle') { T.shL = T.shR = 0.05; T.elL = T.elR = -0.05; }
    }
    // talking: nodding head, moving mouth, one hand gesturing (when not walking)
    const talking = t < this.talkUntil;
    if (talking) {
      T.head += Math.sin(t * 6.5) * 0.05 - 0.02;
      if (this.mode === 'idle' || this.mode === 'sit' || this.mode === 'kneel') { T.shR = -0.5 + Math.sin(t * 2.6) * 0.15; T.elR = -1.15 + Math.sin(t * 3.3) * 0.2; }
    }
    this.mouth.scale.y = talking ? 1 + 3.5 * Math.abs(Math.sin(t * 15)) : 1;

    const k = 1 - Math.exp(-dt * (this.mode === 'walk' || this.mode === 'run' || this.mode === 'ride' ? 22 : 8));
    for (const n of J) this.j[n].rotation.x += (T[n] - this.j[n].rotation.x) * k;
    this.j.spine.rotation.y += (twist - this.j.spine.rotation.y) * k;
    this.j.head.rotation.y += (headY - this.j.head.rotation.y) * k * 0.5;
    this.hips.position.y += (hipsY - this.hips.position.y) * k;
  }

  /** Walk (or run, for long trips) through world points; `then` fires on arrival. */
  go(points: THREE.Vector3[], then?: () => void, speed?: number) {
    if (!points.length) { then?.(); return; }
    let len = 0; points.reduce((a, b) => (len += a.distanceTo(b), b), this.root.position);
    const run = speed === undefined && len > 30;
    this.root.position.y = 0; this.path = points.map(p => p.clone().setY(0)); this.arrive = then;
    this.speed = speed ?? (this.bike ? 6.5 : run ? 7.5 : 2.6); this.mode = this.bike ? 'ride' : run ? 'run' : 'walk';
  }
  /** Get on (a bike model from makeBike) or off (null) the bicycle. */
  mount(bike: THREE.Group | null) { if (this.bike) this.root.remove(this.bike); this.bike = bike; if (bike) { bike.position.set(0, 0, 0.2); bike.rotation.set(0, 0, 0); this.root.add(bike); } }
  get riding() { return !!this.bike; }
  stop() { this.path = []; this.arrive = undefined; if (this.mode === 'walk' || this.mode === 'run' || this.mode === 'ride') this.mode = 'idle'; }
  get moving() { return this.path.length > 0; }
  face(x: number, z: number) { this.heading = Math.atan2(x - this.root.position.x, z - this.root.position.z); }
  setHeading(ry: number) { this.heading = ry; this.root.rotation.y = ry; }
  bow() { this.bowT = 1.1; }
  talk(seconds: number) { this.talkUntil = this.now + seconds; }
  sit(h: number, floor = false) { this.stop(); this.seatH = h; this.mode = floor ? 'kneel' : 'sit'; }
  get headY() { return this.mode === 'sit' ? this.seatH + 0.85 : this.mode === 'kneel' ? 1.05 : 1.62; }
}
