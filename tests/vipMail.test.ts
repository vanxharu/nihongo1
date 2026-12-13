import test from 'node:test';
import assert from 'node:assert/strict';
import { extendVip, vipActive, chargeForPlan, settleVipTopup, yenPackPriceVnd, validVipAmount, findYenPack, VIP_PLANS, LIFETIME } from '../src/data/vip';
import { renderMail, defaultTemplate, MAIL_DEFS, MAIL_KEYS, bodyHtml } from '../src/data/mailTemplates';
import { planDaily, deviceLabel, dueCards, needsNag, weeklyVariant, userMailVars, runPool } from '../src/server/mailEvents';

const now = new Date('2026-12-09T13:00:00Z'); // 20:00 giờ VN, thứ Tư

test('VIP: gia hạn nối tiếp, hết hạn tính từ hôm nay, trọn đời giữ nguyên', () => {
  assert.equal(extendVip({ isVip: true, vipUntil: '2026-12-19T00:00:00.000Z' }, 30, now), '2027-01-18T00:00:00.000Z');
  assert.equal(extendVip({ isVip: true, vipUntil: '2026-12-01T00:00:00.000Z' }, 1, now), '2026-12-10T13:00:00.000Z');
  assert.equal(extendVip({ isVip: true, vipUntil: LIFETIME }, 30, now), LIFETIME);
  assert.equal(extendVip({}, 'lifetime', now), LIFETIME);
  assert.equal(vipActive({ isVip: true, vipUntil: '2026-12-01T00:00:00.000Z' }, now), false);
  assert.equal(vipActive({ isVip: true }, now), true); // VIP cũ do admin bật, không hạn
});

test('VIP: trừ tiền theo tỉ giá, cho thiếu tối đa 3%', () => {
  const month = VIP_PLANS[0]; // 49.000 ₫ ở tỉ giá 170 = 288 ¥
  assert.equal(chargeForPlan(400, month, 170), 288);
  assert.equal(chargeForPlan(280, month, 170), 280);
  assert.equal(chargeForPlan(270, month, 170), null);
});

test('gói Yên, số tiền nạp VIP, tự kích hoạt khi duyệt', () => {
  const year = VIP_PLANS[2]; // 399.000 ₫
  assert.equal(yenPackPriceVnd(100, 170), 17_000);
  assert.equal(yenPackPriceVnd(600, 172.4), 104_000); // làm tròn lên nghìn
  assert.equal(yenPackPriceVnd(10, 170), 10_000); // tối thiểu 10.000 ₫
  assert.equal(findYenPack(3000)?.bonus, 450);
  assert.equal(findYenPack(500), undefined);
  assert.ok(validVipAmount(399_000, 399_000) && validVipAmount(450_000, 399_000));
  assert.ok(!validVipAmount(398_000, 399_000) && !validVipAmount(399_500, 399_000));
  const ok = settleVipTopup({ coins: 0 }, 2347, year, 170, now);
  assert.deepEqual(ok, { coins: 0, charge: 2347, vipUntil: '2027-12-09T13:00:00.000Z' });
  assert.equal(settleVipTopup({ coins: 0 }, 2647, year, 170, now).coins, 300); // chuyển 450.000 ₫ cho gói 399.000 ₫: dư vào ví
  assert.deepEqual(settleVipTopup({ coins: 0 }, 500, year, 170, now), { coins: 500, charge: null }); // nạp thiếu: chỉ cộng ví
  assert.deepEqual(settleVipTopup({ coins: 10, isVip: true, vipUntil: LIFETIME }, 2347, year, 170, now), { coins: 2357, charge: null });
});

