import type { Request, Response } from 'express';
import { SHADOWING_VIDEOS } from '../data/shadowingVideos.js';
import { CATALOG_CATEGORIES, CATALOG_LEVELS, catalogPatch, parseYouTubeLinks, playlistIdsFromHtml, type CatalogEntry } from '../utils/shadowingCatalog.js';
import { loadJapaneseCaptions } from './shadowing.js';
import { shadowingDatabase, validateStoredCues, writeVideo } from './shadowingStore.js';

const COLLECTION = 'shadowing_catalog';
const MAX_INSPECT = 20;
const catalog = () => shadowingDatabase().collection(COLLECTION);
const builtinIds = () => new Set(SHADOWING_VIDEOS.map(v => v.youtube_video_id));

let cache: { at: number; entries: CatalogEntry[] } | null = null;
async function allEntries(fresh = false): Promise<CatalogEntry[]> {
  if (!fresh && cache && Date.now() - cache.at < 60_000) return cache.entries;
  // Small collection: read it whole and sort in memory, so no composite index is needed.
  const snap = await catalog().limit(1000).get();
  const entries = snap.docs.map(d => d.data() as CatalogEntry);
  cache = { at: Date.now(), entries };
  return entries;
}
const invalidate = () => { cache = null; };

/** Public: metadata only. Captions are fetched per video from /api/shadowing/video. */
export async function shadowingCatalogList(_req: Request, res: Response) {
  try {
    const entries = await allEntries();
    res.setHeader('Cache-Control', 'public, max-age=60');
    return res.json({ entries });
  } catch (e) {
    if (e instanceof Error && e.message === 'DATABASE_NOT_CONFIGURED') return res.json({ entries: [] });
    console.error('[Shadowing catalog]', e instanceof Error ? e.message : e);
    return res.status(503).json({ error: 'Chưa tải được thư viện video.', entries: [] });
  }
}

export async function adminCatalogList(_req: Request, res: Response) {
  try { return res.json({ entries: await allEntries(true) }); }
  catch { return res.status(503).json({ error: 'Chưa đọc được thư viện video từ Firestore.' }); }
}

async function oembed(videoId: string) {
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`;
  const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
  // oEmbed answers 401/403 when embedding is disabled and 400/404 for private or removed videos.
  if (r.status === 401 || r.status === 403) return { ok: false as const, reason: 'Chủ video tắt nhúng (embed) — không phát được trong app.' };
  if (!r.ok) return { ok: false as const, reason: 'Video riêng tư, đã bị xoá hoặc không tồn tại.' };
  const d = await r.json();
  return { ok: true as const, title: String(d.title || '').slice(0, 200), channel: String(d.author_name || '').slice(0, 80), thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` };
}

/** Best effort: read video ids from the public playlist page. */
async function playlistVideos(list: string): Promise<string[]> {
  try {
    const r = await fetch(`https://www.youtube.com/playlist?list=${encodeURIComponent(list)}&hl=ja`, { signal: AbortSignal.timeout(12000), headers: { 'Accept-Language': 'ja,en;q=0.8' } });
    if (!r.ok) return [];
    return playlistIdsFromHtml(await r.text());
  } catch { return []; }
}

/** Step 1: links and playlists → video ids (fast). The client then inspects each id on its own, so no request runs long. */
export async function adminCatalogResolve(req: Request, res: Response) {
  const text = typeof req.body?.links === 'string' ? req.body.links.slice(0, 20000) : '';
  const { videoIds, playlists } = parseYouTubeLinks(text);
  const notes: string[] = [];
  for (const list of playlists.slice(0, 3)) {
    const ids = await playlistVideos(list);
    if (!ids.length) notes.push(`Không đọc được playlist ${list} (riêng tư hoặc YouTube chặn). Hãy dán từng link video.`);
    ids.forEach(id => { if (!videoIds.includes(id)) videoIds.push(id); });
  }
  if (!videoIds.length) return res.status(400).json({ error: notes[0] || 'Không tìm thấy link YouTube hợp lệ.' });
  if (videoIds.length > MAX_INSPECT) notes.push(`Chỉ kiểm tra ${MAX_INSPECT} video đầu tiên; dán phần còn lại ở lượt sau.`);
  return res.json({ videoIds: videoIds.slice(0, MAX_INSPECT), notes });
}

