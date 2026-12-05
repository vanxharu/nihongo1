import { ReactNode, Suspense, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import OrbitLoader from './ui/OrbitLoader';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { isPublicPath } from '../routes/publicRoutes';

const AuthModal = lazyWithRetry(() => import('./AuthModal'));

/** Chỉ người đã đăng nhập mới thấy nội dung app; khách chỉ thấy màn đăng nhập (trừ vài trang công khai). */
export default function LoginGate({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  const open = !!user || isPublicPath(pathname);
  const loginWall = !open && !loading;
  // A login wall at /tango, /kanji… is the same page under many URLs: keep those out of search results.
  useEffect(() => {
    if (!loginWall || pathname === '/') return;
    const meta = Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex' });
    document.head.appendChild(meta);
    return () => meta.remove();
  }, [loginWall, pathname]);
  if (open) return <>{children}</>;
  const wait = <div className="min-h-screen flex items-center justify-center"><OrbitLoader title="Đang kiểm tra đăng nhập" /></div>;
  if (loading) return wait;
  return (
    <div className="min-h-screen" data-login-gate>
      <Suspense fallback={wait}><AuthModal isOpen required onClose={() => {}} /></Suspense>
    </div>
  );
}