test('mẫu mail: biến được escape, nhiều ngôn ngữ nối tiếp, đủ 3 ngôn ngữ cho mọi mẫu', () => {
  for (const k of MAIL_KEYS) for (const l of ['vi', 'en', 'ja'] as const) assert.ok(MAIL_DEFS[k].text[l].subject && MAIL_DEFS[k].text[l].body, `${k}/${l}`);
  const r = renderMail({ ...defaultTemplate('topup'), langs: ['vi', 'ja'] }, MAIL_DEFS.topup, { user: '<b>x</b>', amount: '100.000 ₫', code: 'NH1', balance: '5 ₫' }, { appUrl: 'https://a.vn' });
  assert.ok(!r.html.includes('<b>x</b>') && r.html.includes('&lt;b&gt;x&lt;/b&gt;'));
  assert.ok(r.html.indexOf('TIẾNG VIỆT') < r.html.indexOf('日本語'));
  assert.equal(r.subject, 'Đã cộng 100.000 ₫ vào ví của bạn 💰 / ウォレットに100.000 ₫を追加しました 💰');
  assert.ok(r.html.includes('https://a.vn/nap-tien'));
  assert.ok(!r.html.includes('Huỷ nhận')); // mail ví không có link huỷ
  assert.match(bodyHtml('- a\n- **b**', {}), /<ul[^>]*><li>a<\/li><li><b>b<\/b><\/li><\/ul>/);
  const plan = renderMail(defaultTemplate('vip_activated'), MAIL_DEFS.vip_activated, { plan: { vi: '1 năm', en: '1 year', ja: '1年' }, until: 'x', balance: 'y' }, { appUrl: 'https://a.vn' });
  assert.ok(plan.subject.includes('1 năm'));
});

test('lịch mail hằng ngày: chuỗi, ôn bài, gọi quay lại, tổng kết, VIP', () => {
  const due = JSON.stringify({ w1: { nextReviewDate: '2026-12-08T17:00:00.000Z' }, w2: { nextReviewDate: '2026-12-20T00:00:00.000Z' } });
  const base = { email: 'a@b.vn', vocabStatus: due };
  assert.deepEqual(dueCards(base, '2026-12-09'), ['w1']);
  assert.equal(planDaily({ ...base, studyDays: '["2026-12-07","2026-12-08"]' }, now).learning, 'streak');
  assert.equal(planDaily({ ...base, studyDays: '["2026-12-08"]' }, now).learning, 'review');
  assert.equal(planDaily({ ...base, studyDays: '["2026-12-09"]' }, now).learning, undefined);
  assert.equal(planDaily({ ...base, studyDays: '["2026-11-30"]' }, now).learning, 'winback');
  assert.equal(planDaily({ ...base, studyDays: '["2026-11-30"]', mailLog: { winback: '2026-11-30' } }, now).learning, undefined);
  assert.equal(planDaily({ ...base, emailOptOut: true, studyDays: '["2026-12-08"]' }, now).learning, undefined);
  assert.equal(planDaily({ ...base, studyDays: '["2026-12-08"]', mailLog: { daily: '2026-12-09' } }, now).learning, undefined);
  assert.equal(planDaily({ ...base, studyDays: '["2026-12-12"]' }, new Date('2026-12-13T13:00:00Z')).weekly, true); // Chủ nhật
  // Tổng kết tuần: cả người tuần này chưa học ngày nào / chưa từng học cũng nhận; đã nhận hôm nay thì thôi.
  assert.equal(planDaily({ ...base, studyDays: '["2026-11-01"]' }, new Date('2026-12-13T12:00:00Z'), 'weekly').weekly, true);
  assert.equal(planDaily({ ...base }, new Date('2026-12-13T12:00:00Z'), 'weekly').weekly, true);
  assert.equal(planDaily({ ...base, mailLog: { weekly: '2026-12-13' } }, new Date('2026-12-13T12:00:00Z'), 'weekly').weekly, undefined);
  assert.equal(planDaily({ ...base, emailOptOut: true }, new Date('2026-12-13T12:00:00Z'), 'weekly').weekly, undefined);
  assert.equal(planDaily({ ...base, isVip: true, vipUntil: '2026-12-11T00:00:00.000Z' }, now).vip, 'soon');
  assert.equal(planDaily({ ...base, isVip: true, vipUntil: '2026-12-10T05:00:00.000Z' }, now).vip, 'today');
  assert.equal(planDaily({ ...base, isVip: true, vipUntil: '2026-12-09T00:00:00.000Z' }, now).vip, 'expired');
  assert.equal(planDaily({ ...base, isVip: true, vipUntil: '2026-12-11T00:00:00.000Z', vipNotified: 'soon:2026-12-11T00:00:00.000Z' }, now).vip, undefined);
});

