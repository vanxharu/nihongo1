import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanDailySettings, DEFAULT_DAILY_SETTINGS, jlptNewsOn, jpEventOn, parseJeesNews, topicsForDay, JEES_RELEVANT, cultureOf } from '../src/data/dailyPosts';
import { sortAnnouncements } from '../src/data/announcements';
import { buildDailyPost } from '../src/server/dailyPosts';

test('cleanDailySettings: giờ hợp lệ, không trùng, tối đa 5; giá trị sai lấy mặc định', () => {
  const s = cleanDailySettings({ on: true, hours: [19, 8, 8, 25, -1, 12, 6, 7, 9], keepDays: 99, topics: { vocab: false, x: true }, milestones: [{ date: '2027-03-01', text: ' Mở đăng ký ' }, { date: 'sai', text: 'x' }] });
  assert.deepEqual(s.hours, [6, 7, 8, 9, 12]);
  assert.equal(s.keepDays, 14);
  assert.equal(s.topics.vocab, false);
  assert.equal(s.topics.grammar, true);
  assert.deepEqual(s.milestones, [{ date: '2027-03-01', text: 'Mở đăng ký' }]);
  assert.equal(cleanDailySettings({}).on, false);
  assert.deepEqual(cleanDailySettings({ hours: [] }).hours, DEFAULT_DAILY_SETTINGS.hours);
});

test('topicsForDay: đủ số bài, không trùng, xoay vòng theo ngày, bỏ chủ đề tắt', () => {
  const s = { ...DEFAULT_DAILY_SETTINGS, hours: [8, 12, 19] };
  const a = topicsForDay('2026-12-15', s), b = topicsForDay('2026-12-16', s);
  assert.equal(a.length, 3);
  assert.equal(new Set(a).size, 3);
  assert.notDeepEqual(a, b);
  const only = topicsForDay('2026-12-15', { ...s, topics: { ...s.topics, vocab: false, grammar: false, kanji: false, study: false, exam: false } });
  assert.ok(only.every(t => t === 'culture' || t === 'jlpt'));
});

test('Tin kỳ thi: mốc đếm ngược, ngày sau thi, mốc admin nhập', () => {
  // JLPT 2027 kỳ 1: Chủ nhật đầu tháng 7 = 4/7/2027.
  assert.deepEqual(jlptNewsOn('2027-06-04'), { kind: 'countdown', exam: '2027-07-04', days: 30 });
  assert.equal(jlptNewsOn('2027-06-05'), null);
  assert.equal(jlptNewsOn('2026-12-07')?.kind, 'after');
  assert.equal(jlptNewsOn('2027-03-01', [{ date: '2027-03-01', text: 'Mở đăng ký' }])?.kind, 'milestone');
  const s = { ...DEFAULT_DAILY_SETTINGS, hours: [8], milestones: [{ date: '2027-03-01', text: 'Mở đăng ký' }] };
  assert.deepEqual(topicsForDay('2027-03-01', s), ['jlpt']);
});

test('Văn hoá: ngày lễ Nhật (cố định và thứ Hai) được ưu tiên', () => {
  assert.equal(jpEventOn('2027-01-11')?.jp, '成人の日'); // thứ Hai thứ 2 tháng 1/2027
  assert.equal(jpEventOn('2026-11-15')?.jp, '七五三');
  assert.equal(jpEventOn('2026-11-16'), null);
  assert.equal(cultureOf('2026-12-31').event, true);
  const s = { ...DEFAULT_DAILY_SETTINGS, hours: [8, 19] };
  assert.ok(topicsForDay('2026-12-31', s).includes('culture'));
});

test('parseJeesNews: đọc "ngày ▶ tiêu đề" và link', () => {
  const html = `<html><body><h2>お知らせ</h2><dl class="news">
    <dt>2026.12.07</dt><dd><a href="/info/2026-2result.html">▶ 2026年第2回日本語能力試験の合否結果通知書について</a></dd>
    <dt>2026.11.30</dt><dd>▶ カスタマーハラスメント対応方針を策定しました。</dd>
    <li><span>2026.09.03</span> ▶ 2026年第2回日本語能力試験申込受付終了&nbsp;</li>
  </dl></body></html>`;
  const list = parseJeesNews(html);
  assert.equal(list.length, 3);
  assert.deepEqual(list[0], { date: '2026-12-07', title: '2026年第2回日本語能力試験の合否結果通知書について', url: 'https://info.jees-jlpt.jp/info/2026-2result.html', source: 'jees' });
  assert.equal(list[2].title, '2026年第2回日本語能力試験申込受付終了');
  assert.equal(list[2].url, 'https://info.jees-jlpt.jp/');
  assert.deepEqual(list.filter(n => JEES_RELEVANT.test(n.title)).map(n => n.date), ['2026-12-07', '2026-09-03']);
});

test('parseJeesNews: ngày kiểu 年月日 (jlpt.jp), bỏ ngày nằm giữa câu, trang bảo trì không có tin', () => {
  const html = `<ul><li><span class="date">2027年2月10日</span><a href="/news/1.html">2027年第1回試験の申込受付を開始しました</a></li>
    <li>2027年3月1日 ▶ Registration for the July 2027 test</li>
    <p>メンテナンス中です。2027年2月上旬に再開予定。試験は2027年7月4日に実施します。</p></ul>`;
  const list = parseJeesNews(html, 'https://www.jlpt.jp/', 'jlpt');
  assert.deepEqual(list.map(n => [n.date, n.title, n.url]), [
    ['2027-02-10', '2027年第1回試験の申込受付を開始しました', 'https://www.jlpt.jp/news/1.html'],
    ['2027-03-01', 'Registration for the July 2027 test', 'https://www.jlpt.jp/'],
  ]);
  assert.equal(parseJeesNews('<p>現在メンテナンス中です。2027年2月上旬に再開予定です。</p>', 'https://www.jlpt.jp/', 'jlpt').length, 0);
});

test('Bảng tin: khuyến mãi đang chạy luôn trên cùng, trên cả bài ghim mới hơn và bài tự đăng', () => {
  const list = [
    { id: 'daily', pinned: false, createdAt: 50 },
    { id: 'maint', pinned: true, createdAt: 40, auto: { templateId: 'maintenance' } },
    { id: 'sale', pinned: true, createdAt: 10, auto: { templateId: 'sale', sale: { percent: 30, until: '' } } },
    { id: 'saleManual', pinned: true, createdAt: 5, kicker: 'ƯU ĐÃI' },
    { id: 'saleEnded', pinned: false, createdAt: 30, auto: { templateId: 'sale', ended: true } },
  ];
  assert.deepEqual(sortAnnouncements(list).map(a => a.id), ['sale', 'saleManual', 'maint', 'daily', 'saleEnded']);
});

test('Bản soạn sẵn cho mọi chủ đề (không AI)', async () => {
  const s = { ...DEFAULT_DAILY_SETTINGS, ai: false };
  for (const topic of ['vocab', 'grammar', 'kanji', 'study', 'exam', 'culture'] as const) {
    const p = await buildDailyPost(topic, '2026-12-15', s);
    assert.ok(p && p.title.length > 3 && p.body.length > 20, topic);
    assert.equal(p!.by, 'mẫu');
  }
  assert.equal(await buildDailyPost('jlpt', '2026-12-15', s), null);
  const news = await buildDailyPost('jlpt', '2026-12-15', s, { news: { date: '2026-12-14', title: '2026年第2回日本語能力試験の合否結果', url: 'https://info.jees-jlpt.jp/x' } });
  assert.equal(news?.linkUrl, 'https://info.jees-jlpt.jp/x');
});
