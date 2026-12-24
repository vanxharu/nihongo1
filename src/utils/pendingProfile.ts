import type { UserProfile } from '../types';

/**
 * Tiến độ chưa lưu được lên máy chủ (mất mạng, máy chủ lỗi). Trước đây phần này mất hẳn: EXP không được gửi lại,
 * và lần mở app sau hồ sơ máy chủ (cũ hơn) đè lên bản trong máy.
 * Bản đồ trạng thái chỉ giữ mục đã đổi, nên khi gửi lại không đè mất phần học trên thiết bị khác.
 */
type Fields = Partial<UserProfile>;
const MAPS = ['vocabStatus', 'grammarStatus', 'kanjiStatus', 'sentenceSrs'] as const;
const LISTS = ['studyDays', 'completedLessons', 'dailyTestResults'] as const;
const PLAIN = ['name', 'avatar', 'targetLevel', 'studyTrack', 'dailyReviewCount', 'streakFreezes'] as const;
const key = (uid: string) => `nihongo_pending_profile:${uid}`;
const has = (o: object, k: string) => (o as any)[k] !== undefined;

/** Phần cần gửi lại của một lần lưu hỏng; before = hồ sơ ngay trước lần lưu đó. */
export function failedPart(before: Fields | null, fields: Fields): Fields {
  const out: any = {};
  for (const k of PLAIN) if (has(fields, k)) out[k] = fields[k];
  for (const k of LISTS) if (has(fields, k)) out[k] = fields[k];
  for (const k of MAPS) if (has(fields, k)) {
    const old: any = before?.[k] || {}, now: any = fields[k];
    out[k] = Object.fromEntries(Object.entries(now).filter(([id, v]) => JSON.stringify(v) !== JSON.stringify(old[id])));
  }
  if (fields.xpGain) out.xpGain = fields.xpGain;
  return out;
}

export function mergePending(a: Fields, b: Fields): Fields {
  const out: any = { ...a, ...b };
  for (const k of MAPS) if (a[k] && b[k]) out[k] = { ...a[k], ...b[k] };
  if (a.xpGain || b.xpGain) out.xpGain = (a.xpGain || 0) + (b.xpGain || 0);
  return out;
}

/** Ghép phần chờ vào hồ sơ mới nhất của máy chủ để gửi đi. */
export function pendingPatch(server: Fields, pending: Fields): Fields {
  const out: any = { ...pending };
  for (const k of MAPS) if (pending[k]) out[k] = { ...server[k], ...pending[k] };
  for (const k of LISTS) if (pending[k]) {
    const seen = new Set<string>();
    out[k] = [...((server[k] as any[]) || []), ...(pending[k] as any[])].filter(v => { const s = JSON.stringify(v); return !seen.has(s) && seen.add(s); });
  }
  return out;
}

export const hasPending = (uid: string) => { try { return !!localStorage.getItem(key(uid)); } catch { return false; } };
/** Lấy ra và xoá ngay, để hai lần gửi cùng lúc không cộng EXP hai lần. */
export function takePending(uid: string): Fields | null {
  try { const raw = localStorage.getItem(key(uid)); localStorage.removeItem(key(uid)); return raw ? JSON.parse(raw) : null; } catch { return null; }
}
export function addPending(uid: string, fields: Fields): void {
  if (!Object.keys(fields).length) return;
  try { localStorage.setItem(key(uid), JSON.stringify(mergePending(takePending(uid) || {}, fields))); } catch { /* storage full */ }
}
export const clearPending = (uid: string) => { try { localStorage.removeItem(key(uid)); } catch { /* ignore */ } };
/** Lỗi đáng gửi lại: hết phiên, quá tải, máy chủ hỏng. Dữ liệu sai (400, 409) thì không. */
export const retryable = (status: number) => status === 401 || status === 408 || status === 429 || status >= 500;
