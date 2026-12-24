import test from 'node:test';
import assert from 'node:assert/strict';
import { addPending, donePending, failedPart, hasFailed, markFailed, mergePending, mergeSaves, pendingPatch, pendingSaves, retryable, saveIds } from '../src/utils/pendingProfile';
import { freshSaves } from '../src/server/progressGuard';

const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) };
const srs = (n: number) => ({ interval: n, easeFactor: 2.5, repetitions: n, nextReviewDate: '2026-12-25' }) as any;

test('lần lưu hỏng chỉ giữ mục đã đổi, không giữ số xp tuyệt đối', () => {
  const before = { vocabStatus: { a: srs(1), b: srs(1) } };
  assert.deepEqual(failedPart(before, { vocabStatus: { a: srs(1), b: srs(6), c: srs(1) }, xp: 130, xpGain: 30 }), { vocabStatus: { b: srs(6), c: srs(1) }, xpGain: 30 });
});

test('nhiều lần hỏng cộng dồn EXP, gộp từng mục', () => {
  const m = mergePending({ xpGain: 10, vocabStatus: { a: srs(1) } }, { xpGain: 5, vocabStatus: { b: srs(1) } });
  assert.equal(m.xpGain, 15);
  assert.deepEqual(Object.keys(m.vocabStatus!), ['a', 'b']);
});

test('gửi lại giữ phần học trên thiết bị khác và không nhân đôi danh sách', () => {
  const p = pendingPatch({ vocabStatus: { x: srs(6), a: srs(1) }, completedLessons: ['l1', 'l2'] }, { vocabStatus: { a: srs(6) }, completedLessons: ['l1', 'l3'], xpGain: 9 });
  assert.deepEqual(p.vocabStatus, { x: srs(6), a: srs(6) });
  assert.deepEqual(p.completedLessons, ['l1', 'l2', 'l3']);
  assert.equal(p.xpGain, 9);
});

test('nằm trong máy từ lúc gọi tới khi máy chủ nhận', () => {
  const a = addPending('u', { xpGain: 3 })!, b = addPending('u', { xpGain: 4 })!;
  assert.equal(addPending('u', {}), undefined);
  assert.ok(!hasFailed('u'));
  markFailed('u', b); donePending('u', [a]);
  assert.ok(hasFailed('u'));
  assert.equal(mergeSaves(pendingSaves('u')).xpGain, 4);
  donePending('u', [b]);
  assert.equal(store.size, 0);
  assert.deepEqual([400, 409, 401, 429, 503].map(retryable), [false, false, true, true, true]);
});

test('máy chủ: gửi lại cùng mã không cộng EXP lần hai', () => {
  const saves = saveIds([{ id: 'save-one', fields: { xpGain: 10 } }, { id: 'save-two', fields: { xpGain: 5 } }]);
  assert.deepEqual(freshSaves(undefined, saves, 15), { xpGain: 15, recentSaves: ['save-one', 'save-two'] });
  assert.deepEqual(freshSaves(['save-one'], saves, 15), { xpGain: 5, recentSaves: ['save-one', 'save-two'] });
  assert.deepEqual(freshSaves(['save-one', 'save-two'], saves, 15), { xpGain: 0 });
  assert.deepEqual(freshSaves(undefined, undefined, 7), { xpGain: 7 }); // bản cũ không gửi mã
  assert.deepEqual(freshSaves(undefined, [{ id: 'chi-luu' }], undefined), { recentSaves: ['chi-luu'] });
});
