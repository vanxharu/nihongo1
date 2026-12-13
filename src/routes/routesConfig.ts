/**
 * Central routing configuration and utilities for PokoNihongo
 */

export interface NavRouteItem {
  id: string;
  path: string;
  label: string;
  shortLabel?: string;
  title: string;
}

export const APP_ROUTES = {
  HOME: '/',
  BUNPO: '/bunpo',
  KANJI: '/kanji',
  MYVOCAB: '/tu-cua-toi',
  TANGO: '/tango',
  CHO: '/cho',
  SHADOWING: '/shadowing',
  DICTATION: '/nghe-chep',
  TRANSLATE: '/luyen-dich',
  KEIGO: '/kinh-ngu',
  JLPT: '/jlpt',
  ROADMAP: '/lo-trinh',
  READING: '/doc-hieu',
  CHAT_AI: '/chat-ai',
  COMMUNITY: '/cong-dong',
  NOTEBOOK: '/so-tay',
  ACHIEVEMENTS: '/thanh-tich',
  LEADERBOARD: '/xep-hang',
  PROGRESS: '/',
  DICTIONARY: '/tu-dien',
  HANDWRITING: '/luyen-viet',
  BOOKS: '/sach',
  PROFILE: '/tai-khoan',
  SETTINGS: '/cai-dat',
  UPGRADE: '/nang-cap',
  TOPUP: '/nap-tien',
  ADMIN: '/admin'
} as const;

/** Tab không phải chỗ học: không lưu làm "vị trí học gần nhất" và không tự mở lại khi vào app. */
export const NON_RESUMABLE_TABS = new Set(['upgrade', 'topup', 'affiliate']);

export const TAB_TO_ROUTE_MAP: Record<string, string> = {
  practice: APP_ROUTES.HOME,
  grammar: APP_ROUTES.BUNPO,
  kanji: APP_ROUTES.KANJI,
  myvocab: APP_ROUTES.MYVOCAB,
  vocabulary: APP_ROUTES.TANGO,
  listening: APP_ROUTES.JLPT,
  shadowing: APP_ROUTES.SHADOWING,
  dictation: APP_ROUTES.DICTATION,
  translate: APP_ROUTES.TRANSLATE,
  keigo: APP_ROUTES.KEIGO,
  exam: APP_ROUTES.JLPT,
  'daily-exam': APP_ROUTES.JLPT,
  'jlpt-exam': APP_ROUTES.JLPT,
  roadmap: APP_ROUTES.ROADMAP,
  reading: APP_ROUTES.READING,
  'japanese-chat': APP_ROUTES.CHAT_AI,
  kaiwa: APP_ROUTES.COMMUNITY,
  notebook: APP_ROUTES.NOTEBOOK,
  achievements: APP_ROUTES.ACHIEVEMENTS,
  leaderboard: APP_ROUTES.LEADERBOARD,
  progress: APP_ROUTES.PROGRESS,
  dictionary: APP_ROUTES.DICTIONARY,
  handwriting: APP_ROUTES.HANDWRITING,
  books: APP_ROUTES.BOOKS,
  profile: APP_ROUTES.PROFILE,
  settings: APP_ROUTES.SETTINGS,
  upgrade: APP_ROUTES.UPGRADE,
  topup: APP_ROUTES.TOPUP,
  affiliate: '/gioi-thieu',
  admin: APP_ROUTES.ADMIN,
};

export const ROUTE_TO_TAB_MAP: Record<string, string> = {
  '/': 'practice',
  '/bunpo': 'grammar',
  '/kanji': 'kanji',
  '/tu-cua-toi': 'myvocab',
  '/tango': 'vocabulary',
  '/cho': 'listening',
  '/shadowing': 'shadowing',
  '/nghe-chep': 'dictation',
  '/luyen-dich': 'translate',
  '/kinh-ngu': 'keigo',
  '/jlpt': 'exam',
  '/lo-trinh': 'roadmap',
  '/roadmap': 'roadmap',
  '/doc-hieu': 'reading',
  '/reading': 'reading',
  '/chat-ai': 'japanese-chat',
  '/japanese-chat': 'japanese-chat',
  '/cong-dong': 'kaiwa',
  '/kaiwa': 'kaiwa',
  '/so-tay': 'notebook',
  '/notebook': 'notebook',
  '/thanh-tich': 'achievements',
  '/achievements': 'achievements',
  '/xep-hang': 'leaderboard',
  '/progress': 'progress',
  '/tien-do': 'progress',
  '/tu-dien': 'dictionary',
  '/dictionary': 'dictionary',
  '/luyen-viet': 'handwriting',
  '/sach': 'books',
  '/handwriting': 'handwriting',
  '/tai-khoan': 'profile',
  '/profile': 'profile',
  '/cai-dat': 'settings',
  '/settings': 'settings',
  '/nang-cap': 'upgrade',
  '/nap-tien': 'topup',
  '/gioi-thieu': 'affiliate',
  '/admin': 'admin',
};

