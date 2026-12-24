import { test } from 'node:test';
import assert from 'node:assert/strict';
import { translationOverlap } from '../src/utils/translationOverlap';

test('chấm dịch khi không có AI: một mẩu đáp án và câu ngược nghĩa không được tính đúng', () => {
  const vi = 'tôiđihọcbằngxebuýtmỗingày', ja = '私は毎日バスで学校へ行きます';
  for (const bad of ['t', 'tôi', 'tôiđihọc', 'xebuýt', 'tôikhôngđihọcbằngxebuýtmỗingày']) assert.ok(translationOverlap(bad, vi) < 0.7, bad);
  for (const bad of ['私', 'バスで', '私は毎日バスで学校へ行きません']) assert.ok(translationOverlap(bad, ja) < 0.7, bad);
  assert.ok(translationOverlap('mỗingàytôiđihọcbằngxebuýt', vi) >= 0.7);
  assert.ok(translationOverlap('毎日バスで学校へ行きます', ja) >= 0.7);
  assert.equal(translationOverlap(ja, ja), 1);
});
