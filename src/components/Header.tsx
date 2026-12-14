/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { TARGET_CHOICES, targetChoice, targetLabel, targetPatch, type TargetChoice } from '../utils/studyTarget';
import { createPortal } from 'react-dom';
import React, { useState, useEffect } from 'react';
import { lazyWithRetry, OptionalChunk } from '../utils/lazyWithRetry';
import { Link, useLocation } from 'react-router-dom';
import { User, LogIn, ChevronRight, ChevronDown, ChevronLeft, RefreshCw, Trophy, Settings, Menu, Volume2, VolumeX, TrendingUp, BookOpen, CheckCircle2, Bell, Monitor, Flame, Shield, LogOut, X } from 'lucide-react';
import { UserProfile } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { motion } from 'motion/react';
import { isSoundEnabled, setSoundEnabled } from '../utils/audio';
import JpStudyLogo from './JpStudyLogo';
// Lazy: the settings modal pulls notifications.ts and the Japanese dictionaries (~450 KB of source).
const NotificationSettingsModal = lazyWithRetry(() => import('./NotificationSettingsModal'));
// Opened from menu buttons only: keep them out of the startup bundle.
const AIConfigModal = lazyWithRetry(() => import('./AIConfigModal'));
const PwaInstallPrompt = lazyWithRetry(() => import('./PwaInstallPrompt'));
import ConfirmModal from './ConfirmModal';
import LevelProgressBar from './LevelProgressBar';
import UserAvatar from './UserAvatar';
import { getPlayerLevelInfo } from '../utils/xpSystem';
import { BRAND_NAME } from '../constants/brand';
import ThemeToggle from './ThemeToggle';
import NotificationBell from './NotificationBell';
import { ScreenRecorderButton } from './ScreenRecorder';

import { useEscape } from '../hooks/useEscape';
interface HeaderProps {
  currentTab: string;
  userProfile: UserProfile;
  updateProfile: (updated: Partial<UserProfile>) => void;
  onResetProgress: () => void;
  onToggleSidebar: () => void;
  onOpenAuth: () => void;
  todayXp: number;
  onTriggerCelebration?: () => void;
  setCurrentTab?: (tab: string) => void;
}

