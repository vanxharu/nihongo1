import { ReactNode, Suspense } from 'react';
import { useAuth } from '../contexts/AuthContext';
import OrbitLoader from './ui/OrbitLoader';
import { lazyWithRetry } from '../utils/lazyWithRetry';

const AuthModal = lazyWithRetry(() => import('./AuthModal'));

/** Chỉ người đã đăng nhập mới thấy nội dung app; khách chỉ thấy màn đăng nhập. */
export default function LoginGate({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (user) return <>{children}</>;
  const wait = <div className="min-h-screen flex items-center justify-center"><OrbitLoader title="Đang kiểm tra đăng nhập" /></div>;
  if (loading) return wait;
  return (
    <div className="min-h-screen" data-login-gate>
      <Suspense fallback={wait}><AuthModal isOpen required onClose={() => {}} /></Suspense>
    </div>
  );
}
