import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Shared low-poly kit: flat-shaded materials (cached per scene), primitive helpers, canvas signs/textures,
// static-mesh baking, renderer setup. Units are metres; a building's front faces +z in its own frame.

export const plainJa = (s: string) => s.replace(/\{([^|}]+)\|[^}]+\}/g, '$1');

export type Kit = ReturnType<typeof makeKit>;
export function makeKit() {
  const cache = new Map<string, THREE.Material>();
  /** Flat-shaded material; `e` = emissive glow, `o` = opacity. */
  const M = (c: string, e = 0, o = 1) => {
    const k = `${c}|${e}|${o}`;
    let m = cache.get(k);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.82, metalness: 0.02, flatShading: true, emissive: e ? c : '#000', emissiveIntensity: e, transparent: o < 1, opacity: o, depthWrite: o >= 1 });
      cache.set(k, m);
    }
    return m;
  };
  const put = (p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry = 0) => {
    const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.rotation.y = ry; mesh.castShadow = mesh.receiveShadow = true; p.add(mesh); return mesh;
  };
  /** Box standing on y (bottom at y). */
  const box = (p: THREE.Object3D, w: number, h: number, d: number, c: string | THREE.Material, x = 0, y = 0, z = 0, ry = 0) =>
    put(p, new THREE.BoxGeometry(w, h, d), typeof c === 'string' ? M(c) : c, x, y + h / 2, z, ry);
  /** Vertical cylinder standing on y. */
  const cyl = (p: THREE.Object3D, rt: number, rb: number, h: number, c: string | THREE.Material, x = 0, y = 0, z = 0, seg = 8) =>
    put(p, new THREE.CylinderGeometry(rt, rb, h, seg), typeof c === 'string' ? M(c) : c, x, y + h / 2, z);
  const ball = (p: THREE.Object3D, r: number, c: string, x = 0, y = 0, z = 0, detail = 0) => put(p, new THREE.IcosahedronGeometry(r, detail), M(c), x, y, z);
  /** Flat panel facing +z (signs, posters, windows). */
  const panel = (p: THREE.Object3D, w: number, h: number, m: THREE.Material, x = 0, y = 0, z = 0, ry = 0) => {
    const mesh = put(p, new THREE.PlaneGeometry(w, h), m, x, y, z, ry); mesh.castShadow = false; return mesh;
  };
  const textCache = new Map<string, THREE.Material>();
  /** Text on a coloured board as a material (vertical = tategaki). */
  const text = (s: string, bg = '#ffffff', fg = '#1f2937', opt: { vertical?: boolean; w?: number; h?: number; glow?: number; font?: number } = {}) => {
    const k = [s, bg, fg, JSON.stringify(opt)].join('|');
    const hit = textCache.get(k); if (hit) return hit;
    const W = opt.w || 512, H = opt.h || 128, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d')!;
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const lines = s.split('\n');
    if (opt.vertical) {
      const chars = [...s], size = Math.min(W * 0.8, (H * 0.9) / chars.length); g.font = `bold ${size}px 'Noto Sans JP','Hiragino Sans',sans-serif`;
      chars.forEach((ch, i) => g.fillText(ch, W / 2, H * 0.05 + size * (i + 0.5)));
    } else {
      const size = opt.font || Math.min(H * 0.62 / lines.length, (W * 0.9) / Math.max(...lines.map(l => [...l].length)));
      g.font = `bold ${size}px 'Noto Sans JP','Hiragino Sans',sans-serif`;
      lines.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * size * 1.2, W * 0.94));
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, emissive: opt.glow ? '#ffffff' : '#000', emissiveMap: opt.glow ? t : null, emissiveIntensity: opt.glow || 0 });
    textCache.set(k, m); return m;
  };
  /** Repeating pattern texture drawn by `draw` on a 256² canvas. */
  const pattern = (draw: (g: CanvasRenderingContext2D) => void, repeat: [number, number]) => {
    const c = document.createElement('canvas'); c.width = c.height = 256; draw(c.getContext('2d')!);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
  };
  return { M, box, cyl, ball, panel, text, pattern, put };
}

