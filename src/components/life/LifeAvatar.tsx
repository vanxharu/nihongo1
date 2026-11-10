import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Check, Shirt, X } from 'lucide-react';
import { makeKit, mount3d } from './life3d';
import { Person, type Look } from './rig';
import { Ruby } from './LifeExtras';
import type { Season } from './lifeSystems';
import {
  ASK, AVATAR, BODY, CLERK, HAIR_COLORS, HAIR_STYLES, SALON, SIZES, SKINS, SLOTS, STYLIST, WEAR, avatarLook, sizeFor, smartness, sold, toggleWear, warmth, weatherEffect,
  type Avatar, type HairStyle, type Size, type Slot, type Wear, type Wearing,
} from './lifeWardrobe';

// The player's own look: character creation / mirror, the wardrobe in the dorm room,
// the clothes shop (ask for the item and your size in Japanese) and the hair salon (order the cut in Japanese).

const yen = (n: number) => `¥${n.toLocaleString('ja-JP')}`;
const SEASON_HINT: Record<Season, string> = { spring: 'Mùa xuân: áo dài tay là vừa.', summer: 'Mùa hè: mặc mỏng, mát.', autumn: 'Mùa thu: thêm áo dài tay hoặc áo khoác mỏng.', winter: 'Mùa đông: cần áo khoác, khăn, mũ len.' };

