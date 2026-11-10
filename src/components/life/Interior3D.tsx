import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LIFE_CAST, LIFE_PLACES, type LifePlace } from '../../data/lifeStory';
import { FLOORS, bake, makeKit, mount3d, plainJa } from './life3d';
import { Person, lookFor, type Look } from './rig';
import { ROOMS, workPiece, type Spot } from './rooms';
import { collectSignHits, pickSign, signMark } from './signs';
import { NavGrid } from './navGrid';
import { loadKayKit } from './kaykit';
import { fallFor, makeFall } from './weather3d';
import { mountShop, type ShopHud } from './shop3d';
import { SHOP, type Item } from './lifeSystems';
import type { FieldJob, Season, Weather } from './lifeSystems';

interface Props {
  hour: number; season: Season; weather: Weather;
  place: LifePlace; npcs: string[]; quest: string | null;
  onTalk: (who: string) => void; onExit: () => void; onRest: () => void; onFail: () => void;
  goTo: { who: string } | null;
  /** Conversation in progress with this person: cinematic over-the-shoulder camera. */
  focus: string | null;
  /** Someone is saying a line now (mouth + gesture for `seconds`). `n` makes repeats distinct. */
  speak: { who: string; seconds: number; n: number } | null;
  /** 3D work shift round: three pieces at the work bench, `yes` is the right one; onPick reports the tap. */
  work?: { job: FieldJob; round: number; yes: number } | null;
  onPick?: (right: boolean) => void;
  /** Shopping in the room (konbini / super): wallet = money the player may spend. */
  shop?: { wallet: number } | null;
  onShopHud?: (h: ShopHud) => void;
  onShopDone?: (items: Item[], total: number) => void;
  /** A poster / sign in the room was tapped. */
  onSign?: (text: string) => void;
  /** The player's own body and clothes; changing it re-dresses the player on the spot. */
  mine?: Look;
  /** The player walked up to something usable in the room (RoomAct id: wardrobe, mirror, clothes rack, styling chair). */
  onUse?: (id: string) => void;
}

