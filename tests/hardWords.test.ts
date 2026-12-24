import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateSRS, hardWords } from '../src/utils/srs';
import { matchesVietnamese } from '../src/utils/grammarExerciseGenerator';

test('hardWords: chỉ lấy từ sai nhiều, khó nhất trước', () => {
  const wrong = (n: number) => { let s: any = null; for (let i = 0; i < n; i++) s = calculateSRS(s, 2); return s; };
  const items = [{ id: 'once' }, { id: 'twice' }, { id: 'four' }, { id: 'new' }, { id: 'old' }];
  assert.deepEqual(hardWords(items, { once: wrong(1), twice: wrong(2), four: wrong(4), old: 'mastered' }).map(v => v.id), ['four', 'twice']);
  assert.deepEqual(hardWords(items, undefined), []);
});

test('matchesVietnamese: chấp nhận khác vài từ, không chấp nhận mẩu câu hay đảo nghĩa', () => {
  const ref = 'Ngày mai tôi sẽ đi đến bệnh viện cùng mẹ.';
  assert.ok(matchesVietnamese('ngày mai tôi đi đến bệnh viện cùng mẹ', ref));
  assert.ok(!matchesVietnamese('ngày mai', ref));
  assert.ok(!matchesVietnamese('Ngày mai trời mưa to lắm', ref));
  assert.ok(!matchesVietnamese('Ngày mai tôi sẽ không đi đến bệnh viện cùng mẹ', ref));
});
