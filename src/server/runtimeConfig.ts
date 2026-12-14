import { readRecord, writeRecord } from './firebaseStore';

// Cấu hình sửa trong trang admin, lưu ở Firestore server_settings/runtime-env (luật Firestore chặn trình duyệt đọc/ghi).
// Giá trị đã lưu ghi đè process.env; ô để trống thì dùng lại biến môi trường Vercel ban đầu.
export const RUNTIME_KEYS = [
  { key: 'GROQ_API_KEY', group: 'AI', secret: true },
  { key: 'GEMINI_API_KEY', group: 'AI', secret: true },
  { key: 'OPENAI_API_KEY', group: 'AI', secret: true },
  { key: 'ANTHROPIC_API_KEY', group: 'AI', secret: true },
  { key: 'SUPADATA_API_KEY', group: 'Phụ đề YouTube', secret: true },
  { key: 'ADMIN_EMAILS', group: 'Quản trị', secret: false },
  { key: 'SMTP_HOST', group: 'Gửi mail', secret: false },
  { key: 'SMTP_PORT', group: 'Gửi mail', secret: false },
  { key: 'SMTP_USER', group: 'Gửi mail', secret: false },
  { key: 'SMTP_PASS', group: 'Gửi mail', secret: true },
  { key: 'MAIL_FROM', group: 'Gửi mail', secret: false },
  { key: 'TELEGRAM_BOT_TOKEN', group: 'Telegram admin', secret: true },
  { key: 'TELEGRAM_CHAT_ID', group: 'Telegram admin', secret: false },
  { key: 'ZALO_APP_ID', group: 'Nhắc học qua Zalo', secret: false },
  { key: 'ZALO_APP_SECRET', group: 'Nhắc học qua Zalo', secret: true },
  { key: 'ZALO_REFRESH_TOKEN', group: 'Nhắc học qua Zalo', secret: true },
  { key: 'ZALO_TEMPLATE_REMIND', group: 'Nhắc học qua Zalo', secret: false },
  { key: 'ZALO_TEMPLATE_NAG', group: 'Nhắc học qua Zalo', secret: false },
  { key: 'ZALO_TEMPLATE_SKIPPED', group: 'Nhắc học qua Zalo', secret: false },
  { key: 'BANK_ID', group: 'Ngân hàng', secret: false },
  { key: 'BANK_ACCOUNT', group: 'Ngân hàng', secret: false },
  { key: 'BANK_ACCOUNT_NAME', group: 'Ngân hàng', secret: false },
  // Vercel Cron gửi header từ biến Vercel, nên CRON_SECRET chỉ xem trạng thái, không ghi đè ở đây.
  { key: 'CRON_SECRET', group: 'Lịch gửi mail', secret: true, readOnly: true },
] as const;
const KEYS = new Set<string>(RUNTIME_KEYS.filter(k => !('readOnly' in k)).map(k => k.key));
const DOC = 'runtime-env';

const original: Record<string, string | undefined> = Object.fromEntries(RUNTIME_KEYS.map(k => [k.key, process.env[k.key]]));
let overrides: Record<string, string> = {};
let checkedAt = 0;

function apply(next: Record<string, string>) {
  overrides = next;
  for (const k of KEYS) {
    const v = next[k] ?? original[k];
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
}

/** Đọc lại Firestore tối đa mỗi phút một lần (mỗi máy chủ Vercel giữ bản riêng). */
export async function refreshRuntimeConfig(force = false) {
  if (!force && Date.now() - checkedAt < 60000) return;
  const saved = (await readRecord('server_settings', DOC))?.values || {};
  apply(Object.fromEntries(Object.entries(saved).filter(([k, v]) => KEYS.has(k) && typeof v === 'string' && v)) as Record<string, string>);
  checkedAt = Date.now();
}

const mask = (v: string) => v.length <= 8 ? '••••' : `••••${v.slice(-4)}`;

/** Trạng thái cho trang admin: khóa bí mật chỉ trả về dạng che, không bao giờ trả đủ. */
export function runtimeConfigView() {
  return RUNTIME_KEYS.map(({ key, group, secret, ...rest }) => {
    const v = process.env[key] || '';
    return { key, group, secret, readOnly: 'readOnly' in rest, source: overrides[key] ? 'admin' : v ? 'env' : '', value: !v ? '' : secret ? mask(v) : v };
  });
}

/** values: { KEY: 'giá trị mới' | '' (xoá, quay về biến Vercel) }. Khoá không có trong danh sách bị bỏ qua. */
export async function saveRuntimeConfig(values: Record<string, unknown>, by: string) {
  await refreshRuntimeConfig(true);
  const next = { ...overrides };
  for (const [k, v] of Object.entries(values || {})) {
    if (!KEYS.has(k) || typeof v !== 'string') continue;
    const t = v.trim();
    if (t.length > 4000) throw new Error(`${k} quá dài.`);
    if (t) next[k] = t; else delete next[k];
  }
  if (next.TELEGRAM_CHAT_ID && !/^-?\d+(\s*,\s*-?\d+)*$/.test(next.TELEGRAM_CHAT_ID)) throw new Error('TELEGRAM_CHAT_ID là số (nhiều chat thì cách nhau dấu phẩy).');
  for (const k of ['ZALO_APP_ID', 'ZALO_TEMPLATE_REMIND', 'ZALO_TEMPLATE_NAG', 'ZALO_TEMPLATE_SKIPPED']) if (next[k] && !/^\d{1,20}$/.test(next[k])) throw new Error(`${k} là dãy số (sao chép từ trang Zalo).`);
  if (next.SMTP_PORT && !/^\d{2,5}$/.test(next.SMTP_PORT)) throw new Error('SMTP_PORT phải là số.');
  await writeRecord('server_settings', DOC, { values: next, updatedAt: new Date().toISOString(), updatedBy: by });
  apply(next);
  checkedAt = Date.now();
}
