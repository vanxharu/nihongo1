import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanMaintenance, maintenanceState, maintFillVars, durationText, vnWhen } from '../src/data/maintenance';
import { cleanChallenge, challengeProgress, challengeState, addChallengeXp, challengeFillVars, windowDays, sortChallengeBadges } from '../src/data/challenges';
import { cleanAuto, hasAuto } from '../src/data/announcementAuto';
import { fillTokens, unfilled } from '../src/data/announcementFill';
import { ANNOUNCEMENT_TEMPLATES } from '../src/data/announcementTemplates';
import { SHOP_ITEMS } from '../src/data/shop';
import { profilePatch } from '../src/db/users';

const now = new Date('2026-12-14T05:00:00Z'); // 12:00 giờ VN
const inH = (h: number) => new Date(now.getTime() + h * 3_600_000).toISOString();

test('bảo trì: trạng thái theo giờ, tự hết khi qua giờ kết thúc', () => {
  const m = { on: true, startsAt: inH(1), endsAt: inH(3) };
  assert.equal(maintenanceState(m, now), 'scheduled');
  assert.equal(maintenanceState(m, new Date(inH(2))), 'active');
  assert.equal(maintenanceState(m, new Date(inH(3))), 'off');
  assert.equal(maintenanceState({ ...m, on: false }, new Date(inH(2))), 'off');
  assert.equal(maintenanceState(null, now), 'off');
});

test('bảo trì: bắt đầu trống = ngay; giờ kết thúc phải sau, tối đa 72 giờ', () => {
  const ok = cleanMaintenance({ endsAt: inH(2) }, now);
  assert.ok('value' in ok && ok.value.startsAt === now.toISOString() && ok.value.endsAt === inH(2));
  const past = cleanMaintenance({ startsAt: inH(-5), endsAt: inH(1) }, now);
  assert.ok('value' in past && past.value.startsAt === now.toISOString());
  assert.match((cleanMaintenance({ startsAt: inH(2), endsAt: inH(1) }, now) as any).error, /sau giờ bắt đầu/);
  assert.match((cleanMaintenance({ endsAt: inH(80) }, now) as any).error, /72 giờ/);
  assert.match((cleanMaintenance({}, now) as any).error, /Chọn giờ kết thúc/);
});

test('mẫu Bảo trì: điền giờ VN, khác ngày thì ghi thêm ngày; không còn chỗ trống', () => {
  const v = maintFillVars({ startsAt: '2026-12-15T16:00:00Z', endsAt: '2026-12-15T18:00:00Z' }); // 23:00 15/12 → 01:00 16/12
  assert.deepEqual(v, { maint_start: '23:00', maint_end: '01:00 ngày 16/12', maint_day: '15/12/2026' });
  const t = ANNOUNCEMENT_TEMPLATES.find(x => x.id === 'maintenance')!;
  const title = fillTokens(t.title, v), body = fillTokens(t.body, v);
  assert.equal(title, 'App bảo trì lúc 23:00 ngày 15/12/2026');
  assert.deepEqual(unfilled(`${title}\n${body}`), []);
  assert.ok(t.maintenance);
  assert.equal(durationText(80 * 60_000), '1 giờ 20 phút');
  assert.equal(durationText(30_000), '1 phút');
  assert.equal(vnWhen('2026-12-14T06:30:00Z', now), '13:30');
});

test('thử thách: kiểm tra mục tiêu, thời gian, ngày liên tiếp không vượt số ngày', () => {
  const ok = cleanChallenge({ metric: 'streak', goal: 7, endsAt: inH(24 * 7) }, now);
  assert.ok('value' in ok);
  assert.equal(ok.value.title, 'Học 7 ngày liên tiếp');
  assert.equal(ok.value.frame, 'frame_event_sakura');
  assert.equal(ok.value.startsAt, now.toISOString());
  assert.match((cleanChallenge({ metric: 'streak', goal: 10, endsAt: inH(24 * 3) }, now) as any).error, /chỉ có 4 ngày/);
  assert.match((cleanChallenge({ metric: 'nope', goal: 1, endsAt: inH(48) }, now) as any).error, /loại mục tiêu/);
  assert.match((cleanChallenge({ metric: 'xp', goal: 0, endsAt: inH(48) }, now) as any).error, /Mục tiêu/);
  assert.match((cleanChallenge({ metric: 'xp', goal: 100, endsAt: inH(0.5) }, now) as any).error, /1 giờ/);
  assert.match((cleanChallenge({ metric: 'xp', goal: 100, endsAt: inH(24 * 70) }, now) as any).error, /62 ngày/);
  assert.equal(windowDays('2026-12-14T05:00:00Z', '2026-12-20T16:59:00Z'), 7);
  for (const f of ['frame_event_sakura', 'frame_event_star', 'frame_event_fire']) assert.ok(SHOP_ITEMS.find(i => i.id === f && i.vnd === null && i.xp === null && i.reward), f);
});

