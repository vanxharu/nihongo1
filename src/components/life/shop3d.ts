import * as THREE from 'three';
import { plainJa, type Kit } from './life3d';
import { changeCoins, COINS, yenKanji, type Item } from './lifeSystems';
import type { Person } from './rig';

// Shopping played inside the 3D shop: walk to the shelf and take things, carry the basket to the till,
// the clerk scans them, you answer out loud (bubbles over your head) and put real notes / coins on the tray.

/** shelf: per item [x, y, z, standX, standZ]; till: where the customer stands [x, z, facing]; counter: free counter top [x, y, z]. */
export interface ShopSpec { shelf: [number, number, number, number, number][]; till: [number, number, number]; counter: [number, number, number] }
export type ShopStage = 'pick' | 'scan' | 'ask' | 'pay' | 'change' | 'done';
export interface ShopHud { stage: ShopStage; line: string; who: 'tenin' | 'me' | ''; basket: Item[]; given: number; total: number; hint: string }

const HINT: Record<ShopStage, string> = {
  pick: 'Bấm món trên kệ để lấy · bấm giỏ để trả lại món cuối · xong thì bấm レジ',
  scan: 'Nhân viên đang quét hàng…',
  ask: 'Bấm câu trả lời phía trên nhân vật',
  pay: 'Bấm tiền trong ví để đặt lên khay · bấm khay để lấy lại · bấm「これでお願いします」để trả',
  change: 'Bấm khay để nhận tiền thừa',
  done: '',
};

type Shape = ['box' | 'cyl' | 'tri' | 'ball', string, number, number, number, string?];
const SHAPE: Record<string, Shape> = {
  onigiri: ['tri', '#262626', 0.1, 0.07, 0, '#f4f4f0'], bento: ['box', '#3a2a20', 0.26, 0.06, 0.2, '#e8b04a'], sando: ['tri', '#f3ead2', 0.11, 0.08, 0, '#5aa06a'],
  karaage: ['cyl', '#d9822b', 0.07, 0.12, 0, '#f4f4f0'], ramen: ['cyl', '#f2f0e8', 0.08, 0.13, 0, '#d94f3d'], ocha: ['cyl', '#3a8a5a', 0.04, 0.22, 0, '#f4f4f0'],
  kome: ['box', '#f7f7f5', 0.3, 0.4, 0.14, '#d94f3d'], tamago: ['box', '#f1e3b0', 0.26, 0.08, 0.12], yasai: ['ball', '#5aa06a', 0.11, 0, 0],
  toriniku: ['box', '#f2a7a0', 0.24, 0.05, 0.18, '#f7f7f5'], gyunyu: ['box', '#f7f7f5', 0.09, 0.22, 0.09, '#3f7ab0'], pan: ['box', '#d9a55a', 0.14, 0.14, 0.28],
};
function itemModel(k: Kit, id: string) {
  const g = new THREE.Group(), [kind, c, a, b, d, c2] = SHAPE[id] || ['box', '#999', 0.15, 0.15, 0.15];
  if (kind === 'box') { k.box(g, a, b, d, c); if (c2) k.box(g, a * 0.6, 0.012, d * 0.6, c2, 0, b, 0); }
  else if (kind === 'cyl') { k.cyl(g, a, a * 0.85, b, c, 0, 0, 0, 10); if (c2) k.cyl(g, a * 1.02, a * 1.02, b * 0.3, c2, 0, b * 0.35, 0, 10); }
  else if (kind === 'ball') { k.ball(g, a, c, 0, a, 0); k.ball(g, a * 0.8, '#d94f3d', a * 1.3, a * 0.8, 0); k.ball(g, a * 0.7, '#e8b04a', -a * 1.2, a * 0.7, 0.03); }
  else { const m = k.put(g, new THREE.CylinderGeometry(a, a, b, 3), k.M(c), 0, a * 0.55, 0); m.rotation.x = Math.PI / 2; if (c2) { const s = k.put(g, new THREE.CylinderGeometry(a * 0.55, a * 0.55, b * 1.05, 3), k.M(c2), 0, a * 0.7, 0); s.rotation.x = Math.PI / 2; } }
  return g;
}
/** Note (rectangle) or coin (disc) with its value, as a camera-facing sprite. */
function moneySprite(c: number) {
  const note = c >= 1000, cv = document.createElement('canvas'); cv.width = note ? 256 : 128; cv.height = 128;
  const g = cv.getContext('2d')!;
  if (note) { g.fillStyle = c === 10000 ? '#d8c9a0' : c === 5000 ? '#cdb8d6' : '#b9cfe0'; g.fillRect(4, 14, 248, 100); g.strokeStyle = '#5b5346'; g.lineWidth = 4; g.strokeRect(4, 14, 248, 100); }
  else { g.fillStyle = c === 5 || c === 10 ? '#c98a4a' : c === 1 ? '#d9dcdf' : c === 500 ? '#d6c684' : '#c9ccd0'; g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#6b6457'; g.lineWidth = 5; g.stroke(); if (c === 5 || c === 50) { g.fillStyle = '#00000055'; g.beginPath(); g.arc(64, 64, 9, 0, Math.PI * 2); g.fill(); } }
  g.fillStyle = '#1f2937'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `bold ${note ? 52 : c >= 100 ? 44 : 52}px 'Noto Sans JP',sans-serif`;
  g.fillText(c.toLocaleString('ja-JP'), cv.width / 2, c === 5 || c === 50 ? 36 : 66);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); s.renderOrder = 5;
  s.scale.set(note ? 0.2 : c >= 100 ? 0.105 : 0.09, note ? 0.1 : c >= 100 ? 0.105 : 0.09, 1);
  return s;
}

