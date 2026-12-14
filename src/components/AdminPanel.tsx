import React, { useState, useEffect } from 'react';
import { UserProfile } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { motion, AnimatePresence } from 'motion/react';
import { Database, Users, Settings, Activity, Server, AlertCircle, 
  Search, Shield, Trash2, Edit3, UserCheck, Award, Flame, Calendar, X, HelpCircle,
  FileSpreadsheet, UploadCloud, Download, Volume2, Youtube, Wallet, BookOpen, Compass, Layers, Mail, Send, ShieldAlert,
  Ticket, Gift, Medal, Megaphone, Bell, Trophy,
} from 'lucide-react';
import AdminDataPanel from "./AdminDataPanel";
const AivisVoicePanel = React.lazy(() => import("./admin/AivisVoicePanel"));
const ShadowingCatalogPanel = React.lazy(() => import("./admin/ShadowingCatalogPanel"));
const CspReportsPanel = React.lazy(() => import("./admin/CspReportsPanel"));
const BillingAdminPanel = React.lazy(() => import("./admin/BillingAdminPanel"));
const CouponAdminPanel = React.lazy(() => import("./admin/CouponAdminPanel"));
const AffiliateAdminPanel = React.lazy(() => import("./admin/AffiliateAdminPanel"));
const LeaderboardAdminPanel = React.lazy(() => import("./admin/LeaderboardAdminPanel"));
const ActivityAdminPanel = React.lazy(() => import("./admin/ActivityAdminPanel"));
const AnnouncementAdminPanel = React.lazy(() => import("./admin/AnnouncementAdminPanel"));
const GiftAdminPanel = React.lazy(() => import("./admin/GiftAdminPanel"));
const MaintenanceChallengeAdminPanel = React.lazy(() => import("./admin/MaintenanceChallengeAdminPanel"));
import { LIFETIME, vipActive, daysLeft } from "../data/vip";
import ConfirmModal from "./ConfirmModal";
import UserAvatar from "./UserAvatar";
import { describeAvatar, inspectImage } from "../utils/blankImage";
import AdminDialog from "./AdminDialog";
import "./admin.css";

// Hồ sơ trong Firestore lưu các trường tiến độ dạng chuỗi JSON.
const countOf = (v: any) => { try { const x = typeof v === 'string' ? JSON.parse(v) : v; return Array.isArray(x) ? x.length : x && typeof x === 'object' ? Object.keys(x).length : 0; } catch { return 0; } };
const vnDateTime = (iso?: string) => iso ? new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
import { VIETQR_BANKS, findBank } from "../data/vietqrBanks";
import { formatMoney, useMoney } from "../utils/money";
import { installBusyButtons } from "../utils/busyButtons";
import { useSearchParams } from "react-router-dom";

type AdminTab = 'overview' | 'users' | 'gifts' | 'topups' | 'coupons' | 'activity' | 'leaderboard' | 'affiliate' | 'announcements' | 'modes' | 'vocab' | 'grammar' | 'kanji' | 'shadowing' | 'voice' | 'templates' | 'promo' | 'system' | 'csp';
const ADMIN_NAV: { group: string; items: { id: AdminTab; label: string; Icon: React.ComponentType<{ className?: string }> }[] }[] = [
  { group: '', items: [{ id: 'overview', label: 'Tổng quan', Icon: Activity }] },
  { group: 'Người dùng', items: [{ id: 'users', label: 'Học viên', Icon: Users }, { id: 'gifts', label: 'Tặng quà', Icon: Gift }, { id: 'topups', label: 'Nạp tiền & VIP', Icon: Wallet }, { id: 'coupons', label: 'Coupon', Icon: Ticket }, { id: 'activity', label: 'Số VIP & thông báo nổi', Icon: Megaphone }, { id: 'leaderboard', label: 'Bảng xếp hạng', Icon: Medal }, { id: 'affiliate', label: 'Affiliate', Icon: Gift }, { id: 'announcements', label: 'Thông báo & bảng tin', Icon: Bell }, { id: 'modes', label: 'Bảo trì & thử thách', Icon: Trophy }] },
  { group: 'Nội dung', items: [{ id: 'vocab', label: 'Từ vựng', Icon: BookOpen }, { id: 'grammar', label: 'Ngữ pháp', Icon: Compass }, { id: 'kanji', label: 'Kanji', Icon: Layers }, { id: 'shadowing', label: 'Video Shadowing', Icon: Youtube }, { id: 'voice', label: 'Giọng đọc', Icon: Volume2 }] },
  { group: 'Mail', items: [{ id: 'templates', label: 'Mẫu mail', Icon: Mail }, { id: 'promo', label: 'Gửi khuyến mãi', Icon: Send }] },
  { group: 'Hệ thống', items: [{ id: 'system', label: 'Cấu hình & API', Icon: Settings }, { id: 'csp', label: 'Vi phạm CSP', Icon: ShieldAlert }] },
];

interface AdminPanelProps {
  userProfile: UserProfile;
}

