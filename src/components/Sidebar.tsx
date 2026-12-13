/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { WalletChip } from './shop/YenShop';
import { compactNumber } from '../utils/money';
import { getPlayerLevelInfo } from '../utils/xpSystem';
import TheoryRadial from './ui/TheoryRadial';
import React, { useState } from 'react';
import './ui/sidebarRail.css';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { Link, useLocation } from 'react-router-dom';
import {
  Crown,
  BarChart3,
  MessagesSquare,
  BookOpen,
  ShieldCheck,
  X,
  Bookmark,
  Award,
  Trophy,
  Medal,
  GraduationCap,
  Headphones,
  Flame,
  ChevronRight,
  HandHeart,
  Wallet,
  Gift,
  Home,
  Languages,
} from 'lucide-react';
import JpStudyLogo from './JpStudyLogo';
import ThemeToggle from './ThemeToggle';
import { motion } from 'motion/react';
import { UserProfile } from '../types';
import { calculateUnlockedAchievements, TOTAL_ACHIEVEMENTS_COUNT } from '../data/achievementsData';
import { readGuestRoadmap } from '../data/guestRoadmap';

interface SidebarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  isOpen: boolean;
  onClose: () => void;
  userProfile?: UserProfile;
}

// ── Nav item definition ──────────────────────────────────────────────────────
interface NavItem {
  id: string;
  path: string;
  label: string;
  icon: React.ElementType;
  color: string;        // tailwind text color class
  dot: string;          // active dot hex
}

const PRIMARY_NAV: NavItem[] = [
  { id: 'shadowing',     path: '/shadowing',  label: 'Shadowing',          icon: Headphones,    color: 'text-amber-400',  dot: '#FBBF24' },
  { id: 'practice',      path: '/',           label: 'Trang chủ',          icon: Home,          color: 'text-sky-400',    dot: '#38BDF8' },
  { id: 'exam',          path: '/jlpt',       label: 'Luyện thi JLPT',     icon: Award,         color: 'text-rose-400',   dot: '#FB7185' },
  { id: 'grammar',       path: '/bunpo',      label: 'Lý thuyết',          icon: BookOpen,      color: 'text-teal-400',   dot: '#2DD4BF' },
  { id: 'dictation',     path: '/nghe-chep',  label: 'Nghe chép',          icon: Headphones,    color: 'text-sky-400',    dot: '#38BDF8' },
  { id: 'translate',     path: '/luyen-dich', label: 'Dịch câu',           icon: Languages,     color: 'text-lime-400',   dot: '#A3E635' },
  { id: 'keigo',         path: '/kinh-ngu',   label: 'Kính ngữ',           icon: HandHeart,     color: 'text-rose-300',   dot: '#FDA4AF' },
  { id: 'reading',       path: '/doc-hieu',   label: 'Đọc hiểu & Tin tức', icon: BookOpen,      color: 'text-indigo-400', dot: '#818CF8' },
  { id: 'japanese-chat', path: '/chat-ai',    label: 'Kaiwa · Hội thoại',  icon: MessagesSquare,color: 'text-orange-400', dot: '#FB923C' },
];

const SECONDARY_NAV = (unlockedCount: number, isAdmin: boolean): NavItem[] => [
  { id: 'books',        path: '/sach',       label: 'Sách của tôi',                               icon: BookOpen,   color: 'text-emerald-400', dot: '#34D399' },
  { id: 'notebook',     path: '/so-tay',     label: 'Sổ tay từ vựng',                             icon: Bookmark,   color: 'text-amber-400',  dot: '#FBBF24' },
  { id: 'upgrade',      path: '/nang-cap',   label: 'Nâng cấp VIP', icon: Crown,      color: 'text-amber-400',  dot: '#FBBF24' },
  { id: 'topup',        path: '/nap-tien',   label: 'Nạp tiền',     icon: Wallet,     color: 'text-emerald-400', dot: '#34D399' },
  { id: 'affiliate',    path: '/gioi-thieu', label: 'Giới thiệu bạn bè', icon: Gift,  color: 'text-pink-400',   dot: '#F472B6' },
  { id: 'leaderboard',  path: '/xep-hang',   label: 'Bảng xếp hạng', icon: Medal,      color: 'text-yellow-400', dot: '#FACC15' },
  { id: 'achievements', path: '/thanh-tich', label: `Thành tựu · ${unlockedCount}/${TOTAL_ACHIEVEMENTS_COUNT}`, icon: Trophy,     color: 'text-amber-400',  dot: '#FBBF24' },
  ...(isAdmin ? [{ id: 'admin', path: '/admin', label: 'Quản trị', icon: ShieldCheck, color: 'text-orange-400', dot: '#FB923C' }] : []),
];

