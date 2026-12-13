import test from 'node:test';
import assert from 'node:assert/strict';
import { compactNumber, formatMoney } from '../src/utils/money';

test('compactNumber giữ số nhỏ, rút gọn số lớn để ô thống kê không xuống dòng', () => {
  assert.equal(compactNumber(0), '0');
  assert.equal(compactNumber(933), '933');
  assert.equal(compactNumber(9999), '9.999');
  assert.equal(compactNumber(12345), '12,3K');
  assert.equal(compactNumber(4_500_000), '4,5M');
  assert.equal(compactNumber(1234, 1000), '1,2K');
});

test('formatMoney compact', () => {
  assert.equal(formatMoney(25000, 'JPY', 170, true), '¥25K');
  assert.equal(formatMoney(500, 'JPY', 170), '¥500');
  assert.equal(formatMoney(1000, 'VND', 170, true), '170K ₫');
});
