import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateOfflineTranslation as grade } from '../src/server/offlineGrade';

test('chấm không có AI: một mẩu câu, câu phủ định ngược và đáp án rỗng không được tính đúng', () => {
  const ja = '私は毎日日本語を勉強しています。', vi = 'Tôi học tiếng Nhật mỗi ngày.';
  const toJa = (a: string) => grade('vi_to_ja', vi, ja, a), toVi = (a: string) => grade('ja_to_vi', ja, vi, a);
  assert.equal(toJa('私は毎日日本語を勉強しています').score, 100);
  assert.equal(toVi('tôi học tiếng nhật mỗi ngày!').score, 100);
  for (const a of ['です', '私', '私は', 'しています']) assert.equal(toJa(a).isCorrect, false, a);
  for (const a of ['tôi', 'tôi học', 'Hôm nay tôi đi chợ mua cá']) assert.equal(toVi(a).isCorrect, false, a);
  const near = toJa('毎日日本語を勉強しています');
  assert.ok(near.isCorrect && near.score < 100);
  assert.equal(toVi('Tôi không học tiếng Nhật mỗi ngày.').isCorrect, false);
  assert.equal(toJa('私は毎日日本語を勉強していません').isCorrect, false);
  assert.equal(grade('ja_to_vi', ja, '', 'gì cũng được').isCorrect, false);
});