/** Floor / ground textures. */
export const FLOORS = {
  tatami: (g: CanvasRenderingContext2D) => { g.fillStyle = '#c9b77a'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#a89660'; for (let y = 0; y < 256; y += 4) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); } g.fillStyle = '#3f4a2c'; g.fillRect(0, 0, 256, 10); g.fillRect(0, 0, 10, 256); },
  tile: (g: CanvasRenderingContext2D) => { g.fillStyle = '#e7e5e0'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#c4c1ba'; g.lineWidth = 3; g.strokeRect(0, 0, 128, 128); g.strokeRect(128, 128, 128, 128); g.strokeRect(128, 0, 128, 128); g.strokeRect(0, 128, 128, 128); },
  wood: (g: CanvasRenderingContext2D) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#8a5a35' : '#7c4f2e'; g.fillRect(0, i * 32, 256, 32); g.fillStyle = '#5e3b22'; g.fillRect((i * 97) % 256, i * 32, 3, 32); g.fillRect(0, i * 32, 256, 2); } },
  concrete: (g: CanvasRenderingContext2D) => { g.fillStyle = '#9aa0a6'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); } },
  gravel: (g: CanvasRenderingContext2D) => { g.fillStyle = '#cfc6b4'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 2500; i++) { const v = 150 + Math.random() * 80 | 0; g.fillStyle = `rgb(${v},${v - 6},${v - 18})`; g.fillRect(Math.random() * 256, Math.random() * 256, 3, 3); } },
  lino: (g: CanvasRenderingContext2D) => { g.fillStyle = '#d7dde0'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 400; i++) { g.fillStyle = 'rgba(80,90,100,.08)'; g.fillRect(Math.random() * 256, Math.random() * 256, 4, 2); } },
  mud: (g: CanvasRenderingContext2D) => { g.fillStyle = '#4e3d2b'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 1200; i++) { g.fillStyle = Math.random() < 0.5 ? 'rgba(30,22,14,.25)' : 'rgba(120,110,90,.18)'; g.fillRect(Math.random() * 256, Math.random() * 256, 3 + Math.random() * 6, 2 + Math.random() * 3); } },
  grass: (g: CanvasRenderingContext2D) => { g.fillStyle = '#7d9466'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 1500; i++) { g.fillStyle = Math.random() < 0.5 ? '#718a5b' : '#88a072'; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 4); } },
};

/** Merge every static mesh under `root` by material into a few big meshes (hundreds of props → a handful of draw calls). */
export function bake(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const victims: THREE.Mesh[] = [];
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData.keep || !m.visible || Array.isArray(m.material)) return;
    for (let p: THREE.Object3D | null = m.parent; p && p !== root; p = p.parent) if (p.userData.keep) return;
    let g = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    if (g.index) g = g.toNonIndexed();
    for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((g.attributes.position.count) * 2), 2));
    (groups.get(m.material) || groups.set(m.material, []).get(m.material)!).push(g);
    victims.push(m);
  });
  for (const m of victims) { m.geometry.dispose(); m.removeFromParent(); }
  for (const [mat, list] of groups) {
    const merged = mergeGeometries(list, false); list.forEach(g => g.dispose());
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat); mesh.castShadow = !(mat as THREE.MeshStandardMaterial).transparent; mesh.receiveShadow = true; root.add(mesh);
  }
}

export function disposeScene(scene: THREE.Scene) {
  scene.traverse(o => {
    const m = o as THREE.Mesh; m.geometry?.dispose();
    const mm = (m as unknown as { material?: THREE.Material | THREE.Material[] }).material;
    (Array.isArray(mm) ? mm : mm ? [mm] : []).forEach(x => { (x as THREE.MeshStandardMaterial).map?.dispose(); x.dispose(); });
  });
}

