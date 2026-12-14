import { firebaseDb } from './firebaseStore';

// Nhắc học qua Zalo bằng ZNS (Zalo Notification Service): gửi theo số điện thoại, nội dung theo mẫu Zalo đã duyệt, tính phí mỗi tin gửi thành công.
// Cấu hình (Quản trị → Cài đặt & API → Zalo): ZALO_APP_ID, ZALO_APP_SECRET, ZALO_REFRESH_TOKEN và mã mẫu cho từng khung giờ.
// Access token OA sống ~25 giờ; refresh token dùng một lần (mỗi lần làm mới Zalo trả refresh token mới), nên bản mới nhất lưu ở
// Firestore server_settings/zalo-token. Admin dán refresh token mới vào ô ZALO_REFRESH_TOKEN thì app bỏ bản cũ, dùng bản mới.
// Không bao giờ ném lỗi ra ngoài: thiếu cấu hình hoặc Zalo lỗi thì trả { ok: false, reason } để đợt gửi mail không bị chặn.

export type ZaloJob = 'dawn' | 'evening' | 'nag';
/** Mỗi khung giờ một mẫu ZNS; để trống mã mẫu = không gửi Zalo ở khung đó (kiểm soát chi phí). */
export const ZALO_TEMPLATE_KEYS: Record<ZaloJob, string> = { evening: 'ZALO_TEMPLATE_REMIND', nag: 'ZALO_TEMPLATE_NAG', dawn: 'ZALO_TEMPLATE_SKIPPED' };
export const ZALO_JOB_LABEL: Record<ZaloJob, string> = { evening: 'Zalo · nhắc học tối', nag: 'Zalo · nhắc lần 2', dawn: 'Zalo · hôm qua bỏ học' };

const TOKEN_URL = 'https://oauth.zaloapp.com/v4/oa/access_token';
const ZNS_URL = 'https://business.openapi.zalo.me/message/template';
const TEMPLATE_INFO_URL = 'https://business.openapi.zalo.me/template/info/v2';
const tokenDoc = () => firebaseDb().collection('server_settings').doc('zalo-token');

export const zaloTemplateId = (job: ZaloJob) => String(process.env[ZALO_TEMPLATE_KEYS[job]] || '').trim();
/** Đủ khoá để gọi Zalo (chưa xét mẫu). */
export const zaloConfigured = () => Boolean(process.env.ZALO_APP_ID && process.env.ZALO_APP_SECRET && process.env.ZALO_REFRESH_TOKEN);
/** Học viên thấy mục "Nhắc học qua Zalo" khi admin đã cấu hình xong và có ít nhất một khung giờ có mẫu. */
export const zaloAvailable = () => zaloConfigured() && (Object.keys(ZALO_TEMPLATE_KEYS) as ZaloJob[]).some(j => zaloTemplateId(j));

/** Số di động Việt Nam → dạng 84xxxxxxxxx mà ZNS yêu cầu. Sai định dạng trả null. */
export function normalizeVnPhone(raw: unknown): string | null {
  let d = String(raw ?? '').replace(/[\s.\-()]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  if (!/^\d+$/.test(d)) return null;
  if (d.startsWith('84')) d = d.slice(2);
  else if (d.startsWith('0')) d = d.slice(1);
  return /^[35789]\d{8}$/.test(d) ? `84${d}` : null;
}
/** 84912345678 → 0912 345 678 (hiện cho học viên). */
export const displayPhone = (p?: string) => p && /^84\d{9}$/.test(p) ? `0${p.slice(2, 5)} ${p.slice(5, 8)} ${p.slice(8)}` : '';

let lastError = '';
export const zaloLastError = () => lastError;

type Token = { accessToken?: string; expiresAt?: number; refreshToken?: string; seed?: string };
let memo: Token | null = null;

async function callTokenApi(refreshToken: string) {
  const r = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', secret_key: String(process.env.ZALO_APP_SECRET) },
    body: new URLSearchParams({ refresh_token: refreshToken, app_id: String(process.env.ZALO_APP_ID), grant_type: 'refresh_token' }),
    signal: AbortSignal.timeout(8000),
  });
  return r.json().catch(() => ({})) as Promise<any>;
}

/**
 * Access token còn hạn (làm mới khi còn < 1 giờ). Giữ khoá trong Firestore trước khi làm mới để hai máy chủ Vercel không cùng
 * dùng một refresh token (dùng lần hai là Zalo báo hết hạn và phải lấy lại bằng tay). Gọi Zalo nằm ngoài transaction vì
 * transaction có thể chạy lại.
 */
