import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogPatch, catalogToVideo, isNewVideo, mergeCatalog, mmss, parseYouTubeLinks, playlistIdsFromHtml, type CatalogEntry } from '../src/utils/shadowingCatalog';
import { SHADOWING_VIDEOS } from '../src/data/shadowingVideos';

test('parseYouTubeLinks reads every link shape and dedupes', () => {
  const text = `https://www.youtube.com/watch?v=2Qk4Hq1WqUA&t=30s
youtu.be/7vv2YNmlROc?si=abc, https://m.youtube.com/shorts/v38qUhLDFTM
https://www.youtube.com/embed/mrzhud1WQzY  R1Oy-PqXhz4
https://www.youtube.com/watch?v=2Qk4Hq1WqUA
https://www.youtube.com/playlist?list=PLabcdefghij123
https://www.youtube.com/watch?v=j3rAe7JAlJQ&list=PLzzzzzzzzzz
https://example.com/watch?v=XwsqZyNPRus not-a-link`;
  const { videoIds, playlists } = parseYouTubeLinks(text);
  assert.deepEqual(videoIds, ['2Qk4Hq1WqUA', '7vv2YNmlROc', 'v38qUhLDFTM', 'mrzhud1WQzY', 'R1Oy-PqXhz4', 'j3rAe7JAlJQ']);
  assert.deepEqual(playlists, ['PLabcdefghij123']);
});

test('catalogPatch keeps only valid editable fields', () => {
  assert.deepEqual(catalogPatch({ level: 'N3', status: 'hidden', order: 5, role: 'admin', title: '  Bài  ' }), { level: 'N3', status: 'hidden', order: 5, title: 'Bài' });
  assert.throws(() => catalogPatch({ level: 'N6' }));
  assert.throws(() => catalogPatch({ category: 'Bogus' }));
  assert.throws(() => catalogPatch({ title: '   ' }));
  assert.throws(() => catalogPatch({ order: Infinity }));
});

const entry = (over: Partial<CatalogEntry> = {}): CatalogEntry => ({
  videoId: 'abcdefghijk', title: 'Mới', channel: 'Kênh A', source: 'Hội thoại', level: 'N3', category: 'Listening Practice', description: '',
  status: 'active', order: 500, cueCount: 42, durationSeconds: 3725, createdAt: '2026-11-20T00:00:00.000Z', updatedAt: '2026-11-20T00:00:00.000Z', ...over,
});

test('catalog videos map to library videos with duration and sentence count', () => {
  const v = catalogToVideo(entry());
  assert.equal(v.youtube_video_id, 'abcdefghijk');
  assert.equal(v.duration, '1:02:05');
  assert.equal(v.cueCount, 42);
  assert.equal(v.source, 'Hội thoại');
  assert.equal(mmss(95), '1:35');
});

test('mergeCatalog applies overrides to code videos and appends new ones in order', () => {
  const first = SHADOWING_VIDEOS[0];
  const merged = mergeCatalog(SHADOWING_VIDEOS, [
    entry({ videoId: first.youtube_video_id, builtin: true, title: first.title, status: 'hidden', order: 9999, level: 'N5' }),
    entry({ order: -1 }),
  ]);
  assert.equal(merged.length, SHADOWING_VIDEOS.length + 1);
  assert.equal(merged[0].youtube_video_id, 'abcdefghijk');
  const overridden = merged.at(-1)!;
  assert.equal(overridden.youtube_video_id, first.youtube_video_id);
  assert.equal(overridden.status, 'hidden');
  assert.equal(overridden.level, 'N5');
});

test('isNewVideo marks the last two weeks only', () => {
  const now = Date.parse('2026-11-27T00:00:00Z');
  assert.equal(isNewVideo('2026-11-20T00:00:00Z', now), true);
  assert.equal(isNewVideo('2026-10-01T00:00:00Z', now), false);
  assert.equal(isNewVideo(undefined, now), false);
});

test('playlistIdsFromHtml reads both playlist page formats', () => {
  const html = '{"playlistVideoRenderer":{"videoId":"osY-508IecE"}}{"contentId":"bCFxtYqO5Ag","contentType":"LOCKUP_CONTENT_TYPE_VIDEO"}{"contentId":"PLkGU7DnOLg","contentType":"LOCKUP_CONTENT_TYPE_PLAYLIST"}{"contentId":"osY-508IecE","contentType":"LOCKUP_CONTENT_TYPE_VIDEO"}';
  assert.deepEqual(playlistIdsFromHtml(html), ['osY-508IecE', 'bCFxtYqO5Ag']);
});
