/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { getStoredWords, saveStoredWords } from './utils/notebookStorage';
import { Routes, Route, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import { UserProfile, JLPTLevel } from './types';
import { useAuth } from './contexts/AuthContext';
import LearningMotion from './components/LearningMotion';
import { ParticleCelebration, ParticleCelebrationRef } from './components/ParticleCelebration';
import { playMilestoneChime } from './utils/audio';
import { motion, AnimatePresence, useReducedMotion, MotionConfig } from 'motion/react';
import { ArrowUp, Loader2, BookOpen, Layers, Compass, Languages, Menu } from 'lucide-react';
import MobileBottomNav from './components/MobileBottomNav';
import { ScreenRecorderResult } from './components/ScreenRecorder';
import { calculateEarnedXp, getPlayerLevelInfo, pointReward, answerXp } from './utils/xpSystem';
import { ANSWER_EVENT, showRewardBurst, type AnswerDetail } from './utils/answerReward';
import { lazyWithRetry, AppErrorBoundary, OptionalChunk, UpdateAvailableBanner } from './utils/lazyWithRetry';
// Startup bundle: overlays that are not part of the first screen load in their own chunks.
const AuthModal = lazyWithRetry(() => import('./components/AuthModal'));
const StreakCelebration = lazyWithRetry(() => import('./components/StreakCelebration'));
const PokoBuddy = lazyWithRetry(() => import('./components/mascot/PokoBuddy'));
const LevelUpCelebration = lazyWithRetry(() => import('./components/LevelUpCelebration'));
const PwaInstallPrompt = lazyWithRetry(() => import('./components/PwaInstallPrompt'));
const SaveToNotebookModal = lazyWithRetry(() => import('./components/SaveToNotebookModal'));
// Lazy: it pulls the furigana dictionary (~220 KB) and kanji data, not needed for the first paint.
const VocabFloatingNotifier = lazyWithRetry(() => import('./components/VocabFloatingNotifier'));
const ActivityToasts = lazyWithRetry(() => import('./components/ActivityToasts'));
const SupportChat = lazyWithRetry(() => import('./components/SupportChat'));
const AnnouncementPopup = lazyWithRetry(() => import('./components/announcements/AnnouncementPopup'));
const GiftPopup = lazyWithRetry(() => import('./components/reward/GiftPopup'));
const VocabularyPractice = lazyWithRetry(() => import('./components/VocabularyPractice'));
import NotFoundPage from './components/NotFoundPage';
import { BRAND_NAME } from './constants/brand';
import { getTabFromPathname, TAB_TO_ROUTE_MAP, getRoutePageTitle, NON_RESUMABLE_TABS, legacyTabRedirect } from './routes/routesConfig';
import { isPublicPath, publicPageDescription, publicPageTitle } from './routes/publicRoutes';

import AdminRoute from './components/AdminRoute';

const KanjiExplorer = lazyWithRetry(() => import('./components/KanjiExplorer'));
const DailyExamQuiz = lazyWithRetry(() => import('./components/DailyExamQuiz'));
const Kaiwa = lazyWithRetry(() => import('./components/Kaiwa'));
const AdminPanel = lazyWithRetry(() => import('./components/AdminPanel'));
const JapaneseAiChat = lazyWithRetry(() => import('./components/JapaneseAiChat'));
const ReadingExam = lazyWithRetry(() => import('./components/ReadingExam'));
const MyBooks = lazyWithRetry(() => import('./components/MyBooks'));
const MyNotebookPage = lazyWithRetry(() => import('./components/MyNotebookPage'));
const DictionaryLookup = lazyWithRetry(() => import('./components/DictionaryLookup'));
const HandwritingPractice = lazyWithRetry(() => import('./components/HandwritingPractice'));
const ShadowingHub = lazyWithRetry(() => import('./components/shadowing/ShadowingHub'));
const DictationPage = lazyWithRetry(() => import('./components/dictation/DictationPage'));
const TranslatePractice = lazyWithRetry(() => import('./components/translate/TranslatePractice'));
const KeigoPage = lazyWithRetry(() => import('./components/keigo/KeigoPage'));
const UpgradePage = lazyWithRetry(() => import('./components/upgrade/UpgradePage'));
const TopupPage = lazyWithRetry(() => import('./components/upgrade/TopupPage'));
const AffiliatePage = lazyWithRetry(() => import('./components/upgrade/AffiliatePage'));
import { VipGate } from './components/upgrade/VipGate';
const GrammarPractice = lazyWithRetry(() => import('./components/GrammarPractice'));
const AchievementsView = lazyWithRetry(() => import('./components/achievements/AchievementsView'));
const LeaderboardPage = lazyWithRetry(() => import('./components/leaderboard/LeaderboardPage'));
const HomePage = lazyWithRetry(() => import('./components/home/HomePage'));
const MobileProfileView = lazyWithRetry(() => import('./components/mobile/MobileProfileView'));
const JlptWordDetailModal = lazyWithRetry(() => import('./components/JlptWordDetailModal')); // kéo theo Tango N4: chỉ nạp khi mở tra từ
import ShibaMascot from './components/mascot/ShibaMascot';
import Toasts, { toast } from './components/ui/Toasts';
import YenShop from './components/shop/YenShop';
import RewardBurst from './components/reward/RewardBurst';
import CommandPalette from './components/ui/CommandPalette';
import OrbitLoader from './components/ui/OrbitLoader';

import { computeStreak, vnDate, addDays, comeback } from './utils/streak';
import { queueWelcome } from './utils/welcome';
const LOCAL_STORAGE_KEY = 'nhai_kanji_user_profile_v1';
const GUEST_STORAGE_KEY = 'nhai_kanji_guest_profile_v1';

const DEFAULT_PROFILE: UserProfile = {
  name: 'Khách',
  avatar: '',
  targetLevel: 'N5',
  xp: 0,
  streak: 0,
  coins: 0,
  streakFreezes: 0,
  studyDays: [],
  completedLessons: [],
  vocabStatus: {},
  grammarStatus: {},
  kanjiStatus: {},
  dailyTestResults: [],
  lastPosition: undefined
};

function ExamRouteScreen(props: React.ComponentProps<typeof DailyExamQuiz>) {
  const { level } = useParams();
  const routeLevel = level && /^n[1-5]$/i.test(level) ? level.toUpperCase() as JLPTLevel : undefined;
  return <DailyExamQuiz {...props} userProfile={routeLevel ? { ...props.userProfile, targetLevel: routeLevel } : props.userProfile} />;
}

export default function App() {
  const [cloudRestoreVersion,setCloudRestoreVersion]=useState(0);
  useEffect(()=>{const restored=()=>setCloudRestoreVersion(n=>n+1);window.addEventListener('learning-cloud-restored',restored);return()=>window.removeEventListener('learning-cloud-restored',restored);},[]);
  const reducedMotion = useReducedMotion();
  const location = useLocation();
  const navigate = useNavigate();

  const { dbUser, user, updateDbProfile, lastAuthError } = useAuth();
  const [userProfile, setUserProfile] = useState<UserProfile>(DEFAULT_PROFILE);

  // Active tab is derived directly from the URL route
  const currentTab = useMemo(() => {
    return getTabFromPathname(location.pathname);
  }, [location.pathname]);

  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  useEffect(() => {
    const open = () => setIsAuthModalOpen(true);
    window.addEventListener('nihongo:open-login', open);
    return () => window.removeEventListener('nihongo:open-login', open);
  }, []);

  // Prefetch the most-visited chunks after initial paint so navigation feels instant
  // Guests only reach the public grammar pages, so they skip it: these chunks (~700 KB) run on the main thread.
  useEffect(() => {
    if (!user) return;
    // ~3 MB of word lists ride along with these chunks: skip on data-saver / slow connections.
    const conn = (navigator as any).connection;
    if (conn?.saveData || /(^|-)2g|3g/.test(conn?.effectiveType || '')) return;
    const warm = () => {
      // Only a warm-up: a failed or aborted prefetch (page left mid-download) must not surface as an error.
      for (const load of [() => import('./components/VocabularyPractice'), () => import('./components/KanjiExplorer'), () => import('./components/DictionaryLookup')]) load().catch(() => {});
    };
    // After first paint, and only when the browser is idle so it does not delay taps.
    const t = setTimeout(() => ('requestIdleCallback' in window ? (window as any).requestIdleCallback(warm, { timeout: 10000 }) : warm()), 3000);
    return () => clearTimeout(t);
  }, [user]);
  const [showScrollTop, setShowScrollTop] = useState<boolean>(false);

  // If redirect auth returned with an error, automatically open auth modal with resolution guidance
  useEffect(() => {
    if (lastAuthError && !user) {
      setIsAuthModalOpen(true);
    }
  }, [lastAuthError, user]);

  // Sync page title with current route & brand
  useEffect(() => {
    const title = publicPageTitle(location.pathname) || getRoutePageTitle(location.pathname).title;
    document.title = `${title} | ${BRAND_NAME}`;
    // Public pages get their own snippet and canonical URL; other pages keep the site default from index.html.
    const meta = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (meta) {
      meta.dataset.default ??= meta.content;
      meta.content = publicPageDescription(location.pathname) || meta.dataset.default;
    }
    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (isPublicPath(location.pathname)) {
      canonical ||= Object.assign(document.head.appendChild(document.createElement('link')), { rel: 'canonical' });
      canonical.href = `https://nihongojlpt.vercel.app${location.pathname.replace(/\/+$/, '').toLowerCase()}`;
    } else canonical?.remove();
  }, [location.pathname]);

  // Support legacy query parameters (e.g. ?tab=bunpo or ?page=kanji)
  useEffect(() => {
    const target = legacyTabRedirect(location.pathname, location.search);
    if (target) navigate(target, { replace: true });
  }, [location.pathname, location.search, navigate]);

  // Intercept native browser alert calls and redirect them to our gorgeous custom Toast
  useEffect(() => {
    window.alert = (message: string) => {
      toast(String(message));
    };
  }, []);

  // Scroll to top of main content view
  useEffect(() => {
    const mainView = document.getElementById('app-main-view');
    if (!mainView) return;

    const handleScroll = () => {
      if (mainView.scrollTop > 300) {
        setShowScrollTop(true);
      } else {
        setShowScrollTop(false);
      }
    };

    mainView.addEventListener('scroll', handleScroll);
    handleScroll();

    return () => {
      mainView.removeEventListener('scroll', handleScroll);
    };
  }, [currentTab]);

  // Reset scroll to top on tab change
  useEffect(() => {
    const mainView = document.getElementById('app-main-view');
    if (mainView) {
      mainView.scrollTop = 0;
    }
  }, [currentTab]);

  // Streak Freeze Modal State
  const [streakModal, setStreakModal] = useState<{
    isOpen: boolean;
    type: 'used_freeze' | 'lost_streak' | null;
    streakCount: number;
    freezeCountBefore?: number;
  }>({ isOpen: false, type: null, streakCount: 0 });

  // Daily goal tracking states
  const [todayXp, setTodayXp] = useState<number>(0);
  const [goalCompleted, setGoalCompleted] = useState<boolean>(false);
  const celebrationRef = useRef<ParticleCelebrationRef>(null);

  // Load profile and daily XP tracker on component mount
  useEffect(() => {
    if (user) {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          setUserProfile(parsed);
        } catch (e) {
          console.error("Error parsing user profile:", e);
        }
      }
    } else {
      // Guest: restore the locally saved guest progress (never the signed-in profile)
      let guest = DEFAULT_PROFILE;
      try {
        const g = localStorage.getItem(GUEST_STORAGE_KEY);
        if (g) guest = { ...DEFAULT_PROFILE, ...JSON.parse(g) };
      } catch { /* corrupt guest data: start clean */ }
      setUserProfile(guest);
    }

    // Initialize daily goal tracking from localStorage
    const todayStr = vnDate();
    const storedXp = user ? Number(localStorage.getItem(`nhai_kanji_today_xp_v1_${todayStr}`) || '0') : 0;
    setTodayXp(storedXp);
    
    const storedCompleted = user ? (localStorage.getItem(`nhai_kanji_today_completed_v1_${todayStr}`) === 'true') : false;
    setGoalCompleted(storedCompleted);
  }, [user]);

  // Web Notification Daily Reminder Background Timer
  // Loaded on demand: notifications.ts imports japaneseUtils (furigana + kanji dictionaries).
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    let cancelled = false;
    import('./utils/notifications').then(({ checkAndTriggerReminder, getDefaultReminderSettings }) => {
      if (cancelled) return;
      checkAndTriggerReminder(getDefaultReminderSettings());
      interval = setInterval(() => {
        checkAndTriggerReminder(getDefaultReminderSettings());
      }, 30000);
    }).catch(() => { /* reminders are optional */ });

    return () => { cancelled = true; if (interval) clearInterval(interval); };
  }, []);

  // Save profile to localStorage whenever it updates
  const activeProfile = useMemo<UserProfile>(() => {
    // Streak is always derived from study days (one rule for header, home, server): see utils/streak.
    const streak = (p: UserProfile) => computeStreak(p.studyDays, vnDate());
    if (!user && !dbUser) {
      // Guests learn with their own local profile; never any elevated role.
      return { ...userProfile, streak: streak(userProfile), role: 'user' as const };
    }
    const activeProfileRaw = dbUser || userProfile;
    // STRICT RBAC: Role is authoritatively determined ONLY by the verified database record (dbUser).
    // Local storage or unauthenticated state can NEVER grant admin privileges.
    const currentRole = (dbUser && dbUser.role === 'admin') ? 'admin' : 'user';
    return {
      ...activeProfileRaw,
      streak: streak(activeProfileRaw),
      role: currentRole as 'user' | 'admin'
    };
  }, [dbUser, userProfile, user]);
  // The newest profile, including XP given since the last render: rewards that arrive back to back
  // (two quick answers, XP then an exam result) must add up instead of overwriting each other.
  // Đồ trang trí đang dùng → thuộc tính trên <html>, CSS trong brandTheme.css vẽ khung avatar, màu nhấn, phụ kiện Poko.
  const eq = activeProfile.equipped;
  useEffect(() => {
    const d = document.documentElement.dataset;
    for (const [key, v] of [['frame', eq?.frame], ['accent', eq?.accent], ['shibaAcc', eq?.shiba]] as const) { if (v) d[key] = v; else delete d[key]; }
  }, [eq?.frame, eq?.accent, eq?.shiba]);
  const latestProfileRef = useRef(activeProfile);
  latestProfileRef.current = activeProfile;

  const lastPositionTimeoutRef = useRef<any>(null);

  const updateProfile = async (updatedFields: Partial<UserProfile>) => {
    // If updating ONLY lastPosition, update local state immediately and sync to localStorage, then debounce backend sync
    if (updatedFields.lastPosition && Object.keys(updatedFields).length === 1) {
      if (user) {
        setUserProfile(prev => {
          const next = { ...prev, ...updatedFields };
          try {
            localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
          } catch (e) {
            console.error('Failed to sync profile to localStorage', e);
          }
          return next;
        });
        if (lastPositionTimeoutRef.current) clearTimeout(lastPositionTimeoutRef.current);
        lastPositionTimeoutRef.current = setTimeout(() => {
          if (dbUser) {
            updateDbProfile(updatedFields);
          }
        }, 800);
      }
      return;
    }

    if (dbUser) {
      await updateDbProfile(updatedFields);
    } else {
      // Signed in without a server profile yet, or a guest: keep it in this browser.
      // Merge into the latest profile, not this render's copy: two updates in a row (XP, then the
      // exam result) used to overwrite each other, so guests lost their XP and study day.
      const key = user ? LOCAL_STORAGE_KEY : GUEST_STORAGE_KEY;
      const { xpGain: _gain, ...fields } = updatedFields;
      setUserProfile(prev => {
        const next = { ...prev, ...fields };
        try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* storage full/blocked: keep in-memory only */ }
        return next;
      });
    }
  };

  // "Từ vựng của tôi": trộn từ trên tài khoản vào máy khi đăng nhập, rồi đẩy thay đổi lên tài khoản (debounce).
  const myWordsMergedRef = useRef(false);
  useEffect(() => {
    if (!dbUser || myWordsMergedRef.current) return;
    myWordsMergedRef.current = true;
    const remote = Array.isArray(dbUser.myWords) ? dbUser.myWords : [];
    const local = getStoredWords();
    const have = new Set(local.map(w => w.id));
    const add = remote.filter(w => w?.id && !have.has(w.id));
    if (add.length) saveStoredWords([...add, ...local]);
  }, [dbUser]);
  useEffect(() => {
    if (!dbUser) return;
    let t: any;
    const push = () => { clearTimeout(t); t = setTimeout(() => { if (myWordsMergedRef.current) void updateProfile({ myWords: getStoredWords().filter(w => !w.id.startsWith('init_')) }); }, 1500); };
    window.addEventListener('saved_words_updated', push);
    return () => { window.removeEventListener('saved_words_updated', push); clearTimeout(t); };
  }, [dbUser]);


  const [grammarInitialView, setGrammarInitialView] = useState<'overview' | 'lesson-list' | 'lesson-detail' | 'grammar-detail' | 'practice'>('lesson-list');
  const [grammarInitialLesson, setGrammarInitialLesson] = useState<number | undefined>(undefined);

  const handleTabChange = (newTab: string, extra?: any) => {
    if (newTab === 'grammar') {
      if (extra?.viewMode) {
        setGrammarInitialView(extra.viewMode);
      } else {
        setGrammarInitialView('lesson-list');
      }
      if (extra?.lessonNumber) {
        setGrammarInitialLesson(extra.lessonNumber);
        navigate(`/bunpo/${extra.lessonNumber}`);
        return;
      }
    }
    const targetRoute = TAB_TO_ROUTE_MAP[newTab] || '/';
    navigate(targetRoute);

    if (user && !NON_RESUMABLE_TABS.has(newTab)) {
      const updatedPos = {
        ...(activeProfile.lastPosition || {}),
        tab: newTab,
        timestamp: new Date().toISOString()
      };
      updateProfile({ lastPosition: updatedPos });
    }
  };

  // Auto-restore last position ONLY when user is authenticated AND landed strictly on root "/"
  const isInitialRestoredRef = useRef<boolean>(false);

  useEffect(() => {
    if (!user) {
      isInitialRestoredRef.current = false;
      return;
    }
    if (isInitialRestoredRef.current) return;
    if (!activeProfile.lastPosition) return;
    if (location.pathname !== '/') {
      // User directly accessed a specific deep-linked route (e.g. /bunpo, /cho, /kanji) -> Do not override!
      isInitialRestoredRef.current = true;
      return;
    }

    const pos = activeProfile.lastPosition;
    if (pos.tab && TAB_TO_ROUTE_MAP[pos.tab] && !NON_RESUMABLE_TABS.has(pos.tab)) {
      const targetPath = TAB_TO_ROUTE_MAP[pos.tab];
      if (targetPath !== '/') {
        navigate(targetPath, { replace: true });
      }
      isInitialRestoredRef.current = true;
    }
  }, [activeProfile.lastPosition, user, location.pathname, navigate]);

  // Listener for direct navigation to Reading with lesson details from Vocabulary or Grammar
  const [readingLessonState, setReadingLessonState] = useState<{ 
    level?: any; 
    lessonNumber?: number;
    curriculum?: 'minna' | 'tango';
    lessonId?: string;
  }>({});

  useEffect(() => {
    const handleNavigateReading = (e: any) => {
      if (e.detail) {
        setReadingLessonState({
          level: e.detail.level,
          lessonNumber: e.detail.lessonNumber,
          curriculum: e.detail.curriculum,
          lessonId: e.detail.lessonId
        });
      }
      navigate('/doc-hieu');
    };
    window.addEventListener('navigate_to_reading', handleNavigateReading);
    return () => {
      window.removeEventListener('navigate_to_reading', handleNavigateReading);
    };
  }, [navigate]);

  // Daily Streak and Streak Freeze Protection Logic (Only for logged-in users)
  useEffect(() => {
    if (!user) return;
    // Wait until profile is fully loaded and resolved
    if (!dbUser && activeProfile.xp === 0) {
      return;
    }
    // Bản lưu máy có thể cũ (hôm qua học trên thiết bị khác): chờ máy chủ xác nhận rồi mới trừ lượt đóng băng / báo mất chuỗi.
    if ((dbUser as any)?.roleUnverified || (dbUser as any)?.stale) return;

    const todayStr = vnDate();
    const lastCheckedDate = localStorage.getItem('nhai_kanji_streak_checked_date_v1');

    if (lastCheckedDate === todayStr) {
      return;
    }

    const yesterdayStr = addDays(todayStr, -1);

    // Missed yesterday (no XP) while the day before was a study day → the streak broke yesterday.
    // Study days sync across devices, so this no longer depends on this browser's local flags.
    const days = activeProfile.studyDays || [];
    const before = computeStreak(days, yesterdayStr); // streak as it stood at the end of yesterday's eve
    const currentFreezes = activeProfile.streakFreezes || 0;
    const back = comeback(days, todayStr);
    // Quay lại sau khi nghỉ (trừ khi lượt đóng băng vừa giữ chuỗi): màn "Mừng bạn trở lại".
    if (back && !(before > 0 && currentFreezes > 0)) setTimeout(() => queueWelcome({ kind: 'back', ...back }), 800);
    if (!days.includes(yesterdayStr) && before > 0) {
      if (currentFreezes > 0) {
        // Streak Freeze: count yesterday as studied so the streak continues
        updateProfile({ streakFreezes: currentFreezes - 1, studyDays: [...days, yesterdayStr], lastActiveDate: todayStr });
        setStreakModal({ isOpen: true, type: 'used_freeze', streakCount: before, freezeCountBefore: currentFreezes });
      } else {
        updateProfile({ lastActiveDate: todayStr });
        setStreakModal({ isOpen: true, type: 'lost_streak', streakCount: before });
      }
    } else {
      updateProfile({
        lastActiveDate: todayStr
      });
    }

    // Set today as checked
    localStorage.setItem('nhai_kanji_streak_checked_date_v1', todayStr);
  }, [activeProfile.studyDays, activeProfile.streakFreezes, dbUser]);

  // Nick vừa tạo (đăng ký hoặc Google lần đầu): màn chào mừng một lần, sau lời chào nhỏ của khung đăng nhập.
  useEffect(() => {
    const created = Date.parse(user?.metadata?.creationTime || '');
    if (!user || !(Date.now() - created < 15 * 60_000)) return;
    const key = `nihongo_welcome_new_v1:${user.uid}`;
    if (localStorage.getItem(key)) return;
    try { localStorage.setItem(key, '1'); } catch { /* ignore */ }
    const name = user.displayName || user.email?.split('@')[0] || '';
    const t = setTimeout(() => queueWelcome({ kind: 'new', name }), 2200);
    return () => clearTimeout(t);
  }, [user]);

  const handleTriggerCelebration = () => {
    playMilestoneChime();
    const el = document.getElementById('header-stat-goal');
    if (el) {
      const rect = el.getBoundingClientRect();
      celebrationRef.current?.triggerCelebration(rect.left + rect.width / 2, rect.top + rect.height / 2);
    } else {
      celebrationRef.current?.triggerCelebration();
    }
  };

  useEffect(() => {
    const on = () => handleTriggerCelebration();
    window.addEventListener('app-celebrate', on);
    return () => window.removeEventListener('app-celebrate', on);
  });

  const handleStudyXp = (activity: string, amount: number) => {
    const day = vnDate();
    const key = `nihon_study_rewards_v1:${activeProfile.uid || user?.uid || 'guest'}:${day}`;
    try {
      const claimed: string[] = JSON.parse(localStorage.getItem(key) || '[]');
      if (claimed.includes(activity) || claimed.length >= 400) return false;
      localStorage.setItem(key, JSON.stringify([...claimed, activity]));
    } catch { return false; }
    void handleEarnXp(amount);
    return true;
  };
  const handleEarnXp = async (amount: number) => {
    const todayStr = vnDate();
    const base = latestProfileRef.current;

    // Add today to study days if not already present
    const updatedStudyDays = [...(base.studyDays || [])];
    if (!updatedStudyDays.includes(todayStr)) {
      updatedStudyDays.push(todayStr);
    }

    // Calculate XP with streak multiplier
    const { totalXp, bonusXp, bonusInfo } = calculateEarnedXp(amount, base.streak);


    // Track daily goal progress
    const storedXp = Number(localStorage.getItem(`nhai_kanji_today_xp_v1_${todayStr}`) || '0');
    const newTodayXp = storedXp + totalXp;
    localStorage.setItem(`nhai_kanji_today_xp_v1_${todayStr}`, newTodayXp.toString());
    setTodayXp(newTodayXp);

    // First XP of the day extends the streak (derived from study days); the 50 XP goal is a separate celebration.
    const updatedStreak = computeStreak(updatedStudyDays, todayStr);
    const streakUp = updatedStreak > base.streak;
    let justCompleted = false;

    // Check if daily study goal (50 XP) is reached
    const wasCompleted = localStorage.getItem(`nhai_kanji_today_completed_v1_${todayStr}`) === 'true';
    if (!wasCompleted && newTodayXp >= 50) {
      localStorage.setItem(`nhai_kanji_today_completed_v1_${todayStr}`, 'true');
      setGoalCompleted(true);
      justCompleted = true;
    }

    const oldXp = base.xp || 0;
    const newXpTotal = oldXp + totalXp;

    const oldLevelInfo = getPlayerLevelInfo(oldXp);
    const newLevelInfo = getPlayerLevelInfo(newXpTotal);
    const isLevelUp = newLevelInfo.level > oldLevelInfo.level;

    // Học bài không thưởng Yên. Thưởng lên cấp do máy chủ cộng vào EXP; ở đây chỉ tính để báo cho người học.
    const levelBonus = pointReward({ goal: false, levelFrom: oldLevelInfo.level, levelTo: newLevelInfo.level, streak: 0 });
    const updatedFields = {
      xp: newXpTotal,
      xpGain: totalXp, // máy chủ cộng vào số EXP đang lưu (đã trừ gợi ý, cộng thưởng)
      studyDays: updatedStudyDays,
      streak: updatedStreak,
    };

    latestProfileRef.current = { ...base, xp: newXpTotal, studyDays: updatedStudyDays, streak: updatedStreak };
    await updateProfile(updatedFields);

    // Màn streak / xong bài đang hoặc sắp hiện: có âm thanh riêng, và màn lên cấp phải đợi tới khi đóng.
    const celebrating = streakUp || !!document.querySelector('.streak-screen');
    if ((isLevelUp || justCompleted) && !celebrating) playMilestoneChime();
    const message = isLevelUp
      ? `Lên cấp ${newLevelInfo.level}! Poko mở tiệc mochi 🍡`
      : justCompleted ? 'Đủ 50 EXP hôm nay! Poko vỗ cánh ăn mừng 🐧'
      : bonusXp > 0 ? `Có thêm ${bonusXp} EXP thưởng chuỗi ngày! 🐧` : '';
    window.dispatchEvent(new CustomEvent('nihongo:xp-earned', { detail: { amount: totalXp, message } }));
    if (streakUp) window.dispatchEvent(new CustomEvent('nihongo:streak-up', { detail: { streak: updatedStreak, studyDays: updatedStudyDays } }));
    // Chúc mừng lên level chỉ khi vượt level cao nhất từng đạt (EXP có thể giảm khi mua gợi ý rồi lên lại level cũ).
    if (isLevelUp) {
      const bestKey = `nihongo_best_level_v1:${base.uid || user?.uid || 'guest'}`;
      const best = Math.max(Number(localStorage.getItem(bestKey)) || 0, Number((base as any).yenLevel) || 0, oldLevelInfo.level);
      if (newLevelInfo.level > best) {
        try { localStorage.setItem(bestKey, String(newLevelInfo.level)); } catch { /* ignore */ }
        const detail = { from: oldLevelInfo.level, to: newLevelInfo.level, bonus: levelBonus };
        const show = () => setTimeout(() => window.dispatchEvent(new CustomEvent('nihongo:level-up', { detail })), 400);
        if (celebrating) window.addEventListener('nihongo:streak-done', () => { playMilestoneChime(); show(); }, { once: true });
        else show();
      }
    }
    if (justCompleted) {
      setTimeout(() => {
        const el = document.getElementById('header-stat-goal');
        if (el) {
          const rect = el.getBoundingClientRect();
          celebrationRef.current?.triggerCelebration(rect.left + rect.width / 2, rect.top + rect.height / 2);
        } else {
          celebrationRef.current?.triggerCelebration();
        }
      }, 500);
    }
  };

  // Câu trắc nghiệm đúng: EXP theo level (+combo mỗi 5 câu liên tiếp), mỗi câu một lần mỗi ngày, rồi hiện "+EXP" bay lên.
  useEffect(() => {
    const on = (e: Event) => {
      const { key, inRow, x, y } = (e as CustomEvent<AnswerDetail>).detail;
      const base = latestProfileRef.current;
      const amount = answerXp(getPlayerLevelInfo(base.xp || 0).level, inRow);
      if (handleStudyXp(`answer:${key}`, amount)) {
        showRewardBurst({ xp: calculateEarnedXp(amount, base.streak).totalXp, combo: amount > answerXp(getPlayerLevelInfo(base.xp || 0).level), x, y });
      } else {
        showRewardBurst({ xp: 0, combo: false, x, y, note: 'Câu này đã tính EXP hôm nay' });
      }
    };
    window.addEventListener(ANSWER_EVENT, on);
    return () => window.removeEventListener(ANSWER_EVENT, on);
  });

  const handleResetProgress = async () => {
    const todayStr = vnDate();
    localStorage.removeItem(`nhai_kanji_today_xp_v1_${todayStr}`);
    localStorage.removeItem(`nhai_kanji_today_completed_v1_${todayStr}`);
    setTodayXp(0);
    setGoalCompleted(false);
    // Learning progress only; name, avatar and target level stay.
    const progress: Partial<UserProfile> = {
      xp: 0, coins: 0, streakFreezes: 0, studyDays: [], completedLessons: [],
      vocabStatus: {}, grammarStatus: {}, kanjiStatus: {}, dailyTestResults: [],
    };
    if (dbUser) {
      // Before, only the local copy was cleared while the screen kept showing the account: nothing changed.
      // (The server keeps study days already recorded, so a streak cannot be faked by resetting.)
      latestProfileRef.current = { ...latestProfileRef.current, ...progress };
      await updateDbProfile(progress);
      return;
    }
    // Guests: also clear the saved guest profile, otherwise everything came back on the next visit.
    localStorage.removeItem(user ? LOCAL_STORAGE_KEY : GUEST_STORAGE_KEY);
    setUserProfile(prev => ({ ...DEFAULT_PROFILE, name: prev.name, avatar: prev.avatar, targetLevel: prev.targetLevel }));
  };

  const [selectedMaziiWord, setSelectedMaziiWord] = useState<any>(null);

  function validRouteLevel(value?: string): JLPTLevel | undefined {
    const upper = value?.toUpperCase();
    return upper && ['N5','N4','N3','N2','N1'].includes(upper) ? upper as JLPTLevel : undefined;
  }
  // Wrapper phải có danh tính cố định: nếu khai báo lại mỗi lần App render thì React mount lại màn hình
  // (cuộn làm đổi showScrollTop -> render -> màn Ngữ pháp bị reset/thoát ra). Props mới đọc qua ref.
  const routeCtx = useRef<any>({});
  routeCtx.current = { activeProfile, updateProfile, handleEarnXp, handleStudyXp, handleTabChange, grammarInitialView, grammarInitialLesson };
  const { RoadmapVocabularyWrapper, RoadmapKanjiWrapper, GrammarPracticeRouteWrapper } = useMemo(() => ({
    RoadmapVocabularyWrapper() {
      const { level } = useParams();
      const c = routeCtx.current;
      return <VocabularyPractice userProfile={c.activeProfile} updateProfile={c.updateProfile} onEarnXp={c.handleEarnXp} initialLevel={validRouteLevel(level)} />;
    },
    RoadmapKanjiWrapper() {
      const { level } = useParams();
      const c = routeCtx.current;
      return <KanjiExplorer userProfile={{ ...c.activeProfile, targetLevel:validRouteLevel(level) || c.activeProfile.targetLevel }} updateProfile={c.updateProfile} onEarnXp={c.handleEarnXp} />;
    },
    GrammarPracticeRouteWrapper() {
      const { lessonId, level } = useParams();
      const { search } = useLocation();
      const c = routeCtx.current;
      // /bunpo/3?cap=N3: bài 3 của N3 (không có cap thì số bài ≥ 26 là N4, còn lại N5).
      const routeLevel = validRouteLevel(level) || validRouteLevel(new URLSearchParams(search).get('cap') || undefined);
      const parsedLesson = lessonId ? parseInt(lessonId, 10) : undefined;
      return (
        <GrammarPractice onStudyReward={c.handleStudyXp}
          userProfile={routeLevel ? { ...c.activeProfile, targetLevel:routeLevel } : c.activeProfile}
          updateProfile={c.updateProfile}
          onEarnXp={c.handleEarnXp}
          onNavigateTab={c.handleTabChange}
          initialViewMode={parsedLesson ? 'lesson-detail' : c.grammarInitialView}
          initialLessonNumber={parsedLesson || c.grammarInitialLesson}
          initialLevel={routeLevel}
        />
      );
    },
  }), []);

  const renderRoutes = () => (
    <Routes location={location}>
      {/* 1. Trang chủ: bảng tin + nhật ký */}
      <Route 
        path="/" 
        element={
          <HomePage userProfile={activeProfile} onStudyXp={handleStudyXp} />
        } 
      />

      {/* 2. Ngữ pháp (Bunpo) & Deep link bài học */}
      <Route path="/bunpo" element={<GrammarPracticeRouteWrapper />} />
      <Route path="/bunpo/:lessonId" element={<GrammarPracticeRouteWrapper />} />

      {/* 3. Hán tự (Kanji) & Deep link */}
      <Route 
        path="/kanji" 
        element={
          <KanjiExplorer 
            userProfile={activeProfile} 
            updateProfile={updateProfile} 
            onEarnXp={handleEarnXp} 
          />
        } 
      />
      <Route 
        path="/kanji/:lessonId" 
        element={
          <KanjiExplorer 
            userProfile={activeProfile} 
            updateProfile={updateProfile} 
            onEarnXp={handleEarnXp} 
          />
        } 
      />

      <Route path="/cong-so" element={<Navigate to="/tango" replace />} />
      <Route path="/tu-cua-toi" element={<Navigate to="/so-tay?tab=hoc" replace />} />

      {/* 4. Từ vựng (Tango) & Deep link */}
      <Route 
        path="/tango" 
        element={
          <VocabularyPractice 
            userProfile={activeProfile} 
            updateProfile={updateProfile} 
            onEarnXp={handleEarnXp} 
          />
        } 
      />
      <Route 
        path="/tango/:lessonId" 
        element={
          <VocabularyPractice 
            userProfile={activeProfile} 
            updateProfile={updateProfile} 
            onEarnXp={handleEarnXp} 
          />
        } 
      />

      {/* 5. Compatibility redirects for retired JLPT Listening links */}
      <Route path="/cho" element={<Navigate to="/jlpt" replace />} />
      <Route path="/cho/:examId" element={<Navigate to="/jlpt" replace />} />

      {/* 6. Luyện thi JLPT & Cấp độ JLPT */}
      <Route path="/jlpt" element={<VipGate feature="Đề thi JLPT"><ExamRouteScreen userProfile={activeProfile} updateProfile={updateProfile} onEarnXp={handleEarnXp} /></VipGate>} />
      <Route path="/jlpt/:level" element={<VipGate feature="Đề thi JLPT"><ExamRouteScreen userProfile={activeProfile} updateProfile={updateProfile} onEarnXp={handleEarnXp} /></VipGate>} />
      <Route path="/jlpt/:level/listening" element={<Navigate to="/jlpt" replace />} />
      <Route path="/jlpt/:level/listening/:examId" element={<Navigate to="/jlpt" replace />} />
      <Route path="/jlpt/:level/vocabulary" element={<RoadmapVocabularyWrapper />} />
      <Route path="/jlpt/:level/grammar" element={<GrammarPracticeRouteWrapper />} />
      <Route path="/jlpt/:level/kanji" element={<RoadmapKanjiWrapper />} />
      <Route path="/jlpt/:level/reading" element={<ReadingExam />} />

      {/* 7. Lộ trình học tập: đã gỡ khỏi giao diện, link cũ về trang chủ. Dữ liệu tiến độ (studyRoadmap) vẫn giữ nguyên. */}
      <Route path="/lo-trinh/*" element={<Navigate to="/" replace />} />

      {/* 8. Đọc hiểu & Tin tức */}
      <Route path="/doc-hieu" element={<ReadingExam />} />


      {/* 10. AI Kaiwa Chat */}
      <Route 
        path="/chat-ai" 
        element={<VipGate feature="Kaiwa AI"><JapaneseAiChat onBack={() => handleTabChange('practice')} /></VipGate>} 
      />

      {/* 11. Cộng đồng Kaiwa */}
      <Route path="/cong-dong" element={<VipGate feature="Kaiwa AI"><Kaiwa /></VipGate>} />

      {/* 12. Sổ tay từ vựng (gộp cả phần "Của tôi": tab Học từ của tôi) */}
      <Route path="/so-tay" element={<MyNotebookPage userProfile={activeProfile} updateProfile={updateProfile} onEarnXp={handleEarnXp} onStudyReward={handleStudyXp} />} />

      {/* 13. Thành tựu */}
      <Route 
        path="/thanh-tich" 
        element={
          <AchievementsView
            userProfile={activeProfile}
            updateProfile={updateProfile}
            onStudyReward={handleStudyXp}
            onBack={() => handleTabChange('progress')}
          />
        } 
      />

      {/* 14. Bảng xếp hạng */}
      <Route path="/xep-hang" element={<LeaderboardPage userProfile={activeProfile} onOpenAuth={() => setIsAuthModalOpen(true)} />} />

      {/* 15. Từ điển Jisho */}
      <Route path="/tu-dien" element={<DictionaryLookup />} />
      <Route path="/shadowing" element={<VipGate feature="Shadowing"><ShadowingHub onStudyReward={handleStudyXp} /></VipGate>} />
      <Route path="/nang-cap" element={<UpgradePage onOpenAuth={() => setIsAuthModalOpen(true)} />} />
      <Route path="/nap-tien" element={<TopupPage onOpenAuth={() => setIsAuthModalOpen(true)} />} />
      <Route path="/gioi-thieu" element={<AffiliatePage onOpenAuth={() => setIsAuthModalOpen(true)} />} />
      <Route path="/nghe-chep" element={<DictationPage onStudyReward={handleStudyXp} />} />
      <Route path="/luyen-dich" element={<TranslatePractice userProfile={activeProfile} updateProfile={updateProfile} onStudyReward={handleStudyXp} />} />
      <Route path="/kinh-ngu" element={<KeigoPage userProfile={activeProfile} updateProfile={updateProfile} onEarnXp={handleEarnXp} />} />
      <Route path="/song-o-nhat" element={<Navigate to="/" replace />} />

      {/* Trang Bài học Minna đã gỡ: chuyển về Tango */}
      <Route path="/bai-hoc" element={<Navigate to="/tango" replace />} />

      <Route path="/sach" element={<MyBooks />} />

      {/* 17. Luyện viết */}
      <Route 
        path="/luyen-viet" 
        element={
          <HandwritingPractice
            userProfile={activeProfile}
            updateProfile={updateProfile}
            onEarnXp={handleEarnXp}
          />
        } 
      />

      {/* 18. Tài khoản & Cài đặt */}
      <Route 
        path="/tai-khoan" 
        element={
          <MobileProfileView 
            userProfile={activeProfile} 
            updateProfile={updateProfile} 
            onNavigate={handleTabChange} 
            onOpenAuth={() => setIsAuthModalOpen(true)} 
            onResetProgress={handleResetProgress} 
          />
        } 
      />
      <Route 
        path="/cai-dat" 
        element={
          <MobileProfileView 
            userProfile={activeProfile} 
            updateProfile={updateProfile} 
            onNavigate={handleTabChange} 
            onOpenAuth={() => setIsAuthModalOpen(true)} 
            onResetProgress={handleResetProgress} 
          />
        } 
      />

      {/* 19. Admin (Strict RBAC: Protected by AdminRoute) */}
      <Route 
        path="/admin" 
        element={
          <AdminRoute onRequireLogin={() => setIsAuthModalOpen(true)}>
            <AdminPanel userProfile={activeProfile} />
          </AdminRoute>
        } 
      />

      {/* Canonical Redirects & English Aliases */}
      <Route path="/practice" element={<Navigate to="/" replace />} />
      <Route path="/grammar" element={<Navigate to="/bunpo" replace />} />
      <Route path="/vocabulary" element={<Navigate to="/tango" replace />} />
      <Route path="/listening" element={<Navigate to="/jlpt" replace />} />
      <Route path="/reading" element={<Navigate to="/doc-hieu" replace />} />
      <Route path="/study-books" element={<Navigate to="/" replace />} />
      <Route path="/notebook" element={<Navigate to="/so-tay" replace />} />
      <Route path="/dictionary" element={<Navigate to="/tu-dien" replace />} />
      <Route path="/roadmap" element={<Navigate to="/" replace />} />
      <Route path="/achievements" element={<Navigate to="/thanh-tich" replace />} />
      <Route path="/progress" element={<Navigate to="/" replace />} />
      <Route path="/tien-do" element={<Navigate to="/" replace />} />
      <Route path="/profile" element={<Navigate to="/tai-khoan" replace />} />
      <Route path="/settings" element={<Navigate to="/cai-dat" replace />} />
      <Route path="/japanese-chat" element={<Navigate to="/chat-ai" replace />} />
      <Route path="/kaiwa" element={<Navigate to="/cong-dong" replace />} />
      <Route path="/lessons" element={<Navigate to="/tango" replace />} />
      <Route path="/exam" element={<Navigate to="/jlpt" replace />} />

      {/* 20. 404 Route */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );

  const scrollToTop = () => {
    const mainView = document.getElementById('app-main-view');
    if (mainView) {
      mainView.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <MotionConfig reducedMotion="user"><div id="app-root-container" className="flex h-screen overflow-hidden bg-[#0b1120] text-slate-100">
      {/* Particle explosion layer */}
      {!reducedMotion && <ParticleCelebration ref={celebrationRef} />}

      {/* Left Navigation Sidebar Panel */}
      <Sidebar 
        currentTab={currentTab} 
        setCurrentTab={handleTabChange} 
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
        userProfile={activeProfile}
      />

      {/* Right Side Content Frame Panel */}
      <div id="app-content-panel" className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top Header Dashboard */}
        <Header 
          currentTab={currentTab} 
          userProfile={activeProfile} 
          updateProfile={updateProfile} 
          onResetProgress={handleResetProgress} 
          onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
          onOpenAuth={() => setIsAuthModalOpen(true)}
          todayXp={todayXp}
          onTriggerCelebration={handleTriggerCelebration}
          setCurrentTab={handleTabChange}
        />

        {/* Scrollable Core View Panel Area */}
        <main 
          id="app-main-view" 
          className={`flex-1 bg-transparent ${
            currentTab === 'japanese-chat' 
              ? 'overflow-hidden flex flex-col h-full min-h-0 pb-0' 
              : 'overflow-y-auto pb-28 xl:pb-8'
          }`}
        >
          {/* Screen readers need one page heading; it is dropped (CSS :has) on pages that render their own h1. */}
          <h1 className="app-page-h1 sr-only">{getRoutePageTitle(location.pathname).title}</h1>
          <AnimatePresence mode="sync">
            <motion.div
              key={location.pathname}
              initial={reducedMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, position: 'absolute' } as any}
              transition={{ duration: reducedMotion ? 0 : 0.15, ease: 'easeOut' }}
              className={`w-full ${
                currentTab === 'japanese-chat' 
                  ? 'h-full flex-1 flex flex-col min-h-0 overflow-hidden' 
                  : 'min-h-full flex flex-col'
              }`}
            >
              <Suspense fallback={
                <div className="flex-1 flex flex-col items-center justify-center p-12 min-h-[400px]">
                  <OrbitLoader />
                </div>
              }>
                <AppErrorBoundary key={location.pathname}>
                  {renderRoutes()}
                </AppErrorBoundary>
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
        <div className="poko-buddy-anchor"><OptionalChunk><PokoBuddy currentTab={currentTab} /></OptionalChunk></div>
      </div>

      {isAuthModalOpen && <OptionalChunk><AuthModal isOpen={isAuthModalOpen} onClose={() => setIsAuthModalOpen(false)} /></OptionalChunk>}
      <LearningMotion />
      <OptionalChunk><StreakCelebration /></OptionalChunk>
      <OptionalChunk><LevelUpCelebration /></OptionalChunk>

      {/* Scroll to Top Button */}
      <AnimatePresence>
        {showScrollTop && (
          <motion.button
            key="scroll-to-top"
            id="btn-scroll-to-top"
            initial={{ opacity: 0, scale: 0.8, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.8, y: 20 }}
            onClick={scrollToTop}
            className="fixed bottom-[8.5rem] xl:bottom-[5.5rem] right-4 sm:right-6 z-50 p-3 bg-[#E89A3C] hover:bg-[#D48628] text-white rounded-full active:translate-x-[2px] active:translate-y-[2px] transition-all cursor-pointer flex items-center justify-center group shadow-xl shadow-amber-950/40"
            title="Cuộn lên đầu trang"
          >
            <ArrowUp className="w-5 h-5 transition-transform duration-200 group-hover:-translate-y-0.5" />
          </motion.button>
        )}
      </AnimatePresence>

      <OptionalChunk><SupportChat /></OptionalChunk>
      <Toasts />
      <OptionalChunk><ActivityToasts /></OptionalChunk>
      <OptionalChunk><AnnouncementPopup /></OptionalChunk>
      {dbUser?.giftInbox?.length ? <OptionalChunk><GiftPopup /></OptionalChunk> : null}
      <ScreenRecorderResult />
      <YenShop />
      <RewardBurst />
      <CommandPalette />
      <UpdateAvailableBanner />

      {/* Universal Save to Notebook Modal */}
      <OptionalChunk><SaveToNotebookModal /></OptionalChunk>

      {/* Mazii Word Detail Lookup Modal */}
      {selectedMaziiWord && (
        <OptionalChunk><JlptWordDetailModal
          wordInfo={selectedMaziiWord}
          onClose={() => setSelectedMaziiWord(null)}
          onSaveVocab={(v: any) => {
            const currentSaved = activeProfile.savedVocab || [];
            const targetWord = typeof v === 'string' ? v : v?.word || '';
            if (!currentSaved.some(x => (typeof x === 'string' ? x : x.word) === targetWord)) {
              const itemToSave = typeof v === 'string' ? { word: v } : v;
              updateProfile({ savedVocab: [itemToSave, ...currentSaved] });
            }
          }}
          isSaved={(activeProfile.savedVocab || []).some(x => {
            const currentTarget = typeof selectedMaziiWord === 'string' ? selectedMaziiWord : selectedMaziiWord?.word;
            return (typeof x === 'string' ? x : x.word) === currentTarget;
          })}
        /></OptionalChunk>
      )}

      {/* PWA Install Banner & Modal */}
      <OptionalChunk><PwaInstallPrompt /></OptionalChunk>

      {/* Global Floating Vocabulary & Grammar Notifications */}
      <OptionalChunk><VocabFloatingNotifier onEarnXp={handleEarnXp} /></OptionalChunk>

      {/* Modern Mobile & Tablet Bottom Navigation Bar (Visible on mobile/tablet screens < xl) */}
      <MobileBottomNav
        currentTab={currentTab}
        setCurrentTab={handleTabChange}
        userProfile={activeProfile}
        updateProfile={updateProfile}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        todayXp={todayXp}
        onOpenNotifications={() => window.dispatchEvent(new CustomEvent('open_notification_settings'))}
        onToggleSidebar={() => setIsSidebarOpen(prev => !prev)}
        isSidebarOpen={isSidebarOpen}
      />
    </div></MotionConfig>
  );
}
