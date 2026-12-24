import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import type { ExamHistoryRecord, UserProfile } from '../../types';
import ProgressDashboard from '../ProgressDashboard';
import { ExamHistoryModal } from '../ExamHistoryModal';
import { getExamHistory } from '../../utils/examHistoryStorage';
import { WeekStrip, WordOfDay } from './HomeToday';
import DailyReview from './DailyReview';

/** Tiến độ chi tiết (chuyển từ trang chủ sang trang Thành tựu): vòng tiến độ, nhịp học, lịch sử đề, từ vựng mỗi ngày. */
export default function StudyStats({ userProfile, updateProfile, onStudyReward }: { userProfile: UserProfile; updateProfile?: (u: Partial<UserProfile>) => void; onStudyReward?: (activity: string, amount: number) => boolean }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<ExamHistoryRecord[]>([]);
  useEffect(() => { setHistory(getExamHistory()); }, [open]);
  const last = history[0];
  const count = (o?: Record<string, unknown>) => Object.values(o || {}).filter(Boolean).length;
  const level = userProfile.studyTrack === 'business' ? 'BIZ' : userProfile.targetLevel || 'N4';

  return (
    <div className="w-full max-w-4xl mx-auto px-4 py-3 text-white space-y-2">
      <div className="lg:grid lg:grid-cols-2 lg:gap-3 lg:items-start space-y-2 lg:space-y-0">
        <div className="space-y-2 min-w-0">
          {updateProfile && <DailyReview userProfile={userProfile} updateProfile={updateProfile} onStudyReward={onStudyReward} />}
          <WeekStrip userProfile={userProfile} />
          <ProgressDashboard userProfile={userProfile} todayXp={0} embedded part="skills" />
          <div className="rounded-2xl bg-[#121927] border border-[#1b253b] px-4 py-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">Lịch sử</h2>
              <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center text-xs font-semibold text-[#29b6f6] cursor-pointer">
                Xem tất cả <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs text-slate-300">
              Đã ôn <span className="text-cyan-400 font-bold">{count(userProfile.vocabStatus)}</span> từ ·{' '}
              <span className="text-emerald-400 font-bold">{count(userProfile.kanjiStatus)}</span> kanji ·{' '}
              <span className="text-purple-400 font-bold">{count(userProfile.grammarStatus)}</span> mẫu ngữ pháp
            </p>
            {last
              ? <p className="text-xs text-slate-400 truncate">Đề gần nhất: <span className="text-white font-semibold">{last.examTitle || 'Đề thi JLPT'}</span> <span className="text-emerald-400 font-semibold">{last.score}/{last.totalQuestions}</span></p>
              : <p className="text-xs text-slate-500">Chưa có đề thi nào — làm đề đầu tiên ở mục Luyện thi.</p>}
          </div>
        </div>
        <div className="space-y-2 min-w-0">
          <WordOfDay level={level as any} />
          <ProgressDashboard userProfile={userProfile} todayXp={0} embedded part="rhythm" />
        </div>
      </div>
      <ExamHistoryModal isOpen={open} onClose={() => setOpen(false)} onRetakeExam={() => { setOpen(false); navigate('/jlpt'); }} />
    </div>
  );
}
