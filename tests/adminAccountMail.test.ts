import test from 'node:test';
import assert from 'node:assert/strict';
import { changeVars } from '../src/server/adminAccount';
import { MAIL_DEFS, OPT_OUT_KEYS, SEND_NOW_KEYS, defaultTemplate, renderMail } from '../src/data/mailTemplates';

test('mail đổi thông tin tài khoản: đủ 3 ngôn ngữ, email che bớt, có câu liên hệ admin, không tắt được bằng huỷ nhận', () => {
  const vars = { user: 'An', ...changeVars({ email: 'antran@gmail.com', username: 'an' }, { email: 'moi123@gmail.com', password: true }), time: '1/1/2027' };
  const mail = renderMail({ ...defaultTemplate('account_changed'), langs: ['vi', 'en', 'ja'] }, MAIL_DEFS.account_changed, vars, { appUrl: 'https://x.vn' });
  assert.match(mail.subject, /^Yêu cầu đổi email và mật khẩu PokoNihongo của bạn đã thành công \/ .*email and password.*メールアドレス、パスワード/);
  assert.ok(mail.html.includes('<li>Email: an•••@gmail.com → mo•••@gmail.com</li>') && mail.html.includes('<li>Mật khẩu: đã đặt mật khẩu mới</li>'));
  assert.ok(!mail.html.includes('antran@') && !mail.html.includes('moi123@') && !/\{\w+\}/.test(mail.text));
  assert.ok(mail.text.includes('Nếu không phải bạn, hãy liên hệ admin'));
  assert.ok(!OPT_OUT_KEYS.includes('account_changed') && !SEND_NOW_KEYS.includes('account_changed'));
});
