import express, { type Express } from 'express';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { firebaseDb } from './firebaseStore';
import { limited } from './rateLimit';

// Bản APK mới nhất của app Android, để app tự kiểm tra và tải (repo riêng tư nên app không tải được từ GitHub Release).
// - server_settings/android-app: thông tin bản đang phát hành.
// - android_apk/<versionCode>/parts/<i>: APK cắt khúc, vì Firestore giới hạn 1MB mỗi tài liệu và Vercel giới hạn 4,5MB mỗi phản hồi.
// GitHub Actions tải lên khi build main, chứng minh danh tính bằng OIDC token của GitHub nên không cần khóa bí mật nào.
export const PART_BYTES = 900_000;
const MAX_PARTS = 60;
export const OIDC_AUDIENCE = 'nihongo-android-release';
const ISSUER = 'https://token.actions.githubusercontent.com';
const REPO = 'vanxharu/nihongo1';
const WORKFLOW = `${REPO}/.github/workflows/android-native.yml@refs/heads/main`;

export type AppRelease = { versionCode: number; versionName: string; size: number; sha256: string; count: number };

const doc = () => firebaseDb().collection('server_settings').doc('android-app');
const apk = (code: number) => firebaseDb().collection('android_apk').doc(String(code));

let cache: { at: number; value: AppRelease | null } | null = null;
async function latest(force = false): Promise<AppRelease | null> {
  if (force || !cache || Date.now() - cache.at > 60_000) cache = { at: Date.now(), value: ((await doc().get()).data() as AppRelease) || null };
  return cache.value;
}

/** versionName yy.MM.dd.NN và versionCode là cùng một dãy số (xem android-native/app/build.gradle.kts). */
export function cleanRelease(v: any): AppRelease | null {
  const ok = v && typeof v.versionName === 'string' && /^\d{2}\.\d{2}\.\d{2}\.\d{2}$/.test(v.versionName)
    && v.versionCode === Number(v.versionName.replace(/\./g, ''))
    && Number.isInteger(v.size) && v.size > 0 && v.count === Math.ceil(v.size / PART_BYTES) && v.count <= MAX_PARTS
    && typeof v.sha256 === 'string' && /^[0-9a-f]{64}$/.test(v.sha256);
  return ok ? { versionCode: v.versionCode, versionName: v.versionName, size: v.size, sha256: v.sha256, count: v.count } : null;
}

/** Chỉ nhận token GitHub cấp cho đúng workflow build Android chạy trên nhánh main của repo này. */
export function validActionsToken(token: string, keys: any[], now = Date.now()): boolean {
  try {
    const [head, body, sig] = token.split('.');
    const json = (s: string) => JSON.parse(Buffer.from(s, 'base64url').toString());
    const { alg, kid } = json(head);
    const jwk = keys.find(k => k.kid === kid);
    if (alg !== 'RS256' || !jwk) return false;
    if (!verify('RSA-SHA256', Buffer.from(`${head}.${body}`), createPublicKey({ key: jwk, format: 'jwk' }), Buffer.from(sig, 'base64url'))) return false;
    const c = json(body);
    return c.iss === ISSUER && c.aud === OIDC_AUDIENCE && c.repository === REPO && c.ref === 'refs/heads/main'
      && c.workflow_ref === WORKFLOW && c.exp * 1000 > now && (c.nbf ?? 0) * 1000 <= now + 60_000;
  } catch { return false; }
}

async function fromActions(req: express.Request, res: express.Response, next: express.NextFunction) {
  try {
    const r = await fetch(`${ISSUER}/.well-known/jwks`, { signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error(`jwks ${r.status}`);
    if (validActionsToken(String(req.headers.authorization || '').replace(/^Bearer /, ''), (await r.json()).keys)) return next();
    res.status(403).json({ error: 'Chỉ GitHub Actions của repo được phát hành app.' });
  } catch (e) { console.error('[app release]', e); res.status(503).json({ error: 'Không kiểm tra được token.' }); }
}

export function registerAppRelease(app: Express) {
  app.get('/api/app/latest', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    try { res.json({ release: await latest() }); }
    catch (e) { console.error('[app release]', e); res.status(503).json({ error: 'Không kiểm tra được bản mới.' }); }
  });

  // Công khai như trang tải app: file đã ký, không chứa bí mật. Chỉ phục vụ bản đang phát hành.
  app.get('/api/app/apk/:code/:index', limited(240, 'app-apk', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const r = await latest(), index = Number(req.params.index);
      if (!r || Number(req.params.code) !== r.versionCode || !Number.isInteger(index) || index < 0 || index >= r.count) return res.status(404).json({ error: 'Không có bản này.' });
      const data = (await apk(r.versionCode).collection('parts').doc(String(index)).get()).data()?.data;
      if (!data) return res.status(404).json({ error: 'Không có bản này.' });
      res.type('application/octet-stream').send(Buffer.from(data));
    } catch (e) { console.error('[app release]', e); res.status(503).json({ error: 'Không tải được bản mới.' }); }
  }));

  // Tải từng khúc lên. Bản đang phát hành (hoặc cũ hơn) không bị ghi đè, để máy đang tải không nhận file lẫn lộn.
  app.post('/api/app/apk/:code/:index', fromActions, express.raw({ type: 'application/octet-stream', limit: PART_BYTES }), async (req, res) => {
    try {
      const code = Number(req.params.code), index = Number(req.params.index);
      if (!Number.isInteger(code) || !Number.isInteger(index) || index < 0 || index >= MAX_PARTS || !Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'Khúc APK không hợp lệ.' });
      if (code <= ((await latest(true))?.versionCode ?? 0)) return res.status(409).json({ error: 'Phiên bản này đã phát hành.' });
      await apk(code).collection('parts').doc(String(index)).set({ data: req.body });
      res.json({ success: true });
    } catch (e) { console.error('[app release]', e); res.status(503).json({ error: 'Không lưu được khúc APK.' }); }
  });

  // Đủ khúc và đúng SHA-256 thì mới thành bản mới nhất; sau đó xoá APK của bản trước.
  app.post('/api/app/release', fromActions, async (req, res) => {
    try {
      const next = cleanRelease(req.body), prev = await latest(true);
      if (!next) return res.status(400).json({ error: 'Thông tin phiên bản không hợp lệ.' });
      if (next.versionCode <= (prev?.versionCode ?? 0)) return res.status(409).json({ error: 'Phiên bản này đã phát hành.' });
      const hash = createHash('sha256'); let size = 0;
      for (let i = 0; i < next.count; i++) {
        const data = (await apk(next.versionCode).collection('parts').doc(String(i)).get()).data()?.data;
        if (!data) return res.status(400).json({ error: `Thiếu khúc ${i}.` });
        hash.update(data); size += data.length;
      }
      if (size !== next.size || hash.digest('hex') !== next.sha256) return res.status(400).json({ error: 'APK tải lên không khớp SHA-256.' });
      await doc().set(next);
      cache = null;
      if (prev) await firebaseDb().recursiveDelete(apk(prev.versionCode)).catch(e => console.warn('[app release] chưa xoá được bản cũ', e));
      res.json({ success: true, release: next });
    } catch (e) { console.error('[app release]', e); res.status(503).json({ error: 'Không phát hành được.' }); }
  });
}
