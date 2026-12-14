import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeVnPhone, displayPhone, fitTemplateData, zaloAvailable } from '../src/server/zalo';
import { zaloPlan, zaloTemplateData } from '../src/server/mailEvents';
import { runtimeConfigView } from '../src/server/runtimeConfig';

const at = (iso: string) => new Date(iso); // giờ VN = UTC+7
const today = '2026-12-14', yesterday = '2026-12-13', twoAgo = '2026-12-12', threeAgo = '2026-12-11';
const evening = at('2026-12-14T13:00:00Z'); // 20h VN
const base = { zaloOn: true, zaloPhone: '84912345678', name: 'An' };

test('phone numbers normalize to 84xxxxxxxxx', () => {
  assert.equal(normalizeVnPhone('0912 345 678'), '84912345678');
  assert.equal(normalizeVnPhone('+84 912-345-678'), '84912345678');
  assert.equal(normalizeVnPhone('84912345678'), '84912345678');
  assert.equal(normalizeVnPhone('0312345678'), '84312345678');
  assert.equal(normalizeVnPhone('091234567'), null); // thiếu số
  assert.equal(normalizeVnPhone('0212345678'), null); // không phải di động
  assert.equal(normalizeVnPhone('abc'), null);
  assert.equal(displayPhone('84912345678'), '0912 345 678');
});

test('template data keeps only the params the template declares, trimmed to max length', () => {
  const data = { customer_name: 'Nguyễn Văn An', streak: '5', due_count: '0', date: '14/12/2026' };
  assert.deepEqual(fitTemplateData(data, null), data);
  assert.deepEqual(fitTemplateData(data, [{ name: 'customer_name', maxLength: 6 }, { name: 'streak' }, { name: 'app' }]), { customer_name: 'Nguyễn', streak: '5', app: '-' });
});

test('20h: reminds only learners who opted in and have not earned EXP today', () => {
  assert.equal(zaloPlan({ ...base, studyDays: [yesterday, today] }, 'evening', evening), null); // đã học hôm nay
  assert.equal(zaloPlan({ ...base, zaloOn: false, studyDays: [twoAgo, yesterday] }, 'evening', evening), null);
  assert.equal(zaloPlan({ ...base, zaloPhone: '', studyDays: [twoAgo, yesterday] }, 'evening', evening), null);
  assert.equal(zaloPlan({ ...base, disabled: true, studyDays: [twoAgo, yesterday] }, 'evening', evening), null);
  assert.deepEqual(zaloPlan({ ...base, studyDays: [twoAgo, yesterday] }, 'evening', evening), { kind: 'streak', streak: 2, due: 0 });
  // Chuỗi 1 ngày, không có thẻ đến hạn → không nhắc; có thẻ đến hạn → nhắc ôn.
  assert.equal(zaloPlan({ ...base, studyDays: [yesterday] }, 'evening', evening), null);
  const vocabStatus = { w1: { nextReviewDate: '2026-12-14T01:00:00Z' } };
  assert.equal(zaloPlan({ ...base, studyDays: [yesterday], vocabStatus }, 'evening', evening)?.kind, 'review');
  // Nghỉ quá 2 ngày hoặc đã nhận tin hôm nay → thôi.
  assert.equal(zaloPlan({ ...base, studyDays: [threeAgo], vocabStatus }, 'evening', evening), null);
  assert.equal(zaloPlan({ ...base, studyDays: [twoAgo, yesterday], zaloLog: { daily: today } }, 'evening', evening), null);
});

test('22h: second reminder only after the 20h Zalo message and still no EXP', () => {
  const nag = at('2026-12-14T15:00:00Z');
  assert.equal(zaloPlan({ ...base, studyDays: [twoAgo, yesterday] }, 'nag', nag), null);
  assert.equal(zaloPlan({ ...base, studyDays: [twoAgo, yesterday], zaloLog: { daily: today } }, 'nag', nag)?.kind, 'nag');
  assert.equal(zaloPlan({ ...base, studyDays: [twoAgo, yesterday, today], zaloLog: { daily: today } }, 'nag', nag), null);
  assert.equal(zaloPlan({ ...base, studyDays: [twoAgo, yesterday], zaloLog: { daily: today, nag: today } }, 'nag', nag), null);
});

test('6h: "skipped yesterday" once per missed day', () => {
  const dawn = at('2026-12-13T23:00:00Z'); // 6h sáng 14/12
  assert.deepEqual(zaloPlan({ ...base, studyDays: [threeAgo, twoAgo] }, 'dawn', dawn), { kind: 'skipped', streak: 2, due: 0, last: twoAgo });
  assert.equal(zaloPlan({ ...base, studyDays: [twoAgo], zaloLog: { skipped: twoAgo } }, 'dawn', dawn), null);
  assert.equal(zaloPlan({ ...base, studyDays: [yesterday] }, 'dawn', dawn), null); // hôm qua có học
  assert.equal(zaloPlan({ ...base, studyDays: [threeAgo] }, 'dawn', dawn), null); // nghỉ lâu hơn
});

test('template variables and admin config keys', () => {
  assert.deepEqual(zaloTemplateData({ name: 'An' }, { kind: 'streak', streak: 3, due: 7 }, evening), { customer_name: 'An', streak: '3', due_count: '7', date: '14/12/2026' });
  const view = Object.fromEntries(runtimeConfigView().map(i => [i.key, i]));
  assert.equal(view.ZALO_APP_SECRET.secret, true);
  assert.equal(view.ZALO_REFRESH_TOKEN.secret, true);
  assert.equal(view.ZALO_TEMPLATE_REMIND.secret, false);
  for (const k of ['ZALO_APP_ID', 'ZALO_APP_SECRET', 'ZALO_REFRESH_TOKEN', 'ZALO_TEMPLATE_REMIND', 'ZALO_TEMPLATE_NAG', 'ZALO_TEMPLATE_SKIPPED']) delete process.env[k];
  assert.equal(zaloAvailable(), false);
  Object.assign(process.env, { ZALO_APP_ID: '1', ZALO_APP_SECRET: 's', ZALO_REFRESH_TOKEN: 'r' });
  assert.equal(zaloAvailable(), false); // chưa có mẫu nào
  process.env.ZALO_TEMPLATE_NAG = '123';
  assert.equal(zaloAvailable(), true);
});
