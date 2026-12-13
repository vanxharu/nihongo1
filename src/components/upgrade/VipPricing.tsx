// Lucian UX/UI Prompt #056 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#056
// Bảng chọn gói VIP: công tắc kỳ hạn (núm trượt), thẻ gói có viền chạy theo, giá kiểu đồng hồ số, danh sách quyền lợi, nút mua.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import './vipPricing.css';
import { VIP_PLANS, VIP_PERKS, activeSale, salePlan, saleUntilText, type VipPlan, type VipSale } from '../../data/vip';

const vnd = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;
// % tiết kiệm và giá quy ra tháng tự tính theo VIP_PLANS (so với mua lẻ từng tháng), đổi giá không phải sửa chữ.
const priceOf = (id: VipPlan['id']) => VIP_PLANS.find(p => p.id === id)!.priceVnd;
const savePct = (id: VipPlan['id'], months: number) => Math.round((1 - priceOf(id) / (priceOf('month') * months)) * 100);
const GROUPS = [
  { id: 'short', label: 'Ngắn hạn', plans: ['month', 'half'] },
  { id: 'long', label: 'Dài hạn', plans: ['year', 'lifetime'], badge: `Tiết kiệm ${savePct('year', 12)}%` },
] as const;
const DESC: Record<string, string> = { month: 'Dùng thử VIP 30 ngày', half: `182 ngày, rẻ hơn ${savePct('half', 6)}%`, year: `365 ngày, chỉ ~${vnd(Math.round(priceOf('year') / 12 / 1000) * 1000)}/tháng`, lifetime: 'Trả một lần, dùng mãi mãi' };
const NOTE: Record<string, string> = { month: '/ 30 ngày', half: '/ 6 tháng', year: '/ năm', lifetime: 'một lần' };
const TAG: Record<string, string> = { year: 'Phổ biến', lifetime: 'Tốt nhất' };

/** Giá dạng đồng hồ số: mỗi chữ số là một cột 0–9 trượt tới số đúng. */
function Odometer({ value }: { value: number }) {
  const s = vnd(value);
  return (
    <span className="u056-od" role="text" aria-label={s}>
      {s.split('').map((ch, k) => ch < '0' || ch > '9'
        ? <span key={k} aria-hidden="true">{ch === ' ' ? ' ' : ch}</span>
        : <span key={k} className="u056-col" aria-hidden="true" style={{ ['--d' as any]: ch, ['--k' as any]: k }}>{'0123456789'.split('').map(d => <span key={d}>{d}</span>)}</span>)}
    </span>
  );
}

