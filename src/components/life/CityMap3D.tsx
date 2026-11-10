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
import { pickSign } from './signs';
import { loadKayKit } from './kaykit';
import { Person, dressFor, lookFor, makeBike, passerby, type Look } from './rig';

/** hour: time of day of the current quest (lighting, lamps, lit windows). */
/** bike: ride the bicycle between places (parked by the sidewalk, you walk the last metres through the door). */
interface Props { season: Season; weather: Weather; hour: number; target: LifePlace | null; current: LifePlace; onArrive: (p: LifePlace) => void; walkTo: { place: LifePlace } | null; bike: boolean; onFail: () => void; onSign?: (text: string) => void; mine?: Look }
const v3 = ([x, z]: V2) => new THREE.Vector3(x, 0, z);

export default function CityMap3D({ season, weather, hour, target, current, onArrive, walkTo, bike, onFail, onSign, mine }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ walk: (p: LifePlace) => void; mark: (p: LifePlace | null) => void; time: (h: number) => void; bike: (on: boolean) => void } | null>(null);
  const arrive = useRef(onArrive); arrive.current = onArrive;
  const sign = useRef(onSign); sign.current = onSign;

  const now = useRef({ target, hour, bike, walkTo }); now.current = { target, hour, bike, walkTo };
  useEffect(() => {
    // cars, benches and bins are KayKit models: load them first (once), then build the town
    let stop: (() => void) | undefined, dead = false;
    void loadKayKit().then(() => {
      if (dead) return; stop = start();
      const p = now.current, a = api.current; if (!a) return;
      a.mark(p.target); a.time(p.hour); a.bike(p.bike); if (p.walkTo) a.walk(p.walkTo.place);
    });
    return () => { dead = true; stop?.(); };
    function start(): (() => void) | undefined {
    const v = mount3d(host.current!, '#c9dbe6');
    if (!v) { onFail(); return; }
    const { scene, camera, renderer } = v, k = makeKit();
    scene.fog = new THREE.Fog('#c9dbe6', 110, 260);
    const light = v.daylight(45, { hour, overcast: weather === 'clear' ? 0 : 1 });
    const { hits, signHits, train, doors } = buildTown(k, scene, season);
    const kind = fallFor(season, weather), fall = kind ? makeFall(kind, 45, 30) : null; if (fall) scene.add(fall.obj);
    const env = { season, weather };
    // big summer-sky clouds (入道雲) piled up around the horizon; they drift slowly and dim with the evening
    const cloudMat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }), clouds = new THREE.Group(); scene.add(clouds);
    for (let i = 0; i < 11; i++) {
      const c = new THREE.Group(), a = i * 0.571 + (i % 3) * 0.2, r = 170 + (i % 4) * 22, big = 1 + (i % 3) * 0.5;
      for (let j = 0; j < 7; j++) { const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(9 * big * (1 - j * 0.07), 2), cloudMat); puff.position.set((j - 3) * 7.5 * big + ((j * 37) % 5), ((j * 53) % 7) * 1.6 * big + (j % 2) * 6 * big, ((j * 29) % 6) - 3); puff.scale.y = 0.8; c.add(puff); }
      c.position.set(Math.cos(a) * r, 26 + (i % 5) * 9, Math.sin(a) * r); c.lookAt(0, c.position.y, 0); clouds.add(c);
    }
    const cloudDay = new THREE.Color(weather === 'clear' ? '#ffffff' : '#aab2ba'), cloudNight = new THREE.Color('#27304a');

    // traffic: a few small cars and a taxi on the left lane
    const cars = ([['#e8e6e1', [-75, 0]], ['#9aa3ab', [0, -75]], ['#2f4f6f', [75, 40]], ['#8a2f2f', [45, 75]], ['#1b1b1b', [-45, -75], true]] as [string, [number, number], boolean?][])
      .map(([c, start, taxi], i) => { const car = new Car(k, c, start, i * 31 + 7, taxi); scene.add(car.root); return car; });
    // windows, lamps, signs and headlights: every faintly-emissive material lights up as it gets dark
    const glowing = new Map<THREE.MeshStandardMaterial, { c: THREE.Color; i: number; red: boolean }>();
    scene.traverse(o => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m?.isMeshStandardMaterial && !m.map && m.emissiveIntensity > 0.01 && m.emissiveIntensity <= 0.6 && !glowing.has(m)) glowing.set(m, { c: m.emissive.clone(), i: m.emissiveIntensity, red: m.emissive.getHex() === 0xc0392b });
    });
    // signboards and road signs (textured faces flagged `lit`) switch on at dusk
    const litSigns = new Map<THREE.MeshStandardMaterial, number>();
    scene.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial && m.userData.lit && !litSigns.has(m)) litSigns.set(m, m.emissiveIntensity); });
    const warm = new THREE.Color('#ffd59a');

    // player stands at the door of where they are
    const me = new Person(k, lookFor('me', 'town', env, mine));
    const start = lotFrame(LOTS[current]), out = doors[current];
    me.root.position.set(start.door[0], 0, start.door[1]); me.setHeading(start.ry + Math.PI); scene.add(me.root);
    // coming out of the building: start inside, the door opens as you reach it
    if (out) { me.root.position.copy(out.inside); me.go([out.front, v3(start.door)], undefined, 1.5); }

    // the bicycle: parked beside the sidewalk point of a place, or under the player while riding
    const cycle = makeBike(k); let useBike = bike;
    const park = (p: LifePlace) => {
      const f = lotFrame(LOTS[p]); me.mount(null);
      cycle.position.set(f.door[0] + Math.cos(f.ry) * 1.4, 0, f.door[1] - Math.sin(f.ry) * 1.4); cycle.rotation.set(0, f.ry + Math.PI / 2, 0); scene.add(cycle);
    };
    if (useBike) park(current);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.8, 24), new THREE.MeshBasicMaterial({ color: '#2dd4bf', transparent: true, opacity: 0.85 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.05; me.root.add(ring); // which one is me among the passers-by
    const lamp = new THREE.PointLight('#ffd8a0', 0, 40, 2); lamp.position.set(0, 7, 0); me.root.add(lamp); // street lighting around the player at night
    let elev = 1.2, lastH = -1;
    const applyTime = (h: number) => {
      if (Math.abs(h - lastH) < 0.01) return; lastH = h;
      const s = light.set(h); elev = s.elev; lamp.intensity = 120 * s.glow;
      const fog = scene.fog as THREE.Fog; fog.near = 110 - 40 * s.glow; fog.far = 260 - 80 * s.glow;
      for (const [m, b] of glowing) { if (!b.red) m.emissive.copy(b.c).lerp(warm, s.glow); m.emissiveIntensity = b.i + (b.i > 0.15 && b.i <= 0.3 ? 1.6 : 1.1) * s.glow; }
      for (const [m, i] of litSigns) m.emissiveIntensity = i + 0.75 * s.glow;
      cloudMat.color.copy(cloudDay).lerp(new THREE.Color('#ffb48a'), s.dusk ? 0.35 : 0).lerp(cloudNight, s.glow);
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
      walk: p => {
        const ride = () => me.go(keepSide(pathTo([me.root.position.x, me.root.position.z], p)).map(v3), () => {
          if (me.riding) park(p);
          const d = doors[p]; me.setHeading(lotFrame(LOTS[p]).ry + Math.PI);
          if (!d) return arrive.current(p);
          // walk up to the door, let it open, step inside
          me.go([d.front], () => setTimeout(() => alive && me.go([d.inside], () => arrive.current(p), 1.4), d.auto ? 250 : 550), 1.6);
        }, useBike ? 10 : undefined);
        if (!useBike) return ride();
        if (me.riding) return ride();
        me.go([cycle.position.clone()], () => { cycle.removeFromParent(); me.mount(cycle); ride(); }, 2.2); // get on the parked bike first
      },
      bike: on => {
        useBike = on;
        if (on && !me.riding && !cycle.parent) { cycle.position.copy(me.root.position).add(new THREE.Vector3(1.2, 0, 0)); cycle.rotation.set(0, me.root.rotation.y, 0); scene.add(cycle); }
        if (!on) { if (me.riding) { me.mount(null); me.stop(); } cycle.removeFromParent(); }
      },
      mark: p => { markPlace = p; marker.visible = !!p; },
    };
    v.onClick(ray => {
      // a sign you tap from close enough opens its reading card; from far away the tap means "walk to that building"
      const sg = pickSign(ray, signHits), place = ray.intersectObjects(hits, false)[0];
      if (sg && sg.distance < 48 && (!place || sg.distance < place.distance + 6)) return sign.current?.(sg.text);
      let o: THREE.Object3D | null = place?.object ?? null;
      while (o && !o.userData.place) o = o.parent;
      if (o) api.current!.walk(o.userData.place);
    });

    // doors open while the player is close (自動ドア / pushed open), the konbini door chimes
    let ac: AudioContext | null = null;
    const chime = () => {
      try {
        ac ??= new AudioContext(); const t0 = ac.currentTime;
        [[1318.5, 0], [987.8, 0.32]].forEach(([f, dt0]) => { const o = ac!.createOscillator(), g = ac!.createGain(); o.frequency.value = f; o.type = 'sine'; g.gain.setValueAtTime(0.0001, t0 + dt0); g.gain.exponentialRampToValueAtTime(0.12, t0 + dt0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dt0 + 0.9); o.connect(g).connect(ac!.destination); o.start(t0 + dt0); o.stop(t0 + dt0 + 1); });
      } catch { /* no audio: the door still opens */ }
    };
    const near = new Map<LifePlace, boolean>();
    const off = new THREE.Vector3();
    v.loop((dt, t) => {
      for (const [id, d] of Object.entries(doors) as [LifePlace, NonNullable<typeof doors[LifePlace]>][]) {
        const close = me.root.position.distanceTo(d.front) < 2.6 || me.root.position.distanceTo(d.inside) < 1.5;
        if (close !== near.get(id)) { near.set(id, close); d.open(close); if (close && id === 'konbini') chime(); }
        d.update(dt);
      }
      me.update(dt, t); walkers.forEach(w => w.update(dt, t)); const people = [me.root.position, ...walkers.map(w => w.root.position)]; cars.forEach(c => c.update(dt, people, cars));
      if (markPlace) { const l = LOTS[markPlace], c = lotFrame(l).center; marker.position.set(c[0], l.h + 6.5 + Math.sin(t * 3) * 0.5, c[1]); marker.rotation.y += dt * 2; }
      fall?.update(dt, t, controls.target); clouds.rotation.y += dt * 0.004; clouds.position.set(controls.target.x, 0, controls.target.z);
      train.position.x += dt * 22; if (train.position.x > 200) train.position.x = -260;
      // camera keeps its orbit angle and follows the player; the sun's shadow box follows too
      off.copy(camera.position).sub(controls.target);
      controls.target.lerp(me.root.position, 1 - Math.exp(-dt * 4)); camera.position.copy(controls.target).add(off);
      light.sun.target.position.copy(controls.target); light.sun.position.copy(controls.target).add(new THREE.Vector3(27, 45 * elev, 36));
      controls.update();
    });

    return () => { alive = false; controls.dispose(); v.dispose(); ac?.close().catch(() => {}); api.current = null; };
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { api.current?.mark(target); }, [target]);
  useEffect(() => { api.current?.time(hour); }, [hour]);
  useEffect(() => { api.current?.bike(bike); }, [bike]);
  useEffect(() => { if (walkTo) api.current?.walk(walkTo.place); }, [walkTo]); // new object per request, so the same place can be walked to again

  return <div ref={host} className="absolute inset-0 touch-none" aria-label="Bản đồ thị trấn 3D: kéo để xoay, bấm vào toà nhà để đi tới, phóng to rồi bấm vào bảng hiệu / biển báo để học chữ" role="application" />;
}