test('nhận diện thiết bị từ User-Agent', () => {
  assert.equal(deviceLabel('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36'), 'Chrome · Android');
  assert.equal(deviceLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1'), 'Safari · iOS');
});

test('mail nhắc: vắng 3 ngày, mất chuỗi, nhắc lần 2 lúc 22h, 7 bản không lặp trong tuần', () => {
  const now = new Date('2026-12-09T13:00:00Z'), base = { email: 'a@b.vn' };
  assert.equal(planDaily({ ...base, studyDays: '["2026-12-06"]' }, now).learning, 'absent');
  assert.equal(planDaily({ ...base, studyDays: '["2026-12-06"]', mailLog: { absent: '2026-12-06' } }, now).learning, undefined);
  const lost = planDaily({ ...base, studyDays: '["2026-12-05","2026-12-06","2026-12-07"]' }, now);
  assert.equal(lost.learning, 'streak_lost'); assert.equal(lost.lostStreak, 3);
  assert.equal(planDaily({ ...base, studyDays: '["2026-12-07"]' }, now).learning, undefined); // chuỗi 1 ngày: không gọi là mất chuỗi
  const nag = { ...base, studyDays: '["2026-12-08"]', mailLog: { daily: '2026-12-09', kind: 'review' } };
  assert.equal(needsNag(nag, now), true);
  assert.equal(needsNag({ ...nag, studyDays: '["2026-12-09"]' }, now), false); // đã học sau mail 20h
  assert.equal(needsNag({ ...nag, mailLog: { ...nag.mailLog, nag: '2026-12-09' } }, now), false);
  assert.equal(needsNag({ ...nag, mailLog: { daily: '2026-12-09', kind: 'winback' } }, now), false);
  assert.equal(needsNag({ ...nag, emailOptOut: true }, now), false);
  const week = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].map(d => weeklyVariant('u1', d));
  assert.deepEqual([...week].sort(), [1, 2, 3, 4, 5, 6, 7]);
  assert.notDeepEqual(week, ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'].map(d => weeklyVariant('u1', d)));
});

test('cron dự phòng khi chưa có CRON_SECRET: chỉ Vercel Cron, đúng giờ', async () => {
  const { cronFallbackAllowed } = await import('../src/server/mailEvents');
  assert.equal(cronFallbackAllowed('vercel-cron/1.0', 13, new Date('2026-12-09T13:42:00Z')), true);
  assert.equal(cronFallbackAllowed('vercel-cron/1.0', 13, new Date('2026-12-09T14:01:00Z')), false);
  assert.equal(cronFallbackAllowed('curl/8.0', 13, new Date('2026-12-09T13:05:00Z')), false);
});

test('userMailVars: số thật của từng học viên cho nút Gửi ngay', () => {
  const now = new Date('2026-12-10T05:00:00Z');
  const u = { coins: 100, studyDays: ['2026-12-05', '2026-12-06', '2026-12-07'], vocabStatus: { a: {}, b: {} } };
  const v = userMailVars('absent', u, 170, () => undefined, now);
  assert.equal(v.days, 3);
  assert.equal(v.learned, 2);
  assert.equal(v.balance, '17.000 ₫');
  assert.equal(userMailVars('streak_lost', u, 170, () => undefined, now).streak, 3);
  assert.equal(userMailVars('weekly', u, 170, () => undefined, now).days, 3);
});

test('planDaily dawn: cả ngày hôm qua không học thì 6h sáng nhận mail gắt, một lần', () => {
  const now = new Date('2026-12-11T23:30:00Z'); // 6h30 sáng 12/12 giờ VN, hôm qua = 11/12
  const u = { email: 'a@b.c', studyDays: ['2026-12-10'] }; // học 10/12, bỏ 11/12
  assert.equal(planDaily(u, now, 'dawn').learning, 'skipped');
  assert.equal(planDaily({ ...u, mailLog: { skipped: '2026-12-10' } }, now, 'dawn').learning, undefined);
  // Hôm qua có học (dù sáng nay chưa học) thì không được nhận mail "hôm qua trốn học".
  assert.equal(planDaily({ email: 'a@b.c', studyDays: ['2026-12-11'] }, now, 'dawn').learning, undefined);
  // Chuỗi ≥ 2 ngày vừa đứt: 9h có mail mất chuỗi, 6h không gửi thêm.
  assert.equal(planDaily({ email: 'a@b.c', studyDays: ['2026-12-09', '2026-12-10'] }, now, 'dawn').learning, undefined);
  assert.equal(planDaily({ email: 'a@b.c', studyDays: ['2026-12-09'] }, now, 'dawn').learning, undefined); // nghỉ 2 ngày: mail vắng mặt
  assert.notEqual(planDaily(u, now).learning, 'skipped'); // không truyền slot: không có mail 6h
  // Hôm qua có mở app (dù không học) thì không gửi.
  assert.equal(planDaily({ ...u, lastSeenAt: '2026-12-11T13:00:00Z' }, now, 'dawn').learning, undefined); // 20h 11/12 VN
  assert.equal(planDaily({ ...u, lastSeenAt: '2026-12-11T22:00:00Z' }, now, 'dawn').learning, undefined); // 5h 12/12 VN
  assert.equal(planDaily({ ...u, lastSeenAt: '2026-12-10T16:30:00Z' }, now, 'dawn').learning, 'skipped'); // 23h30 10/12 VN: hôm kia
});

test('giờ gửi mail do admin chỉnh: dueJobs theo giờ VN, cleanSchedule chặn giá trị sai', async () => {
  const { dueJobs, cleanSchedule, DEFAULT_SCHEDULE } = await import('../src/server/mailEvents');
  assert.deepEqual(dueJobs(DEFAULT_SCHEDULE, new Date('2026-12-10T13:20:00Z')), ['evening']); // 20h VN
  assert.deepEqual(dueJobs(DEFAULT_SCHEDULE, new Date('2026-12-10T23:05:00Z')), ['dawn']); // 6h VN
  assert.deepEqual(dueJobs(DEFAULT_SCHEDULE, new Date('2026-12-13T12:10:00Z')), ['weekly']); // 19h Chủ nhật
  assert.deepEqual(dueJobs(DEFAULT_SCHEDULE, new Date('2026-12-10T12:10:00Z')), []); // 19h thứ Năm
  const s = cleanSchedule({ evening: { hour: 21, on: true }, nag: { hour: 99 }, dawn: { on: false }, weekly: { day: 3, hour: 8 } });
  assert.equal(s.evening.hour, 21); assert.equal(s.nag.hour, 22); assert.equal(s.dawn.on, false); assert.equal(s.weekly.day, 3);
  assert.deepEqual(dueJobs(s, new Date('2026-12-10T23:05:00Z')), []);
  assert.deepEqual(dueJobs({ ...s, nag: { hour: 20, on: true } }, new Date('2026-12-10T13:20:00Z')), []); // nhắc lần 2 không trước đợt tối
});

test('PokoNihongo: mỗi mail có ảnh Poko hợp ngữ cảnh, tên người gửi đổi sang PokoNihongo', async () => {
  const { existsSync } = await import('node:fs');
  for (const k of MAIL_KEYS) assert.ok(existsSync(`public/mail/poko/${MAIL_DEFS[k].pose}.png`), k);
  assert.equal(MAIL_DEFS.topup.pose, 'fish');
  assert.equal(MAIL_DEFS.streak_lost.pose, 'muri');
  assert.equal(MAIL_DEFS.remind_3.pose, 'ganbaru');
  const r = renderMail(defaultTemplate('vip_expired'), MAIL_DEFS.vip_expired, { until: 'x', balance: 'y' }, { appUrl: 'https://a.vn' });
  assert.match(r.html, /https:\/\/a\.vn\/mail\/poko\/flat\.png/);
  assert.doesNotMatch(r.html + r.subject, /Shiba|柴犬/);
  const { senderName } = await import('../src/server/mailer');
  assert.equal(senderName('Nihongo <a@b.vn>'), 'PokoNihongo <a@b.vn>');
  assert.equal(senderName('a@b.vn'), 'PokoNihongo <a@b.vn>');
  assert.equal(senderName('Cô Lan <a@b.vn>'), 'Cô Lan <a@b.vn>');
});

test('mẫu mail admin đã lưu từ thời Shiba được đổi sang Poko', async () => {
  const { mergeTemplate } = await import('../src/server/mailTemplateStore');
  const t = mergeTemplate('welcome', { langs: ['vi', 'ja'], mode: 'html', text: { vi: { subject: 'Shiba chờ bạn ở Nihongo 🐕', body: 'Shiba vẫy đuôi' }, ja: { title: '柴犬です' } }, html: { subject: 'NihonGo! x', html: '<img src="https://a.vn/brand/nihon-shiba-180.png"> PokoNihongo' } });
  assert.equal(t.text.vi.subject, 'Poko chờ bạn ở PokoNihongo 🐧');
  assert.equal(t.text.vi.body, 'Poko vỗ cánh');
  assert.equal(t.text.ja.title, 'ポコです');
  assert.equal(t.html!.subject, 'PokoNihongo x');
  assert.equal(t.html!.html, '<img src="https://a.vn/brand/poko-mail-180.png"> PokoNihongo');
});

test('giảm giá VIP: giảm theo %, làm tròn nghìn, hết hạn thì về giá gốc', async () => {
  const { salePlan, activeSale, saleUntilText } = await import('../src/data/vip');
  const sale = { percent: 10, until: '2026-12-10T16:59:00.000Z' }; // 23:59 giờ VN
  assert.deepEqual(VIP_PLANS.map(p => salePlan(p, sale, now).priceVnd), [44_000, 215_000, 359_000, 899_000]);
  assert.equal(salePlan(VIP_PLANS[0], sale, new Date('2026-12-10T17:00:00Z')).priceVnd, 49_000);
  assert.equal(activeSale({ percent: 0, until: sale.until }, now), null);
  assert.equal(saleUntilText(sale.until), '23:59 10/12/2026');
  const r = renderMail(defaultTemplate('vip_sale'), MAIL_DEFS.vip_sale, { user: 'A', percent: '10', sale_until: '23:59 10/12/2026', prices: '- VIP 1 năm: 399.000 ₫ → **359.000 ₫**', balance: '0 ₫' }, { appUrl: 'https://a.vn' });
  assert.ok(r.subject.includes('10%') && r.html.includes('<b>359.000 ₫</b>') && r.html.includes('<li>'));
});

test('runPool: chạy song song, hết giờ thì đếm phần chưa làm', async () => {
  const done: number[] = [];
  let active = 0, peak = 0;
  const left = await runPool([1, 2, 3, 4, 5, 6, 7, 8], 3, Date.now() + 10_000, async n => {
    active++; peak = Math.max(peak, active);
    await new Promise(r => setTimeout(r, 5));
    done.push(n); active--;
  });
  assert.equal(left, 0); assert.equal(done.length, 8); assert.equal(peak, 3);
  let t = 0;
  const left2 = await runPool([1, 2, 3, 4, 5], 1, 2, async () => { t++; }, () => t);
  assert.equal(left2, 2);
});

test('mail khuyến mãi tự điền theo % giảm và hạn', async () => {
  const { salePromoText } = await import('../src/data/vip');
  const t = salePromoText(10, '2026-12-13T16:59:00.000Z', new Date('2026-12-13T10:00:00Z'));
  assert.equal(t.subject, '🎉 Giảm 10% gói VIP, chỉ đến 23:59 13/12/2026');
  assert.ok(t.content.includes('- VIP 1 năm: 399.000 ₫ → **359.000 ₫**') && t.content.includes('{balance}'));
  assert.deepEqual(salePromoText(0, '2026-12-13T16:59:00.000Z'), { subject: '', content: '' });
});

test('từ của ngày trong mail: câu ví dụ có chứa đúng từ đó, đổi theo ngày giờ VN', async () => {
  const { TEASE_WORDS, teaseWordOfDay } = await import('../src/data/mailWords');
  assert.ok(TEASE_WORDS.length >= 60);
  for (const w of TEASE_WORDS) assert.ok(w.ex!.includes(w.jp) || w.ex!.includes(w.jp.slice(0, -1)), w.jp);
  assert.notEqual(teaseWordOfDay(new Date('2026-12-13T16:59:00Z')), teaseWordOfDay(new Date('2026-12-13T17:00:00Z')));
});
