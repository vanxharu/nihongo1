import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Ready-made low-poly models from the KayKit packs by Kay Lousberg (CC0, www.kaylousberg.com):
// Furniture Bits, Restaurant Bits and City Builder Bits, served from /public/models/kaykit.
// Everything is loaded once before a 3D view is built; if a file fails, kk() returns null and the
// caller keeps its own hand-built version, so the game never waits on (or breaks without) the models.

export type KayPack = 'furniture' | 'restaurant' | 'city';
const MODELS: Record<KayPack, string[]> = {
  furniture: ['bed_single_A', 'lamp_table', 'lamp_standing', 'shelf_B_large_decorated', 'shelf_A_small', 'cactus_small_A', 'cactus_medium_A', 'rug_rectangle_stripes_A', 'rug_oval_A',
    'pictureframe_medium', 'pictureframe_large_A', 'pictureframe_standing_A', 'couch_pillows', 'armchair_pillows', 'chair_A_wood', 'table_medium', 'cabinet_medium_decorated', 'book_set'],
  restaurant: ['food_stew', 'food_dinner', 'bowl', 'plate', 'jar_A_large', 'jar_B_medium', 'crate_carrots', 'crate_tomatoes', 'crate_onions', 'crate_potatoes', 'crate_lettuce', 'pot_A_stew', 'menu'],
  city: ['car_sedan', 'car_hatchback', 'car_stationwagon', 'car_taxi', 'car_police', 'bench', 'trash_A', 'trash_B', 'bush'],
};
/** KayKit units → metres: the furniture is drawn about 1.5× life size, the city bits about a quarter. */
export const KAY_SCALE: Record<KayPack, number> = { furniture: 0.67, restaurant: 0.67, city: 4.25 };
export const KAY_FILES = MODELS;
export type KayId = `${KayPack}/${string}`;

const cache = new Map<string, THREE.Object3D>();
let ready: Promise<void> | null = null;

/** Load every model once (about 1.3 MB). Resolves after at most `wait` ms even if some files are still missing. */
export function loadKayKit(wait = 8000): Promise<void> {
  ready ??= (async () => {
    const loader = new GLTFLoader(), shared = new Map<KayPack, THREE.Material>();
    await Promise.all((Object.entries(MODELS) as [KayPack, string[]][]).flatMap(([pack, names]) => names.map(async name => {
      try {
        const gltf = await loader.loadAsync(`/models/kaykit/${pack}/${name}.gltf`);
        gltf.scene.traverse(o => {
          const m = o as THREE.Mesh; if (!m.isMesh) return;
          // one material (and one texture) per pack, so the town / room bake merges them into a single draw call
          const mat = shared.get(pack) ?? (shared.set(pack, m.material as THREE.Material), m.material as THREE.Material);
          (mat as THREE.MeshStandardMaterial).roughness = 0.8; (mat as THREE.MeshStandardMaterial).metalness = 0;
          m.material = mat; m.castShadow = m.receiveShadow = true;
        });
        cache.set(`${pack}/${name}`, gltf.scene);
      } catch { /* missing file: callers fall back to their own shapes */ }
    })));
  })();
  return Promise.race([ready, new Promise<void>(r => setTimeout(r, wait))]);
}
export const kayLoaded = (id: KayId) => cache.has(id);

/** A copy of a model in metres (shares geometry and material with the cache), or null when it isn't loaded. size: extra scale factor. */
export function kk(id: KayId, size = 1): THREE.Object3D | null {
  const src = cache.get(id); if (!src) return null;
  const o = src.clone(true); o.scale.setScalar(KAY_SCALE[id.split('/')[0] as KayPack] * size);
  return o;
}
/** Place a model in `p` at (x, y, z) turned `ry`; returns it, or null when it isn't loaded. */
export function kput(p: THREE.Object3D, id: KayId, x: number, z: number, ry = 0, size = 1, y = 0) {
  const o = kk(id, size); if (!o) return null;
  o.position.set(x, y, z); o.rotation.y = ry; p.add(o); return o;
}
