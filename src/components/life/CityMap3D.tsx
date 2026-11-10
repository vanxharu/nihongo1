import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LIFE_PLACES, type LifePlace } from '../../data/lifeStory';

// Low-poly town: each place is a clickable building; the player walks to it, then onArrive fires.
export const PLACE_POS: Record<LifePlace, [number, number]> = {
  dorm: [0, 0], factory: [12, -8], konbini: [-7, 5], station: [7, 9],
  cityhall: [-11, -7], clinic: [-12, 9], super: [12, 4], airport: [-2, -16],
};
const SIZE: Record<LifePlace, [number, number, number]> = {
  dorm: [5, 4, 4], factory: [8, 4, 6], konbini: [4, 2.6, 3.5], station: [7, 3.2, 3.5],
  cityhall: [5, 6, 4], clinic: [4, 4.5, 4], super: [6, 3, 5], airport: [10, 3, 5],
};

function signTexture(text: string, color: string) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(4, 4, 248, 88, 18); g.fill();
  g.strokeStyle = color; g.lineWidth = 8; g.stroke();
  g.fillStyle = '#1f2937'; g.font = "bold 46px 'Noto Sans JP', 'Hiragino Sans', sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 128, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const plainJa = (s: string) => s.replace(/\{([^|}]+)\|[^}]+\}/g, '$1');

interface Props { target: LifePlace | null; current: LifePlace; onArrive: (p: LifePlace) => void; walkTo: { place: LifePlace } | null; onFail: () => void }