export async function zaloAccessToken(force = false): Promise<string | null> {
  if (!zaloConfigured()) { lastError = 'chưa cấu hình Zalo'; return null; }
  const seed = String(process.env.ZALO_REFRESH_TOKEN);
  const fresh = (t: Token | null) => !force && !!t?.accessToken && t.seed === seed && (t.expiresAt || 0) - Date.now() > 3600_000;
  if (fresh(memo)) return memo!.accessToken!;
  try {
    const step = await firebaseDb().runTransaction(async tx => {
      const saved = ((await tx.get(tokenDoc())).data() || {}) as Token & { lockedUntil?: number };
      if (fresh(saved)) return { token: saved };
      // Máy khác đang làm mới: token cũ còn hạn thì dùng tạm, không thì báo lỗi lượt này (lượt sau thử lại).
      if ((saved.lockedUntil || 0) > Date.now()) return saved.seed === seed && (saved.expiresAt || 0) > Date.now() ? { token: saved } : { busy: true };
      tx.set(tokenDoc(), { lockedUntil: Date.now() + 30_000 }, { merge: true });
      // Admin vừa dán refresh token mới (khác bản đã dùng làm mốc) → dùng bản mới; không thì dùng bản Zalo trả lần trước.
      return { refresh: saved.seed === seed && saved.refreshToken ? saved.refreshToken : seed };
    });
    if ('token' in step && step.token) { memo = step.token; return step.token.accessToken || null; }
    if (!('refresh' in step) || !step.refresh) { lastError = 'đang làm mới token Zalo ở máy chủ khác, thử lại sau'; return null; }
    const j = await callTokenApi(step.refresh).catch((e: any) => ({ message: String(e?.message || e) }));
    if (!j?.access_token) {
      await tokenDoc().set({ lockedUntil: 0 }, { merge: true }).catch(() => {});
      lastError = `Zalo không cấp token: ${j?.error_description || j?.error_name || j?.message || j?.error || 'không rõ lỗi'}. Lấy refresh token mới rồi dán vào ô ZALO_REFRESH_TOKEN.`;
      console.warn('[zalo token]', lastError);
      return null;
    }
    const next: Token = { accessToken: j.access_token, refreshToken: j.refresh_token || step.refresh, expiresAt: Date.now() + (Number(j.expires_in) || 90000) * 1000, seed };
    await tokenDoc().set({ ...next, lockedUntil: 0, updatedAt: new Date().toISOString() });
    memo = next;
    return next.accessToken!;
  } catch (e: any) {
    lastError = `Không đọc/ghi được token Zalo: ${String(e?.message || e).slice(0, 120)}`;
    console.warn('[zalo token]', lastError);
    return null;
  }
}

// -124: access token sai/hết hạn → làm mới rồi thử lại một lần.
const TOKEN_ERRORS = new Set([-124, -216]);
const ERROR_TEXT: Record<number, string> = {
  [-108]: 'số điện thoại không hợp lệ', [-118]: 'số điện thoại chưa dùng Zalo hoặc tài khoản Zalo bị khoá', [-119]: 'tài khoản Zalo không nhận được ZNS',
  [-124]: 'access token hết hạn', [-131]: 'mẫu ZNS chưa được duyệt', [-133]: 'gửi ngoài khung giờ cho phép', [-137]: 'ví ZBS không đủ tiền',
  [-139]: 'người dùng chặn tin ZNS', [-1124]: 'người dùng từ chối nhận tin từ OA',
};

type Param = { name: string; maxLength?: number };
const paramCache = new Map<string, { at: number; params: Param[] | null }>();
/** Tên biến mẫu khai báo trên Zalo: chỉ gửi đúng các biến này (Zalo báo lỗi khi thừa/thiếu biến). null = không đọc được, gửi đủ bộ. */
async function templateParams(templateId: string, token: string): Promise<Param[] | null> {
  const c = paramCache.get(templateId);
  if (c && Date.now() - c.at < 3600_000) return c.params;
  let params: Param[] | null = null;
  try {
    const r = await fetch(`${TEMPLATE_INFO_URL}?template_id=${encodeURIComponent(templateId)}`, { headers: { access_token: token }, signal: AbortSignal.timeout(6000) });
    const j: any = await r.json().catch(() => ({}));
    if (j?.error === 0 && Array.isArray(j?.data?.listParams)) params = j.data.listParams.map((p: any) => ({ name: String(p.name), maxLength: Number(p.maxLength) || undefined }));
  } catch { /* gửi đủ bộ */ }
  paramCache.set(templateId, { at: Date.now(), params });
  return params;
}

/** Giữ đúng biến mẫu cần; biến mẫu cần mà app không có thì để "-" (ZNS không nhận chuỗi rỗng); cắt theo độ dài tối đa. */
export function fitTemplateData(data: Record<string, string>, params: Param[] | null): Record<string, string> {
  if (!params) return data;
  return Object.fromEntries(params.map(p => {
    const v = String(data[p.name] ?? '').trim() || '-';
    return [p.name, p.maxLength ? v.slice(0, p.maxLength) : v];
  }));
}

export type ZaloResult = { ok: boolean; reason?: string; msgId?: string };

/** Gửi một tin ZNS. `tracking` (≤ 48 ký tự) giúp đối soát trong trang ZBS. */
export async function sendZns(phone: string, templateId: string, data: Record<string, string>, tracking?: string, retried = false): Promise<ZaloResult> {
  if (!templateId) return { ok: false, reason: 'chưa có mã mẫu ZNS' };
  const to = normalizeVnPhone(phone);
  if (!to) return { ok: false, reason: 'số điện thoại không hợp lệ' };
  const token = await zaloAccessToken(retried);
  if (!token) return { ok: false, reason: lastError || 'không lấy được access token Zalo' };
  try {
    const template_data = fitTemplateData(data, await templateParams(templateId, token));
    const r = await fetch(ZNS_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json', access_token: token },
      body: JSON.stringify({ phone: to, template_id: templateId, template_data, ...(tracking && { tracking_id: tracking.slice(0, 48) }) }),
      signal: AbortSignal.timeout(8000),
    });
    const j: any = await r.json().catch(() => ({}));
    if (j?.error === 0) return { ok: true, msgId: j?.data?.msg_id };
    const code = Number(j?.error);
    if (TOKEN_ERRORS.has(code) && !retried) return sendZns(phone, templateId, data, tracking, true);
    lastError = `Zalo ${code || r.status}: ${ERROR_TEXT[code] || j?.message || 'không rõ lỗi'}`;
    return { ok: false, reason: lastError };
  } catch (e: any) {
    lastError = `Zalo: ${String(e?.message || e).slice(0, 100)}`;
    return { ok: false, reason: lastError };
  }
}
