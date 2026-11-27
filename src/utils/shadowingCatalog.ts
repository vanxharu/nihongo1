import type { JLPTLevel, YouTubeListeningCategory, YouTubeListeningVideo } from '../types';

export const CATALOG_LEVELS: JLPTLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];
export const CATALOG_CATEGORIES: YouTubeListeningCategory[] = ['Listening Practice', 'Sample Exam', 'Mock Test', 'JLPT-style', 'Official Sample'];
export const CATEGORY_LABELS: Record<YouTubeListeningCategory, string> = {
  'Listening Practice': 'Luyện nghe', 'Sample Exam': 'Đề mẫu', 'Mock Test': 'Đề thi thử', 'JLPT-style': 'Dạng JLPT', 'Official Sample': 'Đề chính thức',
};
const NEW_DAYS = 14;

/** Catalog metadata stored per video in Firestore (`shadowing_catalog/{videoId}`). Captions live in `shadowing_videos/{videoId}`. */
export type CatalogEntry = {
  videoId: string;
  title: string;
  channel: string;
  source: string;
  level: JLPTLevel;
  category: YouTubeListeningCategory;
  description: string;
  status: 'active' | 'hidden';
  order: number;
  durationSeconds?: number;
  cueCount?: number;
  thumbnail?: string;
  createdAt: string;
  updatedAt: string;
  /** Override of a video that ships in code: only metadata, no captions. */
  builtin?: boolean;
};

/** Video ids and playlist ids found in pasted text (links, youtu.be, shorts, embed, or bare ids on their own line). */
export function parseYouTubeLinks(text: string): { videoIds: string[]; playlists: string[] } {
  const videoIds: string[] = [], playlists: string[] = [];
  const add = (list: string[], id: string) => { if (!list.includes(id)) list.push(id); };
  for (const raw of text.split(/[\s,]+/).filter(Boolean)) {
    if (/^[\w-]{11}$/.test(raw)) { add(videoIds, raw); continue; }
    let url: URL;
    try { url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`); } catch { continue; }
    const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '');
    if (host !== 'youtube.com' && host !== 'youtu.be' && host !== 'youtube-nocookie.com') continue;
    const list = url.searchParams.get('list');
    const v = host === 'youtu.be' ? url.pathname.slice(1, 12) : url.searchParams.get('v') || url.pathname.match(/^\/(?:shorts|embed|live|v)\/([\w-]{11})/)?.[1] || '';
    if (/^[\w-]{11}$/.test(v)) add(videoIds, v);
    // A watch link inside a playlist means "this video"; a bare playlist link means the whole list.
    else if (list && /^[\w-]{10,64}$/.test(list)) add(playlists, list);
  }
  return { videoIds, playlists };
}

/** Video ids on a public playlist page (old renderer and the newer lockup view model). */
export function playlistIdsFromHtml(html: string): string[] {
  const ids = [
    ...[...html.matchAll(/"playlistVideoRenderer":\{"videoId":"([\w-]{11})"/g)].map(m => m[1]),
    ...[...html.matchAll(/"contentId":"([\w-]{11})","contentType":"LOCKUP_CONTENT_TYPE_VIDEO"/g)].map(m => m[1]),
  ];
  return [...new Set(ids)];
}

const str = (v: unknown, max: number) => typeof v === 'string' ? v.trim().slice(0, max) : '';

/** Editable fields an admin may send; anything else in the body is ignored. */
export function catalogPatch(body: any): Partial<CatalogEntry> {
  const patch: Partial<CatalogEntry> = {};
  if (body?.title !== undefined) { const t = str(body.title, 200); if (!t) throw new Error('INVALID_TITLE'); patch.title = t; }
  if (body?.source !== undefined) { const s = str(body.source, 80); if (!s) throw new Error('INVALID_SOURCE'); patch.source = s; }
  if (body?.description !== undefined) patch.description = str(body.description, 1000);
  if (body?.level !== undefined) { if (!CATALOG_LEVELS.includes(body.level)) throw new Error('INVALID_LEVEL'); patch.level = body.level; }
  if (body?.category !== undefined) { if (!CATALOG_CATEGORIES.includes(body.category)) throw new Error('INVALID_CATEGORY'); patch.category = body.category; }
  if (body?.status !== undefined) { if (body.status !== 'active' && body.status !== 'hidden') throw new Error('INVALID_STATUS'); patch.status = body.status; }
  if (body?.order !== undefined) { if (!Number.isFinite(body.order) || Math.abs(body.order) > 1e13) throw new Error('INVALID_ORDER'); patch.order = Number(body.order); }
  return patch;
}

export const mmss = (s: number) => s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}` : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function isNewVideo(createdAt: string | undefined, now = Date.now()) {
  const t = createdAt ? Date.parse(createdAt) : NaN;
  return Number.isFinite(t) && now - t < NEW_DAYS * 86400_000 && now >= t;
}

export function catalogToVideo(e: CatalogEntry): YouTubeListeningVideo {
  return {
    id: `catalog-${e.videoId}`, title: e.title, youtube_url: `https://www.youtube.com/watch?v=${e.videoId}`, youtube_video_id: e.videoId,
    level: e.level, category: e.category, source: e.source || e.channel || 'Video Shadowing', source_url: `https://www.youtube.com/watch?v=${e.videoId}`,
    description: e.description || `Video luyện nghe ${e.level}${e.channel ? ` của kênh ${e.channel}` : ''}, có phụ đề tiếng Nhật.`,
    ...(e.durationSeconds ? { duration: mmss(e.durationSeconds), durationSeconds: e.durationSeconds } : {}),
    thumbnail: e.thumbnail || `https://i.ytimg.com/vi/${e.videoId}/hqdefault.jpg`,
    has_answers: false, status: e.status, order: e.order, createdAt: e.createdAt, updatedAt: e.updatedAt,
    ...(e.cueCount ? { cueCount: e.cueCount } : {}),
  };
}

/** Code videos with admin overrides applied, plus catalog videos; sorted by order. Hidden videos are kept for the admin list. */
export function mergeCatalog(builtin: YouTubeListeningVideo[], entries: CatalogEntry[]): YouTubeListeningVideo[] {
  const byId = new Map(entries.map(e => [e.videoId, e]));
  const fromCode = builtin.map(v => {
    const o = byId.get(v.youtube_video_id);
    if (!o) return v;
    return { ...v, title: o.title || v.title, level: o.level || v.level, category: o.category || v.category, source: o.source || v.source, description: o.description || v.description, status: o.status || v.status, order: Number.isFinite(o.order) ? o.order : v.order };
  });
  const codeIds = new Set(builtin.map(v => v.youtube_video_id));
  const added = entries.filter(e => !codeIds.has(e.videoId) && !e.builtin).map(catalogToVideo);
  return [...fromCode, ...added].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}