/**
 * Link cũ dạng "/?tab=bunpo" hoặc "/?page=kanji" (kể cả shortcut PWA) -> route mới.
 * Chỉ áp dụng ở trang chủ: trang khác (vd. /admin?tab=leaderboard) tự dùng ?tab cho mục con của nó.
 */
export function legacyTabRedirect(pathname: string, search: string): string | null {
  if ((pathname.replace(/\/+$/, '') || '/') !== '/') return null;
  const params = new URLSearchParams(search);
  const tab = params.get('tab') || params.get('page');
  return tab && TAB_TO_ROUTE_MAP[tab] ? TAB_TO_ROUTE_MAP[tab] : null;
}

/**
 * Determine the active tab id based on the current pathname
 */
export function getTabFromPathname(pathname: string): string {
  const cleanPath = pathname.split('?')[0].replace(/\/$/, '') || '/';

  // Direct match
  if (ROUTE_TO_TAB_MAP[cleanPath]) {
    return ROUTE_TO_TAB_MAP[cleanPath];
  }

  // Prefix matching
  if (cleanPath.startsWith('/bunpo') || cleanPath.startsWith('/grammar')) return 'grammar';
  if (cleanPath.startsWith('/kanji')) return 'kanji';
  if (cleanPath.startsWith('/tu-cua-toi')) return 'myvocab';
  if (cleanPath.startsWith('/tango') || cleanPath.startsWith('/vocabulary')) return 'vocabulary';
  if (cleanPath.startsWith('/cho') || cleanPath.startsWith('/listening')) return 'listening';
  if (cleanPath.startsWith('/shadowing')) return 'shadowing';
  if (cleanPath.startsWith('/nghe-chep')) return 'dictation';
  if (cleanPath.startsWith('/luyen-dich')) return 'translate';
  if (cleanPath.startsWith('/kinh-ngu')) return 'keigo';
  
  if (cleanPath.startsWith('/jlpt')) {
    if (cleanPath.includes('/listening')) return 'listening';
    if (cleanPath.includes('/grammar')) return 'grammar';
    if (cleanPath.includes('/kanji')) return 'kanji';
    if (cleanPath.includes('/reading')) return 'reading';
    return 'exam';
  }

  if (cleanPath.startsWith('/lo-trinh') || cleanPath.startsWith('/roadmap')) return 'roadmap';
  if (cleanPath.startsWith('/doc-hieu') || cleanPath.startsWith('/reading')) return 'reading';
  if (cleanPath.startsWith('/chat-ai') || cleanPath.startsWith('/japanese-chat')) return 'japanese-chat';
  if (cleanPath.startsWith('/cong-dong') || cleanPath.startsWith('/kaiwa')) return 'kaiwa';
  if (cleanPath.startsWith('/so-tay') || cleanPath.startsWith('/notebook')) return 'notebook';
  if (cleanPath.startsWith('/thanh-tich') || cleanPath.startsWith('/achievements')) return 'achievements';
  if (cleanPath.startsWith('/xep-hang')) return 'leaderboard';
  if (cleanPath.startsWith('/progress') || cleanPath.startsWith('/tien-do')) return 'progress';
  if (cleanPath.startsWith('/tu-dien') || cleanPath.startsWith('/dictionary')) return 'dictionary';
  if (cleanPath.startsWith('/luyen-viet') || cleanPath.startsWith('/handwriting')) return 'handwriting';
  if (cleanPath.startsWith('/tai-khoan') || cleanPath.startsWith('/profile')) return 'profile';
  if (cleanPath.startsWith('/cai-dat') || cleanPath.startsWith('/settings')) return 'profile';
  if (cleanPath.startsWith('/admin')) return 'admin';

  return 'practice';
}

/**
 * Get the descriptive page title for browser tab and header
 */