/** Step 2: one video — duplicate, embeddable (oEmbed) and Japanese captions. */
export async function adminCatalogInspect(req: Request, res: Response) {
  const videoId = typeof req.body?.videoId === 'string' && /^[\w-]{11}$/.test(req.body.videoId) ? req.body.videoId : '';
  if (!videoId) return res.status(400).json({ error: 'ID video không hợp lệ.' });
  let existing = false;
  try { const doc = await catalog().doc(videoId).get(); existing = doc.exists && !doc.data()?.builtin; } catch { /* Firestore down: still inspect. */ }
  if (builtinIds().has(videoId) || existing) return res.json({ videoId, status: 'duplicate', reason: 'Video đã có trong thư viện.' });
  let meta;
  try { meta = await oembed(videoId); } catch { meta = { ok: false as const, reason: 'Không kiểm tra được video lúc này, hãy thử lại.' }; }
  if (!meta.ok) return res.json({ videoId, status: 'blocked', reason: meta.reason });
  const info = { title: meta.title, channel: meta.channel, thumbnail: meta.thumbnail };
  try {
    const { cues, source } = await loadJapaneseCaptions(videoId);
    return res.json({ videoId, status: 'ready', ...info, cues, captionSource: source, durationSeconds: Math.ceil(Math.max(...cues.map(c => c.end))) });
  } catch {
    return res.json({ videoId, status: 'no-captions', ...info, reason: 'Không lấy được phụ đề tiếng Nhật — hãy dán hoặc tải file SRT/VTT.' });
  }
}

