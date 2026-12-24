import { connectCloudLearning, stopCloudLearning } from '../utils/cloudLearningState';
import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  User,
  onAuthStateChanged,
  updateProfile as firebaseUpdateProfile
} from 'firebase/auth';
import { useLocation, useNavigate } from 'react-router-dom';
import { isBlankImage } from '../utils/blankImage';
import { auth } from '../lib/firebase';
import { toast } from '../components/ui/Toasts';
import { addPending, clearPending, donePending, failedPart, hasFailed, markFailed, mergeSaves, pendingPatch, pendingSaves, retryable, saveIds } from '../utils/pendingProfile';
import { UserProfile } from '../types';

import { vnDate } from '../utils/streak';
export const getAuthPlatform = (): 'pwa' | 'mobile' | 'desktop' => {
  if (typeof window === 'undefined') return 'desktop';
  const isPwa = window.matchMedia?.('(display-mode: standalone)')?.matches || (window.navigator as any)?.standalone === true;
  if (isPwa) return 'pwa';
  const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  if (isMobile) return 'mobile';
  return 'desktop';
};

export type AuthStatus = 
  | 'AUTH_INITIALIZING' 
  | 'AUTHENTICATING' 
  | 'AUTHENTICATED' 
  | 'UNAUTHENTICATED' 
  | 'AUTH_ERROR'
  | 'INITIALIZING'
  | 'ERROR';

export interface AuthErrorInfo {
  code: string;
  message: string;
}

interface AuthContextType {
  user: User | null;
  dbUser: UserProfile | null;
  token: string | null;
  loading: boolean;
  authStatus: AuthStatus;
  lastAuthError: AuthErrorInfo | null;
  clearAuthError: () => void;
  login: (identifier: string, pass: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  register: (email: string, pass: string, displayName?: string, username?: string) => Promise<void>;
  logout: () => Promise<void>;
  syncProfile: () => Promise<void>;
  updateDbProfile: (updatedFields: Partial<UserProfile>) => Promise<UserProfile | null>;
  /** Mua món trong cửa hàng Yên (hoặc mặc/tháo khi có equip); trả về lỗi, null nếu xong. */
  shop: (item: string, equip?: string, pay?: 'xp' | 'yen', requestId?: string) => Promise<string | null>;
  /** Gọi API ví / VIP (có token); trả về dữ liệu, cập nhật số dư và VIP khi server gửi user. */
  billing: (path: string, body?: unknown) => Promise<any>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

const LOCAL_STORAGE_KEY = 'nhai_kanji_user_profile_v1';
// Chưa có ảnh, hoặc ảnh mặc định cũ (🦊 tài khoản mới, 🐕 hồ sơ khách) = chưa chọn ảnh riêng → dùng ảnh tài khoản Google.
export const isDefaultAvatar = (a?: string | null) => !a || a === '🦊' || a === '🐕';
// Ảnh hiện tại của tài khoản Google nằm ở providerData (Firebase cập nhật mỗi lần đăng nhập); user.photoURL giữ ảnh lúc
// tạo tài khoản nên có thể là link cũ đã chết (đổi ảnh Google), hoặc rỗng khi tạo bằng mật khẩu rồi mới liên kết Google.
const googlePhoto = (u?: User | null) => u?.providerData.find(p => p.providerId === 'google.com' && p.photoURL)?.photoURL || u?.photoURL || u?.providerData.find(p => p.photoURL)?.photoURL || '';
const isGoogleHosted = (a?: string | null) => !!a && /^https:\/\/[^/]*googleusercontent\.com\//.test(a);
/** Ảnh hiển thị: ảnh người dùng tự chọn giữ nguyên; ảnh mặc định hoặc link ảnh Google cũ → ảnh Google hiện tại. */
export const accountAvatar = (a: string | null | undefined, u?: User | null) => {
  const fresh = googlePhoto(u);
  return isDefaultAvatar(a) || (isGoogleHosted(a) && fresh && fresh !== a) ? fresh || '' : a!;
};

const REF_STORAGE_KEY = 'nihongo_ref_code';

export function AuthProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();

  const [user, setUser] = useState<User | null>(null);
  const [dbUser, setDbUser] = useState<UserProfile | null>(() => {
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        // CRITICAL SECURITY: Never trust cached role from localStorage for admin privileges before server verification!
        return {
          ...parsed,
          role: 'user'
        };
      }
    } catch (e) {
      console.warn("Could not load initial user profile from localStorage:", e);
    }
    return null;
  });
  const dbUserRef = useRef(dbUser);
  dbUserRef.current = dbUser;
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authStatus, setAuthStatus] = useState<AuthStatus>('AUTH_INITIALIZING');
  const [lastAuthError, setLastAuthError] = useState<AuthErrorInfo | null>(null);

  const clearAuthError = () => setLastAuthError(null);

  const checkAndApplyRedirect = (userRole?: string) => {
    try {
      const savedUrl = sessionStorage.getItem('jpstudy_redirect_after_login') || sessionStorage.getItem('auth_return_url');
      if (savedUrl) {
        sessionStorage.removeItem('jpstudy_redirect_after_login');
        sessionStorage.removeItem('auth_return_url');
        // Validate internal route strictly (must start with single '/', not '//')
        if (savedUrl.startsWith('/') && !savedUrl.startsWith('//')) {
          if (savedUrl.startsWith('/admin')) {
            if (userRole === 'admin') {
              navigate(savedUrl, { replace: true });
            } else {
              navigate('/', { replace: true });
            }
          } else {
            navigate(savedUrl, { replace: true });
          }
        }
      }
    } catch (e) {
      console.warn('Could not process redirect after login:', e);
    }
  };

  // Helper to parse the DB user response safely
  // A single corrupted column must not break the whole profile sync.
