import test from 'node:test';
import assert from 'node:assert/strict';
import { isCloseLabel } from '../src/utils/backCloses';

test('nút Quay lại chỉ bấm nút đóng/hủy, không bao giờ bấm nút xác nhận', () => {
  for (const l of ['Đóng', ' Đóng menu', 'Hủy', 'Huỷ', 'Để sau', 'Làm tiếp', 'Quay lại làm tiếp', '✕']) assert.equal(isCloseLabel(l), true, l);
  for (const l of ['Thoát', 'Nộp bài', 'Xóa', 'Hoàn thành', 'Tiếp tục', 'Đóng băng chuỗi', 'Huỷ mã này', 'Hủy VIP', '']) assert.equal(isCloseLabel(l), false, l);
});
