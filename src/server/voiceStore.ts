/**
 * Giọng AivisSpeech tạo sẵn trên máy của Văn rồi tải lên Firestore.
 * - voice_audio/<key>: { text, g, mime, base64 } – một file mp3 cho một câu + giới tính giọng.
 * - voice_queue/<key>: câu app đã cần đọc mà chưa có file → trang Quản trị tạo bổ sung.
 */
import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import { firebaseDb } from './firebaseStore';
import { tooFast } from './rateLimit';

export type VoiceGender = 'f' | 'm';
const AUDIO = 'voice_audio';
const QUEUE = 'voice_queue';
const MAX_TEXT = 600;
const MAX_BASE64 = 900_000; // Firestore giới hạn 1MB mỗi tài liệu

// Bộ nhớ đệm trong instance: vercel.json đặt no-cache cho mọi đường dẫn nên CDN không giữ mp3, tránh đọc Firestore lặp lại.
const memo = new Map<string, { mime: string; body: Buffer; own: boolean }>();
const MEMO_MAX = 800;

export const voiceKey = (text: string, g: VoiceGender) => createHash('sha1').update(`${g}|${text}`).digest('hex').slice(0, 24);
const gender = (v: unknown): VoiceGender => (v === 'm' ? 'm' : 'f');
const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** GET /api/voice?text=&g=f|m → mp3 nếu đã tạo (giọng kia nếu thiếu), không thì 404 (không ghi gì: GET là công khai). */
export async function voiceGet(req: Request, res: Response) {
  const t = text(req.query.text), g = gender(req.query.g);
  if (!t || t.length > MAX_TEXT) return res.status(400).end();
  const memoKey = `${g}|${t}`;
  const hit = memo.get(memoKey);
  if (hit) { res.setHeader('Content-Type', hit.mime); res.setHeader('Cache-Control', hit.own ? 'public, max-age=86400' : 'public, max-age=3600'); return res.end(hit.body); }
  try {
    const db = firebaseDb();
    const own = await db.collection(AUDIO).doc(voiceKey(t, g)).get();
    const other = own.exists ? null : await db.collection(AUDIO).doc(voiceKey(t, g === 'f' ? 'm' : 'f')).get();
    const doc = own.exists ? own : other?.exists ? other : null;
    if (!doc) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(404).end();
    }
    const data = doc.data() as { mime?: string; base64: string };
    const body = Buffer.from(data.base64, 'base64');
    if (memo.size >= MEMO_MAX) memo.delete(memo.keys().next().value!);
    memo.set(memoKey, { mime: data.mime || 'audio/mpeg', body, own: own.exists });
    // Đúng giọng: cache lâu trên CDN. Giọng thay thế: cache ngắn để giọng đúng thay vào khi được tạo.
    res.setHeader('Cache-Control', own.exists ? 'public, max-age=31536000, s-maxage=31536000, immutable' : 'public, max-age=3600, s-maxage=3600');
    res.setHeader('Content-Type', data.mime || 'audio/mpeg');
    res.setHeader('Content-Length', String(body.length));
    return res.end(body);
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).end();
  }
}

/** POST /api/voice/miss { text, g, both? } (đã đăng nhập) → ghi câu thiếu giọng vào hàng chờ. */
export async function voiceMiss(req: Request, res: Response) {
  const t = text(req.body?.text), g = gender(req.body?.g);
  if (!t || t.length > MAX_TEXT) return res.status(400).end();
  // both: câu lẻ phát ngẫu nhiên nam/nữ → cần tạo cả hai giọng.
  if (tooFast(`voice-miss:${(req as any).dbUser.uid}`, 120)) return res.status(429).end(); // hàng chờ chỉ đọc 5000 câu, một người không được lấp đầy
  const need: VoiceGender[] = req.body?.both ? ['f', 'm'] : [g];
  try {
    const db = firebaseDb();
    await Promise.all(need.map(x => db.collection(QUEUE).doc(voiceKey(t, x)).set({ text: t, g: x, at: Date.now() })));
    res.status(204).end();
  } catch { res.status(503).end(); }
}

/** GET /api/admin/voice/queue → các câu app đã cần mà chưa có giọng. */
export async function voiceQueue(_req: Request, res: Response) {
  try {
    const snap = await firebaseDb().collection(QUEUE).limit(5000).get();
    res.json({ items: snap.docs.map(d => d.data()).filter(x => x?.text).map(x => ({ text: x.text, g: gender(x.g) })) });
  } catch { res.status(503).json({ error: 'Không đọc được hàng chờ.' }); }
}

/** POST /api/admin/voice/have { items:[{text,g}] } → { have: boolean[] } (tối đa 300 mục mỗi lần). */
export async function voiceHave(req: Request, res: Response) {
  const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 300) : [];
  if (!items.length) return res.json({ have: [] });
  try {
    const db = firebaseDb();
    const refs = items.map((x: any) => db.collection(AUDIO).doc(voiceKey(text(x?.text), gender(x?.g))));
    const docs = await db.getAll(...refs, { fieldMask: ['g'] });
    res.json({ have: docs.map(d => d.exists) });
  } catch { res.status(503).json({ error: 'Không kiểm tra được.' }); }
}

/** POST /api/admin/voice/upload { text, g, base64, mime? } → lưu mp3, xóa khỏi hàng chờ. */
export async function voiceUpload(req: Request, res: Response) {
  const t = text(req.body?.text), g = gender(req.body?.g), b64 = req.body?.base64;
  const mime = req.body?.mime === 'audio/wav' ? 'audio/wav' : 'audio/mpeg';
  if (!t || t.length > MAX_TEXT || typeof b64 !== 'string' || !b64 || b64.length > MAX_BASE64 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64))
    return res.status(400).json({ error: 'Dữ liệu không hợp lệ.' });
  try {
    const db = firebaseDb(), key = voiceKey(t, g);
    await db.collection(AUDIO).doc(key).set({ text: t, g, mime, base64: b64, at: Date.now() });
    await db.collection(QUEUE).doc(key).delete().catch(() => {});
    res.json({ success: true });
  } catch { res.status(503).json({ error: 'Không lưu được.' }); }
}

/** Tên giọng phải ghi kèm (VOICEVOX:ずんだもん…). GET công khai, POST chỉ admin. */
export async function voiceCreditGet(_req: Request, res: Response) {
  try {
    const doc = await firebaseDb().collection('server_settings').doc('voice-credit').get();
    res.setHeader('Cache-Control', 'public, max-age=600');
    res.json({ credits: (doc.data()?.credits as string[]) || [] });
  } catch { res.json({ credits: [] }); }
}
export async function voiceCreditAdd(req: Request, res: Response) {
  const add = (Array.isArray(req.body?.credits) ? req.body.credits : []).filter((c: unknown) => typeof c === 'string' && c.length <= 80).slice(0, 10);
  try {
    const ref = firebaseDb().collection('server_settings').doc('voice-credit');
    const cur = ((await ref.get()).data()?.credits as string[]) || [];
    const credits = [...new Set([...cur, ...add])];
    await ref.set({ credits });
    res.json({ credits });
  } catch { res.status(503).json({ error: 'Không lưu được.' }); }
}
