import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Crown, Wallet, ShoppingBag } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { ProfilePending } from './VipGate';
import { useMoney } from '../../utils/money';
import { openShop } from '../shop/YenShop';
import { VIP_PLANS, LIFETIME, TOPUP_MAX_VND, activeSale, salePlan, validVipAmount, type VipPlanId } from '../../data/vip';
import { useBillingConfig, useTopups, PaymentBox, TopupHistory, vnd, yen, type Topup } from './payment';

const card = { background: 'var(--ui-surface)', border: '1px solid var(--ui-line)', color: 'var(--ui-ink)' };
const primary = { background: 'var(--ui-primary)', color: 'var(--ui-on-primary)' };
const muted = { color: 'var(--ui-muted)' };
const field = { background: 'var(--ui-soft)', border: '1px solid var(--ui-line)', color: 'var(--ui-ink)' };

/**
 * Tab Nạp tiền (/nap-tien), hai mục: "Nạp để nâng VIP" và "Nạp Yên" dùng trên web.
 * Tab Nâng cấp VIP chuyển sang đây bằng ?goi=<gói>[&ma=<mã giảm giá>]: tự tạo mã chuyển khoản đúng giá gói (server tính giá sau sale / mã / giới thiệu),
 * số tiền sửa được (tối thiểu giá gói, phần dư vào ví). Admin duyệt xong server tự kích hoạt VIP / cộng Yên.
 */