export function mountShop(c: {
  k: Kit; scene: THREE.Scene; camera: THREE.PerspectiveCamera; me: Person; clerk?: Person; spec: ShopSpec; items: Item[]; wallet: number;
  goTo: (x: number, z: number, then: () => void) => void; onHud: (h: ShopHud) => void; onDone: (items: Item[], total: number) => void;
}) {
  const { k, scene, camera, me, clerk, spec, items } = c;
  const [cx, cy, cz] = spec.counter, tray = new THREE.Vector3(cx + 0.5, cy + 0.03, cz + 0.12);
  const root = new THREE.Group(), goods = new THREE.Group(), bubbles = new THREE.Group(), wallet = new THREE.Group(), onTray = new THREE.Group();
  scene.add(root); root.add(goods, onTray); scene.add(camera); camera.add(wallet, bubbles); // wallet and answer bubbles sit in front of the camera, so they fit any screen
  let stage: ShopStage = 'pick', basket: Item[] = [], bag = false, given: number[] = [], total = 0, line = '', who: ShopHud['who'] = '', now = 0, alive = true;
  const queue: { at: number; fn: () => void }[] = [], tweens: { o: THREE.Object3D; a: THREE.Vector3; b: THREE.Vector3; t: number; then?: () => void }[] = [];
  const after = (s: number, fn: () => void) => queue.push({ at: now + s, fn });
  const fly = (o: THREE.Object3D, to: THREE.Vector3, then?: () => void) => tweens.push({ o, a: o.position.clone(), b: to, t: 0, then });
  const hud = () => c.onHud({ stage, line, who, basket: [...basket], given: given.reduce((a, b) => a + b, 0), total, hint: HINT[stage] });
  const speak = (w: ShopHud['who'], ja: string) => { line = ja; who = w; (w === 'me' ? me : clerk)?.talk(Math.max(1.2, plainJa(ja).length * 0.13)); hud(); };
  let ac: AudioContext | null = null;
  const beep = (f = 1760, d = 0.09) => { try { ac ??= new AudioContext(); const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f; g.gain.value = 0.08; o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + d); } catch { /* silent till */ } };

  // shelves: one of each product standing on the shelf with its price card
  items.forEach((it, i) => {
    const s = spec.shelf[i]; if (!s) return;
    const g = itemModel(k, it.id); g.scale.setScalar(1.7); g.position.set(s[0], s[1], s[2]); g.userData.shop = { t: 'item', i }; root.add(g);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: (k.text(`${plainJa(it.ja)}\n${it.yen}円`, '#fffbe6', '#1f2937', { w: 256, h: 128 }) as THREE.MeshStandardMaterial).map, depthTest: false }));
    tag.scale.set(0.62 / 1.7, 0.31 / 1.7, 1); tag.position.y = 0.42; tag.renderOrder = 4; g.add(tag);
  });
  const till = new THREE.Sprite(new THREE.SpriteMaterial({ map: (k.text('レジ ▼', '#c2410c', '#ffffff', { w: 256, h: 96 }) as THREE.MeshStandardMaterial).map, depthTest: false }));
  till.scale.set(1, 0.38, 1); till.position.set(cx, cy + 1.25, cz); till.renderOrder = 4; till.userData.shop = { t: 'till' }; root.add(till);
  const trayMesh = k.box(root, 0.36, 0.02, 0.26, '#2f6fb0', tray.x, cy, tray.z); trayMesh.userData.shop = { t: 'tray' }; trayMesh.visible = false;
  // shopping basket on the player's arm
  const basketG = new THREE.Group(); basketG.position.set(0.3, 0.72, 0.12); basketG.userData.shop = { t: 'basket' }; me.root.add(basketG);
  k.box(basketG, 0.36, 0.2, 0.26, k.M('#c0392b', 0, 0.85)); const handle = k.put(basketG, new THREE.TorusGeometry(0.15, 0.012, 4, 10, Math.PI), k.M('#7a1f16'), 0, 0.2, 0); handle.castShadow = false;
  const inBasket: THREE.Object3D[] = [];

  const add = (i: number) => {
    if (stage !== 'pick') return;
    const it = items[i], s = spec.shelf[i]; basket.push(it);
    const m = itemModel(k, it.id); m.position.set(s[0], s[1], s[2]); root.add(m); me.face(s[0], s[2]); beep(880, 0.05);
    fly(m, basketG.getWorldPosition(new THREE.Vector3()), () => { basketG.add(m); m.position.set((inBasket.length % 3 - 1) * 0.1, 0.04 + Math.floor(inBasket.length / 3) * 0.05, 0); inBasket.push(m); });
    line = ''; hud();
  };
  const bubble = (ja: string, y: number, fn: () => void) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: (k.text(plainJa(ja), '#ffffff', '#1f2937', { w: 512, h: 104 }) as THREE.MeshStandardMaterial).map, depthTest: false }));
    const w = Math.min(1.05, 1.35 * camera.aspect); s.scale.set(w, w * 0.2, 1); s.position.set(0, y, -2); s.renderOrder = 5; s.userData.shop = { t: 'bubble', fn: () => { bubbles.clear(); speak('me', ja); after(1.3, fn); } }; bubbles.add(s);
  };
  const ask = (ja: string, yes: () => void, no: () => void) => { stage = 'ask'; speak('tenin', ja); bubble('はい、お{願|ねが}いします。', 0.52, yes); bubble('いいえ、{大丈夫|だいじょうぶ}です。', 0.27, no); };
  const sum = () => basket.reduce((a, it) => a + it.yen, 0) + (bag ? 3 : 0);
  const showWallet = () => {
    wallet.clear();
    const own = COINS.filter(v => v <= c.wallet), cols = camera.aspect < 1 ? 5 : 9, gap = Math.min(0.215, (1.38 * camera.aspect - 0.2) / (cols - 1));
    own.forEach((v, n) => { const s = moneySprite(v), row = Math.floor(n / cols), inRow = Math.min(cols, own.length - row * cols); s.position.set((n % cols - (inRow - 1) / 2) * gap, (camera.aspect < 1 ? 0.08 : -0.12) - row * 0.13, -2); s.userData.shop = { t: 'money', v }; wallet.add(s); });
  };
  const toPay = () => { total = sum(); stage = 'pay'; trayMesh.visible = true; speak('tenin', `{合計|ごうけい}${yenKanji(total)}{円|えん}です。`); showWallet(); bubble('これでお{願|ねが}いします。', 0.5, pay); };
  const askBag = () => ask('{袋|ふくろ}はご{利用|りよう}ですか。', () => {
    bag = true; goods.clear(); const b = new THREE.Group(); k.box(b, 0.3, 0.34, 0.18, '#f7f7f5'); k.box(b, 0.16, 0.08, 0.02, '#e5e5e2', 0, 0.34, 0); b.position.set(cx - 0.25, cy, cz); goods.add(b); beep(1320, 0.05); toPay();
  }, toPay);
  const startScan = () => {
    stage = 'scan'; me.setHeading(spec.till[2]); line = ''; basketG.visible = false; hud();
    basket.forEach((it, n) => after(0.5 + n * 0.55, () => { const m = itemModel(k, it.id); m.position.set(cx - 0.55 + (n % 4) * 0.2, cy, cz - 0.12 + Math.floor(n / 4) * 0.17); goods.add(m); beep(); clerk?.talk(0.4); }));
    after(0.7 + basket.length * 0.55, () => basket.some(it => it.warm)
      ? ask('お{弁当|べんとう}、{温|あたた}めますか。', () => { speak('tenin', '{少々|しょうしょう}お{待|ま}ちください。'); after(1.8, () => { beep(2100, 0.25); askBag(); }); }, askBag)
      : askBag());
  };
  const finish = () => {
    stage = 'done'; wallet.clear(); bubbles.clear(); hud(); clerk?.bow(); me.bow();
    const to = me.root.position.clone().setY(0.9); for (const o of [...goods.children]) fly(o, to, () => o.removeFromParent());
    after(1.1, () => alive && c.onDone(basket, total));
  };
  function pay() {
    const g = given.reduce((a, b) => a + b, 0);
    if (!g) { bubble('これでお{願|ねが}いします。', 0.5, pay); return; }
    if (g < total) { speak('tenin', `あと${yenKanji(total - g)}{円|えん}です。`); after(0.1, () => bubble('これでお{願|ねが}いします。', 0.5, pay)); return; }
    wallet.clear(); onTray.clear();
    if (g === total) { speak('tenin', 'ちょうどお{預|あず}かりします。ありがとうございました。'); after(1.6, finish); return; }
    stage = 'change'; speak('tenin', `${yenKanji(g - total)}{円|えん}のお{返|かえ}しです。ありがとうございました。`);
    changeCoins(g - total).forEach((v, n) => { const s = moneySprite(v); s.scale.multiplyScalar(1.5); s.position.set(tray.x - 0.12 + (n % 4) * 0.09, tray.y + 0.08 + Math.floor(n / 4) * 0.12, tray.z); s.userData.shop = { t: 'tray' }; onTray.add(s); });
  }

  const targets = [root, basketG, wallet, bubbles];
  return {
    /** Handles a click; true = it was for the shop (the room should not react). */
    click(ray: THREE.Raycaster) {
      let o: THREE.Object3D | null = ray.intersectObjects(targets, true)[0]?.object ?? null;
      while (o && !o.userData.shop) o = o.parent;
      const d = o?.userData.shop as { t: string; i?: number; v?: number; fn?: () => void } | undefined;
      if (!d) return stage !== 'pick'; // at the till the player stays put
      if (d.t === 'item' && stage === 'pick') { const s = spec.shelf[d.i!]; c.goTo(s[3], s[4], () => add(d.i!)); }
      else if (d.t === 'basket' && stage === 'pick' && basket.length) { basket.pop(); inBasket.pop()?.removeFromParent(); beep(660, 0.05); hud(); }
      else if (d.t === 'till' && stage === 'pick') { if (basket.length) c.goTo(spec.till[0], spec.till[1], startScan); else { line = ''; who = ''; c.onHud({ stage, line, who, basket: [], given: 0, total: 0, hint: 'Giỏ còn trống — lấy hàng trên kệ trước đã.' }); } }
      else if (d.t === 'bubble') d.fn!();
      else if (d.t === 'money' && stage === 'pay' && given.reduce((a, b) => a + b, 0) + d.v! <= c.wallet) {
        given.push(d.v!); const s = moneySprite(d.v!); s.scale.multiplyScalar(1.5); s.position.copy(o!.getWorldPosition(new THREE.Vector3())); onTray.add(s); beep(1200, 0.04);
        fly(s, new THREE.Vector3(tray.x - 0.12 + ((given.length - 1) % 4) * 0.09, tray.y + 0.08 + Math.floor((given.length - 1) / 4) * 0.12, tray.z)); hud();
      } else if (d.t === 'tray' && stage === 'pay') { given = []; onTray.clear(); hud(); }
      else if (d.t === 'tray' && stage === 'change') { const to = me.root.position.clone().setY(1); for (const s of [...onTray.children]) fly(s, to, () => s.removeFromParent()); beep(1500, 0.06); after(0.5, finish); stage = 'done'; }
      return true;
    },
    /** Close-up of the counter once the player is at the till. */
    cam() {
      if (stage === 'pick') return null;
      const back = camera.aspect < 1 ? 1.6 : 1;
      return { pos: new THREE.Vector3(spec.till[0] + 2.4 * back, 3.2 + 0.8 * (back - 1), spec.till[1] + 1.9 * back), look: new THREE.Vector3(cx + 0.1, cy, cz + 0.3) };
    },
    update(dt: number, t: number) {
      now = t;
      for (let i = queue.length - 1; i >= 0; i--) if (t >= queue[i].at) queue.splice(i, 1)[0].fn();
      for (let i = tweens.length - 1; i >= 0; i--) {
        const w = tweens[i]; w.t = Math.min(1, w.t + dt * 2.6); const e = w.t * w.t * (3 - 2 * w.t);
        w.o.position.lerpVectors(w.a, w.b, e); w.o.position.y += Math.sin(Math.PI * e) * 0.3;
        if (w.t >= 1) { tweens.splice(i, 1); w.then?.(); }
      }
      till.visible = stage === 'pick'; till.position.y = cy + 1.25 + Math.sin(t * 3) * 0.05;
    },
    start: hud,
    dispose() { alive = false; root.removeFromParent(); basketG.removeFromParent(); wallet.removeFromParent(); bubbles.removeFromParent(); ac?.close().catch(() => {}); },
  };
}