const safeJson = (value: unknown, fallback: any) => {
  if (typeof value !== 'string') return value ?? fallback;
  try { return JSON.parse(value); } catch { return fallback; }
};

const parseDbUser = (dbData: any): UserProfile => {
    const parsed: UserProfile = {
      uid: dbData.uid || undefined,
      email: dbData.email || undefined,
      username: dbData.username || undefined,
      name: dbData.name || 'Học viên JLPT',
      // Chưa chọn ảnh riêng → ảnh tài khoản Google (server không lưu ảnh này, nên mọi lần đọc lại hồ sơ đều phải gắn lại).
      avatar: dbData.uid && dbData.uid === auth.currentUser?.uid ? accountAvatar(dbData.avatar, auth.currentUser) : isDefaultAvatar(dbData.avatar) ? '' : dbData.avatar,
      targetLevel: (dbData.targetLevel || dbData.target_level || 'N4') as any,
      xp: dbData.xp !== null && dbData.xp !== undefined ? dbData.xp : 0,
      streak: dbData.streak !== null && dbData.streak !== undefined ? dbData.streak : 0,
      coins: dbData.coins !== null && dbData.coins !== undefined ? dbData.coins : 0,
      hints: Number(dbData.hints) || 0,
      streakFreezes: Number(dbData.streakFreezes) || 0,
      ownedItems: Array.isArray(dbData.ownedItems) ? dbData.ownedItems : [],
      giftInbox: Array.isArray(dbData.giftInbox) ? dbData.giftInbox : [],
      equipped: dbData.equipped && typeof dbData.equipped === 'object' ? dbData.equipped : {},
      lastActiveDate: dbData.lastActiveDate || dbData.last_active_date || undefined,
      studyDays: safeJson(dbData.studyDays, []),
      completedLessons: safeJson(dbData.completedLessons, []),
      vocabStatus: safeJson(dbData.vocabStatus, {}),
      myWords: safeJson(dbData.myWords, []),
      grammarStatus: safeJson(dbData.grammarStatus, {}),
      kanjiStatus: safeJson(dbData.kanjiStatus, {}),
      dailyTestResults: safeJson(dbData.dailyTestResults, []),
      studyRoadmap: dbData.studyRoadmap,
      studyTrack: dbData.studyTrack === 'business' ? 'business' : undefined,
      dailyReviewCount: Number(dbData.dailyReviewCount) || undefined,
      sentenceSrs: safeJson(dbData.sentenceSrs, undefined),
      shadowingStats: dbData.shadowingStats,
      unlockedBadges: dbData.unlockedBadges,
      rankBadges: Array.isArray(dbData.rankBadges) ? dbData.rankBadges : [],
      challengeBadges: Array.isArray(dbData.challengeBadges) ? dbData.challengeBadges : [],
      savedWords: dbData.savedWords,
      savedVocab: dbData.savedVocab,
      lastPosition: safeJson(dbData.lastPosition, undefined),
      notificationSettings: safeJson(dbData.notificationSettings || dbData.notification_settings, undefined),
      role: dbData.role || 'user',
      isVip: dbData.isVip === true,
      vipUntil: dbData.vipUntil || undefined,
      emailOptOut: dbData.emailOptOut === true,
      hideActivity: dbData.hideActivity === true
    };

    if (parsed.notificationSettings) {
      try {
        localStorage.setItem('jpstudy_reminder_settings', JSON.stringify(parsed.notificationSettings));
      } catch (e) {
        console.warn('Failed to sync notification settings to localStorage:', e);
      }
    }

    return parsed;
  };

  const shop = async (item: string, equip?: string, pay: 'xp' | 'yen' = 'xp', requestId?: string): Promise<string | null> => {
    if (!auth.currentUser) return 'Đăng nhập để dùng cửa hàng.';
    try {
      const idToken = await auth.currentUser.getIdToken();
      const r = await fetch('/api/user/shop/buy', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` }, body: JSON.stringify({ item, equip, pay, requestId }) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok || !data.user) return data.error || 'Không mua được, thử lại sau.';
      const { coins, xp, hints, streakFreezes, ownedItems, equipped } = parseDbUser(data.user);
      ++profileSeqRef.current; // một lần lưu hồ sơ cũ hơn không được ghi đè số dư mới
      setDbUser(prev => { if (!prev) return prev; const next = { ...prev, coins, xp, hints, streakFreezes, ownedItems, equipped }; localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next)); return next; });
      return null;
    } catch { return 'Mất kết nối, thử lại sau.'; }
  };

  const syncProfile = async () => {
    if(!auth.currentUser)return;
    chosenTargetRef.current=undefined;
    const parsed=await loadOrCreateProfile(auth.currentUser);setDbUser(parsed);localStorage.setItem(LOCAL_STORAGE_KEY,JSON.stringify(parsed));
  };

  // Only the newest save may overwrite state; an older, slower response would revert fields (e.g. targetLevel back to N4).
  const profileSeqRef = useRef(0);
  // Latest target level the user picked; a concurrent save's response may carry a stale value from before it was written.
  const chosenTargetRef = useRef<string | undefined>(undefined);
  // Lần lưu chưa tới được máy chủ vẫn nằm trong máy (addPending); loadProfile gửi lại khi có mạng / mở app.
  const keepForLater = (uid: string | undefined, id: string | undefined) => {
    if (!uid || !id) return;
    const first = !hasFailed(uid);
    markFailed(uid, id);
    if (first) toast('Chưa lưu được lên máy chủ. Kết quả học được giữ trên máy và sẽ gửi lại khi có mạng.');
  };
  // Gửi lần lượt: hai lần lưu song song có thể tới máy chủ ngược thứ tự, và trả lời của lần sau thiếu phần của lần trước
  // (vd. EXP về sau làm mất đánh dấu SRS vừa ghi, rồi bản thiếu đó lại được lưu đè lên).
  const saveChainRef = useRef<Promise<unknown>>(Promise.resolve());
  const inTurn = <T,>(job: () => Promise<T>): Promise<T> => {
    const done = saveChainRef.current.then(job);
    saveChainRef.current = done.catch(() => {}); // một lần hỏng không chặn các lần sau
    return done;
  };
  const updateDbProfileWithToken = async (activeToken: string | null, updatedFields: Partial<UserProfile>): Promise<UserProfile | null> => {
    const seq = ++profileSeqRef.current;
    if (updatedFields.targetLevel) chosenTargetRef.current = updatedFields.targetLevel;
    // Optimistically update local state first
    let optimisticProfile: UserProfile | null = null;
    const before = dbUserRef.current;
    const uid = auth.currentUser?.uid;
    // Đặt lại tiến độ (xp không kèm xpGain) bỏ luôn phần đang chờ gửi.
    if (updatedFields.xp !== undefined && updatedFields.xpGain === undefined && uid) clearPending(uid);
    const saveId = uid ? addPending(uid, failedPart(before, updatedFields)) : undefined;
    setDbUser((prev) => {
      if (!prev) return null;
      const { xpGain: _gain, ...fields } = updatedFields;
      optimisticProfile = { ...prev, ...fields };
      try {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(optimisticProfile));
      } catch (e) {
        // ignore
      }
      return optimisticProfile;
    });

    const send = async () => { try {
      if (!activeToken) throw new Error('Không lấy được phiên đăng nhập (mất mạng).');
      // Create request payload
      const payload: any = { ...updatedFields, ...(saveId && { saves: [{ id: saveId, xpGain: updatedFields.xpGain || 0 }] }) };
      
      const response = await fetch('/api/user/profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${activeToken}`
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30000) // một yêu cầu treo không được chặn các lần lưu sau
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success && data.user) {
          const server = parseDbUser(data.user);
          if (uid && saveId) donePending(uid, [saveId]);
          if (uid && hasFailed(uid)) setTimeout(() => void syncProfile().catch(() => {}), 0);
          // Số dư Yên, EXP và lượt Gợi ý luôn lấy theo máy chủ (máy chủ cộng thưởng mốc, trừ khi mua gợi ý).
          const { xpGain: _gain, ...fields } = updatedFields;
          const parsed = { ...server, ...(chosenTargetRef.current && { targetLevel: chosenTargetRef.current as any }), ...fields, coins: server.coins, xp: server.xp, hints: server.hints };
          if (seq !== profileSeqRef.current || auth.currentUser?.uid !== uid) return parsed; // đã đăng xuất / đổi tài khoản thì không dựng lại hồ sơ cũ
          setDbUser(parsed);
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(parsed));
          return parsed;
        }
        throw new Error('Máy chủ trả lời không đọc được.');
      } else if (retryable(response.status)) keepForLater(uid, saveId);
      else if (uid && saveId) donePending(uid, [saveId]);
    } catch (error) {
      console.warn('Error updating profile on server, saved locally:', error);
      keepForLater(uid, saveId);
    }
    return undefined; };
    const saved = await inTurn(send);
    if (saved) return saved;
    if (updatedFields.studyRoadmap !== undefined) throw new Error('Chưa đồng bộ được lộ trình lên máy chủ.');
    return optimisticProfile;
  };

  const updateDbProfile = async (updatedFields: Partial<UserProfile>): Promise<UserProfile | null> => {
    if (!user) return null;
    const activeToken = await user.getIdToken().catch(() => null); // mất mạng khi token hết hạn: vẫn giữ tiến độ trên máy
    if (activeToken && activeToken !== token) {
      setToken(activeToken);
    }
    return updateDbProfileWithToken(activeToken, updatedFields);
  };

  const loginWithGoogle = async () => {
    clearAuthError();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const started = Date.now();
    try {
      const cred = await signInWithPopup(auth, provider);
      reportLogin(cred.user);
    } catch (err: any) {
      // Popup blocked, or closed within 3s (browsers that cut the popup<->page channel): full-page redirect instead.
      if (err?.code === 'auth/popup-blocked' || (err?.code === 'auth/popup-closed-by-user' && Date.now() - started < 3000)) {
        try { sessionStorage.setItem('auth_return_url', location.pathname + location.search); } catch { /* ignore */ }
        await signInWithRedirect(auth, provider);
        return;
      }
      throw err;
    }
  };

  const billing = async (path: string, body?: unknown): Promise<any> => {
    if (!auth.currentUser) return { success: false, error: 'Hãy đăng nhập trước.' };
    try {
      const idToken = await auth.currentUser.getIdToken();
      const r = await fetch(path, { method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` }, ...(body !== undefined && { body: JSON.stringify(body) }) });
      const data = await r.json().catch(() => ({ success: false, error: 'Máy chủ không phản hồi.' }));
      if (data?.user) {
        const { coins, isVip, vipUntil } = parseDbUser(data.user);
        ++profileSeqRef.current;
        setDbUser(prev => { if (!prev) return prev; const next = { ...prev, coins, isVip, vipUntil }; localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next)); return next; });
      }
      return r.ok ? data : { ...data, success: false };
    } catch { return { success: false, error: 'Không kết nối được máy chủ.' }; }
  };
  // Báo server vừa đăng nhập: mail chào mừng lần đầu, cảnh báo khi thiết bị lạ. Không chặn đăng nhập nếu lỗi.
  const reportLogin = (u: User) => { void u.getIdToken().then(t => fetch('/api/user/login-event', { method: 'POST', headers: { Authorization: `Bearer ${t}` } })).catch(() => {}); };

  const login = async (identifier: string, pass: string) => {
    setLoading(true);
    setAuthStatus('AUTHENTICATING');
    clearAuthError();
    try {
      let effectiveEmail = (identifier || '').trim();
      
      // If user entered a username (does not contain @), resolve to account email
      if (!effectiveEmail.includes('@')) {
        const resolveRes = await fetch('/api/auth/resolve-identifier', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          // The server only returns the account email when the password is correct.
          body: JSON.stringify({ identifier: effectiveEmail, password: pass })
        });
        const resolveData = await resolveRes.json().catch(() => ({}));
        if (resolveRes.ok && resolveData.success && resolveData.email) {
          effectiveEmail = resolveData.email;
        } else {
          const err: any = new Error(resolveData.error || 'Sai tên đăng nhập hoặc mật khẩu.');
          err.code = resolveRes.status === 429 ? 'auth/too-many-requests'
            : resolveRes.status === 401 ? 'auth/invalid-credential' : 'auth/login-failed';
          throw err;
        }
      }

      const userCredential = await signInWithEmailAndPassword(auth, effectiveEmail, pass);
      if (userCredential && userCredential.user) {
        const idToken = await userCredential.user.getIdToken();
        setToken(idToken);
        const parsed=await loadOrCreateProfile(userCredential.user);
        setDbUser(parsed);localStorage.setItem(LOCAL_STORAGE_KEY,JSON.stringify(parsed));checkAndApplyRedirect(parsed.role);
        reportLogin(userCredential.user);
      }
      setAuthStatus('AUTHENTICATED');
    } catch (err: any) {
      setAuthStatus('ERROR');
      setLastAuthError({
        code: err?.code || 'auth/login-failed',
        message: err?.message || 'Đăng nhập không thành công.'
      });
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const register = async (email: string, pass: string, displayName?: string, username?: string) => {
    setLoading(true);
    setAuthStatus('AUTHENTICATING');
    clearAuthError();
    try {
      const userCredential = await createUserWithEmailAndPassword(auth, email, pass);
      const chosenName = displayName || username || email.split('@')[0];
      if (userCredential && userCredential.user) {
        await firebaseUpdateProfile(userCredential.user, {
          displayName: chosenName
        });
      }
      if (userCredential && userCredential.user) {
        const idToken = await userCredential.user.getIdToken();
        setToken(idToken);

        // Update profile in DB with chosen username and name
        const cleanUsername = username ? username.toLowerCase().trim().replace(/[^a-z0-9_]/g, '') : undefined;
        try {
          await fetch('/api/user/profile', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${idToken}`
            },
            body: JSON.stringify({
              name: chosenName,
              username: cleanUsername
            })
          });
        } catch (profileErr) {
          console.warn('Could not save username on registration:', profileErr);
        }

        const parsed=await loadOrCreateProfile(userCredential.user);
        setDbUser(parsed);localStorage.setItem(LOCAL_STORAGE_KEY,JSON.stringify(parsed));checkAndApplyRedirect(parsed.role);
        reportLogin(userCredential.user);
      }
      setAuthStatus('AUTHENTICATED');
    } catch (err: any) {
      setAuthStatus('ERROR');
      setLastAuthError({
        code: err?.code || 'auth/register-failed',
        message: err?.message || 'Đăng ký không thành công.'
      });
      throw err;
    } finally {
      setLoading(false);
    }
  };

  // Helper to load existing profile or create a default one for a verified Firebase user
  const profileLoadingRef=useRef<{uid:string;promise:Promise<UserProfile>}|null>(null);
  const loadOrCreateProfile=(firebaseUser:User):Promise<UserProfile>=>{
    if(profileLoadingRef.current?.uid===firebaseUser.uid)return profileLoadingRef.current.promise;
    const promise=loadProfile(firebaseUser).finally(()=>{if(profileLoadingRef.current?.promise===promise)profileLoadingRef.current=null;});
    profileLoadingRef.current={uid:firebaseUser.uid,promise};return promise;
  };
  const loadProfile = async (firebaseUser: User): Promise<UserProfile> => {
    let profileBeforeSync:any=null;try{profileBeforeSync=JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY)||'null');}catch{}
    // 1. Base profile from Firebase user info
    const defaultProfile: UserProfile = {
      name: firebaseUser.displayName || (firebaseUser.email ? firebaseUser.email.split('@')[0] : 'Học viên JLPT'),
      avatar: googlePhoto(firebaseUser),
      targetLevel: 'N4',
      xp: 0,
      streak: 1,
      coins: 0,
      lastActiveDate: vnDate(),
      studyDays: [], // a study day is a day with XP; a new account has none yet
      completedLessons: [],
      vocabStatus: {},
      grammarStatus: {},
      kanjiStatus: {},
      dailyTestResults: [],
      role: 'user'
    };

    // 2. Fetch and synchronize profile with server database
    try {
      const idToken = await firebaseUser.getIdToken();
      setToken(idToken);
      const syncResponse = await fetch('/api/user/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        },
        signal: AbortSignal.timeout(8000) // a hung server must not keep the header on "Đang kiểm tra..." forever
      });
      const contentType = syncResponse.headers.get('content-type') || '';
      if (syncResponse.ok && contentType.includes('application/json')) {
        const syncData = await syncResponse.json();
        if(syncData.success && syncData.user?.profileMigrationVersion===0){
          const cached=profileBeforeSync;
          const profile=cached&&(!cached.uid||cached.uid===firebaseUser.uid)?{...cached,avatar:isDefaultAvatar(cached.avatar)?undefined:cached.avatar}:{}; // ảnh mặc định của hồ sơ khách không được đè ảnh Google đã lưu
          const migration=await fetch('/api/user/import-browser',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${idToken}`},body:JSON.stringify({profile})});
          if(!migration.ok)throw new Error('Không nhập được tiến độ cũ lên Firebase.');
          const imported=await migration.json();syncData.user=imported.user;
        }
        // Đồng bộ dữ liệu học (tải/đẩy nhiều phần) chạy nền: không bắt màn đăng nhập chờ; xong sẽ phát 'learning-cloud-restored' để app nạp lại.
        void connectCloudLearning(firebaseUser).catch(e => console.warn('[AUTH] Cloud learning sync failed:', e));
        if (syncData.success && syncData.user) {
          let parsed = parseDbUser(syncData.user);
          const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` };
          if (pendingSaves(firebaseUser.uid).length) parsed = await inTurn(async () => {
            // Tới lượt mới đọc lại hồ sơ: lần lưu xếp trước có thể vừa ghi thêm, bản đọc cũ sẽ đè mất.
            const left = pendingSaves(firebaseUser.uid);
            if (!left.length) return parsed;
            const post = (path: string, body: unknown) => fetch(path, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
            const latest = await post('/api/user/sync', {}).then(r => r.ok ? r.json() : null).catch(() => null);
            if (!latest?.user) return parsed;
            const saved = await post('/api/user/profile', { ...pendingPatch(parseDbUser(latest.user), mergeSaves(left)), saves: saveIds(left) }).catch(() => null);
            const data = saved?.ok ? await saved.json().catch(() => null) : null;
            if (data?.user || (saved && !saved.ok && !retryable(saved.status))) donePending(firebaseUser.uid, left.map(s => s.id));
            return parseDbUser(data?.user || latest.user);
          });
          // Chưa chọn ảnh riêng, hoặc link ảnh Google đã cũ → dùng ảnh hiện tại của tài khoản mail.
          // Ảnh nhúng trống (cắt ảnh lỗi trước đây) cũng thay bằng ảnh Google.
          const blank = typeof syncData.user.avatar === 'string' && syncData.user.avatar.startsWith('data:image/') && !!googlePhoto(firebaseUser) && await isBlankImage(syncData.user.avatar);
          const fresh = blank ? googlePhoto(firebaseUser) : accountAvatar(syncData.user.avatar, firebaseUser);
          if (fresh && (fresh !== syncData.user.avatar || isGoogleHosted(fresh))) {
            parsed.avatar = fresh;
            // Lưu lên hồ sơ: máy chủ chép ảnh Google thành ảnh nhúng (link Google có thể bị trình duyệt chặn hoặc hết hạn).
            try {
              const saved = await fetch('/api/user/profile', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` }, body: JSON.stringify({ avatar: fresh }), signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.json() : null);
              if (typeof saved?.user?.avatar === 'string' && saved.user.avatar.startsWith('data:image/')) parsed.avatar = saved.user.avatar;
            } catch { /* giữ link Google */ }
          }
          // Phần còn đang chờ (vừa học trong lúc tải, hoặc gửi lại chưa được) vẫn phải hiện, và lần lưu sau dựa trên nó.
          const waiting = pendingSaves(firebaseUser.uid);
          if (waiting.length) {
            const { xpGain = 0, ...fields } = pendingPatch(parsed, mergeSaves(waiting));
            parsed = { ...parsed, ...fields, xp: parsed.xp + xpGain };
          }
          localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(parsed));
          console.log('[AUTH] Profile: LOADED');
          return parsed;
        }
      }
    } catch (syncErr) {
      console.warn('[AUTH] Notice while syncing profile with database:', syncErr);
    }

    // 3. Fallback to cached profile if present and valid
    try {
      const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.uid===firebaseUser.uid && parsed.name && parsed.name !== 'Học viên JLPT') {
          console.log('[AUTH] Profile: LOADED');
          return {
            ...parsed,
            avatar: accountAvatar(parsed.avatar, firebaseUser) || parsed.avatar,
            role: 'user',
            stale: true // chưa đồng bộ được: đừng trừ lượt đóng băng / báo mất chuỗi theo bản này
          } as UserProfile;
        }
      }
    } catch (e) {
      // ignore
    }

    console.log('[AUTH] Profile: CREATED');
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(defaultProfile));
    return defaultProfile;
  };

  const logout = async () => {
    await stopCloudLearning();
    setLoading(true);
    try {
      try {
        await signOut(auth);
      } catch (e) {
        // ignore
      }
      setUser(null);
      setDbUser(null);
      setToken(null);
      setAuthStatus('UNAUTHENTICATED');
      setLastAuthError(null);
      localStorage.removeItem(LOCAL_STORAGE_KEY);
      localStorage.removeItem('jpstudy_app_session_v1');
    } finally {
      setLoading(false);
    }
  };

  // Integrated Auth Lifecycle (Pure Firebase onAuthStateChanged)
  useEffect(() => {
    let isMounted = true;
    setAuthStatus('INITIALIZING');

    getRedirectResult(auth).then(r => { if (r?.user) reportLogin(r.user); }).catch((e) => {
      console.error('[AUTH] Redirect sign-in failed:', e?.code, e?.message);
      if (isMounted) setLastAuthError({ code: e?.code || 'auth/redirect-failed', message: 'Đăng nhập Google thất bại.' });
    });
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!isMounted) return;

      if (currentUser) {
        setUser(currentUser);
        setLastAuthError(null);
        // Đã có hồ sơ lưu máy của đúng tài khoản → vào app ngay, đồng bộ server chạy nền rồi cập nhật.
        try {
          const c = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || 'null');
          if (c && c.uid === currentUser.uid && c.name && c.name !== 'Học viên JLPT' && isMounted) {
            setDbUser({ ...c, avatar: accountAvatar(c.avatar, currentUser), role: c.role === 'admin' ? 'admin' : 'user', roleUnverified: true }); // vai trò lưu máy chỉ để hiện menu ngay; trang /admin (AdminRoute) vẫn chờ server xác nhận, API admin chặn ở máy chủ
            setAuthStatus('AUTHENTICATED');
            setLoading(false);
          }
        } catch { /* no cache */ }
        try {
          const profile = await loadOrCreateProfile(currentUser);
          if (isMounted) {
            setDbUser(profile);
            setAuthStatus('AUTHENTICATED');
            setLoading(false);
            console.log('[AUTH] Authentication: COMPLETE');
            checkAndApplyRedirect(profile.role);
          }
        } catch (profileErr) {
          console.error('[AUTH] Error loading profile:', profileErr);
          if (isMounted) {
            setDbUser(prev => prev && { ...prev, roleUnverified: undefined });
            setAuthStatus('AUTHENTICATED');
            setLoading(false);
          }
        }
      } else {
        // Drop any legacy unsigned app session left by the removed quick-login.
        try {
          localStorage.removeItem('jpstudy_app_session_v1');
        } catch {
          // ignore
        }

        setDbUser(null);
        setToken(null);
        setUser(null);
        setAuthStatus('UNAUTHENTICATED');
        setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  // Link giới thiệu (?ref=MÃ trên bất kỳ trang nào): nhớ mã 30 ngày đến khi đăng nhập, rồi gắn người giới thiệu.
  // Server chỉ nhận với tài khoản mới (tạo trong 7 ngày, chưa từng có VIP / thanh toán); lỗi thì bỏ mã, mất mạng thì thử lại lần sau.
  useEffect(() => {
    const ref = new URLSearchParams(location.search).get('ref');
    if (ref && /^[A-Za-z0-9]{4,12}$/.test(ref)) { try { localStorage.setItem(REF_STORAGE_KEY, JSON.stringify({ code: ref.toUpperCase(), at: Date.now() })); } catch { /* ignore */ } }
  }, [location.search]);
  useEffect(() => {
    if (!user || !dbUser?.uid) return;
    let saved: { code?: string; at?: number } | null = null;
    try { saved = JSON.parse(localStorage.getItem(REF_STORAGE_KEY) || 'null'); } catch { /* ignore */ }
    if (!saved?.code) return;
    const drop = () => { try { localStorage.removeItem(REF_STORAGE_KEY); } catch { /* ignore */ } };
    if (!saved.at || Date.now() - saved.at > 30 * 86_400_000) return drop();
    void billing('/api/affiliate/attach', { code: saved.code }).then(r => {
      if (r.success || !/^Không (kết nối|gắn)/.test(String(r.error || ''))) drop();
    });
  }, [user?.uid, dbUser?.uid, location.search]);

  // Proactively check ID token every 15 minutes if there is an active user
  useEffect(() => {
    if (!user) return;

    const interval = setInterval(async () => {
      try {
        if (typeof navigator !== 'undefined' && !navigator.onLine) return;
        const freshToken = await user.getIdToken(false);
        if (freshToken) {
          setToken(freshToken);
        }
      } catch (err: any) {
        // Network errors or offline states are transient; Firebase automatically retries when online
        console.warn("Soft token check encountered network issue (will retry automatically):", err?.message || err);
      }
    }, 15 * 60 * 1000); // 15 minutes

    return () => clearInterval(interval);
  }, [user]);

  // Có mạng lại: gửi phần tiến độ còn chờ.
  useEffect(() => {
    if (!user) return;
    const on = () => { if (hasFailed(user.uid)) void syncProfile().catch(() => {}); };
    window.addEventListener('online', on);
    return () => window.removeEventListener('online', on);
  }, [user]);

  // Check token on tab focus/visibility change (throttled, non-blocking)
  useEffect(() => {
    if (!user) return;

    let lastCheckTime = Date.now();

    const handleVisibilityChange = async () => {
      if (document.visibilityState === 'visible') {
        const now = Date.now();
        // Throttle check: Firebase tokens last 1 hour, so checking at most once every 5 minutes on tab focus is plenty
        if (now - lastCheckTime < 5 * 60 * 1000) {
          return;
        }
        lastCheckTime = now;

        // Skip if browser is currently offline or waking from sleep without network connectivity
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          return;
        }

        try {
          // Use getIdToken(false) to return the valid cached token or refresh only if needed
          const freshToken = await user.getIdToken(false);
          if (freshToken) {
            setToken(freshToken);
          }
        } catch (err: any) {
          // Softly warn on network errors (e.g. auth/network-request-failed) rather than logging an error
          console.warn("Could not refresh token on tab focus (will retry when network is ready):", err?.message || err);
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [user]);

  return (
    <AuthContext.Provider value={{
      user,
      dbUser,
      token,
      loading,
      authStatus,
      lastAuthError,
      clearAuthError,
      login,
      loginWithGoogle,
      register,
      logout,
      syncProfile,
      updateDbProfile,
      shop,
      billing
    }}>
      {children}
    </AuthContext.Provider>
  );
}
