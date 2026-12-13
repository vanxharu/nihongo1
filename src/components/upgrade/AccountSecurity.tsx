import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Crown, KeyRound, Mail, ChevronRight, Wallet, Gift, Megaphone } from 'lucide-react';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { useAuth } from '../../contexts/AuthContext';
import { vipActive, LIFETIME } from '../../data/vip';
import { toast } from '../ui/Toasts';

/** Các dòng trong trang Tài khoản: gói VIP, đổi mật khẩu (tài khoản email), bật/tắt mail nhắc học. */
export default function AccountSecurity() {
  const { user, dbUser, billing } = useAuth();
  const [open, setOpen] = useState(false);
  const [oldPw, setOldPw] = useState(''), [newPw, setNewPw] = useState(''), [busy, setBusy] = useState(false);
  const [optOut, setOptOut] = useState(!!dbUser?.emailOptOut);
  const [hideName, setHideName] = useState(!!dbUser?.hideActivity);
  if (!user || !dbUser) return null;
  const hasPassword = user.providerData.some(p => p.providerId === 'password');
  const vip = vipActive(dbUser);

  const change = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw.length < 6) return toast('Mật khẩu mới cần ít nhất 6 ký tự.');
    setBusy(true);
    try {
      const u = auth.currentUser!;
      await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email!, oldPw));
      await updatePassword(u, newPw);
      await u.getIdToken(true); // token mới mang auth_time mới: server chỉ gửi mail khi vừa xác thực lại
      await billing('/api/user/password-changed', {});
      setOpen(false); setOldPw(''); setNewPw('');
      toast('Đã đổi mật khẩu ✓');
    } catch (err: any) {
      toast(err?.code === 'auth/invalid-credential' || err?.code === 'auth/wrong-password' ? 'Mật khẩu hiện tại không đúng.' : 'Không đổi được mật khẩu, thử lại sau.');
    } finally { setBusy(false); }
  };
  const toggleMail = async () => {
    const next = !optOut;
    setOptOut(next);
    const r = await billing('/api/user/email-prefs', { optOut: next });
    if (!r.success) { setOptOut(!next); toast(r.error || 'Không lưu được.'); }
  };

  const toggleName = async () => {
    const next = !hideName;
    setHideName(next);
    const r = await billing('/api/user/activity-prefs', { hide: next });
    if (!r.success) { setHideName(!next); toast(r.error || 'Không lưu được.'); }
  };

  return (
    <>
      <Link to="/nang-cap" className="profile-row">
        <span className="profile-row-icon"><Crown size={20} /></span>
        <span><strong>{vip ? 'Tài khoản VIP' : 'Nâng cấp VIP'}</strong><small>{vip ? (dbUser.vipUntil === LIFETIME ? 'Trọn đời' : dbUser.vipUntil ? `Đến ${new Date(dbUser.vipUntil).toLocaleDateString('vi-VN')}` : 'Đang hoạt động') : 'Gói tháng / năm / trọn đời'}</small></span>
        <ChevronRight size={18} />
      </Link>
      <Link to="/nap-tien" className="profile-row">
        <span className="profile-row-icon"><Wallet size={20} /></span>
        <span><strong>Nạp Yên</strong><small>Gói Yên dùng trong cửa hàng, gói lớn tặng thêm</small></span>
        <ChevronRight size={18} />
      </Link>
      <Link to="/gioi-thieu" className="profile-row">
        <span className="profile-row-icon"><Gift size={20} /></span>
        <span><strong>Giới thiệu bạn bè</strong><small>Nhận hoa hồng khi bạn bè thanh toán, rút về ngân hàng</small></span>
        <ChevronRight size={18} />
      </Link>
      <div className="profile-row">
        <span className="profile-row-icon"><Mail size={20} /></span>
        <span><strong>Mail nhắc học</strong><small>Nhắc ôn bài, giữ chuỗi, tổng kết tuần, khuyến mãi</small></span>
        <button type="button" role="switch" aria-label="Mail nhắc học" aria-checked={!optOut} onClick={toggleMail} className={`profile-switch ${!optOut ? 'on' : ''}`}><span /></button>
      </div>
      <div className="profile-row">
        <span className="profile-row-icon"><Megaphone size={20} /></span>
        <span><strong>Hiện tên tôi trong thông báo</strong><small>Khi bạn lên VIP hoặc lên cấp, mọi người thấy tên đã che bớt (vd "Minh T***"). Tắt thì hiện "Một học viên".</small></span>
        <button type="button" role="switch" aria-label="Hiện tên tôi trong thông báo" aria-checked={!hideName} onClick={toggleName} className={`profile-switch ${!hideName ? 'on' : ''}`}><span /></button>
      </div>
      {hasPassword && (
        <div className="profile-row" style={{ flexWrap: 'wrap' }}>
          <span className="profile-row-icon"><KeyRound size={20} /></span>
          <span><strong>Mật khẩu</strong><small>Đổi mật khẩu đăng nhập</small></span>
          <button type="button" className="profile-text-action" onClick={() => setOpen(o => !o)}>{open ? 'Đóng' : 'Đổi'}</button>
          {open && (
            <form onSubmit={change} style={{ width: '100%', display: 'grid', gap: 8, marginTop: 8 }}>
              <input type="password" autoComplete="current-password" placeholder="Mật khẩu hiện tại" value={oldPw} onChange={e => setOldPw(e.target.value)} required className="px-3 py-2 rounded-lg text-sm" style={{ border: '1px solid var(--ui-line)', background: 'var(--ui-soft)', color: 'var(--ui-ink)' }} />
              <input type="password" autoComplete="new-password" placeholder="Mật khẩu mới (ít nhất 6 ký tự)" value={newPw} onChange={e => setNewPw(e.target.value)} required minLength={6} className="px-3 py-2 rounded-lg text-sm" style={{ border: '1px solid var(--ui-line)', background: 'var(--ui-soft)', color: 'var(--ui-ink)' }} />
              <button type="submit" disabled={busy} className="py-2 rounded-lg text-sm font-bold cursor-pointer disabled:opacity-50" style={{ background: 'var(--ui-primary)', color: 'var(--ui-on-primary)' }}>{busy ? 'Đang đổi…' : 'Đổi mật khẩu'}</button>
            </form>
          )}
        </div>
      )}
    </>
  );
}
