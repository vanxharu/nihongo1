import React from 'react';
import { useSearchParams } from 'react-router-dom';
import NotebookManager from './NotebookManager';
import MyVocabulary from './MyVocabulary';
import SlidingTabs from './ui/SlidingTabs';
import type { UserProfile } from '../types';

type View = 'so-tay' | 'hoc';

interface Props {
  userProfile: UserProfile;
  updateProfile: (updated: Partial<UserProfile>) => void;
  onEarnXp: (amount: number) => void;
  onStudyReward?: (activity: string, amount: number) => boolean;
}

/**
 * "Sổ tay từ vựng" gộp với phần "Của tôi" (trước ở /tu-cua-toi): một trang, hai tab cùng dùng
 * chung dữ liệu từ đã lưu. Tab "Sổ tay" quản lý sổ, thêm/xoá từ, flashcard và quiz nhanh;
 * tab "Học từ của tôi" học các từ đó bằng giao diện Từ vựng đầy đủ.
 * Tab nằm trên URL (?tab=hoc) để đường dẫn cũ /tu-cua-toi chuyển thẳng vào đúng tab.
 */
export default function MyNotebookPage({ userProfile, updateProfile, onEarnXp, onStudyReward }: Props) {
  const [params, setParams] = useSearchParams();
  const view: View = params.get('tab') === 'hoc' ? 'hoc' : 'so-tay';
  const setView = (v: View) => {
    const next = new URLSearchParams(params);
    if (v === 'hoc') next.set('tab', 'hoc'); else next.delete('tab');
    setParams(next, { replace: true });
  };

  return (
    <div className="w-full min-w-0">
      <div className="max-w-7xl mx-auto px-1 sm:px-4 pt-3 sm:pt-4">
        <SlidingTabs<View>
          id="my-notebook-view"
          value={view}
          onChange={setView}
          items={[['so-tay', 'Sổ tay'], ['hoc', 'Học từ của tôi']]}
        />
      </div>
      {view === 'hoc'
        ? <MyVocabulary userProfile={userProfile} updateProfile={updateProfile} onEarnXp={onEarnXp} />
        : <NotebookManager onStudyReward={onStudyReward} />}
    </div>
  );
}