/** A turning 3D figure of the player in a given look. */
export function AvatarPreview({ look, className = '' }: { look: Look; className?: string }) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<((l: Look) => void) | null>(null);
  const [flat, setFlat] = useState(false);
  useEffect(() => {
    const v = mount3d(host.current!, '#e8eef3');
    if (!v) { setFlat(true); return; }
    const k = makeKit(), pivot = new THREE.Group(); v.scene.add(pivot);
    // a bright fitting-room light of its own (the game's day/night light would leave the figure in the dark)
    v.scene.background = new THREE.Color('#e8eef3');
    const key = new THREE.DirectionalLight('#fff4e2', 2.4); key.position.set(2.5, 4, 3.5); key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, { left: -2, right: 2, top: 3, bottom: -1, near: 0.5, far: 12 });
    const rim = new THREE.DirectionalLight('#cfe0ff', 0.9); rim.position.set(-3, 2.5, -3);
    v.scene.add(new THREE.HemisphereLight('#ffffff', '#b8c0c8', 1.5), key, rim);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), new THREE.MeshStandardMaterial({ color: '#cfd8df', roughness: 1 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; v.scene.add(floor);
    const me = new Person(k, look); pivot.add(me.root);
    v.camera.position.set(0, 1.2, 3.5); v.camera.lookAt(0, 0.98, 0);
    // drag sideways to turn the figure; it sways slowly on its own otherwise
    let turn = 0.35, drag: number | null = null, idle = 0;
    const el = v.renderer.domElement; el.style.touchAction = 'pan-y'; el.style.cursor = 'grab';
    const down = (e: PointerEvent) => { drag = e.clientX; }, up = () => { drag = null; };
    const move = (e: PointerEvent) => { if (drag === null) return; turn += (e.clientX - drag) * 0.012; drag = e.clientX; idle = 3; };
    el.addEventListener('pointerdown', down); window.addEventListener('pointerup', up); window.addEventListener('pointermove', move);
    v.loop((dt, t) => { idle = Math.max(0, idle - dt); if (!idle && drag === null) turn += dt * 0.45; pivot.rotation.y = turn; me.update(dt, t); });
    api.current = l => me.build(k, l);
    return () => { window.removeEventListener('pointerup', up); window.removeEventListener('pointermove', move); api.current = null; v.dispose(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const key = JSON.stringify(look);
  useEffect(() => { api.current?.(look); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={host} className={`relative overflow-hidden rounded-2xl bg-slate-200 ${className}`} role="img" aria-label="Nhân vật của bạn (kéo ngang để xoay)">{flat && <p className="absolute inset-0 grid place-items-center p-3 text-center text-xs text-slate-600">Thiết bị không hiển thị được 3D, nhưng lựa chọn vẫn được lưu.</p>}</div>;
}

const Swatch = ({ hex, label, on, pick }: { hex: string; label: string; on: boolean; pick: () => void }) => (
  <button type="button" onClick={pick} aria-pressed={on} aria-label={label} title={label} className={`h-8 w-8 rounded-full border-2 cursor-pointer ${on ? 'border-amber-500 ring-2 ring-amber-300' : 'border-white shadow'}`} style={{ background: hex }} />
);
const Chip = ({ on, pick, children, disabled }: { on: boolean; pick: () => void; children: React.ReactNode; disabled?: boolean }) => (
  <button type="button" onClick={pick} aria-pressed={on} disabled={disabled} className={`rounded-lg border px-2 py-1 text-xs font-semibold cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${on ? 'border-amber-500 bg-amber-50 text-slate-900' : 'border-slate-200 text-slate-700 hover:bg-slate-50'}`}>{children}</button>
);
function Sheet({ title, sub, onClose, children }: { title: string; sub?: React.ReactNode; onClose?: () => void; children: React.ReactNode }) {
  return (
    <div className="max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-4 text-slate-800 shadow-2xl md:p-5" role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1"><h2 className="text-lg font-black">{title}</h2>{sub && <p className="text-xs text-slate-600">{sub}</p>}</div>
        {onClose && <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-slate-100 cursor-pointer" aria-label="Đóng"><X className="h-5 w-5" /></button>}
      </div>
      {children}
    </div>
  );
}

/** Character creation (first = at the start of the game) and the mirror in the dorm room. Hair is changed at the salon once the game runs. */
export function AvatarEditor({ value, wearing, first, onDone, onClose }: { value?: Avatar; wearing: Wearing; first?: boolean; onDone: (a: Avatar) => void; onClose?: () => void }) {
  const [a, setA] = useState<Avatar>(value ?? AVATAR.m);
  const set = (p: Partial<Avatar>) => setA(x => ({ ...x, ...p }));
  const look = useMemo(() => avatarLook(a, wearing), [a, wearing]);
  const gender = (female: boolean) => { if (female === a.female) return; const d = AVATAR[female ? 'f' : 'm']; setA(x => (first ? { ...d, skin: x.skin, hair: x.hair } : { ...x, female })); };
  return (
    <Sheet title={first ? 'Tạo nhân vật của bạn' : '鏡 · Gương'} sub={first ? 'Chọn ngoại hình. Sau này vẫn sửa được ở gương trong phòng ký túc xá.' : 'Chỉnh vóc dáng và màu da. Muốn đổi kiểu tóc, màu tóc thì ra tiệm 美容院.'} onClose={onClose}>
      <div className="mt-3 grid gap-4 md:grid-cols-[240px_1fr]">
        <AvatarPreview look={look} className="h-64 md:h-[380px]" />
        <div className="space-y-3 text-sm">
          <div><p className="mb-1 font-bold">Giới tính <span className="font-jp text-xs font-normal text-slate-500">性別</span></p>
            <div className="flex gap-1.5"><Chip on={!a.female} pick={() => gender(false)}>Nam · 男</Chip><Chip on={a.female} pick={() => gender(true)}>Nữ · 女</Chip></div>
            <p className="mt-1 text-xs text-slate-500">Giọng nói của nhân vật đi theo giới tính và vóc người.</p></div>
          <label className="block"><span className="font-bold">Chiều cao <span className="font-jp text-xs font-normal text-slate-500">身長</span>: {a.cm} cm</span>
            <input type="range" min={BODY.cm[0]} max={BODY.cm[1]} value={a.cm} onChange={e => set({ cm: +e.target.value })} className="mt-1 w-full accent-amber-500" /></label>
          <label className="block"><span className="font-bold">Cân nặng <span className="font-jp text-xs font-normal text-slate-500">体重</span>: {a.kg} kg</span>
            <input type="range" min={BODY.kg[0]} max={BODY.kg[1]} value={a.kg} onChange={e => set({ kg: +e.target.value })} className="mt-1 w-full accent-amber-500" /></label>
          <p className="rounded-lg bg-slate-50 px-2 py-1 text-xs text-slate-600">Cỡ quần áo ở Nhật của bạn: <b>{sizeFor(a)}</b> (nhớ để nói với nhân viên khi mua đồ).</p>
          <div><p className="mb-1 font-bold">Màu da <span className="font-jp text-xs font-normal text-slate-500">肌の色</span></p>
            <div className="flex flex-wrap gap-2">{SKINS.map(s => <Swatch key={s.hex} hex={s.hex} label={s.vi} on={a.skin === s.hex} pick={() => set({ skin: s.hex })} />)}</div></div>
          <div><p className="mb-1 font-bold">Kiểu tóc <span className="font-jp text-xs font-normal text-slate-500">髪型</span></p>
            <div className="flex flex-wrap gap-1.5">{HAIR_STYLES.map(h => <Chip key={h.id} on={a.style === h.id} disabled={!first} pick={() => set({ style: h.id })}>{h.vi} · <span className="font-jp"><Ruby text={h.ja} furigana={false} /></span></Chip>)}</div></div>
          <div><p className="mb-1 font-bold">Màu tóc <span className="font-jp text-xs font-normal text-slate-500">髪の色</span></p>
            <div className="flex flex-wrap gap-2">{HAIR_COLORS.map(h => <span key={h.hex} className={first ? '' : 'pointer-events-none opacity-50'}><Swatch hex={h.hex} label={h.vi} on={a.hair === h.hex} pick={() => set({ hair: h.hex })} /></span>)}</div>
            {!first && <p className="mt-1 text-xs text-slate-500">✂️ Cắt {yen(SALON.cut)} · nhuộm {yen(SALON.color)} ở tiệm 美容院 (đường 駅前通り).</p>}</div>
          <button type="button" onClick={() => onDone(a)} className="w-full rounded-xl bg-amber-500 py-2 font-bold text-slate-900 cursor-pointer">{first ? 'Bắt đầu cuộc sống ở Nhật' : 'Xong'}</button>
        </div>
      </div>
    </Sheet>
  );
}

const Meter = ({ label, value, max, tone }: { label: string; value: number; max: number; tone: string }) => (
  <div className="flex items-center gap-2 text-xs"><span className="w-16 shrink-0 font-semibold">{label}</span>
    <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200"><span className="block h-full rounded-full" style={{ width: `${Math.max(0, Math.min(1, value / max)) * 100}%`, background: tone }} /></span>
    <span className="w-5 text-right tabular-nums">{value}</span></div>
);
const ItemName = ({ it, furigana }: { it: Wear; furigana: boolean }) => <><span className="font-jp font-bold"><Ruby text={it.ja} furigana={furigana} /></span> <span className="text-slate-500">· {it.vi}</span></>;

/** The wardrobe in the dorm room: put on / take off what you own. */
export function WardrobePanel({ avatar, owned, wearing, season, furigana, onChange, onClose }: { avatar: Avatar; owned: string[]; wearing: Wearing; season: Season; furigana: boolean; onChange: (w: Wearing) => void; onClose: () => void }) {
  const [slot, setSlot] = useState<Slot>('top');
  const look = useMemo(() => avatarLook(avatar, wearing), [avatar, wearing]);
  const mine = owned.map(id => WEAR[id]).filter(Boolean), list = mine.filter(i => i.slot === slot), fx = weatherEffect(wearing, season);
  return (
    <Sheet title="クローゼット · Tủ đồ" sub="Bấm một món để mặc vào / cởi ra. Mua thêm ở スーパー và 服屋." onClose={onClose}>
      <div className="mt-3 grid gap-4 md:grid-cols-[240px_1fr]">
        <div>
          <AvatarPreview look={look} className="h-56 md:h-[330px]" />
          <div className="mt-2 space-y-1"><Meter label="Độ ấm" value={warmth(wearing)} max={10} tone="#f59e0b" /><Meter label="Lịch sự" value={smartness(wearing)} max={4} tone="#3b82f6" /></div>
          <p className={`mt-1.5 rounded-lg px-2 py-1 text-xs ${fx ? 'bg-rose-50 text-rose-800' : 'bg-emerald-50 text-emerald-800'}`}>{fx ? `⚠️ ${fx.vi} (ra đường: thể lực ${fx.hp})` : `✓ Hợp thời tiết. ${SEASON_HINT[season]}`}</p>
        </div>
        <div className="text-sm">
          <div className="flex flex-wrap gap-1.5" role="tablist">{SLOTS.map(s => { const n = mine.filter(i => i.slot === s.id).length; return <Chip key={s.id} on={slot === s.id} pick={() => setSlot(s.id)}>{s.vi} <span className="font-normal opacity-70">({n})</span></Chip>; })}</div>
          <p className="mt-2 font-jp text-xs text-slate-500"><Ruby text={SLOTS.find(s => s.id === slot)!.ja} furigana={furigana} /></p>
          <div className="mt-1 grid gap-1.5 sm:grid-cols-2">
            {list.map(it => { const on = wearing[it.slot] === it.id, hidden = !!wearing.set && (it.slot === 'top' || it.slot === 'bottom'); return (
              <button key={it.id} type="button" onClick={() => onChange(toggleWear(hidden ? { ...wearing, set: undefined } : wearing, it.id))} aria-pressed={on && !hidden} className={`flex items-center gap-2 rounded-xl border p-2 text-left cursor-pointer ${on && !hidden ? 'border-amber-500 bg-amber-50' : 'border-slate-200 hover:bg-slate-50'}`}>
                <span className="h-6 w-6 shrink-0 rounded-md border border-black/10" style={{ background: it.look.top || it.look.bottom || it.look.shoes || it.look.hatColor || it.look.scarf || it.look.bag || '#e5e7eb' }} aria-hidden />
                <span className="min-w-0 flex-1 text-xs"><ItemName it={it} furigana={furigana} /><span className="block text-[11px] text-slate-500">Ấm {it.warm} · Lịch sự {it.smart}{it.at === 'gift' ? ' · 🎁 quà tặng' : ''}</span></span>
                {on && !hidden && <Check className="h-4 w-4 text-amber-600" />}
              </button>); })}
            {!list.length && <p className="col-span-full rounded-xl border border-dashed border-slate-300 p-3 text-xs text-slate-500">Chưa có món nào ở ô này. Ghé スーパー (đồ thường ngày) hoặc 服屋 (đồ đẹp, vest, yukata) để mua.</p>}
          </div>
          {wearing.set && <p className="mt-2 text-xs text-slate-500">Đang mặc đồ bộ: áo và quần lẻ được thay bằng cả bộ. Bấm lại vào bộ đồ để cởi.</p>}
        </div>
      </div>
    </Sheet>
  );
}

type Line = { who: 'clerk' | 'me'; ja: string; vi: string };
function Bubbles({ lines, furigana, clerk }: { lines: Line[]; furigana: boolean; clerk: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [lines]); // newest line stays in view
  return (
  <div ref={box} className="mt-2 max-h-40 space-y-1 overflow-y-auto rounded-xl bg-slate-50 p-2" aria-live="polite">
    {lines.map((l, i) => <p key={i} className={`text-xs ${l.who === 'me' ? 'text-right' : ''}`}><span className={`inline-block rounded-xl px-2 py-1 text-left ${l.who === 'me' ? 'bg-amber-100' : 'bg-white shadow-sm'}`}><b className="mr-1 text-[10px] text-slate-500">{l.who === 'me' ? 'Bạn' : clerk}</b><span className="font-jp text-sm"><Ruby text={l.ja} furigana={furigana} /></span><span className="block text-[11px] text-slate-500">{l.vi}</span></span></p>)}
  </div>
  );
}
type Say = (who: string, ja: string) => void;

/** Clothes at the supermarket (everyday wear) and the clothes shop: try on, ask for it, give your size. */
export function ClothesShop({ at, avatar, owned, wearing, wallet, furigana, say, onBuy, onClose }: { at: 'super' | 'fukuya'; avatar: Avatar; owned: string[]; wearing: Wearing; wallet: number; furigana: boolean; say: Say; onBuy: (it: Wear) => void; onClose: () => void }) {
  const clerk = at === 'super' ? 'tenin' : 'fukuten', list = useMemo(() => sold(at), [at]);
  const [slot, setSlot] = useState<Slot | 'all'>('all');
  const [sel, setSel] = useState<Wear | null>(null);
  const [step, setStep] = useState<'look' | 'size' | 'done'>('look');
  const [lines, setLines] = useState<Line[]>([{ who: 'clerk', ja: 'いらっしゃいませ。どうぞご{覧|らん}ください。', vi: 'Xin chào quý khách, mời xem ạ.' }]);
  const push = (who: Line['who'], l: { ja: string; vi: string }, speak = true) => { setLines(x => [...x, { who, ...l }]); if (speak) say(who === 'me' ? 'me' : clerk, l.ja); };
  const tryOn = useMemo(() => (sel ? toggleWear(sel.slot === 'set' ? wearing : { ...wearing, ...(sel.slot === 'top' || sel.slot === 'bottom' ? { set: undefined } : {}) }, wearing[sel.slot] === sel.id ? '' : sel.id) : wearing), [sel, wearing]);
  const look = useMemo(() => avatarLook(avatar, tryOn), [avatar, tryOn]);
  const my = sizeFor(avatar);
  const pick = (it: Wear) => { setSel(it); setStep('look'); push('clerk', CLERK.show(it)); };
  const pay = (it: Wear) => { onBuy(it); setStep('done'); setTimeout(() => push('clerk', CLERK.thanks), 1700); };
  const ask = () => {
    if (!sel) return; push('me', ASK.buy(sel));
    if (wallet < sel.yen) { setTimeout(() => push('clerk', CLERK.poor), 1500); return; }
    if (sel.sized) { setStep('size'); setTimeout(() => push('clerk', CLERK.size), 1500); } else pay(sel);
  };
  const size = (s: Size) => {
    if (!sel) return; push('me', ASK.size(s));
    const d = SIZES.indexOf(s) - SIZES.indexOf(my);
    setTimeout(() => { if (d < 0) push('clerk', CLERK.small); else if (d > 0) push('clerk', CLERK.big); else { push('clerk', CLERK.fit, false); pay(sel); } }, 1500);
  };
  const shown = list.filter(i => slot === 'all' || i.slot === slot), slots = SLOTS.filter(s => list.some(i => i.slot === s.id));
  return (
    <Sheet title={at === 'super' ? 'スーパー · Quầy quần áo' : '服屋 · Cửa hàng quần áo'} sub={<>Ví: <b>{yen(wallet)}</b> · Bạn cao {avatar.cm} cm, nặng {avatar.kg} kg. Chọn món, mặc thử, rồi nói với nhân viên.</>} onClose={onClose}>
      <div className="mt-3 grid gap-4 md:grid-cols-[230px_1fr]">
        <div>
          <AvatarPreview look={look} className="h-52 md:h-[300px]" />
          <p className="mt-1 text-center text-[11px] text-slate-500">{sel ? <><span className="font-jp">{'試着中'}</span> · Đang mặc thử</> : 'Chọn một món để mặc thử'}</p>
        </div>
        <div className="min-w-0 text-sm">
          <div className="flex flex-wrap gap-1.5"><Chip on={slot === 'all'} pick={() => setSlot('all')}>Tất cả</Chip>{slots.map(s => <Chip key={s.id} on={slot === s.id} pick={() => setSlot(s.id)}>{s.vi}</Chip>)}</div>
          <div className="mt-2 grid max-h-44 gap-1.5 overflow-y-auto sm:grid-cols-2">
            {shown.map(it => { const have = owned.includes(it.id); return (
              <button key={it.id} type="button" onClick={() => pick(it)} aria-pressed={sel?.id === it.id} className={`flex items-center gap-2 rounded-xl border p-2 text-left cursor-pointer ${sel?.id === it.id ? 'border-amber-500 bg-amber-50' : 'border-slate-200 hover:bg-slate-50'}`}>
                <span className="h-6 w-6 shrink-0 rounded-md border border-black/10" style={{ background: it.look.top || it.look.bottom || it.look.shoes || it.look.hatColor || it.look.scarf || it.look.bag || '#e5e7eb' }} aria-hidden />
                <span className="min-w-0 flex-1 text-xs"><ItemName it={it} furigana={furigana} /><span className="block text-[11px] text-slate-500">{have ? '✓ Đã có' : yen(it.yen)} · Ấm {it.warm} · Lịch sự {it.smart}</span></span>
              </button>); })}
          </div>
          <Bubbles lines={lines.slice(-6)} furigana={furigana} clerk="Nhân viên" />
          {sel && step === 'look' && (owned.includes(sel.id)
            ? <p className="mt-2 rounded-xl bg-emerald-50 p-2 text-xs text-emerald-800">Bạn đã có món này trong tủ đồ.</p>
            : <button type="button" onClick={ask} className="mt-2 w-full rounded-xl bg-amber-500 px-3 py-2 text-left font-bold text-slate-900 cursor-pointer"><span className="font-jp"><Ruby text={ASK.buy(sel).ja} furigana={furigana} /></span><span className="block text-xs font-normal">{ASK.buy(sel).vi} ({yen(sel.yen)})</span></button>)}
          {sel && step === 'size' && <div className="mt-2"><p className="text-xs font-semibold text-slate-600">Nói cỡ của bạn (cỡ Nhật nhỏ hơn cỡ Việt Nam một chút):</p>
            <div className="mt-1 grid grid-cols-2 gap-1.5">{SIZES.map(s => <button key={s} type="button" onClick={() => size(s)} className="rounded-xl border border-slate-200 px-2 py-1.5 text-left hover:bg-slate-50 cursor-pointer"><span className="font-jp text-sm font-bold"><Ruby text={ASK.size(s).ja} furigana={furigana} /></span></button>)}</div></div>}
          {sel && step === 'done' && <p className="mt-2 flex items-center gap-1 rounded-xl bg-emerald-50 p-2 text-xs font-semibold text-emerald-800"><Shirt className="h-4 w-4" />Đã mua và mặc luôn. Đổi lại ở tủ đồ trong phòng (クローゼット).</p>}
        </div>
      </div>
    </Sheet>
  );
}

const shuffled = <T,>(a: T[], seed: number) => { const o = [...a]; let h = seed * 7919 + 13; for (let i = o.length - 1; i > 0; i--) { h = (h * 97 + 31) % 9973; const j = h % (i + 1); [o[i], o[j]] = [o[j], o[i]]; } return o; };

/** The hair salon: say in Japanese what you want; you get the cut (or colour) you asked for. */
export function SalonPanel({ avatar, wearing, wallet, furigana, say, onDone, onClose }: { avatar: Avatar; wearing: Wearing; wallet: number; furigana: boolean; say: Say; onDone: (patch: Partial<Avatar>, cost: number, what: string) => void; onClose: () => void }) {
  const [mode, setMode] = useState<'cut' | 'color'>('cut');
  const [style, setStyle] = useState<HairStyle>(avatar.style);
  const [hair, setHair] = useState(avatar.hair);
  const [lines, setLines] = useState<Line[]>([{ who: 'clerk', ...STYLIST.ask }]);
  const [n, setN] = useState(1);
  const push = (who: Line['who'], l: { ja: string; vi: string }) => { setLines(x => [...x, { who, ...l }]); say(who === 'me' ? 'me' : 'biyoshi', l.ja); };
  useEffect(() => { say('biyoshi', STYLIST.ask.ja); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const look = useMemo(() => avatarLook({ ...avatar, style, hair }, wearing), [avatar, style, hair, wearing]);
  const want = HAIR_STYLES.find(h => h.id === style)!, wantC = HAIR_COLORS.find(h => h.hex === hair)!;
  const changed = mode === 'cut' ? style !== avatar.style : hair !== avatar.hair, cost = mode === 'cut' ? SALON.cut : SALON.color;
  // three things you could say: the right order and two other orders
  const options = useMemo(() => (mode === 'cut'
    ? shuffled([want, ...shuffled(HAIR_STYLES.filter(h => h.id !== style), n).slice(0, 2)], n + style.length).map(h => ({ ja: h.order, vi: h.orderVi, ok: h.id === style }))
    : shuffled([wantC, ...shuffled(HAIR_COLORS.filter(h => h.hex !== hair), n).slice(0, 2)], n + hair.length).map(h => ({ ...ASK.color(h), ok: h.hex === hair }))), [mode, style, hair, n]); // eslint-disable-line react-hooks/exhaustive-deps
  const order = (o: { ja: string; vi: string; ok: boolean }) => {
    push('me', o);
    if (wallet < cost) { setTimeout(() => push('clerk', STYLIST.poor), 1500); return; }
    if (!o.ok) { setTimeout(() => { setLines(x => [...x, { who: 'clerk', ja: 'えっと…こちらの{写真|しゃしん}のスタイルとは{違|ちが}いますが、よろしいですか。', vi: `Ừm… câu đó nghĩa là "${o.vi}", khác với kiểu bạn đang chọn. Nói lại nhé.` }]); say('biyoshi', 'えっと…こちらの写真のスタイルとは違いますが、よろしいですか。'); setN(x => x + 1); }, 1500); return; }
    setTimeout(() => push('clerk', STYLIST.ok), 1500);
    setTimeout(() => { push('clerk', STYLIST.done); onDone(mode === 'cut' ? { style } : { hair }, cost, mode === 'cut' ? `カット (${want.vi})` : `カラー (${wantC.vi})`); }, 4200);
  };
  return (
    <Sheet title="美容院 · Tiệm cắt tóc" sub={<>Ví: <b>{yen(wallet)}</b> · カット {yen(SALON.cut)} · カラー {yen(SALON.color)}. Chọn kiểu bạn muốn, rồi nói đúng câu với thợ.</>} onClose={onClose}>
      <div className="mt-3 grid gap-4 md:grid-cols-[230px_1fr]">
        <div><AvatarPreview look={look} className="h-52 md:h-[300px]" /><p className="mt-1 text-center text-[11px] text-slate-500">Xem trước kiểu đang chọn</p></div>
        <div className="min-w-0 text-sm">
          <div className="flex gap-1.5"><Chip on={mode === 'cut'} pick={() => setMode('cut')}>✂️ Cắt · カット</Chip><Chip on={mode === 'color'} pick={() => setMode('color')}>🎨 Nhuộm · カラー</Chip></div>
          {mode === 'cut'
            ? <div className="mt-2 flex flex-wrap gap-1.5">{HAIR_STYLES.map(h => <Chip key={h.id} on={style === h.id} pick={() => setStyle(h.id)}>{h.vi}{h.id === avatar.style ? ' (hiện tại)' : ''}</Chip>)}</div>
            : <div className="mt-2 flex flex-wrap gap-2">{HAIR_COLORS.map(h => <Swatch key={h.hex} hex={h.hex} label={h.vi} on={hair === h.hex} pick={() => setHair(h.hex)} />)}</div>}
          <Bubbles lines={lines.slice(-5)} furigana={furigana} clerk="Thợ" />
          {changed
            ? <div className="mt-2"><p className="text-xs font-semibold text-slate-600">Bạn muốn: <b>{mode === 'cut' ? want.vi : `màu ${wantC.vi.toLowerCase()}`}</b>. Nói với thợ câu nào?</p>
              <div className="mt-1 space-y-1.5">{options.map((o, i) => <button key={i + o.ja} type="button" onClick={() => order(o)} className="block w-full rounded-xl border border-slate-200 px-3 py-1.5 text-left hover:bg-slate-50 cursor-pointer"><span className="font-jp text-sm font-bold"><Ruby text={o.ja} furigana={furigana} /></span></button>)}</div></div>
            : <p className="mt-2 rounded-xl border border-dashed border-slate-300 p-2 text-xs text-slate-500">Chọn một {mode === 'cut' ? 'kiểu tóc' : 'màu tóc'} khác với hiện tại để yêu cầu thợ.</p>}
        </div>
      </div>
    </Sheet>
  );
}