/** Renderer + camera + soft daylight + resize + render loop + click picking. Returns null when WebGL is unavailable. */
export function mount3d(el: HTMLElement, sky: string) {
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(sky);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 500);
  const resize = () => { const { clientWidth: w, clientHeight: h } = el; renderer.setSize(w, h); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); };
  const ro = new ResizeObserver(resize); ro.observe(el); resize();
  let raf = 0;
  const loop = (tick: (dt: number, t: number) => void) => { const clock = new THREE.Clock(); const f = () => { tick(Math.min(clock.getDelta(), 0.05), clock.elapsedTime); renderer.render(scene, camera); raf = requestAnimationFrame(f); }; f(); };
  const onClick = (cb: (ray: THREE.Raycaster) => void) => {
    const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(); let down = { x: 0, y: 0 };
    renderer.domElement.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
    renderer.domElement.addEventListener('pointerup', e => {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return; // was a drag/rotate
      const r = renderer.domElement.getBoundingClientRect();
      ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, camera); cb(ray);
    });
  };
  /** Sun (or moon) + sky light; `set(hour)` re-lights the scene as the clock runs. Indoors the room lights keep it bright. */
  /** overcast 0..1: rain/snow clouds dim the sun and grey the sky. */
  const daylight = (size: number, o: { warm?: boolean; hour?: number; indoor?: boolean; overcast?: number } = {}) => {
    const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far: size * 4 });
    scene.add(hemi, sun, sun.target);
    const set = (h: number) => {
      const s = skyAt(h);
      if (o.indoor) {
        scene.background = new THREE.Color('#1b1f27');
        hemi.color.set(o.warm ? '#ffe8c8' : '#e9e6e0'); hemi.groundColor.set(o.warm ? '#5a3a24' : '#6b665c'); hemi.intensity = o.warm ? 0.9 : 1.1;
        sun.color.set(o.warm ? '#ffd8a8' : '#fff0d8').lerp(new THREE.Color(s.sun), 0.3 * (1 - s.glow)); sun.intensity = o.warm ? 1.3 : 1.7 - 0.7 * s.glow; // daylight through the windows fades, ceiling lights stay
        sun.position.set(size * 0.6, size * 1.2, size * 0.8);
      } else {
        const ov = (o.overcast ?? 0) * (1 - s.glow * 0.7), sky = new THREE.Color(s.sky).lerp(new THREE.Color('#8e979f'), ov);
        scene.background = sky; if (scene.fog) (scene.fog as THREE.Fog).color.copy(sky).lerp(new THREE.Color('#ffffff'), 0.45 * (1 - s.glow));
        hemi.color.set(s.hemi[0]).lerp(new THREE.Color('#b9c0c6'), ov); hemi.groundColor.set(s.hemi[1]); hemi.intensity = s.hemi[2];
        sun.color.set(s.sun); sun.intensity = s.sunI * (1 - 0.65 * ov); sun.position.set(size * 0.6, size * s.elev, size * 0.8);
      }
      return s;
    };
    return { ...set(o.hour ?? 12), sun, hemi, set };
  };
  const dispose = () => { cancelAnimationFrame(raf); ro.disconnect(); disposeScene(scene); renderer.dispose(); renderer.domElement.remove(); };
  return { renderer, scene, camera, loop, onClick, daylight, dispose };
}

/** "Ngày 1 · 07:30" → 7.5 (noon when the text has no time). */
export const hourOf = (time?: string) => { const m = time?.match(/(\d{1,2}):(\d{2})/); return m ? +m[1] + +m[2] / 60 : 12; };

// Key moments of the day: [hour, sky, sun colour, sun strength, sun height, sky light, ground light, ambient strength, glow (lamps/windows on)]
type Key = [number, string, string, number, number, string, string, number, number];
const NIGHT: Omit<Key, 0> = ['#101a30', '#a9b8ff', 0.45, 1.1, '#40507a', '#15161d', 0.6, 1] as unknown as Omit<Key, 0>;
const KEYS: Key[] = [
  [0, ...NIGHT] as unknown as Key, [5, ...NIGHT] as unknown as Key,
  [6.5, '#f3c1b0', '#ffc08a', 1.1, 0.3, '#f0d6cc', '#6a5f52', 0.85, 0.35],
  [8, '#9fd2f7', '#ffe2b8', 1.9, 0.6, '#d8ebff', '#8a8f6a', 1.05, 0],
  [10, '#63b3f2', '#fff3d6', 2.5, 1.2, '#cfe6ff', '#a3a877', 1.25, 0],
  [16, '#63b3f2', '#fff3d6', 2.5, 1.2, '#cfe6ff', '#a3a877', 1.25, 0],
  [17.5, '#f7b58a', '#ffab6b', 1.4, 0.4, '#f5cfb0', '#6a5446', 0.95, 0.3],
  [19, '#2c2c4c', '#c08a8a', 0.6, 0.25, '#5a5070', '#1d1b22', 0.7, 0.85],
  [20, ...NIGHT] as unknown as Key, [24, ...NIGHT] as unknown as Key,
];
const mix = (a: string, b: string, t: number) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();

/** Sky, sun and ambient light for any hour, blended smoothly between the key moments; `glow` 0..1 turns on lamps and lit windows. */
export function skyAt(hour: number) {
  const h = ((hour % 24) + 24) % 24;
  const i = KEYS.findIndex((k, j) => j < KEYS.length - 1 && h >= k[0] && h <= KEYS[j + 1][0]), a = KEYS[i], b = KEYS[i + 1];
  const t = (h - a[0]) / (b[0] - a[0] || 1), n = (x: number, y: number) => x + (y - x) * t;
  const glow = n(a[8], b[8]);
  return { sky: mix(a[1], b[1], t), sun: mix(a[2], b[2], t), sunI: n(a[3], b[3]), elev: n(a[4], b[4]), hemi: [mix(a[5], b[5], t), mix(a[6], b[6], t), n(a[7], b[7])] as const, glow, night: glow > 0.5, dusk: h >= 16 && h < 19 };
}
