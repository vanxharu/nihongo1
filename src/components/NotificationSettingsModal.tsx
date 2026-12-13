import { Switch, Expand } from './ui/ExpandSwitch';
import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Check,
  Send,
  ShieldAlert,
  Volume2,
  Pin,
  Bell,
  Clock,
  Layers,
  Lock,
  Image as ImageIcon
} from 'lucide-react';
import {
  ReminderSettings,
  getDefaultReminderSettings,
  saveReminderSettings,
  getNotificationPermissionStatus,
  requestNotificationPermission,
  sendNotification,
  sendFloatingVocabNotification,
  generateVocabNotificationImage,
  isNotificationSupported,
  getAllVocabPool,
  loadVocabPool,
  getActiveLearningContext,
  getEffectiveVocabPool,
  formatVocabOriginLabel,
  NOTIFICATION_THEMES,
  NotificationThemeKey,
  VocabNotificationPayload
} from '../utils/notifications';
import { useAuth } from '../contexts/AuthContext';

import { useEscape } from '../hooks/useEscape';
interface NotificationSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SAMPLE_PREVIEW_WORD: VocabNotificationPayload = {
  kanji: '勉強',
  reading: 'べんきょう',
  romaji: 'benkyou',
  meaning: 'Học tập, học hành',
  hanViet: 'MIỄN CƯỜNG',
  level: 'N4',
  curriculum: 'tango',
  curriculumName: 'Tango 1500',
  lessonName: 'Sec 1: 時間 (Thời gian)',
  chapter: 'Chương 1: 私たちの毎日',
  section: 'Sec 1: 時間 (Thời gian)',
  wordNumber: 1,
  wordIndexInLesson: 1,
  totalWordsInLesson: 25,
  exampleJp: '毎日日本語を勉強しています。',
  exampleVi: 'Hàng ngày tôi đều học tiếng Nhật.'
};