export default function Header({ 
  currentTab, 
  userProfile, 
  updateProfile, 
  onResetProgress, 
  onToggleSidebar, 
  onOpenAuth,
  todayXp,
  onTriggerCelebration,
  setCurrentTab
}: HeaderProps) {
  const { user, logout, authStatus, loading } = useAuth();
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  useEscape(isProfileOpen, () => setIsProfileOpen(false));
  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState(false);
  const [isAiConfigModalOpen, setIsAiConfigModalOpen] = useState(false);
  const [isPwaModalOpen, setIsPwaModalOpen] = useState(false);
  const [tempName, setTempName] = useState(userProfile.name);
  const [tempTarget, setTempTarget] = useState<TargetChoice>(targetChoice(userProfile));

  const getDisplayUserName = (name?: string, email?: string | null) => {
    if (userProfile.username) {
      return userProfile.username;
    }
    if (name && name !== 'Học viên JLPT' && !name.includes('@')) {
      return name;
    }
    if (email) {
      return email.split('@')[0];
    }
    return name || 'Học viên';
  };

  useEffect(() => {
    const handleOpenAiConfig = () => setIsAiConfigModalOpen(true);
    window.addEventListener('open_ai_config_modal', handleOpenAiConfig);
    return () => window.removeEventListener('open_ai_config_modal', handleOpenAiConfig);
  }, []);

  const [soundOn, setSoundOn] = useState(isSoundEnabled());
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    isDanger?: boolean;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {}
  });

  useEffect(() => {
    const handleSoundChange = () => {
      setSoundOn(isSoundEnabled());
    };
    const handleOpenNotificationModal = () => {
      setIsNotificationModalOpen(true);
    };
    window.addEventListener('jlpt_sound_setting_changed', handleSoundChange);
    window.addEventListener('open_notification_settings', handleOpenNotificationModal);
    return () => {
      window.removeEventListener('jlpt_sound_setting_changed', handleSoundChange);
      window.removeEventListener('open_notification_settings', handleOpenNotificationModal);
    };
  }, []);

  const location = useLocation();

  const handleToggleSound = () => {
    const nextVal = !soundOn;
    setSoundOn(nextVal);
    setSoundEnabled(nextVal);
  };

  const getTabTitle = () => {
    switch (currentTab) {
      case 'practice':
        return '';
      case 'listening':
        return 'JLPT Listening (聴解)';
      case 'shadowing':
        return 'Shadowing tiếng Nhật';
      case 'dictation':
        return 'Nghe chép (ディクテーション)';
      case 'translate':
        return 'Luyện dịch câu (翻訳)';
      case 'keigo':
        return 'Kính ngữ (敬語)';
      case 'kanji':
        return 'Thư viện Hán tự (Kanji)';
      case 'myvocab':
        return 'Từ vựng của tôi';
      case 'grammar':
        return 'Lý thuyết (Ngữ pháp, Từ vựng, Hán tự)';
      case 'vocabulary':
        return 'Chữ – Từ vựng (文字・語彙)';
      case 'reading':
        return 'Đọc hiểu & Tin tức (読解)';
      case 'kaiwa':
        return 'Nghe hiểu & Hội thoại (聴解)';
      case 'exam':
      case 'daily-exam':
      case 'jlpt-exam':
        return '';
      case 'roadmap':
        return 'Lộ trình JLPT';
      case 'notebook':
        return 'Sổ tay từ vựng';
      case 'japanese-chat':
        return 'Chat AI Tiếng Nhật (100% JP)';
      case 'handwriting':
        return 'Luyện Viết Bút & Chấm Điểm AI';
      case 'progress':
        return 'Tiến độ học tập chi tiết';
      case 'achievements':
        return 'Thành tựu';
      case 'profile':
        return 'Tài khoản & Cài đặt';
      case 'admin':
        return 'Quản trị hệ thống';
      default:
        return 'Học tiếng Nhật';
    }
  };

  // Hồ sơ tự lưu: tên khi rời ô nhập, mục tiêu ngay khi chọn.
  const [justSaved, setJustSaved] = useState(false);
  useEffect(() => {
    if (!justSaved) return;
    const t = setTimeout(() => setJustSaved(false), 1500);
    return () => clearTimeout(t);
  }, [justSaved]);
  const saveName = () => {
    const name = tempName.trim() || 'Học viên JLPT';
    if (name === userProfile.name) return;
    updateProfile({ name });
    setJustSaved(true);
  };
  const saveTarget = (c: TargetChoice) => {
    setTempTarget(c);
    if (c === targetChoice(userProfile)) return;
    updateProfile(targetPatch(c));
    setJustSaved(true);
  };

  const levelInfo = getPlayerLevelInfo(userProfile.xp || 0);
  const avatars = ['🌸', '🐱', '🐼', '🐸', '🐨', '🦄', '🐯', '🐙', '🐶', '🐰', '🦁', '🦉', '🐢', '🦖', '😀', '😎', '🤓', '😇', '🤖'];

  // Calculate learning progress
  const dailyPercent = Math.min(100, Math.round((todayXp / 50) * 100));
  const vocabLearned = Object.keys(userProfile.vocabStatus || {}).length;
  const kanjiLearned = Object.keys(userProfile.kanjiStatus || {}).length;
  const grammarLearned = Object.keys(userProfile.grammarStatus || {}).length;
  const totalLearned = vocabLearned + kanjiLearned + grammarLearned;

  return (
    <>
      {/* Mobile & tablet navigation; chat retains its own full-height toolbar */}
      {/* Thanh trên cho mobile/tablet đã ẩn: menu nằm ở thanh điều hướng dưới */}
      {false && (
        <header 
          id="mobile-tablet-header"
          className="xl:hidden flex items-center justify-between h-11 px-3 sm:px-4 bg-[#0F1424]/95 backdrop-blur-md border-b border-[#1B223C] sticky top-0 z-40 select-none shrink-0 pt-[env(safe-area-inset-top,0px)]"
        >
          {/* Left: Brand, navigation drawer and page title */}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Link to="/" className="flex items-center shrink-0 hover:scale-105 transition-transform" title={BRAND_NAME}>
              <JpStudyLogo size="xs" dark={true} showText={false} />
            </Link>
            {onToggleSidebar && (
              <button
                type="button"
                onClick={onToggleSidebar}
                aria-label="Mở menu điều hướng"
                className="flex items-center gap-1 text-[#E89A3C] hover:text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}
            <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#1B223C] border border-[#E89A3C]/40 text-amber-300 shrink-0">
              {userProfile.targetLevel}
            </span>
          </div>

          {/* Right: Quick Streak, Level & Sound Toggle */}
          <div className="flex items-center gap-1.5 shrink-0">
            <ScreenRecorderButton />
            <ThemeToggle />
          </div>
        </header>
      )}

      {/* Desktop Header Dashboard (Shown ONLY on xl: screens >= 1280px) */}
      <header 
        id="app-header" 
        className="hidden xl:flex h-11 border-b border-[#1B223C] bg-[#0F1424]/95 backdrop-blur-md px-6 items-center justify-between sticky top-0 z-40 select-none shrink-0"
      >
        {/* Left side: Logo & Breadcrumb and Target Level */}
        <div id="header-pathway" className="flex items-center gap-3 min-w-0">
        </div>

      {/* Center Spacer */}
      <div className="flex-1" />

      {/* Right side: Clean Stats, Audio Toggle, and User Profile Menu */}
      <div id="header-actions" className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <ScreenRecorderButton />
        <ThemeToggle />
        <NotificationBell />
        {/* User profile button / Login button */}
        {(authStatus === 'AUTH_INITIALIZING' || loading) ? (
          <div 
            id="header-auth-checking"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/80 border border-slate-800 text-slate-400 text-xs font-semibold animate-pulse select-none shrink-0"
            title="Đang đồng bộ trạng thái đăng nhập..."
          >
            <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#E89A3C]" />
            <span className="hidden sm:inline">Đang kiểm tra...</span>
          </div>
        ) : !user ? (
          <button
            id="header-login-btn"
            type="button"
            onClick={onOpenAuth}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#E89A3C] hover:bg-[#D48628] text-slate-950 font-black text-xs transition-colors shadow-xs cursor-pointer shrink-0"
            title="Đăng nhập để lưu trữ tiến độ và đồng bộ đám mây"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Đăng nhập</span>
          </button>
        ) : (
          <button
            id="header-profile-toggle"
            onClick={() => {
              setTempName(userProfile.name);
              setTempTarget(targetChoice(userProfile));
              setIsProfileOpen(!isProfileOpen);
            }}
            className="flex items-center gap-1.5 pl-1 pr-2 py-0.5 text-xs rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 transition-colors cursor-pointer shrink-0"
            title="Hồ sơ học tập & Cài đặt hệ thống"
          >
            <div className="relative flex items-center justify-center w-6 h-6 rounded-full bg-white border border-slate-200 text-sm">
              <UserAvatar avatar={userProfile.avatar} name={userProfile.name} className="my-avatar w-6 h-6 rounded-full text-xs" />
              <span className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 border border-white" />
            </div>
            <span className="hidden md:inline text-xs font-semibold text-slate-800 max-w-[110px] truncate">
              {getDisplayUserName(userProfile.name, user?.email)}
            </span>
            <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${isProfileOpen ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>

      {/* Portal: header có backdrop-blur nên fixed bên trong bị nhốt trong chiều cao header */}
      {createPortal(<>
      {/* Profile/Settings Drawer overlay */}
      {isProfileOpen && (
        <div 
          id="profile-drawer-backdrop" 
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-50 flex justify-end"
          onClick={() => setIsProfileOpen(false)}
        >
          <div 
            id="profile-drawer-content" 
            role="dialog" aria-modal="true" aria-label="Hồ sơ và cài đặt"
            className="w-full sm:w-96 max-w-full bg-[var(--ui-surface)] text-[var(--ui-ink)] border-l border-[var(--ui-line)] h-full p-6 flex flex-col shadow-2xl relative animate-slide-left overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display font-bold text-[var(--ui-ink)] text-base">Hồ sơ học tập</h3>
              <button
                id="profile-drawer-close"
                type="button"
                aria-label="Đóng"
                onClick={() => setIsProfileOpen(false)}
                className="p-1 -mr-1 rounded-lg text-[var(--ui-muted)] hover:text-[var(--ui-ink)] hover:bg-[var(--ui-soft)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Tài khoản + tiến độ */}
            <div className="border border-[var(--ui-line)] rounded-2xl p-4">
              <div className="flex items-center gap-3">
                <UserAvatar avatar={userProfile.avatar} name={userProfile.name} className="my-avatar w-12 h-12 rounded-full text-2xl shrink-0" />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-[var(--ui-ink)] text-[15px] truncate">{getDisplayUserName(userProfile.name, user?.email)}</span>
                    {userProfile.role === 'admin' && (
                      <span className="text-[10px] font-black tracking-wide px-1.5 py-0.5 rounded-md bg-[var(--ui-soft)] text-[var(--ui-muted)] shrink-0">ADMIN</span>
                    )}
                  </div>
                  {user ? (
                    <div className="flex items-center gap-1.5 text-xs text-[var(--ui-muted)] min-w-0" title="Đã đồng bộ đám mây">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                      <span className="truncate">{user.email}</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-xs text-[var(--ui-muted)]">
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--ui-muted)] shrink-0" />
                      Chế độ khách, chỉ lưu trên trình duyệt này
                    </div>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-4">
                {[
                  { value: <><Flame className="w-4 h-4 text-[#E89A3C]" />{userProfile.streak || 0}</>, label: 'ngày streak' },
                  { value: <>Lv {levelInfo.level}</>, label: 'cấp độ' },
                  { value: <>¥ {(userProfile.coins || 0).toLocaleString('vi-VN')}</>, label: 'ví Yên' },
                ].map(({ value, label }) => (
                  <div key={label} className="bg-[var(--ui-soft)] rounded-xl py-2 text-center">
                    <div className="flex items-center justify-center gap-1 font-bold text-[var(--ui-ink)] text-[15px]">{value}</div>
                    <div className="text-[11px] text-[var(--ui-muted)]">{label}</div>
                  </div>
                ))}
              </div>
              <div className="mt-3">
                <div className="h-1.5 rounded-full bg-[var(--ui-soft)] overflow-hidden">
                  <div className="h-full rounded-full bg-[#E89A3C]" style={{ width: `${levelInfo.progressPercent}%` }} />
                </div>
                <div className="mt-1 text-[11px] text-[var(--ui-muted)] text-right">{levelInfo.xpInLevel}/{levelInfo.xpRequiredInLevel} EXP tới Lv {levelInfo.level + 1}</div>
              </div>
            </div>
            {!user && (
              <button
                type="button"
                onClick={() => { setIsProfileOpen(false); onOpenAuth(); }}
                className="mt-4 w-full py-2.5 rounded-xl bg-[#E89A3C] hover:bg-[#D48628] text-[var(--ui-ink)] font-bold text-sm cursor-pointer"
              >
                Đăng nhập để lưu tiến độ
              </button>
            )}

            {/* Họ tên + mục tiêu: tự lưu, không cần nút Lưu */}
            <label htmlFor="profile-input-name" className="text-[11px] text-[var(--ui-muted)] uppercase tracking-wider block mt-6 mb-2 font-bold">Họ và tên</label>
            <input
              id="profile-input-name"
              type="text"
              value={tempName}
              onChange={(e) => setTempName(e.target.value)}
              onBlur={saveName}
              onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
              placeholder="Nhập tên của bạn..."
              className="w-full bg-[var(--ui-surface)] border border-[var(--ui-line)] focus:border-[#E89A3C] rounded-xl px-3.5 py-2.5 text-[var(--ui-ink)] text-sm outline-hidden font-semibold focus:ring-1 focus:ring-[#E89A3C]"
              maxLength={20}
            />

            <div className="flex items-center justify-between mt-5 mb-2">
              <span className="text-[11px] text-[var(--ui-muted)] uppercase tracking-wider font-bold">Mục tiêu</span>
              <span className={`text-[11px] font-semibold text-[var(--ui-muted)] transition-opacity ${justSaved ? 'opacity-100' : 'opacity-0'}`} aria-live="polite">
                {justSaved ? 'Đã lưu ✓' : ''}
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1 p-1 rounded-xl bg-[var(--ui-soft)]" role="radiogroup" aria-label="Mục tiêu">
              {TARGET_CHOICES.map((lvl) => (
                <button
                  key={lvl}
                  id={`target-level-choice-${lvl}`}
                  type="button"
                  role="radio"
                  aria-checked={tempTarget === lvl}
                  onClick={() => saveTarget(lvl)}
                  className={`py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    tempTarget === lvl
                      ? 'bg-[var(--ui-surface)] text-[var(--ui-primary)] shadow-sm'
                      : 'text-[var(--ui-muted)] hover:text-[var(--ui-ink)]'
                  }`}
                >
                  {targetLabel(lvl)}
                </button>
              ))}
            </div>

            {/* Cài đặt */}
            <span className="text-[11px] text-[var(--ui-muted)] uppercase tracking-wider block mt-6 mb-2 font-bold">Cài đặt</span>
            <div className="border border-[var(--ui-line)] rounded-xl divide-y divide-[var(--ui-line)] overflow-hidden">
              {[
                ...(userProfile.role === 'admin' && setCurrentTab
                  ? [{ label: 'Trang quản trị', icon: Shield, open: () => setCurrentTab('admin') }]
                  : []),
                { label: 'Cấu hình API', icon: Settings, open: () => setIsAiConfigModalOpen(true) },
                { label: 'Nhắc nhở học tập', icon: Bell, open: () => setIsNotificationModalOpen(true) },
              ].map(({ label, icon: Icon, open }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => { setIsProfileOpen(false); open(); }}
                  className="w-full px-3.5 py-3 flex items-center gap-3 text-sm font-semibold text-[var(--ui-ink)] hover:bg-[var(--ui-soft)] hover:text-[var(--ui-ink)] cursor-pointer"
                >
                  <Icon className="w-4 h-4 text-[var(--ui-muted)]" />
                  <span className="flex-1 text-left">{label}</span>
                  <ChevronRight className="w-4 h-4 text-[var(--ui-muted)]" />
                </button>
              ))}
            </div>

            {user && (
              <button
                type="button"
                onClick={() => {
                  setConfirmDialog({
                    isOpen: true,
                    title: 'Đăng xuất tài khoản',
                    message: 'Bạn có chắc chắn muốn đăng xuất tài khoản của mình?',
                    onConfirm: () => {
                      logout();
                      setIsProfileOpen(false);
                    },
                    isDanger: true
                  });
                }}
                className="mt-auto pt-6 w-full flex items-center justify-center gap-2 text-sm font-bold text-[var(--ui-error)] hover:opacity-80 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Đăng xuất
              </button>
            )}
          </div>
        </div>
      )}

      {/* Notification Settings Modal */}
      {isNotificationModalOpen && (
        <OptionalChunk>
          <NotificationSettingsModal
            isOpen={isNotificationModalOpen}
            onClose={() => setIsNotificationModalOpen(false)}
          />
        </OptionalChunk>
      )}

      {/* AI Central Configuration Modal */}
      {isAiConfigModalOpen && (
        <OptionalChunk>
          <AIConfigModal
            isOpen={isAiConfigModalOpen}
            onClose={() => setIsAiConfigModalOpen(false)}
          />
        </OptionalChunk>
      )}

      {/* PWA Install Guide Modal */}
      {isPwaModalOpen && (
        <OptionalChunk><PwaInstallPrompt onDismiss={() => setIsPwaModalOpen(false)} /></OptionalChunk>
      )}

      <ConfirmModal
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        onConfirm={confirmDialog.onConfirm}
        isDanger={confirmDialog.isDanger}
        onClose={() => setConfirmDialog(p => ({ ...p, isOpen: false }))}
      />
      </>, document.body)}

    </header>
    </>
  );
}
