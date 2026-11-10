import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LOTS, keepSide, lotFrame, pathTo, type V2 } from './townLayout';
import { type LifePlace } from '../../data/lifeStory';
import { makeKit, mount3d } from './life3d';
import { Car } from './traffic';
import { fallFor, makeFall } from './weather3d';
import type { Season, Weather } from './lifeSystems';
import { buildTown } from './buildings';
import { Person, dressFor, lookFor, passerby } from './rig';

/** hour: time of day of the current quest (lighting, lamps, lit windows). */
interface Props { season: Season; weather: Weather; hour: number; target: LifePlace | null; current: LifePlace; onArrive: (p: LifePlace) => void; walkTo: { place: LifePlace } | null; onFail: () => void }
const v3 = ([x, z]: V2) => new THREE.Vector3(x, 0, z);

export default function CityMap3D({ season, weather, hour, target, current, onArrive, walkTo, onFail }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ walk: (p: LifePlace) => void; mark: (p: LifePlace | null) => void; time: (h: number) => void } | null>(null);
  const arrive = useRef(onArrive); arrive.current = onArrive;

  useEffect(() => {
    const v = mount3d(host.current!, '#c9dbe6');
    if (!v) { onFail(); return; }
    const { scene, camera, renderer } = v, k = makeKit();
    scene.fog = new THREE.Fog('#c9dbe6', 90, 230);
    const light = v.daylight(45, { hour, overcast: weather === 'clear' ? 0 : 1 });
    const { hits, train } = buildTown(k, scene, season);
    const kind = fallFor(season, weather), fall = kind ? makeFall(kind, 45, 30) : null; if (fall) scene.add(fall.obj);
    const env = { season, weather };

    // traffic: a few small cars and a taxi on the left lane
    const cars = ([['#e8e6e1', [-75, 0]], ['#9aa3ab', [0, -75]], ['#2f4f6f', [75, 40]], ['#8a2f2f', [45, 75]], ['#1b1b1b', [-45, -75], true]] as [string, [number, number], boolean?][])
      .map(([c, start, taxi], i) => { const car = new Car(k, c, start, i * 31 + 7, taxi); scene.add(car.root); return car; });
    // windows, lamps, signs and headlights: every faintly-emissive material lights up as it gets dark
    const glowing = new Map<THREE.MeshStandardMaterial, { c: THREE.Color; i: number; red: boolean }>();
    scene.traverse(o => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.isMeshStandardMaterial && !m.map && m.emissiveIntensity > 0.01 && m.emissiveIntensity <= 0.6 && !glowing.has(m)) glowing.set(m, { c: m.emissive.clone(), i: m.emissiveIntensity, red: m.emissive.getHex() === 0xc0392b });
    });
    const warm = new THREE.Color('#ffd59a');

    // player stands at the door of where they are
    const me = new Person(k, lookFor('me', 'town', env));
    const start = lotFrame(LOTS[current]);
    me.root.position.set(start.door[0], 0, start.door[1]); me.setHeading(start.ry + Math.PI); scene.add(me.root);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.8, 24), new THREE.MeshBasicMaterial({ color: '#2dd4bf', transparent: true, opacity: 0.85 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; me.root.add(ring); // which one is me among the passers-by
    const lamp = new THREE.PointLight('#ffd8a0', 0, 40, 2); lamp.position.set(0, 7, 0); me.root.add(lamp); // street lighting around the player at night
    let elev = 1.2, lastH = -1;
    const applyTime = (h: number) => {
      if (Math.abs(h - lastH) < 0.01) return; lastH = h;
      const s = light.set(h); elev = s.elev; lamp.intensity = 120 * s.glow;
      const fog = scene.fog as THREE.Fog; fog.near = 90 - 30 * s.glow; fog.far = 230 - 60 * s.glow;
      for (const [m, b] of glowing) { if (!b.red) m.emissive.copy(b.c).lerp(warm, s.glow); m.emissiveIntensity = b.i + (b.i > 0.15 && b.i <= 0.3 ? 1.6 : 1.1) * s.glow; }
    };
    applyTime(hour);

    // passers-by walking between places
    let alive = true;
    const places = Object.keys(LOTS) as LifePlace[];
    const walkers = Array.from({ length: 7 }, (_, i) => {
      const p = new Person(k, dressFor(passerby(i * 7 + 3), env, i)), from = places[(i * 5) % places.length];
      const d = lotFrame(LOTS[from]).door; p.root.position.set(d[0] + (i % 3), 0, d[1]); scene.add(p.root);
      const next = () => alive && p.go(keepSide(pathTo([p.root.position.x, p.root.position.z], places[Math.floor(Math.random() * places.length)])).map(v3), () => setTimeout(next, 1500 + Math.random() * 4000), 1.3 + Math.random() * 0.4);
      setTimeout(next, i * 700);
      return p;
    });

    const camera0 = new THREE.Vector3(18, 26, 34).multiplyScalar(camera.aspect < 1 ? 1.5 : 1);
    camera.position.copy(me.root.position).add(camera0);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(me.root.position); controls.enableDamping = true; controls.enablePan = false;
    controls.minDistance = 10; controls.maxDistance = 110; controls.maxPolarAngle = 1.25;

    const marker = new THREE.Mesh(new THREE.ConeGeometry(1.2, 2.4, 4), new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.7 }));
    marker.rotation.x = Math.PI; marker.visible = false; scene.add(marker);
    let markPlace: LifePlace | null = null;

    api.current = {
      time: applyTime,
      walk: p => me.go(keepSide(pathTo([me.root.position.x, me.root.position.z], p)).map(v3), () => { me.setHeading(lotFrame(LOTS[p]).ry + Math.PI); arrive.current(p); }),
      mark: p => { markPlace = p; marker.visible = !!p; },
    };
    v.onClick(ray => {
      let o: THREE.Object3D | null = ray.intersectObjects(hits, false)[0]?.object ?? null;
      while (o && !o.userData.place) o = o.parent;
      if (o) api.current!.walk(o.userData.place);
    });

    const off = new THREE.Vector3();
    v.loop((dt, t) => {
      me.update(dt, t); walkers.forEach(w => w.update(dt, t)); const people = [me.root.position, ...walkers.map(w => w.root.position)]; cars.forEach(c => c.update(dt, people, cars));
      if (markPlace) { const l = LOTS[markPlace], c = lotFrame(l).center; marker.position.set(c[0], l.h + 6.5 + Math.sin(t * 3) * 0.5, c[1]); marker.rotation.y += dt * 2; }
      fall?.update(dt, t, controls.target);
      train.position.x += dt * 22; if (train.position.x > 200) train.position.x = -260;
      // camera keeps its orbit angle and follows the player; the sun's shadow box follows too
      off.copy(camera.position).sub(controls.target);
      controls.target.lerp(me.root.position, 1 - Math.exp(-dt * 4)); camera.position.copy(controls.target).add(off);
      light.sun.target.position.copy(controls.target); light.sun.position.copy(controls.target).add(new THREE.Vector3(27, 45 * elev, 36));
      controls.update();
    });

    return () => { alive = false; controls.dispose(); v.dispose(); api.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { api.current?.mark(target); }, [target]);
  useEffect(() => { api.current?.time(hour); }, [hour]);
  useEffect(() => { if (walkTo) api.current?.walk(walkTo.place); }, [walkTo]); // new object per request, so the same place can be walked to again

  return <div ref={host} className="absolute inset-0 touch-none" aria-label="Bản đồ thị trấn 3D: kéo để xoay, bấm vào toà nhà để đi tới" role="application" />;
}
