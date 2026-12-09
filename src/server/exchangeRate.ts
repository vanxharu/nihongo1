// Tỉ giá JPY→VND thật, lấy từ ExchangeRate-API (miễn phí, không cần khoá, cập nhật mỗi ngày); giữ trong bộ nhớ 6 giờ.
const SOURCE = 'https://open.er-api.com/v6/latest/JPY';
export const FALLBACK_VND_PER_JPY = 170; // shortcut: số ước lượng khi chưa lấy được tỉ giá lần nào
let cache: { rate: number; updated: string; at: number } | null = null;

export async function jpyToVnd(): Promise<{ rate: number; updated: string; live: boolean }> {
  if (cache && Date.now() - cache.at < 6 * 3600_000) return { ...cache, live: true };
  try {
    const r = await fetch(SOURCE, { signal: AbortSignal.timeout(6000) });
    const data: any = await r.json();
    const rate = Number(data?.rates?.VND);
    if (data?.result !== 'success' || !Number.isFinite(rate) || rate <= 0) throw new Error('bad rate');
    cache = { rate, updated: new Date((Number(data.time_last_update_unix) || Date.now() / 1000) * 1000).toISOString(), at: Date.now() };
    return { ...cache, live: true };
  } catch {
    return cache ? { ...cache, live: true } : { rate: FALLBACK_VND_PER_JPY, updated: '', live: false };
  }
}
