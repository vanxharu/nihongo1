import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Crown, Wallet, Copy, ShoppingBag, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useMoney } from '../../utils/money';
import { toast } from '../ui/Toasts';
import { openShop } from '../shop/YenShop';
import { VIP_PLANS, TOPUP_MIN_VND, TOPUP_MAX_VND, YEN_TOPUP_PRESETS, LIFETIME, vipActive, salePlan, topupNeedVnd, yenFromVnd, type VipSale, type VipPlanId, type TopupPurpose } from '../../data/vip';
import { findBank } from '../../data/vietqrBanks';

type Topup = { id: string; amountVnd: number; code: string; status: 'pending' | 'approved' | 'rejected' | 'cancelled'; createdAt: string; qr?: string | null; purpose?: TopupPurpose; plan?: VipPlanId; planLabel?: string; vipActivated?: boolean };
type Bank = { bankId: string; account: string; accountName: string } | null;
const vnd = (n: number) => `${n.toLocaleString('vi-VN')} ₫`;
const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');
const card = { background: 'var(--ui-surface)', border: '1px solid var(--ui-line)', color: 'var(--ui-ink)' };
const soft = { background: 'var(--ui-soft)' };
const primary = { background: 'var(--ui-primary)', color: 'var(--ui-on-primary)' };
const muted = { color: 'var(--ui-muted)' };
const STATUS: Record<Topup['status'], [string, string]> = { approved: ['Đã cộng', 'var(--ui-success)'], rejected: ['Từ chối', '#e11d48'], cancelled: ['Đã huỷ', 'var(--ui-muted)'], pending: ['Chờ duyệt', '#d97706'] };
const purposeText = (t: Topup) => t.purpose === 'vip' ? `VIP ${t.planLabel || ''}`.trim() : 'Nạp Yên';
const validAmount = (n: number) => n >= TOPUP_MIN_VND && n <= TOPUP_MAX_VND && n % 1000 === 0;

/**
 * Tab Nạp tiền (/nap-tien): chuyển khoản VietQR, admin duyệt tay. Hai mục đích:
 * - Nâng VIP: chọn gói, số tiền tự điền phần còn thiếu (sửa được); duyệt xong tự kích hoạt gói.
 * - Nạp Yên: tiền vào ví để mua đồ trong cửa hàng (đóng băng chuỗi, gợi ý, trang trí).
 * Vào từ tab Nâng cấp VIP bằng ?goi=<gói>&tao=1 thì tự tạo mã luôn.
 */