// ── Single nav link ──────────────────────────────────────────────────────────
function NavLink({ item, isActive, onClick, index, radial }: { item: NavItem; isActive: boolean; onClick: () => void; index: number; radial?: (r: DOMRect) => void }) {
  const Icon = item.icon;
  return (
    <Link
      to={item.path}
      onClick={(e) => { if (radial) { e.preventDefault(); radial(e.currentTarget.getBoundingClientRect()); } else onClick(); }}
      title={item.label}
      className={`u040-link relative flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-150 group ${
        isActive
          ? 'bg-white/[0.07] text-white'
          : 'text-slate-500 hover:text-slate-200 hover:bg-white/[0.04]'
      }`}
    >
      {/* coloured dot indicator on active */}
      {isActive && (
        <motion.span
          layoutId="sidebar-dot"
          className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full"
          style={{ background: item.dot }}
          transition={{ type: 'spring', stiffness: 400, damping: 35 }}
        />
      )}

      <Icon
        size={17}
        className={`shrink-0 transition-colors ${isActive ? item.color : 'text-slate-600 group-hover:text-slate-400'}`}
      />
      <span style={{ '--i': index } as React.CSSProperties} className={`u040-lab text-[13px] leading-none font-semibold truncate flex-1 ${isActive ? 'text-white' : ''}`}>
        {item.label}
      </span>
      {radial && <ChevronRight size={14} className="u040-lab shrink-0 text-slate-500" aria-hidden="true" />}
    </Link>
  );
}

