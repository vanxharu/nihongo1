import test from 'node:test';
import assert from 'node:assert/strict';
import { addPending, failedPart, hasPending, mergePending, pendingPatch, retryable, takePending } from '../src/utils/pendingProfile';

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

test('lấy ra là xoá ngay; lỗi dữ liệu không gửi lại', () => {
  addPending('u', { xpGain: 3 }); addPending('u', { xpGain: 4 });
  assert.ok(hasPending('u'));
  assert.equal(takePending('u')!.xpGain, 7);
  assert.equal(takePending('u'), null);
  addPending('u', {}); assert.ok(!hasPending('u'));
  assert.deepEqual([400, 409, 401, 429, 503].map(retryable), [false, false, true, true, true]);
});