export default function TopupPage({ onOpenAuth }: { onOpenAuth?: () => void }) {
  const { user, dbUser } = useAuth();
  const { format } = useMoney();
  const [params, setParams] = useSearchParams();
  const config = useBillingConfig();
  const { topups, create, cancel } = useTopups();
  const [busy, setBusy] = useState<string | number>(0);
  const [shownId, setShownId] = useState<string | null>(null);
  const [mode, setMode] = useState<'vip' | 'yen'>(params.get('goi') ? 'vip' : 'yen');
  const [amount, setAmount] = useState(0);
  // Mã giảm giá áp ở tab VIP chỉ đi kèm gói đã chọn ở đó.
  const [fromVip] = useState(() => ({ plan: params.get('goi'), coupon: params.get('ma') || undefined }));

  const pendingVip = topups.find(t => t.purpose === 'vip' && t.status === 'pending');
  const vipTopup: Topup | undefined = topups.find(t => t.id === shownId && t.purpose === 'vip') || pendingVip;
  const yenTopups = topups.filter(t => t.purpose !== 'vip');
  const yenTopup: Topup | undefined = topups.find(t => t.id === shownId && t.purpose !== 'vip') || yenTopups.find(t => t.status === 'pending');

  /** Tạo (hoặc lấy lại) mã chuyển khoản VIP; không gửi số tiền thì server lấy đúng giá gói. Đổi gói / số tiền thì huỷ mã VIP cũ trước. */
  const makeVipCode = async (plan: VipPlanId, amountVnd?: number) => {
    setBusy('vip');
    if (pendingVip && (pendingVip.plan !== plan || pendingVip.amountVnd !== (amountVnd ?? pendingVip.planPriceVnd))) await cancel(pendingVip, true);
    const coupon = plan === pendingVip?.plan ? pendingVip.couponCode : plan === fromVip.plan ? fromVip.coupon : undefined;
    const t = await create({ purpose: 'vip', plan, amountVnd, coupon });
    setBusy(0);
    if (t) { setShownId(t.id); setAmount(t.amountVnd); }
  };

  // Đến từ tab VIP (?goi=...): tạo mã một lần, rồi bỏ ?goi khỏi link để tải lại trang không tạo lại.
  const started = useRef(false);
  const goi = params.get('goi') as VipPlanId | null;
  useEffect(() => {
    if (started.current || !dbUser?.uid || !config?.bank || !goi) return;
    started.current = true;
    if (VIP_PLANS.some(p => p.id === goi)) void makeVipCode(goi);
    setParams(p => { p.delete('goi'); p.delete('ma'); return p; }, { replace: true });
  }, [dbUser?.uid, config?.bank, goi]);
  // Quay lại trang khi đang có mã VIP chờ: mở sẵn mục VIP với số tiền của mã đó.
  useEffect(() => { if (pendingVip && !goi) { setMode('vip'); setAmount(pendingVip.amountVnd); } }, [pendingVip?.id]);

  if (user && !dbUser?.uid) return <ProfilePending />;
  if (!dbUser?.uid) return (
    <div className="max-w-xl mx-auto p-6 text-center space-y-3">
      <Wallet className="w-10 h-10 mx-auto" style={{ color: 'var(--ui-success)' }} />
      <p className="font-bold">Đăng nhập để nạp tiền.</p>
      <button type="button" onClick={onOpenAuth} className="px-4 py-2 rounded-xl font-bold cursor-pointer" style={primary}>Đăng nhập</button>
    </div>
  );

  const pickYen = async (packYen: number) => {
    if (yenTopup?.status === 'pending' && yenTopup.yen === packYen) return;
    setBusy(packYen);
    if (yenTopup?.status === 'pending') await cancel(yenTopup, true); // đổi gói: bỏ mã cũ để khỏi chuyển nhầm
    const t = await create({ purpose: 'yen', yen: packYen });
    setBusy(0);
    if (t) setShownId(t.id);
  };

  const sale = activeSale(config?.sale ?? null);
  const lifetime = dbUser.vipUntil === LIFETIME;
  const minVnd = vipTopup?.planPriceVnd ?? 0;
  const amountOk = !!vipTopup && validVipAmount(amount, minVnd);
  const amountChanged = !!vipTopup && vipTopup.status === 'pending' && amount !== vipTopup.amountVnd;
  const tab = (id: 'vip' | 'yen', label: React.ReactNode) => (
    <button type="button" role="tab" aria-selected={mode === id} onClick={() => setMode(id)}
      className="flex-1 px-3 py-2 rounded-lg text-sm font-black cursor-pointer inline-flex items-center justify-center gap-1.5"
      style={mode === id ? primary : { color: 'var(--ui-muted)' }}>{label}</button>
  );

  return (
    <div className="max-w-3xl mx-auto p-4 space-y-4">
      <div className="rounded-2xl p-4 flex flex-wrap items-center gap-3" style={card}>
        <Wallet className="w-6 h-6" style={{ color: 'var(--ui-success)' }} />
        <div className="flex-1 !min-w-max">
          <div className="text-xs" style={muted}>Số dư ví</div>
          <div className="text-xl font-black">{format(dbUser.coins || 0)}</div>
        </div>
        <button type="button" onClick={openShop} className="text-sm font-bold inline-flex items-center gap-1 cursor-pointer" style={{ color: 'var(--ui-primary)' }}><ShoppingBag className="w-4 h-4" /> Cửa hàng</button>
        <Link to="/nang-cap" className="text-sm font-bold inline-flex items-center gap-1" style={{ color: '#d97706' }}><Crown className="w-4 h-4" /> Quyền lợi VIP</Link>
      </div>

      <div className="rounded-xl p-1 flex gap-1" style={card} role="tablist" aria-label="Mục đích nạp">
        {tab('vip', <><Crown className="w-4 h-4" /> Nạp để nâng VIP</>)}
        {tab('yen', <>¥ Nạp Yên</>)}
      </div>

      {config && !config.bank && <p className="text-xs text-rose-500">Admin chưa cài tài khoản nhận tiền.</p>}

      {mode === 'vip' ? (
        <section className="rounded-2xl p-4 space-y-3" style={card}>
          <h2 className="text-base font-black">Nạp để nâng VIP</h2>
          <p className="text-xs" style={muted}>Chọn gói, chuyển khoản đúng mã bên dưới. Admin xác nhận xong gói VIP <b>tự kích hoạt</b>, không cần bấm mua lại. Chuyển nhiều hơn giá gói thì phần dư vào ví Yên.</p>
          {lifetime ? <p className="text-sm font-bold" style={{ color: '#d97706' }}>Bạn đã có VIP trọn đời 👑</p> : (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Gói VIP">
              {VIP_PLANS.map(p => {
                const on = vipTopup?.status === 'pending' && vipTopup.plan === p.id;
                const price = salePlan(p, sale).priceVnd;
                return (
                  <button key={p.id} type="button" role="radio" aria-checked={on} disabled={!!busy || !config?.bank} onClick={() => !on && makeVipCode(p.id)}
                    className="p-3 rounded-xl text-left cursor-pointer disabled:cursor-wait"
                    style={{ background: 'var(--ui-soft)', border: `2px solid ${on ? 'var(--ui-primary)' : 'transparent'}` }}>
                    <div className="text-sm font-black">VIP {p.label}</div>
                    {price < p.priceVnd && <s className="text-[11px]" style={muted}>{vnd(p.priceVnd)}</s>}
                    <div className="text-sm font-bold">{vnd(on ? vipTopup!.planPriceVnd ?? price : price)}</div>
                  </button>
                );
              })}
            </div>
          )}
          {busy === 'vip' && <p className="text-xs" style={muted}>Đang tạo mã…</p>}
          {vipTopup && vipTopup.status === 'pending' && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="vip-amount" className="text-xs font-bold" style={muted}>Số tiền chuyển</label>
                <input id="vip-amount" type="number" inputMode="numeric" min={minVnd} max={TOPUP_MAX_VND} step={1000} value={amount || ''}
                  onChange={e => setAmount(Math.max(0, Math.round(Number(e.target.value) || 0)))}
                  className="w-40 px-3 py-2 rounded-lg text-sm font-bold" style={field} />
                {amountChanged && amountOk && <button type="button" disabled={!!busy} onClick={() => makeVipCode(vipTopup.plan!, amount)} className="px-3 py-2 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-40" style={primary}>Cập nhật mã QR</button>}
              </div>
              <p className="text-xs" style={{ color: amountOk ? 'var(--ui-muted)' : '#e11d48' }}>
                {vipTopup.couponCode && amountOk && `Đã áp mã ${vipTopup.couponCode}. `}
                {!amountOk ? `Tối thiểu ${vnd(minVnd)} (giá gói), chẵn nghìn.`
                  : amount > minVnd ? `Giá gói ${vnd(minVnd)}. Phần dư ${vnd(amount - minVnd)} vào ví Yên.`
                  : `Giá gói ${vnd(minVnd)}. Muốn nạp thêm vào ví Yên thì tăng số tiền.`}
              </p>
            </>
          )}
          {vipTopup && config && (vipTopup.status === 'pending' || vipTopup.status === 'approved') && !amountChanged &&
            <PaymentBox topup={vipTopup} bank={config.bank} busy={!!busy} onCancel={vipTopup.status === 'pending' ? () => { void cancel(vipTopup); setShownId(null); } : undefined} />}
        </section>
      ) : (
        <section className="rounded-2xl p-4 space-y-3" style={card}>
          <h2 className="text-base font-black">Nạp Yên</h2>
          <p className="text-xs" style={muted}>Yên trong ví dùng để mua <b>đóng băng chuỗi</b>, <b>gợi ý</b> khi làm bài và <b>đồ trang trí</b> (khung, hiệu ứng) trong cửa hàng, hoặc mua VIP bằng số dư. Gói lớn được tặng thêm Yên.</p>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2" role="radiogroup" aria-label="Gói Yên">
            {(config?.yenPacks || []).map(p => {
              const on = yenTopup?.status === 'pending' && yenTopup.yen === p.yen;
              return (
                <button key={p.yen} type="button" role="radio" aria-checked={on} disabled={!!busy || !config?.bank} onClick={() => pickYen(p.yen)}
                  className="relative p-3 rounded-xl text-left cursor-pointer disabled:cursor-wait"
                  style={{ background: 'var(--ui-soft)', border: `2px solid ${on ? 'var(--ui-primary)' : 'transparent'}`, opacity: busy && busy !== p.yen ? .6 : 1 }}>
                  {p.bonus > 0 && <span className="absolute -top-2 right-2 px-1.5 py-0.5 rounded-full text-[10px] font-black" style={{ background: '#fef3c7', color: '#92400e' }}>+{Math.round(p.bonus / p.yen * 100)}%</span>}
                  <div className="text-lg font-black">{yen(p.yen)}</div>
                  {p.bonus > 0 ? <div className="text-[11px] font-bold" style={{ color: 'var(--ui-success)' }}>Tặng {yen(p.bonus)}</div> : <div className="text-[11px]">&nbsp;</div>}
                  <div className="text-sm font-bold mt-1">{vnd(p.priceVnd)}</div>
                  {busy === p.yen && <div className="text-[11px]" style={muted}>Đang tạo mã…</div>}
                </button>
              );
            })}
          </div>
          {config && !config.yenPacks.length && <p className="text-xs" style={muted}>Chưa tải được bảng giá, thử tải lại trang.</p>}
          <p className="text-[11px]" style={muted}>Giá tiền Việt theo tỉ giá Yên hôm nay. Bấm một gói là có mã QR ngay bên dưới.</p>
          {yenTopup && config && (yenTopup.status === 'pending' || yenTopup.status === 'approved') &&
            <PaymentBox topup={yenTopup} bank={config.bank} busy={!!busy} onCancel={yenTopup.status === 'pending' ? () => { void cancel(yenTopup); setShownId(null); } : undefined} />}
        </section>
      )}

      <TopupHistory topups={topups} onPick={t => { setShownId(t.id); setMode(t.purpose === 'vip' ? 'vip' : 'yen'); if (t.purpose === 'vip') setAmount(t.amountVnd); }} />
    </div>
  );
}