test('thử thách: tiến độ chỉ tính trong khoảng thời gian (ngày VN)', () => {
  const c = { id: 'c1', startsAt: '2026-12-13T17:00:00Z', endsAt: '2026-12-20T16:59:59Z' }; // 14/12 → 20/12 giờ VN
  const user = {
    studyDays: JSON.stringify(['2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-21']),
    dailyTestResults: JSON.stringify([{ date: '2026-12-13', score: 5, total: 10 }, { date: '2026-12-14', score: 5, total: 10 }, { date: '2026-12-16', score: 1, total: 0 }, { date: '2026-12-18', score: 9, total: 10 }]),
    cxp: { c1: 420 },
  };
  const at = new Date('2026-12-21T03:00:00Z');
  assert.equal(challengeProgress({ ...c, metric: 'days' }, user, at), 5);
  assert.equal(challengeProgress({ ...c, metric: 'streak' }, user, at), 3);
  assert.equal(challengeProgress({ ...c, metric: 'exams' }, user, at), 2);
  assert.equal(challengeProgress({ ...c, metric: 'xp' }, user, at), 420);
  // Giữa chừng: chỉ tính tới hôm nay.
  assert.equal(challengeProgress({ ...c, metric: 'days' }, user, new Date('2026-12-15T03:00:00Z')), 2);
  assert.equal(challengeProgress({ ...c, metric: 'days' }, user, new Date('2026-12-13T03:00:00Z')), 0);
  assert.equal(challengeState(c, new Date('2026-12-13T03:00:00Z')), 'upcoming');
  assert.equal(challengeState(c, at), 'ended');
});

test('thử thách EXP: cộng phần vừa học vào thử thách đang chạy, bỏ khoá cũ', () => {
  assert.deepEqual(addChallengeXp({ c1: 100, old: 50 }, 30, ['c1'], ['c1', 'c2']), { c1: 130 });
  assert.deepEqual(addChallengeXp(undefined, 30, ['c1', 'c2'], ['c1', 'c2']), { c1: 30, c2: 30 });
  assert.equal(addChallengeXp({ c1: 1 }, 0, ['c1'], ['c1']), undefined);
  assert.equal(addChallengeXp({ c1: 1 }, 10, [], ['c1']), undefined);
  // Chỉ máy chủ ghi cxp; hồ sơ khách nhập từ trình duyệt không mang theo được (importBrowserProfile xoá).
  assert.deepEqual(profilePatch({ cxp: { c1: 12.4, 'bad key!': 3 } }).cxp, { c1: 12 });
});

test('mẫu Sự kiện: điền mục tiêu, ngày, thưởng; không còn chỗ trống', () => {
  const v = challengeFillVars({ metric: 'exams', goal: 5, startsAt: '2026-12-13T17:00:00Z', endsAt: '2026-12-20T16:59:59Z', frame: 'frame_event_star' });
  const t = ANNOUNCEMENT_TEMPLATES.find(x => x.id === 'event')!;
  const title = fillTokens(t.title, v), body = fillTokens(t.body, v);
  assert.equal(title, 'Thử thách mới: làm 5 đề thi!');
  assert.match(body, /Từ \*\*14\/12\*\* đến \*\*20\/12\/2026\*\*/);
  assert.match(body, /khung avatar "Sao thử thách"/);
  assert.deepEqual(unfilled(`${title}\n${body}`), []);
  assert.ok(t.challenge);
});

test('đăng mẫu kèm chế độ thật: bảo trì / thử thách cũng là mốc tự kết thúc bài', () => {
  const m = cleanAuto({ mail: true, maintenance: { startsAt: inH(1), endsAt: inH(3) } }, now);
  assert.ok('value' in m && m.value.maintenance && m.value.endsAt === inH(3) && hasAuto(m.value));
  const c = cleanAuto({ challenge: { metric: 'days', goal: 3, endsAt: inH(24 * 5) } }, now);
  assert.ok('value' in c && c.value.challenge?.goal === 3 && c.value.endsAt === inH(24 * 5) && hasAuto(c.value));
  assert.match((cleanAuto({ maintenance: { endsAt: inH(100) } }, now) as any).error, /72 giờ/);
  assert.match((cleanAuto({ challenge: { metric: 'days', goal: 30, endsAt: inH(48) } }, now) as any).error, /chỉ có/);
});

test('huy hiệu thử thách: lọc rác, mới nhất trước', () => {
  const list = sortChallengeBadges([{ id: 'a', title: 'A', icon: '🏆', at: '2026-12-01' }, null, { id: 'b', title: 'B', icon: '🔥', at: '2026-12-10' }, { title: 'x' }]);
  assert.deepEqual(list.map(b => b.id), ['b', 'a']);
});
