import { ReactNode, useCallback, useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { poseUrl } from '../data/announcements';
import { type MaintenanceState, durationText, maintenanceState, vnWhen } from '../data/maintenance';
import './maintenance.css';

type Info = { state: MaintenanceState; startsAt: string; endsAt: string; message?: string };

/** Hỏi máy chủ lịch bảo trì: lúc mở app, mỗi phút, và khi quay lại tab. Giờ tính theo đồng hồ máy chủ (lệch giờ máy không sao). */
function useMaintenance() {
  const [info, setInfo] = useState<Info | null>(null);
  const [offset, setOffset] = useState(0);
  const [, setTick] = useState(0);
  const load = useCallback(async () => {
    try {
      const r = await fetch('/api/maintenance', { cache: 'no-store' });
      const d = await r.json();
      if (!d?.success) return;
      setInfo(d.maintenance || null);
      const server = Date.parse(d.now || '');
      if (Number.isFinite(server)) setOffset(server - Date.now());
    } catch { /* mạng lỗi: giữ trạng thái cũ */ }
  }, []);
  useEffect(() => {
    void load();
    const poll = setInterval(() => void load(), 60_000);
    const onVisible = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(poll); document.removeEventListener('visibilitychange', onVisible); };
  }, [load]);
  // Có lịch bảo trì thì đếm từng giây (đổi trạng thái đúng giờ, đồng hồ đếm ngược chạy).
  useEffect(() => {
    if (!info) return;
    const near = Date.parse(info.startsAt) - (Date.now() + offset) < 24 * 3_600_000;
    const t = setInterval(() => setTick(n => n + 1), near ? 1000 : 60_000);
    return () => clearInterval(t);
  }, [info, offset]);
  const now = new Date(Date.now() + offset);
  const state = info ? maintenanceState({ on: true, startsAt: info.startsAt, endsAt: info.endsAt }, now) : 'off';
  return { info, state, now, reload: load };
}

function MaintenanceScreen({ info, now, onRetry, onAdminLogin }: { info: Info; now: Date; onRetry: () => void; onAdminLogin?: () => void }) {
  const start = Date.parse(info.startsAt), end = Date.parse(info.endsAt);
  const done = Math.min(100, Math.max(3, ((now.getTime() - start) / Math.max(1, end - start)) * 100));
  return (
    <main className="maint-screen" role="main" aria-labelledby="maint-title">
      <div className="maint-card">
        <div className="maint-poko" aria-hidden="true">
          <span className="maint-z maint-z1">z</span><span className="maint-z maint-z2">z</span><span className="maint-z maint-z3">Z</span>
          <img src={poseUrl('flat')} alt="" width={180} height={180} />
          <span className="maint-wrench">🔧</span>
        </div>
        <p className="maint-kicker">BẢO TRÌ · メンテナンス中</p>
        <h1 id="maint-title">Poko đang nâng cấp app một chút</h1>
        <p className="maint-lead">App tạm đóng để bảo trì. Tiến độ học của bạn vẫn được giữ nguyên, quay lại sau ít phút nhé!</p>
        {info.message && <p className="maint-note">{info.message}</p>}
        <div className="maint-eta">
          <div className="maint-eta-row"><span>Dự kiến mở lại</span><b>{vnWhen(info.endsAt, now)}</b></div>
          <div className="maint-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(done)} aria-label="Tiến độ bảo trì"><span style={{ width: `${done}%` }} /></div>
          <div className="maint-left">Còn khoảng {durationText(end - now.getTime())}</div>
        </div>
        <button type="button" className="maint-retry" onClick={onRetry}>Thử vào lại</button>
        <p className="maint-tip">Trong lúc chờ: thử nhẩm lại 5 từ vựng hôm qua xem còn nhớ không? 頑張って！</p>
        {onAdminLogin && <button type="button" className="maint-admin" onClick={onAdminLogin}>Quản trị viên đăng nhập</button>}
      </div>
    </main>
  );
}

/** Dải nhỏ trên cùng: báo sắp bảo trì (trong 24 giờ tới) cho học viên, hoặc báo admin là app đang bảo trì. */
function MaintenanceStrip({ info, now, admin }: { info: Info; now: Date; admin: boolean }) {
  const key = `maint_strip_closed:${info.startsAt}`;
  const [closed, setClosed] = useState(() => { try { return sessionStorage.getItem(key) === '1'; } catch { return false; } });
  if (closed) return null;
  const close = () => { setClosed(true); try { sessionStorage.setItem(key, '1'); } catch { /* ignore */ } };
  const text = admin && info.state === 'active'
    ? <>🛠️ Đang bảo trì đến <b>{vnWhen(info.endsAt, now)}</b>: học viên đang thấy màn hình bảo trì, bạn là admin nên vẫn vào được. <a href="/admin?tab=modes">Quản lý</a></>
    : <>🛠️ App sẽ bảo trì từ <b>{vnWhen(info.startsAt, now)}</b> đến <b>{vnWhen(info.endsAt, now)}</b> (còn {durationText(Date.parse(info.startsAt) - now.getTime())}). Ôn bài trước giờ đó nhé!</>;
  return (
    <div className="maint-strip" role="status">
      <span>{text}</span>
      <button type="button" aria-label="Đóng" onClick={close}>×</button>
    </div>
  );
}

/**
 * Chế độ bảo trì: trong giờ bảo trì học viên (và khách) chỉ thấy màn hình Poko đang bảo trì; admin vẫn dùng app.
 * Khách có nút "Quản trị viên đăng nhập" để admin vào được màn đăng nhập.
 */
export default function MaintenanceGate({ children }: { children: ReactNode }) {
  const { user, dbUser, loading } = useAuth();
  const { info, state, now, reload } = useMaintenance();
  const [adminLogin, setAdminLogin] = useState(false);
  const admin = dbUser?.role === 'admin';
  if (info && state === 'active' && !admin) {
    const known = user ? !!dbUser : !loading;
    if (known && !(adminLogin && !user)) {
      return <MaintenanceScreen info={info} now={now} onRetry={() => void reload()} onAdminLogin={user ? undefined : () => setAdminLogin(true)} />;
    }
  }
  const soon = info && state === 'scheduled' && Date.parse(info.startsAt) - now.getTime() < 24 * 3_600_000;
  return (
    <>
      {info && ((state === 'active' && admin) || soon) && <MaintenanceStrip info={{ ...info, state }} now={now} admin={admin} />}
      {children}
    </>
  );
}