export default function VipPricing({ sale: rawSale = null, prices, couponNote, canAfford, busy, active, owned, onBuy, onPay, initialPlan }: {
  sale?: VipSale;
  /** Giá sau mã giảm giá (đã so với đợt sale), theo id gói. */ prices?: Partial<Record<VipPlan['id'], number>>;
  /** Dòng báo mã đang áp dụng. */ couponNote?: string; canAfford: (p: VipPlan) => boolean; busy: boolean; active: boolean; owned: boolean;
  /** Mua bằng số dư ví. */ onBuy: (p: VipPlan) => void;
  /** Thanh toán chuyển khoản (hiện QR ngay trong tab). */ onPay: (p: VipPlan) => void;
  initialPlan?: string | null;
}) {
  const startPlan = VIP_PLANS.some(p => p.id === initialPlan) ? initialPlan! : 'year';
  const [group, setGroup] = useState<0 | 1>(GROUPS[0].plans.includes(startPlan as never) ? 0 : 1);
  const [plan, setPlan] = useState<string>(startPlan);
  const [wig, setWig] = useState(false);
  const root = useRef<HTMLDivElement>(null), opts = useRef<(HTMLButtonElement | null)[]>([]), cards = useRef<Record<string, HTMLLabelElement | null>>({});
  const [knob, setKnob] = useState({ x: 0, w: 90 }), [ring, setRing] = useState({ y: 0, h: 96 });
  const plans = GROUPS[group].plans.map(id => VIP_PLANS.find(p => p.id === id)!);
  const selected = VIP_PLANS.find(p => p.id === plan)!;
  const sale = activeSale(rawSale), price = (p: VipPlan) => prices?.[p.id] ?? salePlan(p, sale).priceVnd;

  const place = () => {
    const o = opts.current[group], l = cards.current[plan];
    if (o) setKnob({ x: o.offsetLeft - 4, w: o.offsetWidth });
    if (l) setRing({ y: l.offsetTop, h: l.offsetHeight });
  };
  useLayoutEffect(place, [group, plan]);
  useEffect(() => {
    if (!root.current || !window.ResizeObserver) return;
    const ro = new ResizeObserver(place); ro.observe(root.current); return () => ro.disconnect();
  }, [group, plan]);

  const setCycle = (g: 0 | 1, focus = false) => {
    setGroup(g);
    setPlan(GROUPS[g].plans[0] === 'month' ? 'month' : 'year');
    if (g === 1) { setWig(false); requestAnimationFrame(() => setWig(true)); }
    if (focus) opts.current[g]?.focus();
  };
  const features = [
    ...VIP_PERKS,
    selected.days === 'lifetime' ? 'Không bao giờ hết hạn' : `Hạn dùng ${selected.days} ngày, gia hạn cộng nối tiếp`,
  ];
  const enough = canAfford(selected);

  return (
    <div className="u056" ref={root}>
      {couponNote && <p role="status" style={{ margin: '0 0 12px', padding: '8px 12px', borderRadius: 12, background: '#dcfce7', color: '#166534', fontWeight: 800, fontSize: 14 }}>🎟️ {couponNote}</p>}
      {sale && <p role="status" style={{ margin: '0 0 12px', padding: '8px 12px', borderRadius: 12, background: '#fef3c7', color: '#92400e', fontWeight: 800, fontSize: 14 }}>⏰ Giảm {sale.percent}% mọi gói VIP, đến {saleUntilText(sale.until)}</p>}
      <div className="u056-sw" role="radiogroup" aria-label="Kỳ hạn gói">
        <span className="u056-knob" aria-hidden="true" style={{ ['--x' as any]: `${knob.x}px`, ['--w' as any]: `${knob.w}px` }} />
        {GROUPS.map((g, k) => (
          <button key={g.id} ref={el => { opts.current[k] = el; }} type="button" role="radio" aria-checked={group === k} tabIndex={group === k ? 0 : -1}
            onClick={() => setCycle(k as 0 | 1)}
            onKeyDown={e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); setCycle(group ? 0 : 1, true); } }}>
            {g.label}{'badge' in g && <span className={`u056-badge${wig ? ' wig' : ''}`} onAnimationEnd={() => setWig(false)}>{g.badge}</span>}
          </button>
        ))}
      </div>

      <fieldset className="u056-plans">
        <legend className="u056-sr">Chọn gói VIP</legend>
        <span className="u056-ring" aria-hidden="true" style={{ ['--y' as any]: `${ring.y}px`, ['--h' as any]: `${ring.h}px` }} />
        {plans.map(p => (
          <label key={p.id} className="u056-p" ref={el => { cards.current[p.id] = el; }}>
            <input type="radio" name="vip-plan" value={p.id} checked={plan === p.id} onChange={() => setPlan(p.id)} />
            <span className="u056-dot" aria-hidden="true" />
            <span className="u056-nm"><b>VIP {p.label}{TAG[p.id] && <em>{TAG[p.id]}</em>}</b><small>{DESC[p.id]}</small></span>
            <span className="u056-pr">{price(p) < p.priceVnd && <s style={{ display: 'block', fontSize: 12, opacity: .6 }}>{vnd(p.priceVnd)}</s>}<Odometer value={price(p)} /><small>{NOTE[p.id]}</small></span>
          </label>
        ))}
      </fieldset>

      <ul className="u056-feat" aria-live="polite" key={selected.id}>
        {features.map((t, i) => (
          <li key={t} style={{ ['--i' as any]: i }}><svg viewBox="0 0 18 18" aria-hidden="true"><path d="M4 9.4l3.2 3.2L14 5.6" /></svg>{t}</li>
        ))}
      </ul>

      {owned
        ? <button className="u056-cta" type="button" disabled>Bạn đã có VIP trọn đời 👑</button>
        : enough
          ? <>
              <button className="u056-cta" type="button" disabled={busy} onClick={() => onBuy(selected)}>{active ? 'Gia hạn' : 'Mua'} VIP {selected.label} bằng số dư ví · {vnd(price(selected))}</button>
              <button type="button" disabled={busy} onClick={() => onPay(selected)} style={{ display: 'block', margin: '8px auto 0', background: 'none', border: 0, textDecoration: 'underline', fontSize: 13, fontWeight: 700, color: 'var(--ui-muted)', cursor: 'pointer' }}>Hoặc thanh toán bằng chuyển khoản</button>
            </>
          : <button className="u056-cta" type="button" disabled={busy} onClick={() => onPay(selected)}>{active ? 'Gia hạn' : 'Thanh toán'} VIP {selected.label} · {vnd(price(selected))}</button>}
    </div>
  );
}