export default function NotificationSettingsModal({ isOpen, onClose }: NotificationSettingsModalProps) {
  useEscape(isOpen, onClose);
  const { user, updateDbProfile } = useAuth();
  const [settings, setSettings] = useState<ReminderSettings>(getDefaultReminderSettings());
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default');
  const [testSent, setTestSent] = useState(false);
  const [testVocabSent, setTestVocabSent] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const ALL_LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'];

  const activeCtx = useMemo(() => getActiveLearningContext(), [isOpen]);

  // Word lists are loaded on demand (not at startup): load them when the modal opens.
  const [poolTick, setPoolTick] = useState(0);
  useEffect(() => { if (isOpen) void loadVocabPool().then(() => setPoolTick(t => t + 1)); }, [isOpen]);

  const availableLessons = useMemo(() => {
    const pool = getAllVocabPool();
    const map = new Map<string, { id: string; name: string; curriculum: string; count: number }>();
    for (const item of pool) {
      if (item.lessonId && item.lessonName) {
        if (!map.has(item.lessonId)) {
          map.set(item.lessonId, {
            id: item.lessonId,
            name: item.lessonName,
            curriculum: item.curriculum || 'tango',
            count: 1
          });
        } else {
          const entry = map.get(item.lessonId)!;
          entry.count++;
        }
      }
    }
    return Array.from(map.values());
  }, [poolTick]);

  useEffect(() => {
    if (isOpen) {
      setSettings(getDefaultReminderSettings());
      setPermission(getNotificationPermissionStatus());
      setTestSent(false);
      setTestVocabSent(false);
      setStatusMessage(null);
    }
  }, [isOpen]);

  const updateSettingsAndSync = (updated: ReminderSettings) => {
    setSettings(updated);
    saveReminderSettings(updated);
    if (user) {
      updateDbProfile({ notificationSettings: updated }).catch((err) => {
        console.warn('Failed to sync notification settings to cloud:', err);
      });
    }
  };

  // Live Card Image Preview Data URL (reflecting user's curriculum scope)
  const previewImageUrl = useMemo(() => {
    const pool = getEffectiveVocabPool(settings);
    const sampleWord = pool.length > 0 ? pool[0] : SAMPLE_PREVIEW_WORD;
    return generateVocabNotificationImage(sampleWord, settings);
  }, [settings]);

  if (!isOpen) return null;

  const handleToggleReminder = async (enable: boolean) => {
    if (enable) {
      const currentPerm = getNotificationPermissionStatus();
      if (currentPerm !== 'granted') {
        const result = await requestNotificationPermission();
        setPermission(result);
        if (result !== 'granted') {
          setStatusMessage('Bạn chưa cấp quyền thông báo cho trình duyệt. Hãy cho phép để nhận nhắc nhở!');
          return;
        }
      }
    }

    const updated = { ...settings, enabled: enable };
    updateSettingsAndSync(updated);
    setStatusMessage(enable ? 'Đã bật nhắc nhở học tập hàng ngày! 🔔' : 'Đã tắt nhắc nhở.');
  };

  const handleTimeChange = (newTime: string) => {
    const updated = { ...settings, time: newTime };
    updateSettingsAndSync(updated);
  };

  const onCount = (settings.vocabEnabled ? 1 : 0) + (settings.enabled ? 1 : 0);
  // Tắt lần lượt từ trên xuống (spec 023); dùng settings hiện tại cho cả hai bước để bước sau không ghi đè bước trước.
  const handleTurnAllOff = () => {
    const rm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const step = (patch: Partial<ReminderSettings>) => updateSettingsAndSync({ ...settings, ...patch });
    step({ vocabEnabled: false });
    setTimeout(() => step({ vocabEnabled: false, enabled: false }), rm ? 0 : 120);
    setStatusMessage('Đã tắt tất cả thông báo.');
  };

  const handleToggleVocabReminder = async (enable: boolean) => {
    if (enable) {
      const currentPerm = getNotificationPermissionStatus();
      if (currentPerm !== 'granted') {
        const result = await requestNotificationPermission();
        setPermission(result);
        if (result !== 'granted') {
          setStatusMessage('Bạn cần cho phép quyền thông báo để hiển thị thông báo nổi trên Windows!');
          return;
        }
      }
    }

    const updated = { ...settings, vocabEnabled: enable };
    updateSettingsAndSync(updated);
    setStatusMessage(
      enable
        ? 'Đã kích hoạt thông báo nổi từ vựng trên Windows! 🚀'
        : 'Đã tắt thông báo nổi từ vựng.'
    );
  };

  const handleLevelToggle = (lvl: string) => {
    const current = settings.vocabLevels || ['N5', 'N4', 'N3', 'N2', 'N1'];
    let next: string[];
    if (current.includes(lvl)) {
      next = current.filter(l => l !== lvl);
    } else {
      next = [...current, lvl];
    }
    if (next.length === 0) return; // Must keep at least one level

    const updated = { ...settings, vocabLevels: next };
    updateSettingsAndSync(updated);
  };

  const handleSelectAllLevels = () => {
    const updated = { ...settings, vocabLevels: ALL_LEVELS };
    updateSettingsAndSync(updated);
  };

  const handleTestVocabNotification = async () => {
    let currentPerm = getNotificationPermissionStatus();
    if (currentPerm !== 'granted') {
      currentPerm = await requestNotificationPermission();
      setPermission(currentPerm);
    }

    const sentWord = sendFloatingVocabNotification(settings);
    if (sentWord) {
      setTestVocabSent(true);
      setStatusMessage(`Đã gửi thông báo nổi từ vựng [${sentWord.level}] ${sentWord.kanji || sentWord.reading}! 🎯`);
      setTimeout(() => setTestVocabSent(false), 3500);
    } else {
      setStatusMessage('Không thể tạo thông báo ngẫu nhiên. Hãy kiểm tra cài đặt bộ lọc trình độ!');
    }
  };

  const PRESET_TIMES = ['08:00', '12:00', '19:00', '20:30', '21:30'];
  const INTERVALS = [5, 15, 30, 60, 120];
  const FONT_SCALES = [0.8, 1.0, 1.2, 1.4, 1.6];
  const set = (patch: Partial<ReminderSettings>) => updateSettingsAndSync({ ...settings, ...patch });
  const levels = settings.vocabLevels || ALL_LEVELS;
  const interval = settings.vocabInterval || 15;
  const scale = settings.fontSizeScale ?? 1.2;
  const theme = settings.cardTheme || 'obsidian';
  // "Tùy chỉnh" chưa có trình chỉnh màu ở đây: chỉ hiện khi người dùng đã chọn sẵn.
  const themeKeys = (Object.keys(NOTIFICATION_THEMES) as NotificationThemeKey[]).filter(k => k !== 'custom' || theme === 'custom');
  const themeShortName = (NOTIFICATION_THEMES[theme]?.name || '').replace(/\s*\(.*\)\s*$/, '');

  // Ô chọn dạng "segmented": các nút chia đều trong một rãnh.
  const seg = (on: boolean) => `h-8 flex-1 min-w-0 rounded-lg text-xs font-bold transition-colors cursor-pointer ${on ? 'bg-[color:var(--ui-surface)] text-[color:var(--ui-ink)] shadow-sm ring-1 ring-[color:var(--ui-line)]' : 'text-[color:var(--ui-muted)] hover:text-[color:var(--ui-ink)]'}`;
  const segTrack = 'flex gap-1 p-1 rounded-xl bg-[color:var(--ui-soft)]';
  const pill = (on: boolean) => `h-8 px-3 rounded-full text-xs font-bold border transition-colors cursor-pointer ${on ? 'bg-[color:var(--ui-primary)] border-[color:var(--ui-primary)] text-[color:var(--ui-on-primary)]' : 'border-[color:var(--ui-line)] text-[color:var(--ui-muted)] hover:text-[color:var(--ui-ink)] hover:bg-[color:var(--ui-soft)]'}`;
  const sel = 'w-full h-10 px-3 rounded-xl border border-[color:var(--ui-line)] bg-[color:var(--ui-soft)] text-sm font-semibold text-[color:var(--ui-ink)] outline-none focus:border-[color:var(--ui-primary)] cursor-pointer';
  const fieldLabel = 'block text-[11px] font-bold uppercase tracking-wider text-[color:var(--ui-muted)] mb-2';
  const group = 'rounded-2xl bg-[color:var(--ui-surface)] border border-[color:var(--ui-line)]';
  const iconBox = (on: boolean) => `w-9 h-9 shrink-0 rounded-xl grid place-items-center transition-colors ${on ? 'bg-[color:var(--ui-tint)] text-[color:var(--ui-primary)]' : 'bg-[color:var(--ui-soft)] text-[color:var(--ui-muted)]'}`;
  const sectionHead = (icon: React.ReactNode, title: string, sub: string, on: boolean, onToggle: (v: boolean) => void) => (
    <div className="flex items-center gap-3 p-4">
      <span className={iconBox(on)}>{icon}</span>
      <div className="min-w-0 flex-1">
        <h4 className="text-sm font-black text-[color:var(--ui-ink)] leading-tight">{title}</h4>
        <p className="text-xs text-[color:var(--ui-muted)] mt-0.5">{sub}</p>
      </div>
      <Switch checked={on} onChange={onToggle} label={title} />
    </div>
  );
  const toggleRow = (text: string, icon: React.ReactNode, key: keyof ReminderSettings, on: boolean) => (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <span className="flex items-center gap-2.5 text-sm font-semibold text-[color:var(--ui-ink)]"><span className="text-[color:var(--ui-muted)]">{icon}</span>{text}</span>
      <Switch checked={on} onChange={(v) => set({ [key]: v } as Partial<ReminderSettings>)} label={text} />
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black/55 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div
        role="dialog" aria-modal="true" aria-labelledby="notif-modal-title"
        className="bg-[color:var(--ui-canvas)] w-full rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[90dvh] sm:max-h-[88vh] flex flex-col overflow-hidden border border-[color:var(--ui-line)]"
        // responsive.css ép max-width:100% cho mọi hộp thoại; style nội tuyến giữ hộp gọn trên màn rộng.
        style={{ maxWidth: 'min(440px, 100%)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Đầu hộp */}
        <div className="shrink-0 px-5 pt-3 sm:pt-5 pb-4 bg-[color:var(--ui-surface)] border-b border-[color:var(--ui-line)]">
          <div className="sm:hidden mx-auto mb-3 h-1 w-10 rounded-full bg-[color:var(--ui-line)]" aria-hidden="true" />
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 shrink-0 rounded-2xl grid place-items-center bg-[color:var(--ui-tint)] text-[color:var(--ui-primary)]"><Bell size={20} /></span>
            <div className="min-w-0 flex-1">
              <h3 id="notif-modal-title" className="text-lg font-black text-[color:var(--ui-ink)] leading-tight">Thông báo</h3>
              <p className="text-xs text-[color:var(--ui-muted)]">{onCount === 0 ? 'Chưa bật thông báo nào' : `Đang bật ${onCount} / 2 loại thông báo`}</p>
            </div>
            <button onClick={onClose} aria-label="Đóng" className="w-9 h-9 grid place-items-center rounded-full hover:bg-[color:var(--ui-soft)] text-[color:var(--ui-muted)] cursor-pointer"><X size={18} /></button>
          </div>
        </div>

        <div className="overflow-y-auto overscroll-contain px-4 sm:px-5 py-4 space-y-3 flex-1">
          {!isNotificationSupported() ? (
            <div className="flex items-start gap-3 rounded-2xl p-3.5 bg-[color:var(--ui-soft)] border border-[color:var(--ui-line)]">
              <ShieldAlert size={18} className="shrink-0 mt-0.5 text-[color:var(--ui-accent)]" />
              <div className="text-xs leading-relaxed text-[color:var(--ui-ink)]"><b className="block text-sm">Trình duyệt không hỗ trợ thông báo</b>Hãy mở trang bằng Chrome, Edge hoặc Firefox bản mới.</div>
            </div>
          ) : permission === 'denied' ? (
            <div className="flex items-start gap-3 rounded-2xl p-3.5 bg-[color:var(--ui-error-soft)] border border-[color:var(--ui-error)]/30">
              <ShieldAlert size={18} className="shrink-0 mt-0.5 text-[color:var(--ui-error)]" />
              <div className="text-xs leading-relaxed text-[color:var(--ui-ink)]">
                <b className="block text-sm text-[color:var(--ui-error)]">Trình duyệt đang chặn thông báo</b>
                Bấm biểu tượng <Lock size={12} className="inline -mt-0.5" /> cạnh thanh địa chỉ, mục <b>Thông báo</b> chọn <b>Cho phép</b>, rồi tải lại trang.
              </div>
            </div>
          ) : null}

          {/* Giao diện thẻ + xem trước */}
          <section className={`${group} overflow-hidden`}>
            <div className="p-3 pb-0">
              <div className="rounded-xl bg-[color:var(--ui-soft)] p-3">
                <div className="flex items-center gap-2 mb-2 text-[11px] text-[color:var(--ui-muted)]">
                  <span className="w-4 h-4 rounded bg-[color:var(--ui-primary)] grid place-items-center text-[9px] font-black text-[color:var(--ui-on-primary)]">日</span>
                  <span className="font-bold text-[color:var(--ui-ink)]">Nihongo</span>
                  <span>· bây giờ</span>
                </div>
                <div className="w-full aspect-[540/260] rounded-lg overflow-hidden bg-black/20 grid place-items-center shadow-md">
                  {previewImageUrl
                    ? <img src={previewImageUrl} alt="Xem trước thẻ thông báo" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                    : <span className="text-xs text-[color:var(--ui-muted)]">Đang tạo xem trước…</span>}
                </div>
              </div>
            </div>
            <div className="p-4 space-y-4">
              <div>
                <div className="flex items-baseline justify-between mb-2">
                  <span className={fieldLabel + ' mb-0'}>Màu thẻ</span>
                  <span className="text-xs font-semibold text-[color:var(--ui-ink)] truncate ml-2">{themeShortName}</span>
                </div>
                <div className="flex flex-wrap gap-2.5" role="radiogroup" aria-label="Màu thẻ">
                  {themeKeys.map(k => {
                    const t = NOTIFICATION_THEMES[k];
                    const on = theme === k;
                    return (
                      <button key={k} type="button" role="radio" aria-checked={on} title={t.name} aria-label={t.name} onClick={() => set({ cardTheme: k })}
                        className={`w-11 h-11 sm:w-10 sm:h-10 shrink-0 rounded-full grid place-items-center cursor-pointer transition-transform hover:scale-105 ring-offset-2 ring-offset-[color:var(--ui-surface)] ${on ? 'ring-2 ring-[color:var(--ui-primary)]' : 'ring-1 ring-[color:var(--ui-line)]'}`}
                        style={{ background: `linear-gradient(135deg, ${t.bgStart}, ${t.bgEnd})` }}>
                        {on && <Check size={15} strokeWidth={3} style={{ color: k === 'snowLight' ? '#0f172a' : '#fff' }} />}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <span className={fieldLabel}>Cỡ chữ</span>
                <div className={segTrack} role="radiogroup" aria-label="Cỡ chữ">
                  {FONT_SCALES.map(f => {
                    const on = Math.abs(scale - f) < 0.05;
                    return <button key={f} type="button" role="radio" aria-checked={on} onClick={() => set({ fontSizeScale: f })} className={seg(on)}>{Math.round(f * 100)}%</button>;
                  })}
                </div>
              </div>
            </div>
          </section>

          {/* Thẻ từ vựng nổi */}
          <section className={group}>
            {sectionHead(<Layers size={18} />, 'Thẻ từ vựng nổi', 'Hiện một từ ở góc màn hình theo chu kỳ', !!settings.vocabEnabled, handleToggleVocabReminder)}
            <Expand open={!!settings.vocabEnabled}>
              <div className="px-4 pb-4 pt-1 space-y-4 border-t border-[color:var(--ui-line)]">
                <div className="pt-3">
                  <span className={fieldLabel}>Hiện mỗi</span>
                  <div className={segTrack} role="radiogroup" aria-label="Chu kỳ">
                    {(INTERVALS.includes(interval) ? INTERVALS : [...INTERVALS, interval].sort((x, y) => x - y)).map(m => (
                      <button key={m} type="button" role="radio" aria-checked={interval === m} onClick={() => set({ vocabInterval: m })} className={seg(interval === m)}>
                        {m < 60 ? `${m} ph` : `${m / 60} giờ`}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className={fieldLabel}>Lấy từ</span>
                  <select aria-label="Nguồn từ" className={sel} value={settings.vocabSourceScope || 'active'} onChange={(e) => set({ vocabSourceScope: e.target.value as any })}>
                    <option value="active">Theo bài đang học{activeCtx.lessonName ? ` · ${activeCtx.lessonName}` : ''}</option>
                    <option value="tango">Toàn bộ Tango 1500 N4</option>
                    <option value="custom_lesson">Một bài cụ thể</option>
                    <option value="all">Tất cả theo cấp độ</option>
                  </select>
                  {settings.vocabSourceScope === 'custom_lesson' && (
                    <select aria-label="Chọn bài" className={`${sel} mt-2`} value={settings.vocabSelectedLessonId || 'all'} onChange={(e) => set({ vocabSelectedLessonId: e.target.value })}>
                      <option value="all">Chọn bài học…</option>
                      {availableLessons.filter(l => l.curriculum === 'tango').map(l => <option key={l.id} value={l.id}>{l.name} ({l.count} từ)</option>)}
                    </select>
                  )}
                </div>
                <div>
                  <span className={fieldLabel}>Cấp độ</span>
                  <div className="flex flex-wrap gap-2">
                    {ALL_LEVELS.map(l => <button key={l} type="button" aria-pressed={levels.includes(l)} onClick={() => handleLevelToggle(l)} className={`${pill(levels.includes(l))} min-w-[48px]`}>{l}</button>)}
                  </div>
                </div>
                <div className="divide-y divide-[color:var(--ui-line)] -mb-2">
                  {toggleRow('Chỉ hiện ảnh thẻ', <ImageIcon size={16} />, 'hideNotificationText', settings.hideNotificationText !== false)}
                  {toggleRow('Ghim đến khi tắt', <Pin size={16} />, 'vocabRequireInteraction', settings.vocabRequireInteraction === true)}
                  {toggleRow('Âm báo', <Volume2 size={16} />, 'vocabPlaySound', settings.vocabPlaySound !== false)}
                </div>
              </div>
            </Expand>
          </section>

          {/* Nhắc hằng ngày */}
          <section className={group}>
            {sectionHead(<Clock size={18} />, 'Nhắc học mỗi ngày', settings.enabled ? `Nhắc lúc ${settings.time}` : 'Một thông báo vào giờ bạn chọn', !!settings.enabled, handleToggleReminder)}
            <Expand open={!!settings.enabled}>
              <div className="px-4 pb-4 pt-3 border-t border-[color:var(--ui-line)]">
                <span className={fieldLabel}>Giờ nhắc</span>
                <div className="flex flex-wrap items-center gap-2">
                  <input type="time" aria-label="Giờ nhắc" value={settings.time} onChange={(e) => handleTimeChange(e.target.value)}
                    className="h-8 px-3 rounded-full border border-[color:var(--ui-line)] bg-[color:var(--ui-soft)] font-mono font-bold text-xs text-[color:var(--ui-ink)] outline-none focus:border-[color:var(--ui-primary)]" />
                  {PRESET_TIMES.map(t => <button key={t} type="button" aria-pressed={settings.time === t} onClick={() => handleTimeChange(t)} className={`${pill(settings.time === t)} font-mono`}>{t}</button>)}
                </div>
              </div>
            </Expand>
          </section>

          {onCount > 0 && (
            <div className="text-center pt-1">
              <button type="button" onClick={handleTurnAllOff} className="text-xs font-bold text-[color:var(--ui-muted)] hover:text-[color:var(--ui-error)] cursor-pointer px-3 py-1.5 rounded-full hover:bg-[color:var(--ui-soft)]">Tắt tất cả thông báo</button>
            </div>
          )}
        </div>

        {/* Chân hộp */}
        <div className="shrink-0 px-4 sm:px-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] bg-[color:var(--ui-surface)] border-t border-[color:var(--ui-line)]">
          <p role="status" aria-live="polite" className={`text-xs text-center text-[color:var(--ui-muted)] mb-2 min-h-[1rem] ${statusMessage ? '' : 'sr-only'}`}>{statusMessage}</p>
          <div className="flex gap-2">
            <button type="button" onClick={handleTestVocabNotification}
              className="flex-1 h-11 rounded-full border border-[color:var(--ui-line)] bg-[color:var(--ui-soft)] text-[color:var(--ui-ink)] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer hover:border-[color:var(--ui-primary)]">
              {testVocabSent ? <><Check size={16} className="text-[color:var(--ui-success)]" />Đã gửi</> : <><Send size={16} />Gửi thử một thẻ</>}
            </button>
            <button type="button" onClick={onClose}
              className="h-11 px-6 rounded-full bg-[color:var(--ui-primary)] text-[color:var(--ui-on-primary)] text-sm font-black cursor-pointer hover:opacity-90">
              Xong
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
