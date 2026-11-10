import * as THREE from 'three';

// Shared low-poly helpers for the town map and the room interiors.
export const mat = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
export const plainJa = (s: string) => s.replace(/\{([^|}]+)\|[^}]+\}/g, '$1');

export function signTexture(text: string, color: string) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(4, 4, 248, 88, 18); g.fill();
  g.strokeStyle = color; g.lineWidth = 8; g.stroke();
  g.fillStyle = '#1f2937'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold ${text.length > 4 ? 34 : 46}px 'Noto Sans JP', 'Hiragino Sans', sans-serif`;
  g.fillText(text, 128, 50, 236);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function sign(text: string, color: string, w = 4) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTexture(text, color), depthTest: false }));
  s.scale.set(w, w * 0.375, 1); s.renderOrder = 2; return s;
}

/** Capsule person; `bob` is the body mesh to bounce while walking. */
export function makePerson(hair: string, shirt: string) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.8, 4, 10), mat(shirt)); body.position.y = 0.9; body.castShadow = true;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), mat('#fcd9b6')); head.position.y = 1.85; head.castShadow = true;
  const hairM = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat(hair)); hairM.position.y = 1.9;
  const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 0.02), mat('#1f2937')); eyes.position.set(0, 1.86, 0.41);
  g.add(body, head, hairM, eyes);
  return { g, body, hair: hairM };
}

export function disposeScene(scene: THREE.Scene) {
  scene.traverse(o => {
    const m = o as THREE.Mesh; m.geometry?.dispose();
    const mm = (m as unknown as { material?: THREE.Material | THREE.Material[] }).material;
    (Array.isArray(mm) ? mm : mm ? [mm] : []).forEach(x => { (x as THREE.Material & { map?: THREE.Texture }).map?.dispose(); x.dispose(); });
  });
}

/** Renderer + resize + loop + cleanup boilerplate shared by both 3D views. Returns null when WebGL is unavailable. */
export function mount3d(el: HTMLElement, bg: string) {
  let renderer: THREE.WebGLRenderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch { return null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(bg);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  const resize = () => { const { clientWidth: w, clientHeight: h } = el; renderer.setSize(w, h); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix(); };
  const ro = new ResizeObserver(resize); ro.observe(el); resize();
  let raf = 0;
  const loop = (tick: (dt: number, t: number) => void) => { const clock = new THREE.Clock(); const f = () => { tick(Math.min(clock.getDelta(), 0.05), clock.elapsedTime); renderer.render(scene, camera); raf = requestAnimationFrame(f); }; f(); };
  /** Click (not drag) → normalized pointer for raycasting. */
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
  const dispose = () => { cancelAnimationFrame(raf); ro.disconnect(); disposeScene(scene); renderer.dispose(); renderer.domElement.remove(); };
  return { renderer, scene, camera, loop, onClick, dispose };
}

/** Walk `obj` toward `to`; returns true on arrival. */
export function stepToward(obj: THREE.Object3D, to: THREE.Vector3, speed: number, dt: number, bob: THREE.Object3D, t: number) {
  const dir = to.clone().sub(obj.position); dir.y = 0;
  const dist = dir.length();
  if (dist < 0.15) { bob.position.y = 0.9; return true; }
  dir.normalize(); obj.position.addScaledVector(dir, Math.min(dist, speed * dt));
  obj.rotation.y = Math.atan2(dir.x, dir.z); bob.position.y = 0.9 + Math.abs(Math.sin(t * 14)) * 0.12;
  return false;
}
