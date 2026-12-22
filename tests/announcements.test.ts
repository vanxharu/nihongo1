import test from 'node:test';
import assert from 'node:assert/strict';
import { applyReaction, cleanText, cleanUrl, pickPopup, popupKey, reactionTotal, sortAnnouncements, topReactions, POPUP_MAX_AGE_MS } from '../src/data/announcements';
import { parseAnnouncementInput } from '../src/server/announcements';

test('applyReaction đổi, bỏ, thả mới', () => {
  assert.deepEqual(applyReaction({}, null, 'like'), { like: 1 });
  assert.deepEqual(applyReaction({ like: 1 }, 'like', 'love'), { love: 1 });
  assert.deepEqual(applyReaction({ like: 2, love: 1 }, 'love', null), { like: 2 });
  assert.deepEqual(applyReaction({ like: 2 }, 'like', 'like'), { like: 2 });
  assert.deepEqual(applyReaction({}, 'sad', null), {});
  assert.equal(reactionTotal({ like: 2, haha: 3 }), 5);
  assert.deepEqual(topReactions({ like: 1, haha: 3, wow: 2, sad: 1 }).map(r => r.id), ['haha', 'wow', 'like']);
});

test('pickPopup: mới nhất, chưa xem, còn hạn', () => {
  const now = 10 * POPUP_MAX_AGE_MS;
  const list = [
    { id: 'a', popup: true, popupAt: now - 1000 },
    { id: 'b', popup: true, popupAt: now - 500 },
    { id: 'c', popup: false, popupAt: now - 10 },
    { id: 'd', popup: true, popupAt: now - POPUP_MAX_AGE_MS - 1 },
  ];
  assert.equal(pickPopup(list, new Set(), now)?.id, 'b');
  assert.equal(pickPopup(list, new Set([popupKey(list[1])]), now)?.id, 'a');
  assert.equal(pickPopup(list, new Set([popupKey(list[0]), popupKey(list[1])]), now), null);
  // "Hiện lại cửa sổ" đổi popupAt nên khoá đã xem cũ không còn khớp.
  assert.equal(pickPopup([{ ...list[1], popupAt: now }], new Set([popupKey(list[1])]), now)?.id, 'b');
});

test('sortAnnouncements: ghim trước, mới trước', () => {
  const out = sortAnnouncements([{ id: 1, pinned: false, createdAt: 3 }, { id: 2, pinned: true, createdAt: 1 }, { id: 3, pinned: false, createdAt: 5 }]);
  assert.deepEqual(out.map(a => a.id), [2, 3, 1]);
});

test('cleanText / cleanUrl', () => {
  assert.equal(cleanText('  hi\u0007\r\n\n\n\n\nthere  ', 100), 'hi\n\n\nthere');
  assert.equal(cleanText(5, 10), '');
  assert.equal(cleanText('abcdef', 3), 'abc');
  assert.equal(cleanUrl('/nang-cap'), '/nang-cap');
  assert.equal(cleanUrl('//evil.com'), '');
  assert.equal(cleanUrl('javascript:alert(1)'), '');
  assert.equal(cleanUrl('http://x.com'), '');
  assert.equal(cleanUrl('https://x.com/a'), 'https://x.com/a');
  assert.equal(cleanUrl('/a', false), '');
});

test('parseAnnouncementInput', () => {
  assert.deepEqual(parseAnnouncementInput({ body: 'x' }), { error: 'Thiếu tiêu đề.' });
  assert.ok('error' in parseAnnouncementInput({ title: 't', body: 'b', linkUrl: 'javascript:x' }));
  const ok = parseAnnouncementInput({ title: ' Tết ', body: 'Nghỉ', linkUrl: '/nang-cap', pinned: true });
  assert.ok('value' in ok);
  if ('value' in ok) {
    assert.equal(ok.value.title, 'Tết');
    assert.equal(ok.value.linkLabel, 'Xem ngay');
    assert.equal(ok.value.popup, true);
    assert.equal(ok.value.pinned, true);
  }
});

test('mẫu thông báo hợp lệ và đủ 10 mẫu', async () => {
  const { ANNOUNCEMENT_TEMPLATES } = await import('../src/data/announcementTemplates');
  assert.equal(ANNOUNCEMENT_TEMPLATES.length, 10);
  assert.equal(new Set(ANNOUNCEMENT_TEMPLATES.map(t => t.id)).size, 10);
  for (const t of ANNOUNCEMENT_TEMPLATES) {
    const r = parseAnnouncementInput(t);
    assert.ok('value' in r, t.id);
    if ('value' in r) { assert.equal(r.value.pose, t.pose); assert.equal(r.value.kicker, t.kicker); assert.equal(r.value.tone, t.tone); }
  }
});

test('splitBoost chia đủ tổng, nhiều Thích nhất', async () => {
  const { splitBoost, addCounts } = await import('../src/data/announcements');
  const b = splitBoost(137);
  assert.equal(reactionTotal(b), 137);
  assert.ok((b.like || 0) > (b.love || 0));
  assert.deepEqual(splitBoost(0), {});
  assert.deepEqual(splitBoost('x'), {});
  assert.equal(reactionTotal(splitBoost(1e9)), 100_000);
  assert.deepEqual(addCounts({ like: 1 }, { like: 2, love: 1 }), { like: 3, love: 1 });
});

test('excerpt đóng **đậm** bị cắt giữa chừng', async () => {
  const { excerpt } = await import('../src/data/announcements');
  assert.equal(excerpt('Kết thúc lúc **23:59 17/12/2026** nhé', 22), 'Kết thúc lúc **23:59 1**…');
  assert.equal(excerpt('abc **đậm** xyz', 8), 'abc **đậ**…');
  assert.equal(excerpt('abc **đậm** xyz', 6), 'abc…');
  assert.equal(excerpt('abc **đậm** xyz', 11), 'abc **đậm**…');
});
