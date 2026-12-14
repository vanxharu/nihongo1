import test from 'node:test';
import assert from 'node:assert/strict';
import { fillTokens, unfilled, nextJlpt, nextHoliday, dueNow, windowEnd, nextRun, cleanRule, describeRule, dateVars } from '../src/data/announcementFill';
import { ANNOUNCEMENT_TEMPLATES } from '../src/data/announcementTemplates';

test('điền {{khoá}}: có số liệu thì thay, không có thì dùng chữ dự phòng, rỗng thì bỏ cả dòng', () => {
  const t = 'Giảm {{percent|[30]}}%\n- Mã **{{coupon|}}**\nHết';
  assert.equal(fillTokens(t, { percent: '20', coupon: 'POKO' }), 'Giảm 20%\n- Mã **POKO**\nHết');
  assert.equal(fillTokens(t, { coupon: '' }), 'Giảm [30]%\nHết');
  assert.deepEqual(unfilled(fillTokens(t, { coupon: '' })), ['[30]']);
  // Chữ dự phòng nhiều dòng (danh sách top 3).
  const honor = ANNOUNCEMENT_TEMPLATES.find(x => x.id === 'honor')!;
  assert.match(fillTokens(honor.body, {}), /🥉 \*\*\[Tên\]\*\* – \[điểm\] EXP/);
  assert.equal(unfilled(fillTokens(honor.body, { ky: 'tuần qua', ky_next: 'Tuần này', top_list: '- 🥇 **A** – 100 EXP' })).length, 0);
});

test('mẫu không còn chữ XP cũ, mọi khoá trong mẫu đều có số liệu từ dateVars hoặc máy chủ', async () => {
  // Bảo trì / thử thách: số liệu từ lịch bảo trì và thử thách thật (maintFillVars, challengeFillVars).
  const { maintFillVars } = await import('../src/data/maintenance');
  const { challengeFillVars } = await import('../src/data/challenges');
  const modes = [...Object.keys(maintFillVars({ startsAt: '2026-12-15T16:00:00Z', endsAt: '2026-12-15T18:00:00Z' })), ...Object.keys(challengeFillVars({ metric: 'days', goal: 3, startsAt: '2026-12-15T16:00:00Z', endsAt: '2026-12-20T16:00:00Z', frame: 'frame_event_star' }))];
  const known = new Set([...Object.keys(dateVars(new Date())), ...modes, 'feature', 'percent', 'sale_until', 'sale_end_day', 'sale_prices', 'coupon', 'coupon_offer', 'ky', 'ky_next', 'top_list']);
  for (const t of ANNOUNCEMENT_TEMPLATES) {
    assert.doesNotMatch(t.body, /\bXP\b/, t.id);
    for (const m of `${t.title}\n${t.body}`.matchAll(/\{\{(\w+)/g)) assert.ok(known.has(m[1]), `${t.id}: ${m[1]}`);
  }
});

test('lịch thi JLPT và ngày lễ kế tiếp', () => {
  assert.equal(nextJlpt('2026-12-13'), '2027-07-04');
  assert.equal(nextJlpt('2027-07-04'), '2027-07-04');
  assert.equal(nextJlpt('2027-01-10'), '2027-07-04');
  assert.equal(nextHoliday('2026-12-13').name, 'Giáng sinh');
  assert.equal(nextHoliday('2026-12-26').greet, '明けましておめでとうございます！');
  assert.equal(nextHoliday('2027-01-02').name, 'Tết Nguyên đán 2027');
  const v = dateVars(new Date('2026-12-13T02:00:00Z')); // 9h sáng 13/12 giờ VN
  assert.equal(v.today, '13/12/2026');
  assert.equal(v.jlpt_days, '203');
  assert.equal(v.event_end, '19/12/2026');
});

test('lịch hàng tuần / hàng tháng đến lượt đúng giờ Việt Nam', () => {
  const weekly = { freq: 'weekly' as const, at: 1, hour: 9 }; // thứ 2, 9h
  assert.equal(dueNow(weekly, new Date('2026-12-14T02:10:00Z')), '2026-12-14');
  assert.equal(dueNow(weekly, new Date('2026-12-14T03:10:00Z')), null);
  assert.equal(dueNow(weekly, new Date('2026-12-15T02:10:00Z')), null);
  // Ngày 31 hàng tháng: tháng 2 lấy ngày cuối tháng.
  const monthly = { freq: 'monthly' as const, at: 31, hour: 0 };
  assert.equal(dueNow(monthly, new Date('2027-02-27T17:00:00Z')), '2027-02-28');
  assert.equal(nextRun(weekly, new Date('2026-12-13T16:00:00Z')), '2026-12-14T02:00:00.000Z');
});

test('đợt khuyến mãi 30 → 1: hết vào 23:59 ngày 1 tháng sau; tháng 2 bắt đầu ngày 28', () => {
  const r = { freq: 'monthly' as const, at: 30, hour: 0, until: 1 };
  assert.equal(windowEnd(r, '2026-12-30'), '2027-01-01T16:59:59.000Z');
  assert.equal(dueNow(r, new Date('2027-02-27T17:00:00Z')), '2027-02-28');
  assert.equal(windowEnd(r, '2027-02-28'), '2027-03-01T16:59:59.000Z');
  // Hàng tuần thứ 6 → Chủ nhật.
  assert.equal(windowEnd({ freq: 'weekly', at: 5, hour: 20, until: 0 }, '2026-12-18'), '2026-12-20T16:59:59.000Z');
  assert.equal(describeRule(r), 'Ngày 30 hàng tháng, 0h đến hết ngày 1');
});

test('cleanRule kiểm tra dữ liệu admin gửi', () => {
  assert.deepEqual(cleanRule({ freq: 'weekly', at: 0, hour: 20 }, false), { freq: 'weekly', at: 0, hour: 20 });
  assert.equal(cleanRule({ freq: 'weekly', at: 7, hour: 20 }, false), null);
  assert.equal(cleanRule({ freq: 'monthly', at: 30, hour: 9 }, true), null); // khuyến mãi cần ngày kết thúc
  assert.equal(cleanRule({ freq: 'daily', at: 1, hour: 9 }, false), null);
});
