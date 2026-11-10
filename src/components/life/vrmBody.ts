import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils, type VRM, type VRMHumanBoneName } from '@pixiv/three-vrm';

// Anime bodies from VRoid sample models (public/models/life, see LICENSE.txt). The game's own pose
// (joint angles from rig.ts) drives the VRM's normalized humanoid bones; expressions do mouth + blinks.

/** Which model each person wears, and how tall they stand (the samples come in different sizes). */
export const VRM_CAST: Record<string, { file: string; h: number }> = {
  me: { file: 'HairSample_Male', h: 1.72 },
  yamamoto: { file: 'Sakurada_Fumiriya', h: 1.76 }, shokuin: { file: 'Sakurada_Fumiriya', h: 1.72 },
  sato: { file: 'Sendagaya_Shino', h: 1.6 }, senpai: { file: 'Seed-san', h: 1.7 },
  shacho: { file: 'AvatarSample_C', h: 1.7 }, tanaka: { file: 'AvatarSample_C', h: 1.74 }, ekiin: { file: 'AvatarSample_C', h: 1.73 },
  kanri: { file: 'AvatarSample_A', h: 1.56 }, tonari: { file: 'HairSample_Female', h: 1.55 }, isha: { file: 'HairSample_Female', h: 1.62 }, miko: { file: 'HairSample_Female', h: 1.6 },
  tenin: { file: 'Vivi', h: 1.58 }, kyokuin: { file: 'Sendagaya_Shibu', h: 1.6 }, tencho: { file: 'AvatarSample_B', h: 1.63 }, sensei: { file: 'AvatarSample_B', h: 1.62 },
};
const PASSERBY = ['AvatarSample_C', 'AvatarSample_A', 'HairSample_Female', 'Sakurada_Fumiriya', 'Vita', 'Sendagaya_Shibu', 'Darkness_Shibu', 'Seed-san', 'Sendagaya_Shino', 'AvatarSample_B', 'Vivi', 'Victoria_Rubin'];
export const passerbyVrm = (seed: number) => ({ file: PASSERBY[seed % PASSERBY.length], h: 1.58 + ((seed * 37) % 15) / 100 });

const files = new Map<string, Promise<ArrayBuffer>>();
const loader = new GLTFLoader(); loader.register(p => new VRMLoaderPlugin(p));
/** .vrmz = gzipped VRM; some servers already un-gzip it (Content-Encoding), so sniff the glTF magic first. */
function fetchModel(file: string) {
  let p = files.get(file);
  if (!p) {
    p = fetch(`/models/life/${file}.vrmz`).then(r => { if (!r.ok) throw new Error(`${file}: ${r.status}`); return r.arrayBuffer(); }).then(raw =>
      new TextDecoder().decode(new Uint8Array(raw, 0, 4)) === 'glTF' ? raw : new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    p.catch(() => files.delete(file));
    files.set(file, p);
  }
  return p;
}

export async function loadVrm(file: string, height: number) {
  const gltf = await loader.parseAsync(await fetchModel(file), '');
  const vrm = gltf.userData.vrm as VRM;
  VRMUtils.removeUnnecessaryVertices(gltf.scene); VRMUtils.combineSkeletons?.(gltf.scene);
  VRMUtils.rotateVRM0(vrm); // VRM 0.x samples face -z; turn them to +z like the rest of the game
  vrm.scene.traverse(o => { o.frustumCulled = false; if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  const box = new THREE.Box3().setFromObject(vrm.scene), scale = height / (box.max.y - box.min.y);
  const holder = new THREE.Group(); holder.scale.setScalar(scale); holder.add(vrm.scene);
  return new VrmBody(vrm, holder, scale);
}

const B = (vrm: VRM, n: VRMHumanBoneName) => vrm.humanoid.getNormalizedBoneNode(n);

/** Joint angles in the game's convention (see rig.ts): x>0 swings a limb backwards / bends the spine forward. */
export interface PoseIn { spine: number; neck: number; head: number; shL: number; shR: number; elL: number; elR: number; hipL: number; hipR: number; knL: number; knR: number; twist: number; headY: number; hipsDrop: number; mouth: number }

export class VrmBody {
  private hipsRest: number;
  private blinkAt = 2 + Math.random() * 3;
  constructor(readonly vrm: VRM, readonly root: THREE.Group, private scale: number) {
    this.hipsRest = B(vrm, 'hips')!.position.y;
  }
  /** Head bone (for hats and umbrellas). */
  get head() { return B(this.vrm, 'head')!; }
  apply(p: PoseIn, dt: number, t: number) {
    // VRM 0.x bones are turned half a turn by rotateVRM0, so their x and z rotations flip sign against VRM 1.0 (Seed-san)
    const v = this.vrm, s = v.meta.metaVersion === '0' ? -1 : 1;
    B(v, 'hips')!.position.y = this.hipsRest + p.hipsDrop / this.scale;
    B(v, 'spine')!.rotation.set(s * p.spine * 0.6, p.twist, 0);
    B(v, 'chest')?.rotation.set(s * p.spine * 0.4, 0, 0);
    B(v, 'neck')!.rotation.set(s * p.neck, 0, 0);
    B(v, 'head')!.rotation.set(s * p.head, p.headY, 0);
    B(v, 'leftUpperArm')!.rotation.set(s * p.shL, 0, -s * 1.25);
    B(v, 'rightUpperArm')!.rotation.set(s * p.shR, 0, s * 1.25);
    B(v, 'leftLowerArm')!.rotation.set(0, -s * p.elL, 0);
    B(v, 'rightLowerArm')!.rotation.set(0, s * p.elR, 0);
    B(v, 'leftUpperLeg')!.rotation.set(s * p.hipL, 0, 0);
    B(v, 'rightUpperLeg')!.rotation.set(s * p.hipR, 0, 0);
    B(v, 'leftLowerLeg')!.rotation.set(s * p.knL, 0, 0);
    B(v, 'rightLowerLeg')!.rotation.set(s * p.knR, 0, 0);
    const em = v.expressionManager;
    if (em) {
      em.setValue('aa', p.mouth);
      if (t > this.blinkAt) { const k = (t - this.blinkAt) / 0.14; em.setValue('blink', k < 1 ? Math.sin(k * Math.PI) : 0); if (k >= 1) this.blinkAt = t + 2.5 + Math.random() * 4; }
    }
    v.update(dt);
  }
}