/** Save a new catalog video: captions (already prepared by the client in ≤25-line batches) + metadata. */
export async function adminCatalogCreate(req: Request, res: Response) {
  const b = req.body || {};
  const videoId = typeof b.videoId === 'string' && /^[\w-]{11}$/.test(b.videoId) ? b.videoId : '';
  if (!videoId) return res.status(400).json({ error: 'ID video không hợp lệ.' });
  if (builtinIds().has(videoId)) return res.status(409).json({ error: 'Video đã có trong thư viện.' });
  let patch: Partial<CatalogEntry>, cues;
  try {
    patch = catalogPatch({ ...b, title: b.title, source: b.source || b.channel || 'Video Shadowing' });
    if (!patch.title) throw new Error('INVALID_TITLE');
    cues = validateStoredCues(b.cues);
  } catch (e) { return res.status(400).json({ error: e instanceof Error && e.message === 'INVALID_CUES' ? 'Phụ đề chưa hợp lệ (cần mốc thời gian tăng dần, tối đa 500 câu).' : 'Thông tin video chưa hợp lệ.' }); }
  try {
    const db = shadowingDatabase();
    const ref = catalog().doc(videoId);
    if ((await ref.get()).exists) return res.status(409).json({ error: 'Video đã có trong thư viện.' });
    await writeVideo(db.collection('shadowing_videos').doc(videoId), patch.title!, cues, undefined, 'catalog');
    const now = new Date().toISOString();
    const entries = await allEntries(true);
    // Newest first: it becomes the featured video until the admin reorders.
    const order = Math.min(0, ...entries.map(e => e.order ?? 0), ...SHADOWING_VIDEOS.map(v => v.order ?? 0)) - 1;
    const entry: CatalogEntry = {
      videoId, title: patch.title!, channel: typeof b.channel === 'string' ? b.channel.slice(0, 80) : '', source: patch.source!,
      level: patch.level || 'N4', category: patch.category || 'Listening Practice', description: patch.description || '',
      status: patch.status || 'active', order, cueCount: cues.length, durationSeconds: Math.ceil(cues[cues.length - 1].end),
      thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`, createdAt: now, updatedAt: now,
    };
    await ref.set(entry);
    invalidate();
    return res.json({ entry });
  } catch (e) {
    console.error('[Shadowing catalog create]', e instanceof Error ? e.message : e);
    return res.status(503).json({ error: 'Chưa lưu được video vào Firestore.' });
  }
}

/** Edit, hide or reorder. For a video that ships in code this stores an override document. */
export async function adminCatalogUpdate(req: Request, res: Response) {
  const videoId = req.params.id;
  if (!/^[\w-]{11}$/.test(videoId)) return res.status(400).json({ error: 'ID video không hợp lệ.' });
  let patch: Partial<CatalogEntry>;
  try { patch = catalogPatch(req.body); } catch { return res.status(400).json({ error: 'Thông tin chưa hợp lệ.' }); }
  try {
    const ref = catalog().doc(videoId);
    const doc = await ref.get();
    const now = new Date().toISOString();
    if (doc.exists) await ref.update({ ...patch, updatedAt: now });
    else {
      const v = SHADOWING_VIDEOS.find(x => x.youtube_video_id === videoId);
      if (!v) return res.status(404).json({ error: 'Không tìm thấy video.' });
      await ref.set({ videoId, title: v.title, channel: v.source, source: v.source, level: v.level, category: v.category, description: v.description, status: v.status, order: v.order ?? 0, createdAt: v.createdAt || now, ...patch, updatedAt: now, builtin: true } satisfies CatalogEntry);
    }
    invalidate();
    return res.json({ entry: (await ref.get()).data() });
  } catch { return res.status(503).json({ error: 'Chưa cập nhật được video.' }); }
}

/** Replace captions of a catalog video (edited in the admin subtitle editor). */
export async function adminCatalogCaptions(req: Request, res: Response) {
  const videoId = req.params.id;
  if (!/^[\w-]{11}$/.test(videoId) || builtinIds().has(videoId)) return res.status(400).json({ error: 'Chỉ sửa phụ đề cho video đã thêm qua trang quản trị.' });
  let cues;
  try { cues = validateStoredCues(req.body?.cues); } catch { return res.status(400).json({ error: 'Phụ đề chưa hợp lệ.' }); }
  try {
    const ref = catalog().doc(videoId);
    const doc = await ref.get();
    if (!doc.exists) return res.status(404).json({ error: 'Không tìm thấy video.' });
    await writeVideo(shadowingDatabase().collection('shadowing_videos').doc(videoId), doc.data()!.title, cues, undefined, 'catalog');
    await ref.update({ cueCount: cues.length, durationSeconds: Math.ceil(cues[cues.length - 1].end), updatedAt: new Date().toISOString() });
    invalidate();
    return res.json({ ok: true, cueCount: cues.length });
  } catch { return res.status(503).json({ error: 'Chưa lưu được phụ đề.' }); }
}

export async function adminCatalogDelete(req: Request, res: Response) {
  const videoId = req.params.id;
  if (!/^[\w-]{11}$/.test(videoId)) return res.status(400).json({ error: 'ID video không hợp lệ.' });
  if (builtinIds().has(videoId)) return res.status(400).json({ error: 'Video có sẵn trong app chỉ có thể ẩn, không xoá.' });
  try {
    const db = shadowingDatabase();
    await db.recursiveDelete(db.collection('shadowing_videos').doc(videoId));
    await catalog().doc(videoId).delete();
    invalidate();
    return res.json({ ok: true });
  } catch { return res.status(503).json({ error: 'Chưa xoá được video.' }); }
}

export const CATALOG_OPTIONS = { levels: CATALOG_LEVELS, categories: CATALOG_CATEGORIES };
