import { useEffect, useState } from 'react';
import { vnDate } from './streak';

// Tiền trong app lưu bằng Yên; người học chọn hiển thị ¥ hoặc ₫ (quy đổi theo tỉ giá thật, lấy lại mỗi ngày).
export type Currency = 'JPY' | 'VND';
const PREF_KEY = 'nihon_currency_v1', RATE_KEY = 'nihon_jpy_vnd_v1', EVENT = 'nihon-currency';

/** Số gọn cho ô nhỏ: dưới `from` (mặc định 10.000) giữ nguyên (1.234), từ đó rút gọn (12,3K, 4,5M) để không tràn hay xuống dòng. */
export function compactNumber(n: number, from = 10000) {
  const v = Math.round(n || 0);
  if (Math.abs(v) < from) return v.toLocaleString('vi-VN');
  return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(v).replace('.', ',');
}

export function formatMoney(yen: number, currency: Currency, rate: number, compact = false) {
  if (currency === 'VND') { const vnd = Math.round(yen * rate / 100) * 100; return `${compact ? compactNumber(vnd) : vnd.toLocaleString('vi-VN')} ₫`; } // làm tròn 100 ₫
  return `¥${compact ? compactNumber(yen) : yen.toLocaleString('ja-JP')}`;
}

const readRate = (): { rate: number; day: string } | null => { try { return JSON.parse(localStorage.getItem(RATE_KEY) || 'null'); } catch { return null; } };
let loading: Promise<void> | null = null;
function refreshRate() {
  const cached = readRate();
  if (cached?.day === vnDate() || loading) return;
  loading = fetch('/api/exchange-rate').then(r => r.json()).then(d => {
    if (Number(d?.rate) > 0 && d.live) { localStorage.setItem(RATE_KEY, JSON.stringify({ rate: d.rate, day: vnDate() })); window.dispatchEvent(new Event(EVENT)); }
  }).catch(() => {}).finally(() => { loading = null; });
}

export function setCurrency(c: Currency) { localStorage.setItem(PREF_KEY, c); window.dispatchEvent(new Event(EVENT)); }

/** Đơn vị đang chọn + hàm định dạng số Yên theo đơn vị đó. */
export function useMoney() {
  const read = () => ({ currency: (localStorage.getItem(PREF_KEY) === 'VND' ? 'VND' : 'JPY') as Currency, rate: readRate()?.rate || 170 });
  const [state, setState] = useState(read);
  useEffect(() => {
    const on = () => setState(read());
    window.addEventListener(EVENT, on);
    if (state.currency === 'VND') refreshRate();
    return () => window.removeEventListener(EVENT, on);
  }, [state.currency]);
  return { ...state, format: (yen: number, compact = false) => formatMoney(yen, state.currency, state.rate, compact) };
}
