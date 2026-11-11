import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

// Quaternius (CC0) buildings, Ultimate Nature trees, street lights and cars, packed into one meshopt glb
// (one scene per model, named after it). See public/models/town/LICENSE.txt.
export type TownKit = Record<string, THREE.Object3D>;

/** Quantized attributes can't go through bake() (it rewrites positions as floats), so expand them once. */
function toFloat(root: THREE.Object3D) {
  root.traverse(o => {
    const g = (o as THREE.Mesh).geometry; if (!g) return;
    for (const [n, a] of Object.entries(g.attributes) as [string, THREE.BufferAttribute][]) {
      if (a.array instanceof Float32Array && !a.normalized) continue;
      const f = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c);
      g.setAttribute(n, new THREE.BufferAttribute(f, a.itemSize));
    }
  });
}

let cache: Promise<TownKit> | null = null;
export function loadTownKit(): Promise<TownKit> {
  return cache ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/models/town/town.glb').then(g => {
    const kit: TownKit = {};
    for (const s of g.scenes) { toFloat(s); s.updateMatrixWorld(true); kit[s.name] = s; }
    return kit;
  }).catch(e => { cache = null; throw e; });
}

const box = new THREE.Box3(), size = new THREE.Vector3();
/** A copy of a kit model standing on the ground at (x, z), turned ry, scaled to `fit` metres wide (or by `scale`). */
export function place(kit: TownKit, name: string, parent: THREE.Object3D, x: number, z: number, ry: number, o: { fit?: number; scale?: number; tint?: (m: THREE.MeshStandardMaterial) => THREE.Material | undefined } = {}) {
  const src = kit[name]; if (!src) return null;
  const m = src.clone(true);
  box.setFromObject(src).getSize(size);
  const s = o.scale ?? (o.fit ? o.fit / Math.max(size.x, size.z) : 1);
  m.scale.multiplyScalar(s); m.position.set(x, -box.min.y * s, z); m.rotation.y = ry;
  m.traverse(c => { const mesh = c as THREE.Mesh; if (!mesh.isMesh) return; mesh.castShadow = true; mesh.receiveShadow = true; if (o.tint) { const t = o.tint(mesh.material as THREE.MeshStandardMaterial); if (t) mesh.material = t; } });
  parent.add(m);
  return m;
}

/** Tree models for the season; spring keeps the hand-made cherry trees alongside. */
export const TREES: Record<'spring' | 'summer' | 'autumn' | 'winter', string[]> = {
  spring: ['CommonTree_1', 'CommonTree_2', 'BirchTree_1', 'Bush_1'],
  summer: ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'BirchTree_1', 'BirchTree_2', 'PineTree_1', 'Willow_1', 'Bush_1'],
  autumn: ['CommonTree_Autumn_1', 'CommonTree_Autumn_2', 'CommonTree_Autumn_3', 'BirchTree_Autumn_1', 'BirchTree_Autumn_2', 'PineTree_1', 'Willow_Autumn_1', 'Bush_1'],
  winter: ['CommonTree_Snow_1', 'CommonTree_Snow_2', 'CommonTree_Snow_3', 'BirchTree_Snow_1', 'PineTree_Snow_1', 'PineTree_Snow_2', 'Willow_Snow_1', 'Bush_Snow_1'],
};
export const HOUSES = ['House1', 'House2', 'Building2_Small', 'Building3_Small', 'Building4', '1Story_GableRoof', '2Story_GableRoof', '2Story_Balcony', '2Story_Sidehouse', '2Story_2', '3Story_Balcony', '2Story_Wide'];
export const CARS = ['BasicCar', 'SimpleCarHigh', 'SimpleCarShort'];

// The second building pack is painted green brick; give each house a Japanese street palette instead.
const WALLS = ['#d9d2c3', '#c9c2b4', '#e4e0d6', '#b9b4aa', '#cfc6b2', '#a9a49a'];
const tints = new Map<string, THREE.Material>();
export const houseTint = (n: number) => (m: THREE.MeshStandardMaterial) => {
  const role = m.name === 'Main' || m.name === 'Bricks' ? 'wall' : m.name === 'Dark' || m.name === 'RoofBricks' ? 'roof' : m.name === 'Glass' || m.name === 'Windows' ? 'glass' : '';
  if (!role) return undefined;
  const key = `${m.name}:${n % WALLS.length}`;
  if (!tints.has(key)) {
    const t = m.clone();
    if (role === 'wall') t.color.set(WALLS[n % WALLS.length]).multiplyScalar(m.name === 'Bricks' ? 0.82 : 1);
    if (role === 'roof') t.color.set(['#4a5058', '#5b4a42', '#3f4a55'][n % 3]);
    if (role === 'glass') { t.color.set('#7f9fb3'); t.emissive.set('#26323b'); t.emissiveIntensity = 0.12; } // windows light up at night
    tints.set(key, t);
  }
  return tints.get(key);
};