export default function AdminPanel({ userProfile }: AdminPanelProps) {
  const { token, user: firebaseUser } = useAuth();
  // Mục admin đang mở nằm trong URL (?tab=users) để tải lại trang vẫn ở đúng chỗ.
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeTab: AdminTab = ADMIN_NAV.some(g => g.items.some(i => i.id === tabParam)) ? tabParam as AdminTab : 'overview';
  const setActiveTab = (tab: AdminTab) => setSearchParams(tab === 'overview' ? {} : { tab }, { replace: true });
  const [openExcelModal, setOpenExcelModal] = useState(false);
  const [usersList, setUsersList] = useState<any[]>([]);
  const { rate } = useMoney();
  const [loading, setLoading] = useState(false);
  const [usersLoaded, setUsersLoaded] = useState(false);
  const [usersUnavailable, setUsersUnavailable] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Editing User state
  const [editingUser, setEditingUser] = useState<any | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {}
  });
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState<'user' | 'admin'>('user');
  const [editXp, setEditXp] = useState(0);
  const [editStreak, setEditStreak] = useState(0);
  const [vipDays, setVipDays] = useState(30);
  useEffect(() => installBusyButtons(), []);
  const [addYen, setAddYen] = useState(100);
  // VIP trọn đời: không cộng ngày; chỉ hủy hoặc đổi sang VIP có hạn tính từ hôm nay.
  const lifetimeVip = !!editingUser && vipActive(editingUser) && editingUser.vipUntil === LIFETIME;
  // Cộng / trừ Yên vào ví: máy chủ kiểm quyền admin, ghi lịch sử ví và báo Telegram.
  const changeCoins = async () => {
    if (!editingUser || !token || !addYen) return;
    const r = await fetch('/api/admin/users/coins', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ uid: editingUser.uid, amount: addYen }) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.success) return setError(data.error || 'Không cộng được Yên.');
    setEditingUser({ ...editingUser, coins: data.coins }); setSuccess(`Đã ${addYen > 0 ? 'cộng' : 'trừ'} ¥${Math.abs(addYen)}.`); void fetchUsers();
  };
  // Cộng / trừ ngày VIP, trọn đời, tắt: lưu ngay (gửi mail kích hoạt khi cộng).
  const changeVip = async (body: { days?: number; lifetime?: boolean; off?: boolean; fromToday?: boolean }) => {
    if (!editingUser || !token) return;
    const r = await fetch('/api/admin/users/vip', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ uid: editingUser.uid, ...body }) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || !data.success) return setError(data.error || 'Không cập nhật được VIP.');
    setEditingUser({ ...editingUser, ...data.user }); setSuccess('Đã cập nhật VIP.'); void fetchUsers();
  };

  const fetchUsers = async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/admin/users', {
        headers: {
          'Authorization': `Bearer ${token}`
        },
        cache: 'no-store'
      });
      if (response.ok) {
        const data = await response.json();
        if (data.success && data.users) {
          setUsersList(data.users);
          setUsersLoaded(true); setUsersUnavailable(false);
        } else {
          setUsersUnavailable(true); setError('Chưa tải được danh sách học viên. Vui lòng thử lại.');
        }
      } else {
        const errData = await response.json().catch(() => ({}));
        setUsersUnavailable(true); setError(response.status === 403 ? 'Tài khoản chưa có quyền quản trị.' : 'Không kết nối được dữ liệu học viên. Vui lòng thử lại.');
      }
    } catch (err: any) {
      console.error(err);
      setUsersUnavailable(true); setError('Không kết nối được dữ liệu học viên. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (userProfile.role === 'admin' && (activeTab === 'overview' || activeTab === 'users')) {
      fetchUsers();
    }
  }, [activeTab, token, userProfile.role]);

  // Xóa ảnh đã lưu: lần đăng nhập sau dùng lại ảnh Google.
  const resetAvatar = async () => {
    if (!editingUser || !token) return;
    const r = await fetch('/api/admin/users/update', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ uid: editingUser.uid, avatar: '' }) });
    if (r.ok) { setEditingUser({ ...editingUser, avatar: '' }); setSuccess('Đã xóa ảnh đại diện. Lần đăng nhập sau sẽ dùng ảnh Google.'); void fetchUsers(); }
    else setError('Không xóa được ảnh đại diện.');
  };

  // Handle Edit User Submit
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser || !token) return;

    setError('');
    setSuccess('');
    try {
      const response = await fetch('/api/admin/users/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          uid: editingUser.uid,
          name: editName,
          role: editRole,
          xp: editXp,
          streak: editStreak
        })
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success) {
          setSuccess(`Đã cập nhật tài khoản ${editName} thành công!`);
          setEditingUser(null);
          fetchUsers();
        } else {
          setError(data.error || 'Lỗi cập nhật người dùng.');
        }
      } else {
        setError('Không thể cập nhật thông tin người dùng.');
      }
    } catch (err: any) {
      setError('Lỗi kết nối khi cập nhật.');
    }
  };

  // Handle Delete User
  const handleDeleteUser = (uid: string, name: string) => {
    if (uid === firebaseUser?.uid) {
      alert("Bạn không thể tự xóa tài khoản của chính mình!");
      return;
    }

    setConfirmDialog({
      isOpen: true,
      title: 'Xóa người dùng vĩnh viễn',
      message: `Bạn có chắc chắn muốn xóa vĩnh viễn tài khoản "${name}" khỏi hệ thống? Hành động này không thể hoàn tác và toàn bộ tiến độ học tập liên quan sẽ bị xóa sạch!`,
      onConfirm: async () => {
        setError('');
        setSuccess('');
        try {
          const response = await fetch('/api/admin/users/delete', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ uid })
          });

          if (response.ok) {
            setSuccess(`Đã xóa tài khoản "${name}" thành công.`);
            fetchUsers();
          } else {
            setError('Không thể xóa tài khoản này.');
          }
        } catch (err: any) {
          setError('Lỗi kết nối khi thực hiện xóa.');
        }
      }
    });
  };

  const handleOpenEdit = (user: any) => {
    setEditingUser(user);
    setEditName(user.name || '');
    setEditRole(user.role || 'user');
    setEditXp(user.xp || 0);
    setEditStreak(user.streak || 0);
    setVipDays(30);
    setAddYen(100);
  };

  // Filtered User list
  const filteredUsers = usersList.filter(u => {
    const q = searchQuery.toLowerCase();
    return (
      (u.name && u.name.toLowerCase().includes(q)) ||
      (u.email && u.email.toLowerCase().includes(q)) ||
      (u.memberCode && u.memberCode.includes(q.replace(/\s/g, '')))
    );
  });

  // Calculate high-level stats for overview tab
  const totalUsersInDb = usersLoaded && !usersUnavailable ? usersList.length : '—';
  const adminCount = usersList.filter(u => u.role === 'admin').length;
  const totalStreakSum = usersLoaded && !usersUnavailable ? usersList.reduce((acc, u) => acc + (u.streak || 0), 0) : '—';
  const totalXpSum = usersLoaded && !usersUnavailable ? usersList.reduce((acc, u) => acc + (u.xp || 0), 0) : '—';

  // Render Access Denied for non-admin users
  if (userProfile.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto my-12 p-8 bg-white border border-slate-100 rounded-3xl shadow-xl text-center">
        <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-sm">
          <Shield className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-display font-bold text-slate-950">Yêu cầu quyền Quản trị (Admin)</h2>
        <p className="text-sm text-slate-500 mt-2 leading-relaxed">
          Trang quản trị hệ thống chỉ khả dụng cho người dùng có vai trò <span className="font-bold text-slate-950">Admin</span>.
        </p>

        <div className="bg-slate-50/50 border border-slate-100 p-4 rounded-2xl my-6 text-left text-xs text-slate-800 space-y-2">
          <p className="font-bold text-slate-900 flex items-center gap-1">
            💡 Yêu cầu quyền quản trị viên
          </p>
          <p>
            1. Vui lòng đăng ký hoặc đăng nhập bằng tài khoản quản trị viên được phân quyền trong hệ thống.
          </p>
          <p>
            2. Hệ thống sẽ tự động đối soát cơ sở dữ liệu và mở khóa các công cụ quản lý khi tài khoản có vai trò <span className="font-bold text-emerald-600">Admin</span>.
          </p>
          <p>
            3. Sau khi xác thực thành công quyền Admin, bạn có thể quản lý người dùng, từ vựng, ngữ pháp và Hán tự.
          </p>
        </div>

        <button
          onClick={() => {
            // Trigger clicking on header profile button or help dialog
            alert("Vui lòng mở Hồ sơ học tập ở góc trên bên phải để đăng nhập bằng email trên!");
          }}
          className="py-2.5 px-5 bg-slate-600 hover:bg-slate-500 text-white font-bold text-sm rounded-xl transition-all cursor-pointer shadow-md shadow-slate-600/10"
        >
          Hướng dẫn đăng nhập
        </button>
      </div>
    );
  }

  return (
    <div className="admin-workspace max-w-6xl mx-auto space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 flex items-center gap-2">
            <Shield className="w-5 h-5 text-indigo-600" />
            Quản Trị Hệ Thống
          </h1>
          <p className="text-xs text-slate-500">
            Xin chào, <strong className="text-slate-900">{userProfile.name}</strong> (Quản trị viên)
          </p>
        </div>
        <div data-state={usersUnavailable ? "error" : usersLoaded ? "ready" : "pending"} className="admin-status text-[10px] bg-emerald-50 text-emerald-700 font-bold px-2.5 py-1 rounded-md border border-emerald-200 flex items-center gap-1.5 self-start">
          <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          {loading ? 'Đang kiểm tra dữ liệu' : usersUnavailable ? 'Chưa kết nối dữ liệu' : usersLoaded ? 'Đã tải dữ liệu' : 'Chưa kiểm tra dữ liệu'}
        </div>
      </div>

      <div className="admin-shell">
      <nav className="admin-nav" aria-label="Mục quản trị">
        {ADMIN_NAV.map(g => (
          <div key={g.group} className="admin-nav-group">
            {g.group && <p>{g.group}</p>}
            {g.items.map(({ id, label, Icon }) => (
              <button key={id} type="button" aria-current={activeTab === id ? 'page' : undefined} onClick={() => setActiveTab(id)}>
                <Icon className="w-4 h-4 shrink-0" aria-hidden />
                <span>{label}{id === 'users' && usersLoaded && !usersUnavailable ? ` (${usersList.length})` : ''}</span>
              </button>
            ))}
          </div>
        ))}
      </nav>
      <div className="admin-main space-y-4">

      {/* Notifications */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-lg p-2.5 flex items-start gap-2 text-xs">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <span className="text-rose-700 font-semibold flex-1">{error}</span><button type="button" onClick={fetchUsers} disabled={loading} className="shrink-0 underline">Thử lại</button>
        </div>
      )}
      {success && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 flex items-start gap-2 text-xs">
          <UserCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span className="text-emerald-700 font-semibold">{success}</span>
        </div>
      )}

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div className="bg-white p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
              <div className="w-7 h-7 bg-indigo-50 text-indigo-600 rounded-lg flex items-center justify-center mb-1.5">
                <Users className="w-4 h-4" />
              </div>
              <p className="text-[11px] text-slate-500 font-medium">Học viên đồng bộ</p>
              <h3 className="text-xl font-bold text-slate-900">{totalUsersInDb}</h3>
            </div>
            <div className="bg-white p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
              <div className="w-7 h-7 bg-emerald-50 text-emerald-600 rounded-lg flex items-center justify-center mb-1.5">
                <Flame className="w-4 h-4" />
              </div>
              <p className="text-[11px] text-slate-500 font-medium">Tổng Streak học</p>
              <h3 className="text-xl font-bold text-slate-900">{totalStreakSum} ngày</h3>
            </div>
            <div className="bg-white p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
              <div className="w-7 h-7 bg-amber-50 text-amber-600 rounded-lg flex items-center justify-center mb-1.5">
                <Award className="w-4 h-4" />
              </div>
              <p className="text-[11px] text-slate-500 font-medium">Tổng tích lũy EXP</p>
              <h3 className="text-xl font-bold text-slate-900">{totalXpSum} EXP</h3>
            </div>
            <div className="bg-white p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs">
              <div className="w-7 h-7 bg-rose-50 text-rose-600 rounded-lg flex items-center justify-center mb-1.5">
                <Server className="w-4 h-4" />
              </div>
              <p className="text-[11px] text-slate-500 font-medium">Kết nối dữ liệu</p>
              <h3 data-state={usersUnavailable ? "error" : usersLoaded ? "ready" : "pending"} className="admin-status text-sm font-bold text-emerald-600 flex items-center gap-1.5 mt-1">
                <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                {loading ? 'Đang kiểm tra' : usersUnavailable ? 'Chưa kết nối' : usersLoaded ? 'Đã tải dữ liệu' : 'Chưa kiểm tra'}
              </h3>
            </div>
          </div>

          {/* Quick Action: Excel Import */}
          <div className="bg-slate-900 text-white rounded-xl p-3.5 border border-slate-800 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="space-y-1 z-10 max-w-xl">
              <div className="inline-flex items-center gap-1 px-2 py-0.2 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-500/30">
                <Shield className="w-3 h-3 text-emerald-400" />
                <span>Quản trị Nâng cao</span>
              </div>
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                Nhập từ vựng hàng loạt từ file Excel / CSV
              </h3>
              <p className="text-[11px] text-slate-300">
                Tải lên file Excel Tango hoặc danh sách tự tạo. Hệ thống tự động phân tích Hán tự và đồng bộ.
              </p>
            </div>
            <button
              onClick={() => {
                setOpenExcelModal(true);
                setActiveTab('vocab');
              }}
              className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              Mở bảng nhập Excel
            </button>
          </div>

          <div className="bg-white border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-2">
            <h3 className="text-xs font-bold text-slate-900">Ghi chú vận hành quản trị</h3>
            <div className="text-xs text-slate-600 leading-relaxed space-y-1">
              <p>
                Xem trạng thái kết nối và quản lý thông tin học viên ở tab <strong>Học viên</strong>.
              </p>
            </div>
          </div>
        </motion.div>
      )}

      {/* Tab 2: Users Management List */}
      {activeTab === 'users' && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="bg-white border border-slate-100 rounded-2xl overflow-hidden shadow-xs">
          <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-950">Danh sách học viên học trực tuyến</h3>
              <p className="text-xs text-slate-500 mt-1">Truy vấn thời gian thực từ cơ sở dữ liệu Firebase Firestore</p>
            </div>

            <div className="relative w-full sm:w-72">
              <input 
                type="text" 
                placeholder="Tìm theo tên, email, UID..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-2 border border-slate-100 rounded-xl text-sm focus:outline-hidden focus:border-slate-500 focus:ring-1 focus:ring-slate-500" 
              />
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            </div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-slate-500 text-sm">
              <div className="w-8 h-8 border-4 border-slate-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
              Đang truy vấn dữ liệu từ cơ sở dữ liệu Firestore...
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="p-12 text-center text-slate-500 text-sm">
              {usersUnavailable ? "Chưa tải được danh sách học viên." : usersLoaded && !usersList.length ? "Chưa có học viên trong danh sách." : "Không có học viên khớp từ khóa."}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="admin-record-table admin-users-table w-full text-left border-collapse text-sm">
                <thead className="bg-slate-50/50 text-slate-500 border-b border-slate-100 font-bold">
                  <tr>
                    <th className="px-6 py-4 font-bold">Học viên</th>
                    <th className="px-6 py-4 font-bold">Email</th>
                    <th className="px-6 py-4 font-bold">Lĩnh vực</th>
                    <th className="px-6 py-4 font-bold">Tiến độ học</th>
                    <th className="px-6 py-4 font-bold">Đăng nhập cuối</th>
                    <th className="px-6 py-4 font-bold text-right">Số dư</th>
                    <th className="px-6 py-4 font-bold">Vai trò</th>
                    <th className="px-6 py-4 font-bold text-center">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => (
                    <tr key={u.uid} className="hover:bg-slate-50/50 transition-colors">
                      <td data-label="Học viên" className="px-6 py-4 flex items-center gap-3">
                        <UserAvatar avatar={u.avatar} name={u.name} className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 text-lg shrink-0" />
                        <div className="min-w-0">
                          <p className="font-bold text-slate-950 truncate flex items-center gap-1.5">
                            {u.name || 'Học viên JLPT'}
                            {vipActive(u) && (
                              <span className="text-[9px] bg-amber-100 text-amber-700 font-mono px-1.5 py-0.5 rounded-full border border-amber-200 font-black uppercase">
                                VIP · {u.vipUntil === LIFETIME || !u.vipUntil ? 'Trọn đời' : `còn ${daysLeft(u.vipUntil)} ngày`}
                              </span>
                            )}
                            {u.uid === firebaseUser?.uid && (
                              <span className="text-[9px] bg-slate-50 text-slate-600 font-mono px-1.5 py-0.5 rounded-full border border-slate-100 font-bold uppercase">
                                Bạn
                              </span>
                            )}
                          </p>
                          <p className="text-[10px] text-slate-400 font-mono mt-0.5 truncate">UID: {u.memberCode || '—'}</p>
                        </div>
                      </td>
                      <td data-label="Email" className="px-6 py-4 text-slate-800 font-medium truncate max-w-[150px]">{u.email}</td>
                      <td data-label="Cấp độ" className="px-6 py-4">
                        <span className="text-xs bg-slate-50 text-slate-700 px-2 py-0.5 rounded-lg font-bold border border-slate-100">
                          JLPT {u.targetLevel || u.target_level || 'N4'}
                        </span>
                      </td>
                      <td data-label="Tiến độ học" className="px-6 py-4 text-xs text-slate-700 whitespace-nowrap">
                        <p className="flex items-center gap-1 font-bold"><Flame className="w-3.5 h-3.5 fill-orange-500 text-orange-500 shrink-0" /><span className="text-orange-600">{u.streak || 0}</span> · {u.xp || 0} EXP</p>
                        <p>Từ <b>{countOf(u.vocabStatus)}</b> · Kanji <b>{countOf(u.kanjiStatus)}</b> · NP <b>{countOf(u.grammarStatus)}</b></p>
                        <p className="text-[10px] text-slate-400">{countOf(u.studyDays)} ngày học · {countOf(u.completedLessons)} bài xong</p>
                      </td>
                      <td data-label="Đăng nhập cuối" className="px-6 py-4 text-xs whitespace-nowrap">
                        <p className="font-medium text-slate-800">{vnDateTime(u.lastLoginAt) || 'Chưa ghi nhận'}</p>
                        <p className="text-[10px] text-slate-400">{u.lastLoginDevice ? `${u.lastLoginDevice} · ` : ''}{vnDateTime(u.lastSeenAt) || u.lastActiveDate || '—'}</p>
                      </td>
                      <td data-label="Số dư" className="px-6 py-4 text-right whitespace-nowrap">
                        <p className="font-bold text-emerald-600">{formatMoney(Number(u.coins) || 0, 'JPY', rate)}</p>
                        <p className="text-[10px] text-slate-400">≈ {formatMoney(Number(u.coins) || 0, 'VND', rate)}</p>
                      </td>

                      <td data-label="Vai trò" className="px-6 py-4">
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase border ${
                          u.role === 'admin' 
                            ? 'bg-purple-50 text-purple-700 border-purple-200' 
                            : 'bg-slate-50/50 text-slate-800 border-slate-100'
                        }`}>
                          {u.role || 'user'}
                        </span>
                      </td>
                      <td data-label="Thao tác" className="px-6 py-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            onClick={() => handleOpenEdit(u)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                            title="Sửa thông tin"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => setSearchParams({ tab: 'gifts', uid: u.uid }, { replace: true })}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50 transition-colors cursor-pointer"
                            title="Tặng quà"
                          >
                            <Gift className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteUser(u.uid, u.name)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Xóa vĩnh viễn"
                            disabled={u.uid === firebaseUser?.uid}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </motion.div>
      )}

      {/* Tab 3: Data Management */}
      {(activeTab === 'vocab' || activeTab === 'grammar' || activeTab === 'kanji') && (
        <AdminDataPanel
          key={activeTab}
          subTab={activeTab}
          initialOpenImportModal={openExcelModal}
          onCloseImportModal={() => setOpenExcelModal(false)}
        />
      )}
      {activeTab === 'shadowing' && <React.Suspense fallback={null}><ShadowingCatalogPanel /></React.Suspense>}
      {activeTab === 'voice' && <React.Suspense fallback={null}><AivisVoicePanel /></React.Suspense>}
      {activeTab === 'coupons' && <React.Suspense fallback={null}><CouponAdminPanel /></React.Suspense>}
      {activeTab === 'affiliate' && <React.Suspense fallback={null}><AffiliateAdminPanel /></React.Suspense>}
      {activeTab === 'leaderboard' && <React.Suspense fallback={null}><LeaderboardAdminPanel /></React.Suspense>}
      {activeTab === 'activity' && <React.Suspense fallback={null}><ActivityAdminPanel /></React.Suspense>}
      {activeTab === 'announcements' && <React.Suspense fallback={null}><AnnouncementAdminPanel /></React.Suspense>}
      {activeTab === 'modes' && <React.Suspense fallback={null}><MaintenanceChallengeAdminPanel /></React.Suspense>}
      {activeTab === 'gifts' && <React.Suspense fallback={null}><GiftAdminPanel /></React.Suspense>}
      {(activeTab === 'topups' || activeTab === 'templates' || activeTab === 'promo') && <React.Suspense fallback={null}><BillingAdminPanel key={activeTab} section={activeTab} /></React.Suspense>}
      {activeTab === 'system' && <SystemStatus token={token} />}
      {activeTab === 'csp' && <React.Suspense fallback={null}><CspReportsPanel /></React.Suspense>}
      </div>
      </div>

      {/* Editing User Modal */}
      <AnimatePresence>
        {editingUser && (
          <AdminDialog label="Sửa hồ sơ học viên" onClose={() => setEditingUser(null)}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="w-full max-w-md bg-white border border-slate-100 rounded-3xl shadow-2xl p-6 relative"
            >
              <button
                onClick={() => setEditingUser(null)}
                aria-label="Đóng chỉnh sửa" className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>

              <h3 className="text-lg font-display font-bold text-slate-950 mb-4 pr-12 flex items-center gap-2">
                <Edit3 className="w-5 h-5 text-slate-600" />
                Sửa hồ sơ học viên
              </h3>

              <form onSubmit={handleEditSubmit} className="space-y-4">
                <div className="flex items-center gap-3">
                  <UserAvatar avatar={editingUser.avatar} name={editingUser.name} className="w-12 h-12 rounded-xl bg-slate-100 border border-slate-200 text-xl" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Ảnh đại diện</p>
                    <p className="text-xs text-slate-700 break-all">{describeAvatar(editingUser.avatar)}</p>
                    {editingUser.avatar && /^(data:image|https?:)/.test(editingUser.avatar) && <AvatarCheck src={editingUser.avatar} />}
                  </div>
                  {editingUser.avatar && <button type="button" onClick={() => void resetAvatar()} className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer">Xóa ảnh</button>}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Tên hiển thị</label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-100 rounded-xl text-sm bg-slate-50/50"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Tích lũy EXP</label>
                    <div className="relative">
                      <input
                        type="number"
                        value={editXp}
                        onChange={(e) => setEditXp(parseInt(e.target.value) || 0)}
                        className="w-full pl-8 pr-3 py-2 border border-slate-100 rounded-xl text-sm bg-slate-50/50"
                        min="0"
                        required
                      />
                      <Award className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
                    </div>
                  </div>

                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Chuỗi Streak</label>
                    <div className="relative">
                      <input
                        type="number"
                        value={editStreak}
                        onChange={(e) => setEditStreak(parseInt(e.target.value) || 0)}
                        className="w-full pl-8 pr-3 py-2 border border-slate-100 rounded-xl text-sm bg-slate-50/50"
                        min="0"
                        required
                      />
                      <Flame className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Vai trò hệ thống</label>
                    <select
                      value={editRole}
                      onChange={(e: any) => setEditRole(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-100 rounded-xl text-sm bg-slate-50/50 cursor-pointer"
                    >
                      <option value="user">User (Học viên)</option>
                      <option value="admin">Admin (Quản trị viên)</option>
                    </select>
                  </div>
                </div>
                {/* Ví Yên và VIP: cùng kiểu khung/nút theo theme của hộp, lưu ngay khi bấm. */}
                <div className="grid grid-cols-2 gap-4 items-stretch">
                  <div className="flex flex-col">
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Ví Yên</label>
                    <div className="flex flex-col gap-2 h-full px-3 py-2.5 border border-slate-100 bg-slate-50/50 rounded-xl">
                      <div className="text-xs font-bold text-slate-700">Số dư ¥{Number(editingUser.coins) || 0}</div>
                      <div className="flex gap-1.5">
                        <input type="number" value={addYen} onChange={e => setAddYen(parseInt(e.target.value) || 0)} className="min-w-0 flex-1 px-2 py-1.5 border border-slate-100 rounded-lg text-sm bg-transparent" aria-label="Số Yên" />
                        <button type="button" onClick={changeCoins} disabled={!addYen} className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-600 hover:bg-slate-500 text-white disabled:opacity-40 cursor-pointer whitespace-nowrap">{addYen < 0 ? 'Trừ ¥' : 'Cộng ¥'}</button>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col">
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">Tài khoản VIP</label>
                    <div className="flex flex-col gap-2 h-full px-3 py-2.5 border border-slate-100 bg-slate-50/50 rounded-xl">
                      <div className="text-xs font-bold text-slate-700">
                        {vipActive(editingUser) ? (editingUser.vipUntil === LIFETIME ? 'VIP trọn đời' : editingUser.vipUntil ? `VIP đến ${new Date(editingUser.vipUntil).toLocaleDateString('vi-VN')} · còn ${daysLeft(editingUser.vipUntil)} ngày` : 'VIP (không hạn)') : 'Chưa có VIP'}
                      </div>
                      <div className="flex gap-1.5">
                        <input type="number" value={vipDays} onChange={e => setVipDays(parseInt(e.target.value) || 0)} className="min-w-0 flex-1 px-2 py-1.5 border border-slate-100 rounded-lg text-sm bg-transparent" aria-label="Số ngày VIP" />
                        <button type="button" onClick={() => changeVip(lifetimeVip ? { days: vipDays, fromToday: true } : { days: vipDays })} disabled={lifetimeVip ? vipDays <= 0 : !vipDays} className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-600 hover:bg-slate-500 text-white disabled:opacity-40 cursor-pointer whitespace-nowrap">{lifetimeVip ? 'Đổi sang số ngày' : vipDays < 0 ? 'Trừ ngày' : 'Cộng ngày'}</button>
                      </div>
                      <div className="flex gap-1.5">
                        {!lifetimeVip && <button type="button" onClick={() => changeVip({ lifetime: true })} className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-100 text-slate-700 hover:bg-slate-50/50 cursor-pointer">Trọn đời</button>}
                        {vipActive(editingUser) && <button type="button" onClick={() => changeVip({ off: true })} className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-100 text-slate-700 hover:bg-slate-50/50 cursor-pointer">Hủy VIP</button>}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="pt-2 flex gap-3">
                  <button
                    type="button"
                    onClick={() => setEditingUser(null)}
                    className="flex-1 py-2.5 border border-slate-100 text-slate-900 font-bold text-sm rounded-xl hover:bg-slate-50/50 transition-colors cursor-pointer"
                  >
                    Hủy bỏ
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 bg-slate-600 hover:bg-slate-500 text-white font-bold text-sm rounded-xl transition-colors cursor-pointer shadow-md shadow-slate-600/10"
                  >
                    Cập nhật
                  </button>
                </div>
              </form>
            </motion.div>
          </AdminDialog>
        )}
      </AnimatePresence>

      <ConfirmModal
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        onConfirm={confirmDialog.onConfirm}
        isDanger={true}
        onClose={() => setConfirmDialog(p => ({ ...p, isOpen: false }))}
      />
    </div>
  );
}

type Check = { id: string; label: string; ok: boolean; detail: string };
/** Tab "Cài đặt & API": kiểm tra thật từng dịch vụ trên máy chủ (không hiển thị giá trị khóa). */
function SystemStatus({ token }: { token: string | null | undefined }) {
  const [state, setState] = useState<{ checks: Check[]; checkedAt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async () => {
    if (!token) { setErr('Cần đăng nhập tài khoản quản trị.'); return; }
    setBusy(true); setErr('');
    try {
      const r = await fetch('/api/admin/system-status', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' });
      if (!r.ok) throw new Error(r.status === 403 ? 'Tài khoản không có quyền quản trị.' : `Máy chủ trả lỗi ${r.status}.`);
      setState(await r.json());
    } catch (e) { setErr(e instanceof Error ? e.message : 'Không kiểm tra được.'); }
    finally { setBusy(false); }
  };
  useEffect(() => { void run(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      <div className="bg-white border border-slate-100 rounded-2xl p-4">
        <div className="flex items-center justify-between gap-3 mb-2">
          <div>
            <h3 className="text-base font-bold text-slate-950">Kết nối hạ tầng</h3>
            <p className="text-xs text-slate-500 mt-0.5">{state ? `Kiểm tra lúc ${new Date(state.checkedAt).toLocaleTimeString('vi-VN')}` : 'Máy chủ kiểm tra trực tiếp từng dịch vụ.'}</p>
          </div>
          <button type="button" onClick={() => void run()} disabled={busy} className="px-3 py-2 rounded-lg border border-slate-200 text-sm font-semibold cursor-pointer disabled:opacity-60">{busy ? 'Đang kiểm tra…' : 'Kiểm tra lại'}</button>
        </div>
        {err && <p role="alert" className="text-sm text-rose-600 mb-3">{err}</p>}
        <ul className="divide-y divide-slate-100">
          {(state?.checks || []).filter(c => c.id === 'firestore' || c.id === 'tokenizer').map(c => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2.5">
              <span className="flex items-center gap-2 text-sm font-medium text-slate-900">
                <span aria-hidden className={`w-2.5 h-2.5 rounded-full ${c.ok ? 'bg-emerald-500' : 'bg-rose-500'}`} />{c.label}
              </span>
              <span className={`text-xs font-semibold ${c.ok ? 'text-emerald-700' : 'text-rose-600'}`}>{c.ok ? '✓ ' : '✗ '}{c.detail}</span>
            </li>
          ))}
          {!state && !err && <li className="py-2.5 text-sm text-slate-500">Đang kiểm tra…</li>}
        </ul>
      </div>
      <RuntimeConfig token={token} onSaved={() => void run()} />
    </motion.div>
  );
}

type ConfigItem = { key: string; group: string; secret: boolean; readOnly?: boolean; source: '' | 'env' | 'admin'; value: string };
// Nhãn tiếng Việt + gợi ý cho từng ô cấu hình (khóa vẫn hiện nhỏ bên dưới để đối chiếu với Vercel).
const CONFIG_META: Record<string, { label: string; hint?: string; placeholder?: string; link?: string }> = {
  GROQ_API_KEY: { label: 'Khóa Groq', link: 'https://console.groq.com/keys', placeholder: 'gsk_…' },
  GEMINI_API_KEY: { label: 'Khóa Gemini', link: 'https://aistudio.google.com/apikey', placeholder: 'AIza…' },
  OPENAI_API_KEY: { label: 'Khóa OpenAI', link: 'https://platform.openai.com/api-keys', placeholder: 'sk-…' },
  ANTHROPIC_API_KEY: { label: 'Khóa Claude', link: 'https://console.anthropic.com/settings/keys', placeholder: 'sk-ant-…' },
  SUPADATA_API_KEY: { label: 'Khóa Supadata', link: 'https://supadata.ai' },
  ADMIN_EMAILS: { label: 'Email quản trị', placeholder: 'a@gmail.com, b@gmail.com', hint: 'Nhiều email cách nhau dấu phẩy.' },
  SMTP_HOST: { label: 'Máy chủ SMTP', placeholder: 'smtp.gmail.com' },
  SMTP_PORT: { label: 'Cổng', placeholder: '587' },
  SMTP_USER: { label: 'Email gửi', placeholder: 'ban@gmail.com' },
  SMTP_PASS: { label: 'Mật khẩu ứng dụng', hint: 'Gmail: tạo mật khẩu ứng dụng 16 ký tự (cần bật xác minh 2 bước), không dùng mật khẩu đăng nhập.', link: 'https://myaccount.google.com/apppasswords' },
  TELEGRAM_BOT_TOKEN: { label: 'Bot token', hint: 'Tạo bot với @BotFather (lệnh /newbot), dán token vào đây.', link: 'https://t.me/BotFather' },
  TELEGRAM_CHAT_ID: { label: 'Chat id nhận tin', placeholder: 'Để trống rồi bấm Gửi thử để tự lấy', hint: 'Nhắn /start cho bot (hoặc thêm bot vào nhóm), để trống ô này rồi bấm "Gửi thử Telegram": app tự lấy chat id. Nhiều nơi nhận: cách nhau dấu phẩy.' },
  MAIL_FROM: { label: 'Tên người gửi', placeholder: 'PokoNihongo <ban@gmail.com>', hint: 'Để trống thì dùng Email gửi.' },
  BANK_ID: { label: 'Ngân hàng' },
  BANK_ACCOUNT: { label: 'Số tài khoản', placeholder: '0123456789' },
  BANK_ACCOUNT_NAME: { label: 'Tên chủ tài khoản', placeholder: 'NGUYEN VAN A', hint: 'Tự viết hoa, bỏ dấu như trên thẻ.' },
  ZALO_APP_ID: { label: 'App ID', placeholder: '1234567890123456789', hint: 'developers.zalo.me → ứng dụng của bạn → Thông tin.', link: 'https://developers.zalo.me/apps' },
  ZALO_APP_SECRET: { label: 'Khóa bí mật ứng dụng', hint: 'Cùng trang với App ID (Khóa bí mật của ứng dụng).' },
  ZALO_REFRESH_TOKEN: { label: 'Refresh token OA', hint: 'Lấy ở API Explorer (chọn Access token OA, ứng dụng của bạn). Chỉ cần dán một lần: app tự làm mới và lưu bản mới. Zalo báo hết hạn (bỏ quá 3 tháng) thì lấy lại rồi dán đè.', link: 'https://developers.zalo.me/tools/explorer' },
  ZALO_TEMPLATE_REMIND: { label: 'Mẫu ZNS nhắc 20h', placeholder: 'Để trống = không gửi Zalo lúc 20h', hint: 'Mã mẫu (template id) đã được Zalo duyệt. Đợt "Nhắc học buổi tối" trong lịch gửi mail.' },
  ZALO_TEMPLATE_NAG: { label: 'Mẫu ZNS nhắc lần 2 (22h)', placeholder: 'Để trống = không gửi Zalo lúc 22h', hint: 'Chỉ gửi cho người đã nhận tin Zalo 20h mà vẫn chưa học.' },
  ZALO_TEMPLATE_SKIPPED: { label: 'Mẫu ZNS "hôm qua bỏ học" (6h)', placeholder: 'Để trống = không gửi Zalo lúc 6h', hint: 'Gửi khi cả ngày hôm qua không có EXP (hôm kia có học).' },
  CRON_SECRET: { label: 'Mã bí mật lịch gửi mail', hint: 'Vercel Cron đọc mã này từ biến môi trường Vercel, nên phải đặt ở Vercel (Settings → Environment Variables), rồi Redeploy.' },
};
const SMTP_PRESETS = [
  { name: 'Gmail', host: 'smtp.gmail.com', port: '587' },
  { name: 'Outlook / Hotmail', host: 'smtp.office365.com', port: '587' },
  { name: 'Zoho Mail', host: 'smtp.zoho.com', port: '465' },
  { name: 'Brevo', host: 'smtp-relay.brevo.com', port: '587' },
];
const upperNoMarks = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toUpperCase();
const randomSecret = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('');

/** Sửa khóa API / SMTP / ngân hàng: lưu ở máy chủ (Firestore), ghi đè biến Vercel; khóa bí mật chỉ hiện dạng che. */
function RuntimeConfig({ token, onSaved }: { token: string | null | undefined; onSaved: () => void }) {
  const email = useAuth().user?.email || '';
  const [items, setItems] = useState<ConfigItem[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const call = async (method: 'GET' | 'PUT', values?: Record<string, string>) => {
    if (!token) return;
    setBusy(true); setMsg('');
    try {
      const r = await fetch('/api/admin/runtime-config', { method, cache: 'no-store', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: values ? JSON.stringify({ values }) : undefined });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Máy chủ trả lỗi ${r.status}.`);
      setItems(j.items); setDraft({});
      if (values) { setMsg('Đã lưu, có hiệu lực ngay (máy chủ khác cập nhật trong ~1 phút).'); onSaved(); }
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Không lưu được.'); }
    finally { setBusy(false); }
  };
  const [tgMsg, setTgMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const testTelegram = async () => {
    if (!token) return;
    setBusy(true); setTgMsg(null);
    try {
      // Gửi kèm token / chat id đang gõ để khỏi phải bấm Lưu trước.
      const body = { TELEGRAM_BOT_TOKEN: draft.TELEGRAM_BOT_TOKEN || '', TELEGRAM_CHAT_ID: draft.TELEGRAM_CHAT_ID || '' };
      const r = await fetch('/api/admin/telegram/test', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (j.items) { setItems(j.items); setDraft(d => { const { TELEGRAM_BOT_TOKEN: _a, TELEGRAM_CHAT_ID: _b, ...rest } = d; return rest; }); }
      setTgMsg(j.success ? { ok: true, text: `Đã gửi tin thử. Mở Telegram để xem${j.chatId ? ` (đã tự lưu chat id ${j.chatId})` : ''}.` } : { ok: false, text: j.error || `Máy chủ trả lỗi ${r.status}.` });
    } catch { setTgMsg({ ok: false, text: 'Không kết nối được máy chủ, thử lại sau.' }); }
    finally { setBusy(false); }
  };
  // Chat hỗ trợ: Telegram gọi webhook của web khi admin trả lời học viên.
  const [hook, setHook] = useState<{ active: boolean; url: string; lastError: string } | null>(null);
  const [hookMsg, setHookMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const loadHook = async () => {
    if (!token) return;
    try { const r = await fetch('/api/admin/telegram/webhook', { cache: 'no-store', headers: { Authorization: `Bearer ${token}` } }); if (r.ok) setHook(await r.json()); } catch { /* chỉ là trạng thái */ }
  };
  const registerHook = async () => {
    if (!token) return;
    setBusy(true); setHookMsg(null);
    try {
      const r = await fetch('/api/admin/telegram/webhook', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
      const j = await r.json().catch(() => ({}));
      setHookMsg(j.success ? { ok: true, text: 'Đã bật. Từ giờ bấm Trả lời (Reply) tin hỗ trợ trên Telegram là học viên nhận được.' } : { ok: false, text: j.error || `Máy chủ trả lỗi ${r.status}.` });
      await loadHook();
    } catch { setHookMsg({ ok: false, text: 'Không kết nối được máy chủ, thử lại sau.' }); }
    finally { setBusy(false); }
  };
  useEffect(() => { void call('GET'); void loadHook(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k: string, v: string) => setDraft(d => ({ ...d, [k]: v }));
  const changed = Object.keys(draft).filter(k => draft[k].trim());
  const groups = [...new Set(items.map(i => i.group))];
  const copySecret = async () => {
    const v = randomSecret();
    try { await navigator.clipboard.writeText(v); setMsg('Đã tạo và sao chép mã mới. Dán vào biến CRON_SECRET trên Vercel rồi Redeploy.'); }
    catch { setMsg(`Mã mới (sao chép tay): ${v}`); }
  };
  const field = (i: ConfigItem) => {
    const m = CONFIG_META[i.key] || { label: i.key };
    const shown = i.key === 'BANK_ID' && i.value ? findBank(i.value)?.name || i.value : i.value;
    const input = i.key === 'BANK_ID'
      ? <BankPicker id={`cfg-${i.key}`} value={draft.BANK_ID || i.value} onChange={v => set('BANK_ID', v)} />
      : i.readOnly
      ? <button type="button" onClick={() => void copySecret()} className="justify-self-start px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer">Tạo mã ngẫu nhiên & sao chép</button>
      : <input id={`cfg-${i.key}`} type={i.secret ? 'password' : 'text'} autoComplete="off" spellCheck={false}
          inputMode={i.key === 'SMTP_PORT' || i.key === 'BANK_ACCOUNT' ? 'numeric' : undefined}
          value={draft[i.key] ?? ''}
          onChange={e => set(i.key, i.key === 'BANK_ACCOUNT_NAME' ? upperNoMarks(e.target.value) : e.target.value)}
          placeholder={shown ? `${shown}${i.source === 'env' ? '  (từ Vercel)' : ''}` : m.placeholder || 'Chưa cấu hình'}
          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-sm bg-transparent" />;
    return (
      <div key={i.key} className="grid grid-cols-1 sm:grid-cols-[190px_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1">
        <label htmlFor={`cfg-${i.key}`} className="pt-1.5">
          <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <span aria-hidden className={`w-2 h-2 rounded-full shrink-0 ${i.source ? 'bg-emerald-500' : 'bg-rose-500'}`} />{m.label}
          </span>
          <span className="block pl-3.5 text-[10px] font-mono text-slate-400">{i.key}</span>
        </label>
        <div className="min-w-0 space-y-1">
          {input}
          {(m.hint || m.link) && <p className="text-[11px] text-slate-500">{m.hint} {m.link && <a href={m.link} target="_blank" rel="noreferrer" className="underline">Lấy ở đây</a>}</p>}
        </div>
        {i.readOnly
          ? <span className="pt-1.5 text-[11px] text-slate-400 whitespace-nowrap">{i.source ? 'Đã đặt ở Vercel' : 'Chưa đặt ở Vercel'}</span>
          : i.source === 'admin'
          ? <button type="button" disabled={busy} onClick={() => void call('PUT', { [i.key]: '' })} className="pt-1.5 text-xs underline text-slate-500 cursor-pointer whitespace-nowrap">Dùng lại biến Vercel</button>
          : <span className="pt-1.5 text-[11px] text-slate-400 whitespace-nowrap">{i.source === 'env' ? 'Vercel' : '—'}</span>}
      </div>
    );
  };
  return (
    <form className="bg-white border border-slate-100 rounded-2xl p-4 space-y-4" onSubmit={e => { e.preventDefault(); void call('PUT', Object.fromEntries(changed.map(k => [k, draft[k]]))); }}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-950">Khóa API & cấu hình</h3>
          <p className="text-xs text-slate-500">Giá trị lưu ở đây ghi đè biến môi trường Vercel. Để trống ô = giữ nguyên. Khóa bí mật không bao giờ hiện đủ.</p>
        </div>
        <button type="submit" disabled={busy || !changed.length} className="px-3 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold cursor-pointer shrink-0">{busy ? 'Đang lưu…' : `Lưu${changed.length ? ` (${changed.length})` : ''}`}</button>
      </div>
      {msg && <p role="status" className="text-xs text-slate-600 break-all">{msg}</p>}
      {groups.map(g => (
        <fieldset key={g} className="space-y-2.5">
          <legend className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-1.5">{g}</legend>
          {g === 'Telegram admin' && (
            <details className="rounded-lg bg-slate-50 border border-slate-100 p-3 text-xs text-slate-600">
              <summary className="font-semibold text-slate-800 cursor-pointer">Hướng dẫn cài thông báo Telegram (2 phút)</summary>
              <ol className="list-decimal pl-5 mt-2 space-y-1.5">
                <li>Mở Telegram, tìm <a href="https://t.me/BotFather" target="_blank" rel="noreferrer" className="underline">@BotFather</a> (có tích xanh), bấm <b>Start</b>.</li>
                <li>Gõ <code>/newbot</code>, đặt tên hiển thị (vd <i>PokoNihongo Admin</i>), rồi đặt username kết thúc bằng <code>bot</code> (vd <i>poko_admin_bot</i>).</li>
                <li>BotFather trả về một token dạng <code>123456789:AAH...</code>. Dán vào ô <b>Bot token</b> bên dưới rồi bấm <b>Lưu</b>. Không gửi token này cho ai.</li>
                <li>Bấm vào link bot BotFather vừa gửi (t.me/ten_bot), bấm <b>Start</b> để bot được phép nhắn cho bạn.</li>
                <li>Để trống ô <b>Chat id</b>, bấm <b>Gửi thử Telegram</b>. App tự lấy chat id, lưu lại và gửi một tin thử. Nhận được tin là xong.</li>
              </ol>
              <p className="mt-2"><b>Muốn nhận trong nhóm:</b> tạo nhóm, thêm bot vào nhóm, nhắn một tin bất kỳ trong nhóm, xoá chat id cũ (nút "Dùng lại biến Vercel") rồi bấm Gửi thử. Chat id nhóm là số âm, vd <code>-1001234567890</code>.</p>
              <p className="mt-1"><b>Nhiều người nhận:</b> nhập nhiều chat id cách nhau dấu phẩy. <b>Không nhận được tin?</b> Kiểm tra lại token, đảm bảo đã bấm Start với bot (hoặc bot còn trong nhóm).</p>
              <p className="mt-1">Bot sẽ báo: đăng ký, đăng nhập, vào app lần đầu trong ngày, học xong ngày (chuỗi +1), đổi mật khẩu, nạp tiền, duyệt nạp, mua VIP, mua vật phẩm, bật/tắt mail, thao tác của admin và kết quả các đợt mail tự động.</p>
            </details>
          )}
          {g === 'Nhắc học qua Zalo' && (
            <details className="rounded-lg bg-slate-50 border border-slate-100 p-3 text-xs text-slate-600">
              <summary className="font-semibold text-slate-800 cursor-pointer">Hướng dẫn cài nhắc học qua Zalo (ZNS)</summary>
              <ol className="list-decimal pl-5 mt-2 space-y-1.5">
                <li>Tạo Zalo Official Account (OA) cho PokoNihongo và xác thực OA (cần giấy phép kinh doanh hoặc hộ kinh doanh) tại <a href="https://oa.zalo.me" target="_blank" rel="noreferrer" className="underline">oa.zalo.me</a>.</li>
                <li>Mở tài khoản Zalo Business (ZBS / ZCA) tại <a href="https://account.zalo.cloud" target="_blank" rel="noreferrer" className="underline">account.zalo.cloud</a>, liên kết OA, nạp tiền vào ví. Mỗi tin ZNS gửi thành công khoảng 250đ.</li>
                <li>Tạo mẫu ZNS (loại Chăm sóc khách hàng) và chờ Zalo duyệt. Biến app gửi: <code>customer_name</code>, <code>streak</code>, <code>due_count</code>, <code>date</code>. Mẫu dùng ít biến hơn cũng được.</li>
                <li>Tạo ứng dụng ở <a href="https://developers.zalo.me/apps" target="_blank" rel="noreferrer" className="underline">developers.zalo.me</a>, liên kết với OA, bật quyền gửi ZNS. Chép App ID và Khóa bí mật vào hai ô bên dưới.</li>
                <li>Vào <a href="https://developers.zalo.me/tools/explorer" target="_blank" rel="noreferrer" className="underline">API Explorer</a>, chọn <b>OA Access Token</b>, lấy <b>refresh token</b>, dán vào ô Refresh token. Bấm <b>Lưu</b>.</li>
                <li>Dán mã mẫu vào khung giờ muốn gửi (để trống khung nào thì khung đó không gửi Zalo). Nhập số của bạn và bấm <b>Gửi thử Zalo</b>.</li>
              </ol>
              <p className="mt-2">Học viên bật trong <b>Tài khoản → Nhắc học qua Zalo</b> và nhập số điện thoại dùng Zalo. Tin đi cùng giờ với mail (Quản trị → Mail → giờ gửi), cùng luật: chưa có EXP trong ngày mới nhắc. Kết quả báo chung trong tin Telegram của đợt mail.</p>
            </details>
          )}
          {g === 'Gửi mail' && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-slate-500">Dịch vụ:</span>
              {SMTP_PRESETS.map(p => (
                <button key={p.name} type="button" aria-pressed={draft.SMTP_HOST === p.host}
                  // Chọn dịch vụ: điền sẵn máy chủ, cổng, email đang đăng nhập; chỉ còn dán mật khẩu ứng dụng.
                  onClick={() => setDraft(d => ({ ...d, SMTP_HOST: p.host, SMTP_PORT: p.port, ...(email && { SMTP_USER: d.SMTP_USER || email, MAIL_FROM: d.MAIL_FROM || `PokoNihongo <${email}>` }) }))}
                  className={`px-2.5 py-1 rounded-full border cursor-pointer ${draft.SMTP_HOST === p.host ? 'border-indigo-500 text-indigo-600 font-semibold' : 'border-slate-200 text-slate-600'}`}>{p.name}</button>
              ))}
            </div>
          )}
          {items.filter(i => i.group === g).map(field)}
          {g === 'Nhắc học qua Zalo' && <ZaloTest token={token} busy={busy} />}
          {g === 'Telegram admin' && (
            <div className="space-y-1.5">
              <button type="button" disabled={busy} onClick={() => void testTelegram()} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer">{busy ? 'Đang gửi…' : 'Gửi thử Telegram'}</button>
              {tgMsg && <p role="status" className={`text-xs font-semibold ${tgMsg.ok ? 'text-emerald-600' : 'text-rose-600'}`}>{tgMsg.text}</p>}
              <div className="pt-2 border-t border-slate-100 space-y-1">
                <p className="text-xs text-slate-600"><b>Chat với học viên:</b> học viên nhắn trong cửa sổ chat trên web, tin về Telegram; admin bấm <b>Trả lời (Reply)</b> tin đó để nhắn lại.{' '}
                  {hook && <span className={hook.active ? 'text-emerald-600 font-semibold' : 'text-rose-600 font-semibold'}>{hook.active ? 'Đang bật.' : hook.url ? 'Webhook đang trỏ tới tên miền khác.' : 'Chưa bật nhận trả lời.'}</span>}
                  {hook?.lastError && <span className="block text-rose-600">Lỗi gần nhất từ Telegram: {hook.lastError}</span>}
                </p>
                <button type="button" disabled={busy} onClick={() => void registerHook()} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer">{hook?.active ? 'Đăng ký lại webhook' : 'Bật nhận trả lời từ Telegram'}</button>
                {hookMsg && <p role="status" className={`text-xs font-semibold ${hookMsg.ok ? 'text-emerald-600' : 'text-rose-600'}`}>{hookMsg.text}</p>}
              </div>
            </div>
          )}
        </fieldset>
      ))}
    </form>
  );
}

/** Gửi thử một tin ZNS tới số admin nhập (theo mẫu của khung giờ đã chọn) + số học viên đã bật nhắc Zalo. */
function ZaloTest({ token, busy }: { token: string | null | undefined; busy: boolean }) {
  const [phone, setPhone] = useState('');
  const [job, setJob] = useState<'evening' | 'nag' | 'dawn'>('evening');
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [status, setStatus] = useState<{ subscribers: number | null; lastError: string } | null>(null);
  const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  useEffect(() => {
    if (!token) return;
    fetch('/api/admin/zalo/status', { cache: 'no-store', headers: auth }).then(r => r.ok ? r.json() : null).then(setStatus).catch(() => {});
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async () => {
    if (!token) return;
    setSending(true); setMsg(null);
    try {
      const r = await fetch('/api/admin/zalo/test', { method: 'POST', headers: auth, body: JSON.stringify({ phone, job }) });
      const j = await r.json().catch(() => ({}));
      setMsg(j.success ? { ok: true, text: j.message } : { ok: false, text: j.error || `Máy chủ trả lỗi ${r.status}.` });
    } catch { setMsg({ ok: false, text: 'Không kết nối được máy chủ, thử lại sau.' }); }
    finally { setSending(false); }
  };
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <input type="tel" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="Số nhận tin thử, vd 0912345678" className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs bg-transparent w-52" />
        <select value={job} onChange={e => setJob(e.target.value as typeof job)} aria-label="Mẫu gửi thử" className="px-2 py-1.5 rounded-lg border border-slate-200 text-xs bg-transparent">
          <option value="evening">Mẫu 20h</option><option value="nag">Mẫu 22h</option><option value="dawn">Mẫu 6h</option>
        </select>
        <button type="button" disabled={busy || sending || !phone.trim()} onClick={() => void send()} className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer disabled:opacity-50">{sending ? 'Đang gửi…' : 'Gửi thử Zalo'}</button>
      </div>
      <p className="text-[11px] text-slate-500">Tin thử cũng bị Zalo tính phí như tin thật. Lưu cấu hình trước khi gửi thử.{status?.subscribers != null && <> Đang có <b>{status.subscribers}</b> học viên bật nhắc Zalo.</>}</p>
      {status?.lastError && !msg && <p className="text-[11px] text-rose-600">Lỗi Zalo gần nhất: {status.lastError}</p>}
      {msg && <p role="status" className={`text-xs font-semibold ${msg.ok ? 'text-emerald-600' : 'text-rose-600'}`}>{msg.text}</p>}
    </div>
  );
}

/** Chọn ngân hàng theo tên + logo (lưu mã BIN VietQR). */
function BankPicker({ id, value, onChange }: { id: string; value: string; onChange: (bin: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const cur = findBank(value);
  const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
  const list = VIETQR_BANKS.filter(b => !q || norm(`${b.name} ${b.fullName} ${b.bin}`).includes(norm(q)));
  return (
    <div className="relative" onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}>
      <button id={id} type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 text-sm text-left cursor-pointer">
        {cur ? <><img src={cur.logo} alt="" className="h-5 w-12 object-contain bg-white rounded" /><span className="font-semibold">{cur.name}</span><span className="text-xs text-slate-400 truncate">{cur.fullName}</span></>
          : <span className="text-slate-400">{value ? `Mã ${value}` : 'Chọn ngân hàng'}</span>}
        <span aria-hidden className="ml-auto text-slate-400">▾</span>
      </button>
      {open && (
        <div className="absolute z-20 mt-1 w-full rounded-lg border border-slate-200 bg-white shadow-lg">
          <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm ngân hàng…" aria-label="Tìm ngân hàng"
            className="w-full px-2.5 py-2 border-b border-slate-100 text-sm bg-transparent" />
          <ul role="listbox" aria-label="Ngân hàng" className="max-h-72 overflow-y-auto py-1">
            {list.map(b => (
              <li key={b.bin} role="option" aria-selected={b.bin === cur?.bin}>
                <button type="button" onClick={() => { onChange(b.bin); setOpen(false); setQ(''); }}
                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 text-sm text-left cursor-pointer hover:bg-slate-50 ${b.bin === cur?.bin ? 'font-bold' : ''}`}>
                  <img src={b.logo} alt="" loading="lazy" className="h-5 w-12 object-contain bg-white rounded shrink-0" />
                  <span>{b.name}</span><span className="text-xs text-slate-400 truncate">{b.fullName}</span>
                </button>
              </li>
            ))}
            {!list.length && <li className="px-2.5 py-2 text-xs text-slate-400">Không thấy ngân hàng.</li>}
          </ul>
        </div>
      )}
    </div>
  );
}

function AvatarCheck({ src }: { src: string }) {
  const [info, setInfo] = useState('Đang kiểm tra ảnh…');
  const [show, setShow] = useState(false);
  useEffect(() => { let live = true; void inspectImage(src).then(i => live && setInfo(i)); return () => { live = false; }; }, [src]);
  // Trình duyệt chặn mở link data: ở tab mới (ra about:blank) → xem ngay trong hộp thoại, nền ô caro để thấy phần trong suốt.
  return <div className="text-[11px] text-slate-500 break-all">
    <p>{info} · <button type="button" onClick={() => setShow(v => !v)} className="underline cursor-pointer">{show ? 'Ẩn ảnh' : 'Xem ảnh lớn'}</button></p>
    {show && <img src={src} alt="Ảnh đại diện đang lưu" className="mt-1 w-32 h-32 object-contain rounded border border-slate-300" style={{ background: 'repeating-conic-gradient(#ccc 0 25%, #fff 0 50%) 0 0 / 16px 16px' }} />}
  </div>;
}
