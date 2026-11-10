import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LIFE_CAST, LIFE_PLACES, type LifePlace } from '../../data/lifeStory';
import { makePerson, mat, mount3d, plainJa, sign, stepToward } from './life3d';

type Box = [w: number, h: number, d: number, color: string, x: number, z: number, y?: number];
interface Room { floor: string; wall: string; items: Box[]; spots: [number, number][]; outdoor?: boolean; bed?: Box }

// Room layouts: x ∈ [-8, 8], z ∈ [-5.5, 5.5]; the camera looks in from +z, the exit mat is at the front.
const ROOMS: Record<LifePlace, Room> = {
  airport: { floor: '#e2e8f0', wall: '#e0f2fe', items: [[9, 1.1, 1, '#0ea5e9', 0, -4], [4, 0.5, 0.8, '#64748b', -4, 1.5], [4, 0.5, 0.8, '#64748b', 4, 1.5], [0.6, 0.9, 0.4, '#f43f5e', 2, 0.4]], spots: [[0, -0.5], [-5, -2.5], [5, -2.5]] },
  dorm: { floor: '#d6b98c', wall: '#fef3c7', items: [[1.6, 0.4, 1.2, '#a16207', 0, -1.5], [2.2, 2.2, 0.6, '#78350f', 5.5, -5], [1.6, 1, 0.2, '#111827', 2.5, -5.2, 0.9]], bed: [3, 0.6, 2, '#93c5fd', -5, -3.8], spots: [[-1.5, 1], [3, 0.5], [5, 2.5]] },
  factory: { floor: '#9ca3af', wall: '#e5e7eb', items: [[11, 0.9, 1.4, '#475569', 0, -3.5], [2, 2.2, 2, '#f59e0b', -6.2, 0.5], [2, 2.2, 2, '#f59e0b', 6.2, 0.5], [12, 0.02, 0.2, '#facc15', 0, -1.8], [1.2, 1.2, 1.2, '#a16207', -3, 3.5]], spots: [[-2.5, -2], [2.5, -2], [0, 1.5], [4, 3], [-4.5, 2.2]] },
  konbini: { floor: '#f1f5f9', wall: '#ecfdf5', items: [[5, 1.6, 0.8, '#e2e8f0', -3, -1], [5, 1.6, 0.8, '#e2e8f0', -3, 2], [4, 1.1, 1, '#16a34a', 4.5, -2.5], [7, 2.4, 0.8, '#bae6fd', -2, -5]], spots: [[4.5, -3.7], [1, 0.5], [6, 1.5]] },
  station: { floor: '#cbd5e1', wall: '#ede9fe', items: [[0.4, 1, 1.6, '#64748b', -3, -1], [0.4, 1, 1.6, '#64748b', -1, -1], [0.4, 1, 1.6, '#64748b', 1, -1], [0.4, 1, 1.6, '#64748b', 3, -1], [1.4, 1.8, 0.7, '#1d4ed8', -6, -4.6], [1.4, 1.8, 0.7, '#1d4ed8', -4.2, -4.6], [3, 0.5, 0.8, '#92400e', 5, 2.8]], spots: [[5, -3], [-5, 2], [2, 2.5]] },
  cityhall: { floor: '#e7e5e4', wall: '#fef9c3', items: [[13, 1.1, 1, '#a8a29e', 0, -3], [5, 0.5, 0.8, '#2563eb', -3.5, 1.5], [5, 0.5, 0.8, '#2563eb', 3.5, 1.5]], spots: [[-3, -4.2], [2, -4.2], [6, 3], [-6, 3]] },
  clinic: { floor: '#ecfeff', wall: '#f0f9ff', items: [[4, 1.1, 1, '#67e8f9', -4.5, -3], [2, 0.7, 3, '#f8fafc', 5.5, -3], [5, 0.5, 0.8, '#0ea5e9', -2, 2]], spots: [[3.5, -1], [-4.5, -4.2], [2, 2.5]] },
  super: { floor: '#fafaf9', wall: '#fff7ed', items: [[0.9, 1.6, 6, '#fdba74', -6, -1.5], [0.9, 1.6, 6, '#fdba74', -3.5, -1.5], [0.9, 1.6, 6, '#fdba74', -1, -1.5], [1.6, 1, 1, '#f97316', 3.5, 1.5], [1.6, 1, 1, '#f97316', 6, 1.5]], spots: [[3.5, 0.4], [-2.2, -3.5], [6, -3]] },
  post: { floor: '#fef2f2', wall: '#fff1f2', items: [[11, 1.1, 1, '#dc2626', 0, -3], [1.2, 1.8, 0.8, '#475569', 6.6, 1], [3, 0.5, 0.8, '#64748b', -4, 2]], spots: [[-1.5, -4.2], [3, -4.2], [-5, 3.5]] },
  izakaya: { floor: '#78350f', wall: '#451a03', items: [[8, 1.1, 1, '#a16207', 0, -3.5], [2.6, 0.5, 1.4, '#92400e', -4, 1], [2.6, 0.5, 1.4, '#92400e', 3, 1], [0.6, 0.8, 0.6, '#ef4444', -3, -5, 2.4], [0.6, 0.8, 0.6, '#ef4444', 3, -5, 2.4]], spots: [[0, -4.6], [-4, 2.3], [3, 2.3], [-1.5, 2.3]] },
  shrine: { floor: '#e7d6b0', wall: '#000', outdoor: true, items: [[0.4, 4, 0.4, '#dc2626', -2.6, 2.6], [0.4, 4, 0.4, '#dc2626', 2.6, 2.6], [7, 0.4, 0.6, '#dc2626', 0, 2.6, 4.1], [6, 0.3, 0.4, '#dc2626', 0, 2.6, 3.4], [6, 3, 3, '#b91c1c', 0, -4.5], [7.2, 0.6, 4.2, '#1f2937', 0, -4.5, 3.3], [1.6, 0.8, 0.8, '#78350f', 0, -2.4], [2, 1.6, 1.4, '#f97316', -6, 0], [2, 1.6, 1.4, '#3b82f6', 6, 0]], spots: [[-3, -2.4], [2.5, 0.5], [-5.5, 1.4], [5.5, 1.4]] },
  school: { floor: '#fef3c7', wall: '#ecfccb', items: [[5, 2, 0.1, '#f8fafc', 0, -5.35, 1.6], ...[-4, -1.3, 1.3, 4].flatMap(x => [[1.4, 0.8, 0.9, '#d97706', x, -0.5], [1.4, 0.8, 0.9, '#d97706', x, 2]] as Box[])], spots: [[0, -4], [5.5, -3], [-5.5, -3]] },
};