export function getRoutePageTitle(pathname: string): { title: string; subtitle?: string } {
  const cleanPath = pathname.split('?')[0].replace(/\/$/, '') || '/';

  if (cleanPath === '/') {
    return { title: 'Trung tâm Luyện tập', subtitle: 'Luyện tập tổng hợp hàng ngày' };
  }
  if (cleanPath.startsWith('/bunpo')) {
    return { title: 'Ngữ pháp (文法)', subtitle: 'Ngữ pháp JLPT đầy đủ' };
  }
  if (cleanPath.startsWith('/kanji')) {
    return { title: 'Hán tự (漢字)', subtitle: 'Tra cứu & luyện nhớ Kanji theo cấp độ' };
  }
  if (cleanPath.startsWith('/tu-cua-toi')) {
    return { title: 'Từ vựng của tôi', subtitle: 'Các từ bạn đã lưu từ bài đọc, từ điển và sổ tay' };
  }
  if (cleanPath.startsWith('/tango')) {
    return { title: 'Từ vựng (単語)', subtitle: 'Từ vựng cốt lõi kèm âm thanh & flashcard' };
  }
  if (cleanPath.startsWith('/cho')) {
    return { title: 'JLPT Listening (聴解)', subtitle: 'Luyện nghe đề thi thật trên YouTube' };
  }
  if (cleanPath.startsWith('/shadowing')) {
    return { title: 'Shadowing tiếng Nhật', subtitle: 'Luyện nhại YouTube, từ vựng, kanji và ngữ pháp' };
  }
  if (cleanPath.startsWith('/jlpt')) {
    if (cleanPath.includes('/listening')) {
      const match = cleanPath.match(/\/jlpt\/([a-z0-9]+)\/listening/i);
      const level = match ? match[1].toUpperCase() : '';
      return { title: `JLPT ${level} Listening`, subtitle: 'Đề thi nghe JLPT chuẩn định dạng' };
    }
    const match = cleanPath.match(/\/jlpt\/([a-z0-9]+)/i);
    const level = match ? match[1].toUpperCase() : '';
    return { title: `Luyện thi JLPT ${level}`.trim(), subtitle: 'Đề thi thử & luyện tập phản xạ' };
  }
  if (cleanPath.startsWith('/lo-trinh')) {
    return { title: 'Lộ trình JLPT', subtitle: 'Lộ trình từ N5 đến N1 bài bản' };
  }
  if (cleanPath.startsWith('/doc-hieu')) {
    return { title: 'Đọc hiểu & Tin tức (読解)', subtitle: 'Luyện đọc bài báo & hội thoại' };
  }
  if (cleanPath.startsWith('/chat-ai')) {
    return { title: 'Chat AI Tiếng Nhật', subtitle: 'Luyện giao tiếp cùng gia sư AI' };
  }
  if (cleanPath.startsWith('/cong-dong')) {
    return { title: 'Cộng đồng & Hội thoại', subtitle: 'Giao lưu học tập cùng cộng đồng' };
  }
  if (cleanPath.startsWith('/so-tay')) {
    return { title: 'Sổ tay từ vựng', subtitle: 'Từ đã lưu: quản lý sổ, flashcard và học từ của tôi' };
  }
  if (cleanPath.startsWith('/thanh-tich')) {
    return { title: 'Thành tựu', subtitle: 'Huy hiệu và cột mốc học tập đã mở khóa' };
  }
  if (cleanPath.startsWith('/xep-hang')) {
    return { title: 'Bảng xếp hạng', subtitle: 'Top EXP tuần, tháng, tổng và Streak' };
  }
  if (cleanPath.startsWith('/tu-dien')) {
    return { title: 'Từ điển Jisho', subtitle: 'Tra cứu từ vựng, kanji & ngữ pháp' };
  }
  if (cleanPath.startsWith('/luyen-viet')) {
    return { title: 'Luyện viết chữ & Chấm điểm AI', subtitle: 'Luyện nét viết Kanji & Kana' };
  }
  if (cleanPath.startsWith('/tai-khoan') || cleanPath.startsWith('/cai-dat')) {
    return { title: 'Tài khoản & Cài đặt', subtitle: 'Thông tin cá nhân & cài đặt ứng dụng' };
  }
  if (cleanPath.startsWith('/nang-cap')) {
    return { title: 'Nâng cấp VIP', subtitle: 'Gói VIP, mã giảm giá & thanh toán' };
  }
  if (cleanPath.startsWith('/nap-tien')) {
    return { title: 'Nạp Yên', subtitle: 'Gói Yên dùng trong cửa hàng' };
  }
  if (cleanPath.startsWith('/admin')) {
    return { title: 'Quản trị hệ thống', subtitle: 'Bảng điều khiển quản trị viên' };
  }

  return { title: 'Học tiếng Nhật', subtitle: 'Ứng dụng học tiếng Nhật PokoNihongo' };
}
