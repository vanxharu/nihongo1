import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, History, Rocket, Users } from 'lucide-react';
import type { UserProfile } from '../../types';
import AnnouncementFeed from '../announcements/AnnouncementFeed';
import Challenges from './Challenges';
import { DailyKotowaza, DailyQuiz, HomeGreeting } from './HomeDaily';
import { getExamHistory } from '../../utils/examHistoryStorage';
import { buildStudyLog } from '../../utils/studyLog';
import { CHANGELOG, CHANGE_KIND } from '../../data/changelog';
import { activityText, type ActivityEvent } from '../../data/activity';
import { fetchActivityFeed } from '../ActivityToasts';
import { timeAgo } from '../../data/announcements';

const card = 'rounded-2xl bg-[#121927] border border-[#1b253b] px-4 py-3';
const dmy = (ymd: string) => { const [y, m, d] = ymd.split('-'); return `${d}/${m}/${y}`; };

function Section({ icon, title, right, children }: { icon: React.ReactNode; title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className={card}>
      <div className="flex items-center justify-between mb-2">
        <h2 className="flex items-center gap-1.5 text-sm font-bold text-white">{icon}{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

/** Nhật ký học của chính học viên. */
function StudyLog({ userProfile }: { userProfile: UserProfile }) {
  const navigate = useNavigate();
  const items = useMemo(() => buildStudyLog(userProfile, getExamHistory()), [userProfile]);
  return (
    <Section icon={<History className="w-4 h-4 text-sky-400" />} title="Nhật ký học của bạn"
      right={<span className="text-[11px] text-slate-400">Chuỗi {userProfile.streak || 0} ngày 🔥</span>}>
      {!items.length
        ? <p className="text-xs text-slate-500 py-2">Chưa có hoạt động nào. Làm một bài từ vựng, đề thi hay shadowing là nhật ký sẽ hiện ở đây.</p>
        : (
          <ol className="relative border-l border-[#1b253b] ml-2 space-y-2.5">
            {items.map((i, k) => (
              <li key={k} className="pl-4 relative">
                <span className="absolute -left-[11px] top-0 w-5 h-5 rounded-full bg-[#0b111d] border border-[#1b253b] flex items-center justify-center text-[11px]">{i.icon}</span>
                <button type="button" disabled={!i.path} onClick={() => i.path && navigate(i.path)} className="text-left text-xs text-slate-200 enabled:hover:text-white enabled:cursor-pointer">{i.text}</button>
                <div className="text-[10px] text-slate-500">{timeAgo(new Date(i.at).getTime())}</div>
              </li>
            ))}
          </ol>
        )}
      <button type="button" onClick={() => navigate('/thanh-tich')} className="mt-3 w-full flex items-center justify-between rounded-xl bg-white/[0.04] px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/[0.07] cursor-pointer">
        Ôn hôm nay, tiến độ & lịch sử đề <ChevronRight className="w-3.5 h-3.5" />
      </button>
    </Section>
  );
}

/** Hoạt động cộng đồng 24 giờ qua (ai vừa lên cấp, lên VIP, lên top). */
function CommunityLog({ uid }: { uid?: string }) {
  const [events, setEvents] = useState<ActivityEvent[] | null>(null);
  useEffect(() => { void fetchActivityFeed(uid).then(f => setEvents(f?.events || [])); }, [uid]);
  if (!events?.length) return null;
  return (
    <Section icon={<Users className="w-4 h-4 text-emerald-400" />} title="Cộng đồng hôm nay">
      <ul className="space-y-1.5">
        {events.slice(0, 6).map(e => (
          <li key={e.id} className="flex items-start justify-between gap-2 text-xs">
            <span className="text-slate-200">{e.kind === 'vip' ? '👑' : e.kind === 'rank' ? '🏆' : '🎉'} {activityText(e)}</span>
            <span className="shrink-0 text-[10px] text-slate-500">{timeAgo(new Date(e.at).getTime())}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

/** Nhật ký cập nhật app. */
function UpdateLog() {
  const navigate = useNavigate();
  const [shown, setShown] = useState(6);
  return (
    <Section icon={<Rocket className="w-4 h-4 text-[#E89A3C]" />} title="Cập nhật mới">
      <ul className="space-y-2">
        {CHANGELOG.slice(0, shown).map((c, i) => (
          <li key={i} className="flex items-start gap-2 text-xs">
            <span className="shrink-0 mt-0.5 w-12 text-center rounded-full py-px text-[9px] font-black text-[#ffffff]" style={{ background: CHANGE_KIND[c.kind].color }}>{CHANGE_KIND[c.kind].label}</span>
            <span className="min-w-0">
              <button type="button" disabled={!c.path} onClick={() => c.path && navigate(c.path)} className="text-left text-slate-200 enabled:hover:text-white enabled:cursor-pointer">{c.text}</button>
              <span className="block text-[10px] text-slate-500">{dmy(c.date)}</span>
            </span>
          </li>
        ))}
      </ul>
      {CHANGELOG.length > shown && <button type="button" onClick={() => setShown(s => s + 10)} className="mt-2 text-[11px] font-semibold text-slate-400 hover:text-white cursor-pointer">Xem thêm</button>}
    </Section>
  );
}

/** Trang chủ: lời chào, Poko đố, câu nói hay, rồi bảng tin; cột phải là thử thách, nhật ký học, cộng đồng, cập nhật app. */
export default function HomePage({ userProfile, onStudyXp }: { userProfile: UserProfile; onStudyXp?: (activity: string, amount: number) => boolean }) {
  return (
    <div className="w-full max-w-lg md:max-w-5xl mx-auto px-4 py-3 text-white pb-6">
      {/* Điện thoại: các khối mỗi ngày, bảng tin, rồi thử thách và cột phải. Máy tính: thử thách nằm đầu cột phải. */}
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[auto_1fr] lg:gap-x-4 lg:items-start space-y-3 lg:space-y-0">
        <div className="min-w-0 space-y-3 lg:col-start-1 lg:row-start-1 lg:row-span-2">
          <HomeGreeting userProfile={userProfile} />
          <DailyQuiz uid={userProfile.uid} onStudyXp={onStudyXp} />
          <DailyKotowaza />
          <div className="pt-1"><AnnouncementFeed showEmpty /></div>
        </div>
        <Challenges className="min-w-0 lg:col-start-2 lg:row-start-1 lg:mb-3" />
        <div className="min-w-0 space-y-3 lg:sticky lg:top-3 lg:col-start-2 lg:row-start-2">
          <StudyLog userProfile={userProfile} />
          <CommunityLog uid={userProfile.uid} />
          <UpdateLog />
        </div>
      </div>
    </div>
  );
}