// ── Sidebar ──────────────────────────────────────────────────────────────────
export default function Sidebar({ currentTab, setCurrentTab, isOpen, onClose, userProfile }: SidebarProps) {
  const location = useLocation();
  const [wide, setWide] = useState(() => { try { return localStorage.getItem('sidebar-wide') === '1'; } catch { return true; } });
  const toggleWide = () => setWide((w) => { try { localStorage.setItem('sidebar-wide', w ? '0' : '1'); } catch { /* ignore */ } return !w; });
  const drawerRef = useDialogFocus<HTMLElement>(isOpen, onClose);

  const unlockedCount = calculateUnlockedAchievements(
    userProfile?.uid ? userProfile : { ...userProfile, studyRoadmap: readGuestRoadmap() || undefined }
  ).size;

  const secondaryNav = SECONDARY_NAV(unlockedCount, userProfile?.role === 'admin');

  const isItemActive = (item: NavItem) =>
    currentTab === item.id ||
    (item.path === '/' ? location.pathname === '/' : location.pathname.startsWith(item.path));

  const streak = userProfile?.streak || 0;
  const lv = getPlayerLevelInfo(userProfile?.xp || 0);
  const lvTitle = lv.title.replace(/^\S+\s+/, '');
  const toNext = Math.max(0, lv.nextLevelXp - (userProfile?.xp || 0));
  const [theoryRect, setTheoryRect] = useState<DOMRect | null>(null);

  return (
    <>
      {/* Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-[2px] z-50 xl:hidden"
          onClick={onClose}
        />
      )}

      <aside
        ref={drawerRef}
        role={isOpen ? 'dialog' : 'complementary'}
        aria-modal={isOpen || undefined}
        aria-label="Menu điều hướng"
        id="app-sidebar"
        className={`u040${wide ? ' is-wide' : ''} fixed inset-y-0 left-0 z-50 xl:static xl:flex flex-col w-64 max-w-[85vw] h-screen shrink-0 select-none transition-transform duration-300 ${
          isOpen ? 'translate-x-0' : '-translate-x-full xl:translate-x-0'
        }`}
        style={{ background: '#0C0E14', borderRight: '1px solid rgba(255,255,255,0.06)' }}
      >

        <button type="button" className="u040-tog" aria-expanded={wide} aria-controls="app-sidebar" aria-label={wide ? 'Thu gọn menu' : 'Mở rộng menu'} onClick={toggleWide}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5L10.5 8 6 12.5" /></svg>
        </button>

        {/* ── Brand header ── */}
        <div className="flex items-center justify-between px-4 h-14 shrink-0"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
          <Link to="/" onClick={onClose} className="outline-none u040-fade">
            <JpStudyLogo size="md" dark={true} showHanko={false} />
          </Link>
          <span className="xl:hidden ml-auto mr-2"><ThemeToggle /></span>
          <button
            onClick={onClose}
            aria-label="Đóng menu"
            className="xl:hidden p-1.5 rounded-lg text-slate-500 hover:text-white hover:bg-white/08 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* ── Nav ── */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">

          {PRIMARY_NAV.map((item, i) => (
            <NavLink
              key={item.id}
              index={i}
              item={item}
              isActive={isItemActive(item) || (item.id === 'grammar' && ['vocabulary', 'kanji', 'myvocab'].includes(currentTab))}
              onClick={() => { setCurrentTab(item.id); onClose(); }}
              radial={item.id === 'grammar' ? setTheoryRect : undefined}
            />
          ))}

          {/* Divider */}
          <div className="my-2 mx-1" style={{ height: 1, background: 'rgba(255,255,255,0.06)' }} />

          {secondaryNav.map((item, i) => (
            <NavLink
              key={item.id}
              index={PRIMARY_NAV.length + i}
              item={item}
              isActive={isItemActive(item)}
              onClick={() => { setCurrentTab(item.id); onClose(); }}
            />
          ))}
        </nav>

        {theoryRect && (
          <TheoryRadial rect={theoryRect} dir="right" onClose={() => setTheoryRect(null)} onPick={(id) => { setCurrentTab(id); onClose(); }} />
        )}

        {/* Windows install card */}

        {/* ── Footer: cấp độ + thanh lên cấp ── */}
        <div className="px-2.5 pb-3 pt-2 shrink-0" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
          {/* Sidebar thu gọn: chỉ còn vòng tiến độ quanh số cấp */}
          <div className="u040-railonly justify-center" title={`Cấp ${lv.level} · ${lv.progressPercent}% · ${(userProfile?.xp || 0).toLocaleString('vi-VN')} EXP`}>
            <div className="sb-lv-ring" style={{ '--p': `${lv.progressPercent}%` } as React.CSSProperties}><span>{lv.level}</span></div>
          </div>

          <div className="u040-fade sb-lv-card">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="sb-lv-badge" aria-hidden="true"><small>Lv</small>{lv.level}</div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-semibold text-slate-300" title={lvTitle}>{lvTitle}</p>
                <p className="whitespace-nowrap text-[13px] font-bold leading-tight text-amber-300 tabular-nums" title={`${(userProfile?.xp || 0).toLocaleString('vi-VN')} EXP`}>
                  {compactNumber(userProfile?.xp || 0)} <span className="text-[10px] font-semibold text-slate-500">EXP</span>
                </p>
              </div>
              {streak > 0 && (
                <div className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold text-amber-300 tabular-nums"
                  style={{ background: 'rgba(251,191,36,0.12)' }} title={`Chuỗi ${streak} ngày`}>
                  <Flame size={11} className="shrink-0 text-amber-400" />
                  {compactNumber(streak, 1000)}
                </div>
              )}
            </div>

            <div className="sb-lv-bar" role="progressbar" aria-label="Tiến độ lên cấp" aria-valuenow={lv.progressPercent} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${Math.max(3, lv.progressPercent)}%` }} />
            </div>
            <div className="flex items-center justify-between gap-2 whitespace-nowrap text-[10px] text-slate-500">
              <span className="truncate">Còn <b className="font-semibold text-slate-300 tabular-nums">{compactNumber(toNext)}</b> EXP lên Lv {lv.level + 1}</span>
              <span className="font-semibold text-violet-300 tabular-nums">{lv.progressPercent}%</span>
            </div>

            <div className="flex items-center justify-between gap-2">
              {userProfile?.uid ? <WalletChip compact yen={userProfile.coins} /> : <span />}
              <div className="shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold text-violet-300"
                style={{ background: 'rgba(139,92,246,0.15)', border: '1px solid rgba(139,92,246,0.25)' }} title="Mục tiêu">
                {userProfile?.studyTrack === 'business' ? 'Công sở' : userProfile?.targetLevel || 'N4'}
              </div>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
}
