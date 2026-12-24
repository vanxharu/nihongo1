import type { Express } from 'express';
import { firebaseDb } from './firebaseStore';
import { serviceAuth } from './shadowingStore';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { isUsernameTaken, normalizeUsername } from '../db/users';
import { sendTemplateResult } from './mailTemplateStore';
import { notifyAdmin, userLines } from './telegram';
import { vnTime } from './mailEvents';
import type { Lang } from '../data/mailTemplates';

type Field = 'email' | 'username' | 'password';
const NAMES: Record<Field, Record<Lang, string>> = {
  email: { vi: 'email', en: 'email', ja: 'メールアドレス' },
  username: { vi: 'tên đăng nhập', en: 'username', ja: 'ユーザー名' },
  password: { vi: 'mật khẩu', en: 'password', ja: 'パスワード' },
};
const NEW_PASSWORD: Record<Lang, string> = { vi: 'đã đặt mật khẩu mới', en: 'a new password was set', ja: '新しいパスワードを設定しました' };

/** abcdef@gmail.com → ab•••@gmail.com (không dùng * vì ** là chữ đậm trong mẫu mail): mail tới hộp thư cũ/mới không lộ nguyên địa chỉ kia. */
export const maskEmail = (e: string) => e.replace(/^(.{1,2})[^@]*/, '$1•••');

/** Nội dung biến {change} và {details} của mail, theo từng ngôn ngữ. Không bao giờ chứa mật khẩu. */
export function changeVars(before: { email?: string; username?: string }, after: { email?: string; username?: string; password?: boolean }) {
  const fields = (['email', 'username', 'password'] as Field[]).filter(f => after[f]);
  const value = (f: Field, l: Lang) => f === 'password' ? NEW_PASSWORD[l]
    : f === 'email' ? `${maskEmail(before.email || '—')} → ${maskEmail(after.email!)}` : `${before.username || '—'} → ${after.username}`;
  const per = (fn: (l: Lang) => string) => ({ vi: fn('vi'), en: fn('en'), ja: fn('ja') });
  return {
    change: per(l => new Intl.ListFormat(l).format(fields.map(f => NAMES[f][l]))),
    details: per(l => fields.map(f => `- ${NAMES[f][l][0].toUpperCase()}${NAMES[f][l].slice(1)}: ${value(f, l)}`).join('\n')),
  };
}

const AUTH_ERRORS: Record<string, [number, string]> = {
  'auth/email-already-exists': [409, 'Email này đã thuộc về tài khoản khác.'],
  'auth/invalid-email': [400, 'Email không hợp lệ.'],
  'auth/invalid-password': [400, 'Mật khẩu cần ít nhất 6 ký tự.'],
  'auth/password-does-not-meet-requirements': [400, 'Mật khẩu chưa đủ mạnh theo quy định của Firebase.'],
  'auth/user-not-found': [404, 'Tài khoản này không còn trong Firebase Authentication.'],
  'auth/insufficient-permission': [503, 'Service account chưa có quyền "Firebase Authentication Admin". Cấp quyền trong Google Cloud IAM rồi thử lại.'],
};

/** Xoá tài khoản đăng nhập Firebase. '' = đã xoá (hoặc vốn không còn), khác rỗng = lý do chưa xoá được. */
export async function deleteLogin(uid: string): Promise<string> {
  try { await serviceAuth().deleteUser(uid); return ''; }
  catch (e: any) {
    if (e?.code === 'auth/user-not-found') return '';
    console.error('[admin delete login]', e?.code || '', String(e?.message || e).slice(0, 160));
    return AUTH_ERRORS[e?.code]?.[1] ?? 'Firebase không xoá được tài khoản đăng nhập.';
  }
}

export function registerAdminAccount(app: Express) {
  // Đổi email / tên đăng nhập / mật khẩu của học viên; gửi mail báo tới địa chỉ cũ và mới.
  app.post('/api/admin/users/account', requireAuth, requireAdmin, async (req: any, res) => {
    const fail = (status: number, error: string) => res.status(status).json({ success: false, error });
    const text = (v: unknown) => typeof v === 'string' ? v : '';
    const uid = text(req.body?.uid), password = text(req.body?.password);
    if (!uid || uid.includes('/')) return fail(400, 'Thiếu mã học viên.');
    try {
      const ref = firebaseDb().collection('app_users').doc(uid);
      const user = (await ref.get()).data() as any;
      if (!user) return fail(404, 'Không tìm thấy học viên.');
      const wantEmail = text(req.body?.email).trim().toLowerCase(), wantName = normalizeUsername(req.body?.username);
      const email = wantEmail && wantEmail !== user.email ? wantEmail : undefined;
      const username = req.body?.username !== undefined && wantName !== (user.username || '') ? wantName : undefined;
      if (email === undefined && username === undefined && !password) return fail(400, 'Chưa có thông tin nào thay đổi.');
      if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return fail(400, 'Email không hợp lệ.');
      if (password && (password.length < 6 || password.length > 128)) return fail(400, 'Mật khẩu cần từ 6 đến 128 ký tự.');
      if (username !== undefined && username.length < 3) return fail(400, 'Tên đăng nhập cần ít nhất 3 ký tự (a-z, 0-9, _).');
      if (username && await isUsernameTaken(username, uid)) return fail(409, 'Tên đăng nhập này đã có người dùng.');

      // Email mới do admin gõ, chưa ai xác minh: không để dấu "đã xác minh" cũ dính sang (quyền admin theo ADMIN_EMAILS dựa vào nó).
      if (email || password) await serviceAuth().updateUser(uid, { ...(email && { email, emailVerified: false }), ...(password && { password }) });
      const patch = { ...(email && { email }), ...(username && { username }) };
      if (email || username) await ref.update(patch);

      const updated = { ...user, ...patch };
      const vars = { ...changeVars(user, { ...patch, password: !!password }), time: vnTime() };
      const targets = [...new Set([user.email, updated.email].filter(Boolean))] as string[];
      const mails = await Promise.all(targets.map(async to => ({ to, ...await sendTemplateResult('account_changed', { ...updated, email: to }, vars) })));
      await notifyAdmin('🔐 Admin đổi thông tin đăng nhập học viên', { Admin: req.dbUser.email || req.dbUser.uid, 'Đã đổi': vars.change.vi, ...(email && { 'Email cũ': user.email }), IP: String(req.ip || '') }, userLines(updated), {
        'Mail cho học viên': mails.map(m => `${m.to}: ${m.ok ? 'đã gửi' : m.reason}`).join('; ') || 'không có email',
      });
      res.json({ success: true, user: { uid, email: updated.email, username: updated.username }, mails });
    } catch (e: any) {
      const known = AUTH_ERRORS[e?.code];
      if (!known) console.error('[admin account]', e?.code || '', String(e?.message || e).slice(0, 160));
      fail(known?.[0] ?? 503, known?.[1] ?? 'Không đổi được thông tin đăng nhập. Hãy thử lại.');
    }
  });
}