export default function Interior3D({ hour, season, weather, place, npcs, quest, onTalk, onExit, onRest, onFail, goTo, focus, speak, work, onPick, shop, onShopHud, onShopDone, onSign, mine, onUse }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const cb = useRef({ onTalk, onExit, onRest, onPick, onShopHud, onShopDone, onSign, onUse }); cb.current = { onTalk, onExit, onRest, onPick, onShopHud, onShopDone, onSign, onUse };
  const api = useRef<{ time: (h: number) => void; go: (who: string) => void; mark: (w: string | null) => void; focus: (w: string | null) => void; speak: (w: string, s: number) => void; work: (w: Props['work']) => void; shop: (w: Props['shop']) => void; look: (l: Look | undefined) => void } | null>(null);

  const now = useRef({ quest, hour, focus, work, shop, goTo }); now.current = { quest, hour, focus, work, shop, goTo };
  useEffect(() => {
    // the KayKit furniture is loaded first (once, ~1 MB), then the room is built; props that changed meanwhile are applied after
    let stop: (() => void) | undefined, dead = false;
    void loadKayKit().then(() => {
      if (dead) return; stop = start();
      const p = now.current, a = api.current; if (!a) return;
      a.mark(p.quest); a.time(p.hour); a.focus(p.focus); a.work(p.work ?? null); if (p.shop) a.shop(p.shop); if (p.goTo) a.go(p.goTo.who);
    });
    return () => { dead = true; stop?.(); };
    function start(): (() => void) | undefined {
    const k = makeKit(), info = LIFE_PLACES[place];
    const room = new THREE.Group();
    const spec = ROOMS[place](k, room);
    const v = mount3d(host.current!, spec.outdoor ? '#cfe1ea' : '#23272e');
    if (!v) { onFail(); return; }
    const { scene, camera, renderer } = v, { W, D, H } = spec;
    const light = v.daylight(12, { warm: place === 'izakaya', hour, indoor: !spec.outdoor, overcast: weather === 'clear' ? 0 : 1 });
    const kind = spec.outdoor ? fallFor(season, weather) : null, fall = kind ? makeFall(kind, 14, 12) : null; if (fall) scene.add(fall.obj); // only the open-air shrine gets rain / snow / petals
    const win = k.M('#b9d6e6', 0.55) as THREE.MeshStandardMaterial, day = new THREE.Color('#b9d6e6'), dark = new THREE.Color('#1d2840');
    const lantern = new THREE.PointLight('#ffb070', 0, 20, 2); lantern.position.set(0, 4, 0); scene.add(lantern);
    let lastH = -1;
    const applyTime = (h: number) => {
      if (Math.abs(h - lastH) < 0.01) return; lastH = h;
      const s = light.set(h);
      win.color.copy(day).lerp(dark, s.glow); win.emissive.copy(win.color); win.emissiveIntensity = 0.55 - 0.15 * s.glow; // windows go dark outside at night
      lantern.intensity = spec.outdoor ? 60 * s.glow : 0; // lantern glow at the night shrine
    };
    applyTime(hour);
    scene.add(room);

    // shell: floor, back + side walls with skirting, or open grounds outdoors
    const floor = k.panel(room, spec.outdoor ? 60 : W, spec.outdoor ? 40 : D, k.pattern(FLOORS[spec.floor], spec.outdoor ? [16, 10] : [W / 2, D / 2]), 0, 0.005, 0);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.userData.keep = true;
    if (!spec.outdoor) {
      for (const [w, d, x, z] of [[W, 0.25, 0, -D / 2 - 0.12], [0.25, D, -W / 2 - 0.12, 0], [0.25, D, W / 2 + 0.12, 0]] as const) {
        k.box(room, w, H, d, spec.wall, x, 0, z); k.box(room, Math.max(w, 0.3), 0.12, Math.max(d, 0.3), '#6b625a', x, 0, z);
      }
      const sign = k.panel(room, 3, 0.55, k.text(plainJa(info.ja), '#ffffff', '#1f2937', { w: 512, h: 96 }), -W / 2 + 2, H - 0.45, -D / 2 + 0.02); sign.castShadow = false; signMark(room, plainJa(info.ja), 3, 0.55, -W / 2 + 2, H - 0.45, -D / 2 + 0.02);
    }
    const mat = k.panel(room, 2.2, 1, k.M('#3f6f4f'), 0, 0.02, D / 2 - 0.5); mat.rotation.x = -Math.PI / 2;
    // walkable grid from every piece of furniture between ankle and head height (before baking merges them)
    const nav = new NavGrid(W, D), bb = new THREE.Box3();
    room.updateMatrixWorld(true);
    room.traverse(o => {
      const m = o as THREE.Mesh; if (!m.isMesh || m === floor || m === mat) return;
      bb.setFromObject(m);
      if (bb.max.y < 0.12 || bb.min.y > 1.5 || bb.max.x < -W / 2 || bb.min.x > W / 2 || bb.max.z < -D / 2 || bb.min.z > D / 2) return;
      if (spec.raised?.some(([a, b, c, d]) => bb.min.x >= a - 0.1 && bb.max.x <= c + 0.1 && bb.min.z >= b - 0.1 && bb.max.z <= d + 0.1)) return; // 座敷: you step up onto it
      nav.block(bb.min.x, bb.min.z, bb.max.x, bb.max.z, 0.25);
    });
    const signHits = collectSignHits(room, scene);
    bake(room);

    // click targets
    const pick: THREE.Object3D[] = [floor];
    const hitBox = (w: number, h: number, d: number, x: number, z: number, data: Record<string, unknown>) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), k.M('#000')); m.position.set(x, h / 2, z); m.visible = false; Object.assign(m.userData, data); scene.add(m); pick.push(m); };
    hitBox(2.4, 0.4, 1.2, 0, D / 2 - 0.5, { act: 'exit' });
    const exitSign = new THREE.Sprite(new THREE.SpriteMaterial({ map: (k.text('出口 EXIT', '#2e7d32', '#ffffff', { w: 256, h: 96 }) as THREE.MeshStandardMaterial).map, depthTest: false }));
    exitSign.scale.set(1.4, 0.52, 1); exitSign.position.set(0, 0.9, D / 2 - 0.5); exitSign.renderOrder = 3; exitSign.userData.act = 'exit'; scene.add(exitSign); pick.push(exitSign);
    if (spec.bed) hitBox(2, 0.6, 2.6, spec.bed[0], spec.bed[1] - 0.4, { act: 'rest' });
    spec.seats.forEach((s, i) => hitBox(0.7, 1, 0.7, s.x, s.z, { seat: i }));
    (spec.acts || []).forEach((a, i) => {
      hitBox(a.w, a.h, a.d, a.x, a.z, { use: i });
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: (k.text(a.label, '#fff8e6', '#7a4a00', { w: 320, h: 96 }) as THREE.MeshStandardMaterial).map, depthTest: false, opacity: 0.95, transparent: true }));
      tag.scale.set(1.25, 0.38, 1); tag.position.set(a.x, a.h + 0.35, a.z); tag.renderOrder = 3; tag.userData.use = i; scene.add(tag); pick.push(tag);
    });

    // people
    const people: Record<string, Person> = {}, spotOf: Record<string, Spot> = {}, labels: THREE.Sprite[] = [];
    const place1 = (p: Person, s: Spot) => {
      p.root.position.set(s.x, 0, s.z); p.setHeading(s.ry);
      if (s.pose === 'sit') p.sit(s.h ?? 0.45);
      if (s.pose === 'kneel') { p.sit(0, true); p.root.position.y = s.h ?? 0; }
      if (s.pose === 'work') p.mode = 'work';
    };
    npcs.forEach((who, i) => {
      const c = LIFE_CAST[who]; if (!c) return;
      const p = new Person(k, lookFor(who, place, { season, weather })), s = spec.spots[i] ?? { x: -5 + i * 1.6, z: 3, ry: Math.PI, pose: 'stand' as const };
      place1(p, s); nav.block(s.x - 0.15, s.z - 0.15, s.x + 0.15, s.z + 0.15, 0.25); spotOf[who] = s; people[who] = p; p.root.userData.who = who; scene.add(p.root); pick.push(p.root);
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: (k.text(plainJa(c.name), '#fff8e6', '#7a4a00', { w: 256, h: 80 }) as THREE.MeshStandardMaterial).map, depthTest: false, opacity: 0.92, transparent: true }));
      label.scale.set(0.95, 0.3, 1); label.position.y = 2.15; label.renderOrder = 3; label.userData.who = who; p.root.add(label); labels.push(label);
    });
    const me = new Person(k, lookFor('me', place, { season, weather }, mine));
    me.root.position.set(0, 0, D / 2 + 1.2); me.setHeading(Math.PI); scene.add(me.root);
    me.go([new THREE.Vector3(0, 0, D / 2 - 1)], undefined, 1.4); // step in through the entrance

    const marker = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 4), new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0.8 }));
    marker.rotation.x = Math.PI; marker.visible = false; scene.add(marker);
    let markWho: string | null = null;

    const clampIn = (x: number, z: number) => new THREE.Vector3(Math.max(-W / 2 + 0.5, Math.min(W / 2 - 0.5, x)), 0, Math.max(-D / 2 + 0.5, Math.min(D / 2 - 0.4, z)));
    const via = (to: THREE.Vector3, onto = true) => nav.path([me.root.position.x, me.root.position.z], [to.x, to.z], onto).map(([x, z]) => new THREE.Vector3(x, 0, z));
    let pending: { at: number; fn: () => void } | null = null, now = 0;
    const goWho = (who: string) => {
      const p = people[who], s = spotOf[who]; if (!p || !s) return;
      const m = s.meet, ap = s.ap ?? 1.1;
      const to = m ? clampIn(m.x + Math.sin(m.ry) * 0.55, m.z + Math.cos(m.ry) * 0.55) : clampIn(s.x + Math.sin(s.ry) * ap, s.z + Math.cos(s.ry) * ap);
      me.root.position.y = 0; pending = null;
      me.go(via(to), () => {
        if (m) { me.root.position.set(m.x, m.floor ? m.h : 0, m.z); me.sit(m.floor ? 0 : m.h, m.floor); } // sit down with someone who is seated
        me.face(p.root.position.x, p.root.position.z);
        if (s.pose === 'stand') p.face(me.root.position.x, me.root.position.z);
        if (s.pose === 'work') p.mode = 'idle';
        p.bow(); me.bow();
        pending = { at: now + 0.9, fn: () => cb.current.onTalk(who) };
      }, 2.8);
    };

    // camera: framed overview; cinematic over-the-shoulder shot while talking
    const fit = () => Math.min(30, camera.aspect < 1 ? 10.5 / camera.aspect : 13);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.8, camera.aspect < 1 ? 2.2 : 0.4);
    camera.position.set(0, fit() * (spec.outdoor ? 0.85 : 0.62), controls.target.z + fit() * (spec.outdoor ? 0.6 : 0.8));
    controls.enableDamping = true; controls.enablePan = false; controls.minDistance = 4; controls.maxDistance = 32;
    controls.minPolarAngle = 0.3; controls.maxPolarAngle = 1.3; controls.minAzimuthAngle = -1; controls.maxAzimuthAngle = 1;
    const saved = { pos: camera.position.clone(), target: controls.target.clone() };
    let shot: string | null = null, restoring = 0;
    const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();

    // 3D work shift: pieces appear at the bench, the player works there, the camera moves in close
    const pieces = new THREE.Group(); scene.add(pieces); pick.push(pieces);
    let working = false, yes = -1, answered = true, lifted: THREE.Object3D | null = null;
    const workCam = new THREE.Vector3(), workLook = new THREE.Vector3();
    let shopCtl: ReturnType<typeof mountShop> | null = null, shopCam = false;
    const setWork = (w: Props['work']) => {
      pieces.clear(); lifted = null;
      if (!w || !spec.work) { if (working) { working = false; me.root.visible = true; controls.enabled = true; restoring = 1.5; } return; }
      const [ax, az, ary] = spec.work.at, sl = spec.work.slots;
      const sy = sl[1][1], sz = sl[1][2];
      workLook.set(ax, sy, sz); workCam.set(ax, Math.max(sy + 1.1, 1.6), az); // first person from where the player stands, so the body never hides the pieces
      workCam.addScaledVector(workCam.clone().sub(workLook), camera.aspect < 1 ? 2.2 : 0.25); // step back, more on a tall phone screen so all three fit
      const stand = () => { me.setHeading(ary); me.root.visible = false; };
      if (!working) { working = true; saved.pos.copy(camera.position); saved.target.copy(controls.target); controls.enabled = false; me.root.position.y = 0; pending = null; me.go(via(clampIn(ax, az)), stand, 2.8); } else stand();
      yes = w.yes; answered = false;
      sl.forEach(([x, y, z], i) => { const g = workPiece(k, w.job, i === w.yes); g.position.set(x, y, z); g.rotation.y = (i - 1) * 0.5 + (w.round % 3) * 0.4; g.userData.piece = i; pieces.add(g); });
    };

    api.current = {
      look: l => me.build(k, lookFor('me', place, { season, weather }, l)),
      time: applyTime,
      go: goWho,
      mark: w => { markWho = w; marker.visible = !!w && !!people[w]; },
      focus: w => {
        if (w && people[w] && !shot) { saved.pos.copy(camera.position); saved.target.copy(controls.target); }
        shot = w && people[w] ? w : null; controls.enabled = !shot;
        labels.forEach(l => { l.visible = !shot; }); marker.visible = !shot && !!markWho && !!people[markWho];
        if (!shot) restoring = 1.5;
      },
      work: setWork,
      shop: w => {
        shopCtl?.dispose(); shopCtl = null; if (shopCam) { shopCam = false; controls.enabled = true; restoring = 1.5; }
        if (!w || !spec.shop || (place !== 'konbini' && place !== 'super')) return;
        shopCtl = mountShop({ k, scene, camera, me, clerk: people.tenin, spec: spec.shop, items: SHOP[place], wallet: w.wallet,
          goTo: (x, z, then) => { me.root.position.y = 0; pending = null; me.go(via(clampIn(x, z)), then, 2.8); },
          onHud: h => cb.current.onShopHud?.(h), onDone: (items, total) => cb.current.onShopDone?.(items, total) });
        shopCtl.start();
      },
      speak: (w, s) => { const p = w === 'me' ? me : people[w]; if (!p) return; p.talk(s); if (p !== me && spotOf[w]?.pose === 'stand') p.face(me.root.position.x, me.root.position.z); },
    };
    v.onClick(ray => {
      if (shot) return;
      if (shopCtl?.click(ray)) return;
      const hit = ray.intersectObjects(pick, true)[0];
      if (!working && !shopCtl) { const sg = pickSign(ray, signHits); if (sg && (!hit || sg.distance < hit.distance)) return cb.current.onSign?.(sg.text); } // posters and signs on the walls: tap to read
      if (!hit) return;
      let o: THREE.Object3D | null = hit.object;
      while (o && o.userData.who === undefined && o.userData.act === undefined && o.userData.seat === undefined && o.userData.piece === undefined && o.userData.use === undefined && o !== floor) o = o.parent;
      if (!o) return;
      if (shopCtl && o.userData.who) return; // no chatting with a basket in hand
      if (working) { // during a shift only the pieces react
        if (o.userData.piece === undefined || answered) return;
        answered = true; lifted = o; cb.current.onPick?.(o.userData.piece === yes);
        return;
      }
      me.root.position.y = 0; pending = null;
      if (o.userData.who) goWho(o.userData.who);
      else if (o.userData.act === 'exit') me.go(via(clampIn(0, D / 2 - 0.4)), () => me.go([new THREE.Vector3(0, 0, D / 2 + 1.2)], () => cb.current.onExit(), 1.6), 2.8);
      else if (o.userData.act === 'rest' && spec.bed) me.go(via(clampIn(spec.bed[0] + 1.5, spec.bed[1] + 0.5)), () => { me.face(spec.bed![0], spec.bed![1]); cb.current.onRest(); }, 2.8);
      else if (o.userData.use !== undefined) { const a = spec.acts![o.userData.use]; me.go(via(clampIn(a.at[0], a.at[1])), () => { me.face(a.x, a.z); cb.current.onUse?.(a.id); }, 2.8); }
      else if (o.userData.seat !== undefined) {
        const s = spec.seats[o.userData.seat];
        me.go(via(clampIn(s.x + Math.sin(s.ry) * 0.55, s.z + Math.cos(s.ry) * 0.55)), () => { me.root.position.set(s.x, s.floor ? s.h : 0, s.z); me.setHeading(s.ry); me.sit(s.floor ? 0 : s.h, s.floor); }, 2.8);
      } else me.go(via(clampIn(hit.point.x, hit.point.z), false), undefined, 2.8);
    });

    v.loop((dt, t) => {
      now = t;
      me.update(dt, t); for (const p of Object.values(people)) p.update(dt, t);
      if (me.mode !== 'sit' && me.mode !== 'kneel') { const { x, z } = me.root.position, h = spec.raised?.find(([a, b, c, d]) => x > a && x < c && z > b && z < d)?.[4] ?? 0; me.root.position.y += (h - me.root.position.y) * Math.min(1, dt * 12); }
      if (pending && t >= pending.at) { const f = pending.fn; pending = null; f(); }
      fall?.update(dt, t, controls.target);
      for (const m of spec.movers || []) { m.position.x += dt * 0.7; if (m.position.x > 5.4) m.position.x = -5.4; }
      if (markWho && people[markWho]) { const p = people[markWho].root.position; marker.position.set(p.x, p.y + people[markWho].headY + 0.75 + Math.sin(t * 3) * 0.08, p.z); marker.rotation.y += dt * 2; }
      const f = 1 - Math.exp(-dt * 3);
      if (lifted) { lifted.position.y += dt * 0.9; lifted.scale.multiplyScalar(1 - dt * 1.2); }
      shopCtl?.update(dt, t);
      const sc = shopCtl?.cam();
      if (sc && !shot) {
        if (!shopCam) { shopCam = true; saved.pos.copy(camera.position); saved.target.copy(controls.target); controls.enabled = false; }
        camera.position.lerp(sc.pos, f); controls.target.lerp(sc.look, f); camera.lookAt(controls.target);
      } else if (working && !shot) {
        camera.position.lerp(workCam, f); controls.target.lerp(workLook, f); camera.lookAt(controls.target);
      } else if (shot) {
        const npc = people[shot], a = me.root.position, b = npc.root.position;
        // two-shot from the side (front of the room), slightly behind the player: both faces in three-quarter view
        const dir = b.clone().sub(a).setY(0).normalize(), side = new THREE.Vector3(dir.z, 0, -dir.x);
        if (side.z < 0) side.negate();
        const mid = a.clone().add(b).multiplyScalar(0.5), eye = (a.y + me.headY + b.y + npc.headY) / 2;
        camPos.copy(mid).addScaledVector(side, 2.3 + a.distanceTo(b) * 0.6).addScaledVector(dir, -0.9).setY(eye + 0.25);
        camLook.copy(mid).addScaledVector(dir, 0.3).setY(eye - 0.4);
        camera.position.lerp(camPos, f); controls.target.lerp(camLook, f); camera.lookAt(controls.target);
      } else if (restoring > 0) {
        camera.position.lerp(saved.pos, f); controls.target.lerp(saved.target, f); camera.lookAt(controls.target);
        restoring -= dt;
      } else controls.update();
    });

    return () => { shopCtl?.dispose(); controls.dispose(); v.dispose(); api.current = null; };
    }
  }, [place, npcs.join()]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { api.current?.mark(quest); }, [quest, place]);
  useEffect(() => { api.current?.time(hour); }, [hour]);
  const lookKey = JSON.stringify(mine ?? null), first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } api.current?.look(mine); }, [lookKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (goTo) api.current?.go(goTo.who); }, [goTo]);
  useEffect(() => { api.current?.focus(focus); }, [focus]);
  useEffect(() => { if (speak) api.current?.speak(speak.who, speak.seconds); }, [speak]);
  useEffect(() => { api.current?.work(work ?? null); }, [work]);
  useEffect(() => { api.current?.shop(shop ?? null); }, [!!shop]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={host} className="absolute inset-0 touch-none" role="application" aria-label={`Bên trong ${LIFE_PLACES[place].name}: bấm vào người để nói chuyện, bấm ghế để ngồi, bấm 出口 để ra ngoài`} />;
}
