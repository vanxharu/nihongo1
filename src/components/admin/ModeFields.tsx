import React from 'react';
import { CHALLENGE_FRAMES, CHALLENGE_METRICS, type ChallengeMetric, defaultTitle, frameName, windowDays } from '../../data/challenges';
import { MAX_MAINT_MESSAGE } from '../../data/maintenance';

// Ô nhập dùng chung cho chế độ bảo trì và thử thách: ở hộp "Khi đăng, Poko tự làm luôn" (Thông báo) và trang Bảo trì & thử thách.
const field = 'px-2 py-1 border border-slate-200 rounded-lg text-sm bg-white text-slate-800';

/** Giờ máy admin dạng ô datetime-local: `days` ngày nữa lúc hour:minute. */
export const localAt = (days: number, hour: number, minute = 0) => {
  const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, minute, 0, 0);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
/** Ô datetime-local → ISO ('' nếu trống / sai). */
export const isoOfLocal = (local: string) => { if (!local) return ''; const t = new Date(local).getTime(); return Number.isFinite(t) ? new Date(t).toISOString() : ''; };

export type MaintForm = { startsAt: string; endsAt: string; message: string };
export const MAINT0 = (): MaintForm => ({ startsAt: localAt(1, 23), endsAt: localAt(2, 1), message: '' });
export const maintBody = (f: MaintForm) => ({ startsAt: isoOfLocal(f.startsAt), endsAt: isoOfLocal(f.endsAt), message: f.message.trim() });

export function MaintenanceFields({ value, onChange, message = true }: { value: MaintForm; onChange: (v: MaintForm) => void; message?: boolean }) {
  const set = (p: Partial<MaintForm>) => onChange({ ...value, ...p });
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>Từ</span>
        <input aria-label="Giờ bắt đầu bảo trì" type="datetime-local" className={field} value={value.startsAt} onChange={e => set({ startsAt: e.target.value })} />
        <button type="button" className="text-xs font-bold text-indigo-600 cursor-pointer" onClick={() => set({ startsAt: '' })}>Bắt đầu ngay</button>
        <span>đến</span>
        <input aria-label="Giờ kết thúc bảo trì" type="datetime-local" className={field} value={value.endsAt} onChange={e => set({ endsAt: e.target.value })} />
      </div>
      {!value.startsAt && <p className="text-xs font-bold text-amber-600">Bỏ trống giờ bắt đầu = bảo trì ngay khi lưu.</p>}
      {message && <input aria-label="Lời nhắn trên màn hình bảo trì" className={`${field} w-full`} maxLength={MAX_MAINT_MESSAGE} placeholder="Lời nhắn thêm trên màn hình bảo trì (không bắt buộc), vd: Nâng cấp máy chủ cho kỳ thi JLPT"
        value={value.message} onChange={e => set({ message: e.target.value })} />}
    </div>
  );
}

export type ChalForm = { title: string; emoji: string; metric: ChallengeMetric; goal: number; startsAt: string; endsAt: string; frame: string };
export const CHAL0 = (): ChalForm => ({ title: '', emoji: '🏆', metric: 'streak', goal: 7, startsAt: '', endsAt: localAt(6, 23, 59), frame: CHALLENGE_FRAMES[0] });
export const chalBody = (f: ChalForm) => ({ ...f, title: f.title.trim(), startsAt: isoOfLocal(f.startsAt), endsAt: isoOfLocal(f.endsAt) });

export function ChallengeFields({ value, onChange, title = true }: { value: ChalForm; onChange: (v: ChalForm) => void; title?: boolean }) {
  const set = (p: Partial<ChalForm>) => onChange({ ...value, ...p });
  const M = CHALLENGE_METRICS[value.metric];
  const start = isoOfLocal(value.startsAt) || new Date().toISOString(), end = isoOfLocal(value.endsAt);
  const days = end && Date.parse(end) > Date.parse(start) ? windowDays(start, end) : 0;
  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span>Mục tiêu</span>
        <select aria-label="Loại mục tiêu" className={field} value={value.metric}
          onChange={e => { const m = e.target.value as ChallengeMetric; set({ metric: m, goal: CHALLENGE_METRICS[m].def }); }}>
          {(Object.keys(CHALLENGE_METRICS) as ChallengeMetric[]).map(k => <option key={k} value={k}>{CHALLENGE_METRICS[k].label}</option>)}
        </select>
        <input aria-label="Mục tiêu" type="number" min={1} max={M.max} className={`${field} w-24`} value={value.goal}
          onChange={e => set({ goal: Math.max(1, Math.min(M.max, Math.round(Number(e.target.value) || 0))) })} />
        <span className="text-slate-500">{M.unit}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span>Từ</span>
        <input aria-label="Giờ bắt đầu thử thách" type="datetime-local" className={field} value={value.startsAt} onChange={e => set({ startsAt: e.target.value })} />
        {value.startsAt && <button type="button" className="text-xs font-bold text-indigo-600 cursor-pointer" onClick={() => set({ startsAt: '' })}>Bắt đầu ngay</button>}
        <span>đến</span>
        <input aria-label="Giờ kết thúc thử thách" type="datetime-local" className={field} value={value.endsAt} onChange={e => set({ endsAt: e.target.value })} />
        {days > 0 && <span className="text-xs text-slate-500">({days} ngày{!value.startsAt ? ', bắt đầu ngay' : ''})</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span>Thưởng khung</span>
        {CHALLENGE_FRAMES.map(f => (
          <button key={f} type="button" onClick={() => set({ frame: f })} aria-pressed={value.frame === f}
            className={`flex items-center gap-2 rounded-full border px-2 py-1 text-xs font-bold cursor-pointer ${value.frame === f ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-600'}`}>
            <span className={`lb-frame-${f} inline-flex w-6 h-6 items-center justify-center rounded-full bg-white text-sm`}>🐥</span>{frameName(f)}
          </button>
        ))}
        <span className="text-xs text-slate-500">+ huy hiệu thử thách, không cộng EXP</span>
      </div>
      {title && (
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="Biểu tượng thử thách" className={`${field} w-14 text-center`} maxLength={4} value={value.emoji} onChange={e => set({ emoji: e.target.value })} />
          <input aria-label="Tên thử thách" className={`${field} flex-1 min-w-48`} maxLength={60} placeholder={`Tên thử thách (mặc định: ${defaultTitle(value)})`} value={value.title} onChange={e => set({ title: e.target.value })} />
        </div>
      )}
    </div>
  );
}