export default function TopupPage({ onOpenAuth }: { onOpenAuth?: () => void }) {
  const { dbUser, billing } = useAuth();
  const { format, rate } = useMoney();
  const [params, setParams] = useSearchParams();
  const qPlan = VIP_PLANS.find(p => p.id === params.get('goi'))?.id;
  const [purpose, setPurpose] = useState<TopupPurpose>(params.get('muc') === 'yen' ? 'yen' : 'vip');
  const [planId, setPlanId] = useState<VipPlanId>(qPlan || 'year');
  const [bank, setBank] = useState<Bank>(null);
  const [sale, setSale] = useState<VipSale>(null);
  const [loaded, setLoaded] = useState(false);
  const [topups, setTopups] = useState<Topup[]>([]);
  const [vipAmount, setVipAmount] = useState(0); // 0 = chưa sửa tay, dùng số còn thiếu
  const [yenAmount, setYenAmount] = useState(50_000);
  const [busy, setBusy] = useState('');
  const [current, setCurrent] = useState<Topup | null>(null);
  const autoRan = useRef(false);

  const coins = dbUser?.coins || 0;
  const lifetime = !!dbUser && vipActive(dbUser) && dbUser.vipUntil === LIFETIME;
  const plan = salePlan(VIP_PLANS.find(p => p.id === planId)!, sale);
  const need = topupNeedVnd(plan.priceVnd, coins, rate);
  const amount = purpose === 'vip' ? (vipAmount || need) : yenAmount;

  const load = async () => {
    const r = await billing('/api/billing/topups');
    if (r.success) { setTopups(r.topups); setCurrent(c => c && r.topups.find((t: Topup) => t.id === c.id) || r.topups.find((t: Topup) => t.status === 'pending') || null); }
  };
  useEffect(() => {
    fetch('/api/billing/config').then(r => r.json()).then(d => { setBank(d.bank || null); setSale(d.sale || null); }).catch(() => {}).finally(() => setLoaded(true));
    if (dbUser?.uid) void load();
  }, [dbUser?.uid]);

  const create = async (opts?: { purpose: TopupPurpose; plan?: VipPlanId; amountVnd: number }) => {
    const body = opts || { purpose, ...(purpose === 'vip' && { plan: planId }), amountVnd: amount };
    setBusy('create');
    // Đang có mã chờ duyệt cùng mục đích nhưng khác số tiền / gói: huỷ mã cũ để học viên không chuyển nhầm.
    const old = current?.status === 'pending' && (current.purpose || 'yen') === body.purpose ? current : null;
    if (old && (old.amountVnd !== body.amountVnd || (old.plan || undefined) !== body.plan)) await billing(`/api/billing/topups/${old.id}/cancel`, {});
    const r = await billing('/api/billing/topup', body);
    setBusy('');
    if (!r.success) { toast(r.error || 'Không tạo được yêu cầu.'); return void load(); }
    setCurrent(r.topup); void load();
  };
  const cancel = async (t: Topup) => {
    setBusy('cancel');
    const r = await billing(`/api/billing/topups/${t.id}/cancel`, {});
    setBusy('');
    if (!r.success) toast(r.error || 'Không huỷ được.');
    else { toast('Đã huỷ mã chuyển khoản'); setCurrent(null); }
    void load();
  };

  // Từ tab Nâng cấp VIP: tự tạo mã cho gói đã chọn với số tiền còn thiếu (một lần), rồi bỏ cờ khỏi URL.
  useEffect(() => {
    if (autoRan.current || params.get('tao') !== '1' || !loaded || !dbUser?.uid || !bank || !qPlan || lifetime) return;
    autoRan.current = true;
    const next = new URLSearchParams(params); next.delete('tao'); setParams(next, { replace: true });
    if (need > 0) void create({ purpose: 'vip', plan: qPlan, amountVnd: need });
  }, [loaded, bank, dbUser?.uid]);

  if (!dbUser?.uid) return (
    <div className="max-w-xl mx-auto p-6 text-center space-y-3">
      <Wallet className="w-10 h-10 mx-auto" style={{ color: 'var(--ui-success)' }} />
      <p className="font-bold">Đăng nhập để nạp tiền.</p>
      <button type="button" onClick={onOpenAuth} className="px-4 py-2 rounded-xl font-bold cursor-pointer" style={primary}>Đăng nhập</button>
    </div>
  );

  const copy = (text: string) => { void navigator.clipboard?.writeText(text); toast('Đã chép'); };
  const sameAsCurrent = current?.status === 'pending' && current.amountVnd === amount && (current.purpose || 'yen') === purpose && (purpose === 'yen' || current.plan === planId);
  const canCreate = !!bank && !busy && validAmount(amount) && !(purpose === 'vip' && lifetime) && !sameAsCurrent;
  const tabBtn = (id: TopupPurpose, label: React.ReactNode) => (
    <button type="button" role="tab" aria-selected={purpose === id} onClick={() => setPurpose(id)}
      className="flex-1 py-2 rounded-lg text-sm font-bold cursor-pointer flex items-center justify-center gap-1.5"
      style={purpose === id ? { background: 'var(--ui-surface)', color: 'var(--ui-primary)', boxShadow: '0 1px 3px rgba(0,0,0,.08)' } : muted}>{label}</button>
  );
  const amountInput = (value: number, set: (n: number) => void) => (
    <input type="number" inputMode="numeric" min={TOPUP_MIN_VND} max={TOPUP_MAX_VND} step={1000} value={value || ''} onChange={e => set(Math.max(0, Math.round(Number(e.target.value) || 0)))} aria-label="Số tiền nạp (₫)"
      className="w-40 px-3 py-2 rounded-lg text-sm font-bold" style={{ background: 'var(--ui-soft)', border: '1px solid var(--ui-line)', color: 'var(--ui-ink)' }} />
  );

  return (
    <div className="max-w-3xl mx-auto p-4 space-y-4">
      <div className="rounded-2xl p-4 flex flex-wrap items-center gap-3" style={card}>
        <Wallet className="w-6 h-6" style={{ color: 'var(--ui-success)' }} />
        <div className="flex-1 min-w-0">
          <div className="text-xs" style={muted}>Số dư ví</div>
          <div className="text-xl font-black">{format(coins)}</div>
        </div>
        <Link to="/nang-cap" className="text-sm font-bold inline-flex items-center gap-1" style={{ color: '#d97706' }}><Crown className="w-4 h-4" /> Xem gói VIP</Link>
      </div>

      <section className="rounded-2xl p-4 space-y-3" style={card}>
        <div role="tablist" aria-label="Mục đích nạp" className="flex gap-1 p-1 rounded-xl" style={soft}>
          {tabBtn('vip', <><Crown className="w-4 h-4" /> Nạp để nâng VIP</>)}
          {tabBtn('yen', <>💴 Nạp Yên dùng trên web</>)}
        </div>

        {purpose === 'vip' ? (
          lifetime ? <p className="text-sm font-bold" style={{ color: '#d97706' }}>Bạn đã có VIP trọn đời 👑. Muốn có thêm Yên để mua đồ trong cửa hàng thì chọn "Nạp Yên".</p> : <>
            <p className="text-xs" style={muted}>Chọn gói, chuyển khoản đúng mã. Admin duyệt xong, tiền vào ví và gói VIP <b>tự kích hoạt</b>, không cần bấm mua lại.</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="radiogroup" aria-label="Gói VIP">
              {VIP_PLANS.map(p => {
                const sp = salePlan(p, sale), on = p.id === planId;
                return (
                  <button key={p.id} type="button" role="radio" aria-checked={on} onClick={() => { setPlanId(p.id); setVipAmount(0); }}
                    className="p-2.5 rounded-xl text-left cursor-pointer" style={{ ...soft, border: `2px solid ${on ? 'var(--ui-primary)' : 'transparent'}` }}>
                    <div className="text-xs font-bold">VIP {p.label}</div>
                    <div className="text-sm font-black">{vnd(sp.priceVnd)}</div>
                    {sp.priceVnd !== p.priceVnd && <s className="text-[11px]" style={muted}>{vnd(p.priceVnd)}</s>}
                  </button>
                );
              })}
            </div>
            <div className="text-xs space-y-0.5 p-3 rounded-xl" style={soft}>
              <div className="flex justify-between"><span style={muted}>Giá gói VIP {plan.label}</span><b>{vnd(plan.priceVnd)}</b></div>
              <div className="flex justify-between"><span style={muted}>Ví đang có</span><b>{vnd(Math.round(coins * rate / 100) * 100)}</b></div>
              <div className="flex justify-between"><span style={muted}>Cần nạp thêm</span><b>{need ? vnd(need) : 'Không cần'}</b></div>
            </div>
            {need === 0 && <p className="text-xs font-bold" style={{ color: 'var(--ui-success)' }}>Ví đã đủ tiền. <Link to="/nang-cap" className="underline">Mua gói ngay ở tab Nâng cấp VIP</Link>, hoặc vẫn nạp thêm nếu muốn.</p>}
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs font-bold" style={muted}>Số tiền nạp</label>
              {amountInput(amount, setVipAmount)}
              {vipAmount > 0 && vipAmount !== need && <button type="button" onClick={() => setVipAmount(0)} className="text-xs underline cursor-pointer" style={muted}>Về số còn thiếu</button>}
            </div>
            {amount > 0 && amount < need && <p className="text-xs" style={{ color: '#d97706' }}>Số này chưa đủ mua gói, tiền vẫn vào ví nhưng gói chưa tự kích hoạt.</p>}
          </>
        ) : <>
          <p className="text-xs" style={muted}>Yên trong ví dùng để mua <b>đóng băng chuỗi</b>, <b>gợi ý</b> khi làm bài và <b>đồ trang trí</b> (khung, hiệu ứng) trong cửa hàng. Yên chỉ có khi nạp tiền. Đồ trang trí và gợi ý cũng mua được bằng EXP kiếm từ học bài.</p>
          <div className="flex flex-wrap gap-2">
            {YEN_TOPUP_PRESETS.map(v => (
              <button key={v} type="button" onClick={() => setYenAmount(v)} className="px-3 py-2 rounded-xl text-left cursor-pointer" style={{ ...soft, border: `2px solid ${yenAmount === v ? 'var(--ui-primary)' : 'transparent'}` }}>
                <div className="text-sm font-black">{vnd(v)}</div>
                <div className="text-[11px]" style={muted}>≈ ¥{yenFromVnd(v, rate).toLocaleString('ja-JP')}</div>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="text-xs font-bold" style={muted}>Số tiền khác</label>
            {amountInput(yenAmount, setYenAmount)}
            {validAmount(yenAmount) && <span className="text-xs" style={muted}>≈ ¥{yenFromVnd(yenAmount, rate).toLocaleString('ja-JP')} theo tỉ giá hôm nay</span>}
            <button type="button" onClick={openShop} className="ml-auto text-xs font-bold inline-flex items-center gap-1 cursor-pointer" style={{ color: 'var(--ui-primary)' }}><ShoppingBag className="w-4 h-4" /> Mở cửa hàng</button>
          </div>
        </>}

        {!(purpose === 'vip' && lifetime) && <>
          {loaded && !bank && <p className="text-xs text-rose-500">Admin chưa cài tài khoản nhận tiền.</p>}
          {amount > 0 && !validAmount(amount) && <p className="text-xs text-rose-500">Số tiền từ {vnd(TOPUP_MIN_VND)} đến {vnd(TOPUP_MAX_VND)}, chẵn nghìn.</p>}
          <button type="button" disabled={!canCreate} onClick={() => create()}
            className="px-4 py-2 rounded-xl text-sm font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed" style={primary}>
            {busy === 'create' ? 'Đang tạo mã…' : sameAsCurrent ? 'Mã bên dưới đúng số tiền này' : current?.status === 'pending' && (current.purpose || 'yen') === purpose ? `Tạo lại mã với ${vnd(amount)}` : `Tạo mã chuyển khoản ${vnd(amount)}`}
          </button>
        </>}

        {current?.status === 'pending' && bank && (
          <div className="flex flex-col sm:flex-row gap-4 items-center p-3 rounded-xl" style={soft}>
            {current.qr && <img src={current.qr} alt="Mã VietQR chuyển khoản" width={220} height={220} className="rounded-lg bg-white" />}
            <dl className="text-sm space-y-1.5 flex-1">
              <div><dt className="inline" style={muted}>Mục đích: </dt><dd className="inline font-bold">{current.purpose === 'vip' ? `Nâng VIP ${current.planLabel || ''} (tự kích hoạt khi duyệt)` : 'Nạp Yên vào ví'}</dd></div>
              <div><dt className="inline" style={muted}>Ngân hàng: </dt><dd className="inline-flex items-center gap-1.5 align-middle font-bold">{findBank(bank.bankId) ? <><img src={findBank(bank.bankId)!.logo} alt="" className="h-5 w-12 object-contain bg-white rounded" />{findBank(bank.bankId)!.name}</> : <span className="uppercase">{bank.bankId}</span>}</dd></div>
              <div><dt className="inline" style={muted}>Số tài khoản: </dt><dd className="inline font-bold">{bank.account}</dd> <button type="button" aria-label="Chép số tài khoản" onClick={() => copy(bank.account)}><Copy className="inline w-3.5 h-3.5" /></button></div>
              {bank.accountName && <div><dt className="inline" style={muted}>Chủ tài khoản: </dt><dd className="inline font-bold">{bank.accountName}</dd></div>}
              <div><dt className="inline" style={muted}>Số tiền: </dt><dd className="inline font-bold">{vnd(current.amountVnd)}</dd></div>
              <div><dt className="inline" style={muted}>Nội dung: </dt><dd className="inline font-black text-base" style={{ color: 'var(--ui-primary)' }}>{current.code}</dd> <button type="button" aria-label="Chép nội dung" onClick={() => copy(current.code)}><Copy className="inline w-3.5 h-3.5" /></button></div>
              <p className="text-xs pt-1" style={muted}>Ghi đúng nội dung để admin nhận ra. Bạn sẽ nhận mail khi tiền vào ví. Muốn đổi số tiền thì sửa ở trên rồi bấm "Tạo lại mã".</p>
              <button type="button" disabled={!!busy} onClick={() => cancel(current)} className="text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40" style={{ color: '#e11d48' }}><X className="w-3.5 h-3.5" /> Huỷ mã này</button>
            </dl>
          </div>
        )}

        {topups.length > 0 && (
          <div className="text-xs space-y-1">
            <div className="font-bold">Lịch sử nạp</div>
            {topups.map(t => (
              <button key={t.id} type="button" onClick={() => setCurrent(t)} className="w-full flex justify-between gap-2 py-1 border-b cursor-pointer text-left" style={{ borderColor: 'var(--ui-line)' }}>
                <span>{day(t.createdAt)} · {t.code} · {purposeText(t)}</span>
                <span>{vnd(t.amountVnd)} · <b style={{ color: STATUS[t.status]?.[1] }}>{t.status === 'approved' && t.vipActivated ? 'Đã kích hoạt VIP' : STATUS[t.status]?.[0] || t.status}</b></span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