export default function CityMap3D({ target, current, onArrive, walkTo, onFail }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ walk: (p: LifePlace) => void; mark: (p: LifePlace | null) => void } | null>(null);
  const arrive = useRef(onArrive); arrive.current = onArrive;

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); } catch { onFail(); return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#bfe3ff');
    scene.fog = new THREE.Fog('#bfe3ff', 45, 90);
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    camera.position.set(18, 22, 26);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.minDistance = 14; controls.maxDistance = 55; controls.maxPolarAngle = Math.PI / 2.4; controls.enablePan = false;

    scene.add(new THREE.HemisphereLight('#ffffff', '#7aa36b', 1.1));
    const sun = new THREE.DirectionalLight('#fff4e0', 1.6);
    sun.position.set(15, 30, 10); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -35, right: 35, top: 35, bottom: -35 });
    scene.add(sun);

    const mat = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), mat('#9fd18b'));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    const road = mat('#5b6472');
    for (const [x, z, w, d] of [[0, 2.5, 46, 3], [0, -12, 46, 3], [-3.5, -3, 3, 40], [9, -2, 3, 26]] as const) {
      const r = new THREE.Mesh(new THREE.PlaneGeometry(w, d), road); r.rotation.x = -Math.PI / 2; r.position.set(x, 0.02, z); r.receiveShadow = true; scene.add(r);
    }

    // Buildings
    const pickables: THREE.Object3D[] = [];
    for (const [id, [x, z]] of Object.entries(PLACE_POS) as [LifePlace, [number, number]][]) {
      const [w, h, d] = SIZE[id], info = LIFE_PLACES[id];
      const g = new THREE.Group(); g.position.set(x, 0, z); g.userData.place = id;
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(info.color)); body.position.y = h / 2; body.castShadow = body.receiveShadow = true;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.4, d + 0.4), mat('#475569')); roof.position.y = h + 0.2; roof.castShadow = true;
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.8, 0.1), mat('#334155')); door.position.set(0, 0.9, d / 2 + 0.05);
      for (let i = 0; i < Math.floor(w / 1.6); i++) for (let j = 0; j < Math.max(1, Math.floor((h - 1.4) / 1.4)); j++) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.6), new THREE.MeshStandardMaterial({ color: '#e0f2fe', emissive: '#7dd3fc', emissiveIntensity: 0.25 }));
        win.position.set(-w / 2 + 0.9 + i * 1.6, 2.2 + j * 1.4, d / 2 + 0.02); if (win.position.y < h - 0.3) g.add(win);
      }
      const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: signTexture(plainJa(info.ja), info.color), depthTest: false }));
      sign.scale.set(4, 1.5, 1); sign.position.y = h + 1.6; sign.renderOrder = 2;
      g.add(body, roof, door, sign); scene.add(g); pickables.push(g);
    }
    if (true) { // runway + plane silhouette by the airport
      const [ax, az] = PLACE_POS.airport;
      const strip = new THREE.Mesh(new THREE.PlaneGeometry(22, 2.4), mat('#374151')); strip.rotation.x = -Math.PI / 2; strip.position.set(ax + 2, 0.03, az - 5); scene.add(strip);
      const plane = new THREE.Group(); const fus = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 6, 12), mat('#f8fafc')); fus.rotation.z = Math.PI / 2;
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.1, 6), mat('#e2e8f0')); plane.add(fus, wing); plane.position.set(ax + 7, 0.8, az - 5); scene.add(plane);
    }
    // Trees (some sakura)
    const rnd = (() => { let s = 7; return () => (s = (s * 9301 + 49297) % 233280) / 233280; })();
    for (let i = 0; i < 70; i++) {
      const x = (rnd() - 0.5) * 80, z = (rnd() - 0.5) * 80;
      if (Object.values(PLACE_POS).some(([px, pz]) => Math.hypot(px - x, pz - z) < 6) || Math.abs(z - 2.5) < 2.5 || Math.abs(x + 3.5) < 2.5 || Math.abs(z + 12) < 2.5) continue;
      const t = new THREE.Group(); t.position.set(x, 0, z);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 1.2, 6), mat('#8b5e3c')); trunk.position.y = 0.6;
      const top = new THREE.Mesh(new THREE.IcosahedronGeometry(1 + rnd() * 0.5, 0), mat(rnd() < 0.3 ? '#f9a8d4' : '#4ade80')); top.position.y = 1.8; top.castShadow = true;
      t.add(trunk, top); scene.add(t);
    }

    // Player
    const player = new THREE.Group();
    const bodyM = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 0.8, 4, 10), mat('#2563eb')); bodyM.position.y = 0.9; bodyM.castShadow = true;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), mat('#fcd9b6')); head.position.y = 1.85; head.castShadow = true;
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat('#1f2937')); hair.position.y = 1.9;
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.47, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), mat('#facc15')); helmet.position.y = 1.95; helmet.visible = false;
    player.add(bodyM, head, hair, helmet);
    const start = PLACE_POS[current]; player.position.set(start[0], 0, start[1] + SIZE[current][2] / 2 + 1.5);
    scene.add(player);

    // Quest marker
    const marker = new THREE.Mesh(new THREE.ConeGeometry(0.6, 1.2, 4), new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.5 }));
    marker.rotation.x = Math.PI; marker.visible = false; scene.add(marker);
    let markPlace: LifePlace | null = null;

    let goal: { place: LifePlace; to: THREE.Vector3 } | null = null;
    api.current = {
      walk: (p) => { const [x, z] = PLACE_POS[p]; goal = { place: p, to: new THREE.Vector3(x, 0, z + SIZE[p][2] / 2 + 1.2) }; },
      mark: (p) => { markPlace = p; marker.visible = !!p; },
    };

    // Click a building → walk there
    const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
    let down = { x: 0, y: 0 };
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return; // was a drag/rotate
      const r = renderer.domElement.getBoundingClientRect();
      ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ptr, camera);
      const hit = ray.intersectObjects(pickables, true)[0];
      let o: THREE.Object3D | null = hit?.object ?? null;
      while (o && !o.userData.place) o = o.parent;
      if (o) api.current!.walk(o.userData.place);
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    const resize = () => { const { clientWidth: w, clientHeight: h } = el; renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    const clock = new THREE.Clock(); let raf = 0;
    const camOffset = camera.position.clone().sub(controls.target);
    const tick = () => {
      const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
      if (goal) {
        const dir = goal.to.clone().sub(player.position); dir.y = 0;
        const dist = dir.length();
        if (dist < 0.15) {
          const p = goal.place; goal = null; bodyM.position.y = 0.9;
          helmet.visible = p === 'factory'; arrive.current(p);
        } else {
          dir.normalize(); player.position.addScaledVector(dir, Math.min(dist, 9 * dt));
          player.rotation.y = Math.atan2(dir.x, dir.z); bodyM.position.y = 0.9 + Math.abs(Math.sin(t * 14)) * 0.12;
        }
      }
      if (markPlace) { const [x, z] = PLACE_POS[markPlace]; marker.position.set(x, SIZE[markPlace][1] + 3.6 + Math.sin(t * 3) * 0.3, z); marker.rotation.y += dt * 2; }
      // camera follows the player, keeping the user's orbit angle
      camOffset.copy(camera.position).sub(controls.target);
      controls.target.lerp(player.position, 0.08); camera.position.copy(controls.target).add(camOffset);
      controls.update(); renderer.render(scene, camera); raf = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onDown); renderer.domElement.removeEventListener('pointerup', onUp);
      scene.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mm = (m as any).material; (Array.isArray(mm) ? mm : mm ? [mm] : []).forEach((x: THREE.Material & { map?: THREE.Texture }) => { x.map?.dispose(); x.dispose(); }); });
      renderer.dispose(); renderer.domElement.remove(); api.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { api.current?.mark(target); }, [target]);
  useEffect(() => { if (walkTo) api.current?.walk(walkTo.place); }, [walkTo]); // new object per request, so the same place can be walked to again

  return <div ref={host} className="absolute inset-0 touch-none" aria-label="Bản đồ thị trấn 3D: kéo để xoay, bấm vào tòa nhà để đi tới" role="application" />;
}