const W = 16, D = 11, EXIT: [number, number] = [0, 4.7];

interface Props { place: LifePlace; npcs: string[]; quest: string | null; onTalk: (who: string) => void; onExit: () => void; onRest: () => void; goTo: { who: string } | null; onFail: () => void }

export default function Interior3D({ place, npcs, quest, onTalk, onExit, onRest, goTo, onFail }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const cb = useRef({ onTalk, onExit, onRest }); cb.current = { onTalk, onExit, onRest };
  const api = useRef<{ go: (who: string) => void; mark: (who: string | null) => void } | null>(null);

  useEffect(() => {
    const room = ROOMS[place], info = LIFE_PLACES[place];
    const v = mount3d(host.current!, room.outdoor ? '#bfe3ff' : '#1e293b');
    if (!v) { onFail(); return; }
    const { scene, camera, renderer } = v;
    const far = () => Math.min(34, camera.aspect < 1 ? 14 / camera.aspect : 17); // portrait: back off until the room's width fits
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0, camera.aspect < 1 ? 3.5 : -0.5); // phones: aim lower so the room sits above the bottom panel
    camera.position.set(0, far() * 0.72, controls.target.z + far() * 0.75); controls.enableDamping = true; controls.enablePan = false;
    controls.minDistance = 9; controls.maxDistance = 40; controls.minPolarAngle = 0.35; controls.maxPolarAngle = 1.15;
    controls.minAzimuthAngle = -0.9; controls.maxAzimuthAngle = 0.9;

    scene.add(new THREE.HemisphereLight('#ffffff', room.floor, place === 'izakaya' ? 0.8 : 1.15));
    const light = new THREE.DirectionalLight(place === 'izakaya' ? '#ffd29a' : '#fff4e0', 1.4);
    light.position.set(6, 14, 8); light.castShadow = true; light.shadow.mapSize.set(1024, 1024);
    Object.assign(light.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 }); scene.add(light);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(room.outdoor ? 40 : W, room.outdoor ? 30 : D), mat(room.floor));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.userData.floor = true; scene.add(floor);
    if (!room.outdoor) {
      for (const [w, d, x, z] of [[W, 0.2, 0, -D / 2], [0.2, D, -W / 2, 0], [0.2, D, W / 2, 0]] as const) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 3.2, d), mat(room.wall)); wall.position.set(x, 1.6, z); wall.receiveShadow = true; scene.add(wall);
      }
    } else {
      for (let i = 0; i < 14; i++) { // trees around the shrine grounds
        const a = (i / 14) * Math.PI * 2, t = new THREE.Mesh(new THREE.ConeGeometry(1.3, 4, 6), mat('#166534'));
        t.position.set(Math.cos(a) * 12, 2, Math.sin(a) * 9 - 2); t.castShadow = true; scene.add(t);
      }
    }
    const pickables: THREE.Object3D[] = [floor];
    const box = ([w, h, d, c, x, z, y]: Box) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, (y ?? 0) + h / 2, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
    room.items.forEach(box);
    if (room.bed) { const b = box(room.bed); b.userData.act = 'rest'; const s = sign('ベッド', '#60a5fa', 2.4); s.position.set(room.bed[4], 1.6, room.bed[5]); scene.add(s); pickables.push(b); }
    const mat0 = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), mat('#16a34a')); mat0.rotation.x = -Math.PI / 2; mat0.position.set(EXIT[0], 0.03, EXIT[1]); mat0.userData.act = 'exit'; scene.add(mat0); pickables.push(mat0);
    const exitSign = sign('出口', '#16a34a', 2.2); exitSign.position.set(EXIT[0], 1.2, EXIT[1]); scene.add(exitSign);
    const title = sign(plainJa(info.ja), info.color, 5); title.position.set(0, room.outdoor ? 5 : 3.6, -D / 2); scene.add(title);

    // NPCs
    const people: Record<string, THREE.Group> = {};
    npcs.forEach((who, i) => {
      const c = LIFE_CAST[who]; if (!c) return;
      const p = makePerson(c.hair || '#1f2937', c.shirt || '#64748b');
      const [x, z] = room.spots[i] ?? [-6 + (i - room.spots.length) * 2.4, 3.6];
      p.g.position.set(x, 0, z); p.g.userData.who = who;
      const label = sign(plainJa(c.name), '#f59e0b', 2.6); label.position.y = 2.8; p.g.add(label);
      scene.add(p.g); pickables.push(p.g); people[who] = p.g;
    });
    const marker = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.8, 4), new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.6 }));
    marker.rotation.x = Math.PI; marker.visible = false; scene.add(marker);
    let markWho: string | null = null;

    // Player
    const me = makePerson('#1f2937', '#14b8a6');
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.47, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.4), mat('#facc15')); helmet.position.y = 1.95; helmet.visible = place === 'factory';
    me.g.add(helmet); me.g.position.set(EXIT[0], 0, EXIT[1] - 0.6); me.g.rotation.y = Math.PI; scene.add(me.g);

    let goal: { to: THREE.Vector3; then?: () => void; face?: THREE.Object3D } | null = null;
    // shortcut: no collision with furniture — the player walks through tables; add a nav grid if rooms get crowded.
    const clampTo = (x: number, z: number) => new THREE.Vector3(Math.max(-W / 2 + 0.6, Math.min(W / 2 - 0.6, x)), 0, Math.max(-D / 2 + 0.6, Math.min(D / 2 - 0.3, z)));
    const goWho = (who: string) => { const n = people[who]; if (!n) return; const side = n.position.x > 0 ? -1 : 1; const to = clampTo(n.position.x + side * 1.1, n.position.z + 0.9); /* beside, so the camera still sees their face */ goal = { to, face: n, then: () => cb.current.onTalk(who) }; };
    api.current = { go: goWho, mark: w => { markWho = w; marker.visible = !!w && !!people[w]; } };

    v.onClick(ray => {
      const hit = ray.intersectObjects(pickables, true)[0]; if (!hit) return;
      let o: THREE.Object3D | null = hit.object; while (o && !o.userData.who && !o.userData.act && !o.userData.floor) o = o.parent;
      if (!o) return;
      if (o.userData.who) goWho(o.userData.who);
      else if (o.userData.act === 'exit') goal = { to: clampTo(EXIT[0], EXIT[1]), then: () => cb.current.onExit() };
      else if (o.userData.act === 'rest') goal = { to: clampTo(o.position.x, o.position.z + 1.4), then: () => cb.current.onRest() };
      else goal = { to: clampTo(hit.point.x, hit.point.z) };
    });

    v.loop((dt, t) => {
      if (goal && stepToward(me.g, goal.to, 6, dt, me.body, t)) {
        const g = goal; goal = null;
        if (g.face) { me.g.lookAt(g.face.position.x, 0, g.face.position.z); g.face.lookAt(me.g.position.x, 0, me.g.position.z); }
        g.then?.();
      }
      for (const [w, p] of Object.entries(people)) p.children[0].position.y = 0.9 + Math.sin(t * 2 + w.length) * 0.03; // idle breathing
      if (markWho && people[markWho]) { const p = people[markWho].position; marker.position.set(p.x, 3.6 + Math.sin(t * 3) * 0.2, p.z); marker.rotation.y += dt * 2; }
      controls.update();
    });

    return () => { controls.dispose(); v.dispose(); api.current = null; };
  }, [place, npcs.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { api.current?.mark(quest); }, [quest, place]);
  useEffect(() => { if (goTo) api.current?.go(goTo.who); }, [goTo]);

  return <div ref={host} className="absolute inset-0 touch-none" role="application" aria-label={`Bên trong ${LIFE_PLACES[place].name}: bấm vào người để nói chuyện, bấm thảm xanh 出口 để ra ngoài`} />;
}
