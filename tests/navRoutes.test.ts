import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TAB_TO_ROUTE_MAP, ROUTE_TO_TAB_MAP, NON_RESUMABLE_TABS } from '../src/routes/routesConfig';

// Nút điều hướng vừa là <Link to={path}> vừa gọi setCurrentTab(id) -> handleTabChange(id) cũng navigate.
// Nếu id không có trong TAB_TO_ROUTE_MAP thì nút bị đẩy về "/" (lỗi nút Nâng cấp VIP / Nạp tiền).
const navFiles = ['src/components/Sidebar.tsx', 'src/components/MobileBottomNav.tsx', 'src/components/grammar/TheoryHub.tsx'];

test('mỗi mục menu có id dẫn tới đúng path của nó', () => {
  let checked = 0;
  for (const file of navFiles) {
    const src = readFileSync(file, 'utf8');
    for (const [, id, path] of src.matchAll(/\{\s*id:\s*'([a-z-]+)',\s*path:\s*'([^']+)'/g)) {
      assert.equal(TAB_TO_ROUTE_MAP[id], path, `${file}: id "${id}" phải dẫn tới ${path}`);
      checked++;
    }
  }
  assert.ok(checked > 15, `chỉ tìm thấy ${checked} mục menu`);
});

test('VIP và Nạp tiền có tab riêng, không bị khôi phục làm vị trí học', () => {
  assert.equal(TAB_TO_ROUTE_MAP.upgrade, '/nang-cap');
  assert.equal(TAB_TO_ROUTE_MAP.topup, '/nap-tien');
  assert.equal(ROUTE_TO_TAB_MAP['/nang-cap'], 'upgrade');
  assert.equal(ROUTE_TO_TAB_MAP['/nap-tien'], 'topup');
  assert.ok(NON_RESUMABLE_TABS.has('upgrade') && NON_RESUMABLE_TABS.has('topup'));
});

test('?tab= ở trang Admin không bị chuyển sang trang công khai', async () => {
  const { legacyTabRedirect } = await import('../src/routes/routesConfig');
  const admin = readFileSync('src/components/AdminPanel.tsx', 'utf8');
  const ids = [...new Set([...admin.matchAll(/\bid:\s*'([a-z-]+)'/g)].map(m => m[1]))];
  assert.ok(ids.includes('leaderboard') && ids.includes('affiliate'));
  for (const id of ids) assert.equal(legacyTabRedirect('/admin', `?tab=${id}`), null, `/admin?tab=${id}`);
  // Link cũ và shortcut PWA ở trang chủ vẫn chạy.
  assert.equal(legacyTabRedirect('/', '?tab=kanji'), '/kanji');
  assert.equal(legacyTabRedirect('/', '?page=vocabulary'), '/tango');
  assert.equal(legacyTabRedirect('/', '?tab=khong-co'), null);
});
