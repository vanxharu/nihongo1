import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStudyLog } from '../src/utils/studyLog';
import { CHANGELOG } from '../src/data/changelog';

test('nhật ký học: gộp nguồn, mới nhất trước, gộp từ đã lưu theo ngày', () => {
  const log = buildStudyLog({
    dailyTestResults: [{ date: '2026-12-10', score: 8, total: 10, level: 'N4' }],
    shadowingStats: { totalSessions: 1, avgScore: 80, completedLines: 3, history: [{ id: 's', trackId: 't', trackTitle: 'Anime', lineId: 1, score: 81.6, accuracy: 90, timestamp: '2026-12-12T10:00:00Z', level: 'N4' }] },
    myWords: [{ id: '1', kanji: '約束', meaning: 'lời hứa', dateAdded: '2026-12-11T01:00:00Z' }, { id: '2', kanji: '会議', meaning: 'họp', dateAdded: '2026-12-11T02:00:00Z' }] as any,
  }, [{ date: '2026-12-13T05:00:00Z', examTitle: 'JLPT N4 07/2024', score: 50, totalQuestions: 85 }]);
  assert.deepEqual(log.map(i => i.icon), ['📝', '🎧', '💾', '✅']);
  assert.match(log[1].text, /82 điểm/);
  assert.match(log[2].text, /Lưu 2 từ.*約束, 会議/);
  assert.deepEqual(buildStudyLog({}), []);
});

test('changelog: ngày hợp lệ, mới nhất ở đầu', () => {
  for (const c of CHANGELOG) assert.match(c.date, /^\d{4}-\d{2}-\d{2}$/);
  const dates = CHANGELOG.map(c => c.date);
  assert.deepEqual(dates, [...dates].sort().reverse());
});
