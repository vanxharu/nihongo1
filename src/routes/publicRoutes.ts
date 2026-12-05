/** Pages guests may open without signing in (SEO pilot: JLPT N5 grammar). Everything else stays behind the login gate. */
const N5_LESSONS = 25; // N5 grammar lessons are 1–25; 26+ are N4.

export function isPublicPath(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, '').toLowerCase();
  if (path === '/jlpt/n5/grammar') return true;
  const lesson = path.match(/^\/bunpo\/(\d{1,2})$/);
  return !!lesson && Number(lesson[1]) >= 1 && Number(lesson[1]) <= N5_LESSONS;
}

/** Search snippet for a public page, or null to keep the site default. */
export function publicPageDescription(pathname: string): string | null {
  if (!isPublicPath(pathname)) return null;
  const lesson = pathname.match(/\/bunpo\/(\d+)/)?.[1];
  return lesson
    ? `Ngữ pháp tiếng Nhật JLPT N5 – bài ${Number(lesson)}: mẫu câu, giải thích bằng tiếng Việt, ví dụ và bài luyện tập.`
    : 'Danh sách 25 bài ngữ pháp tiếng Nhật JLPT N5 với giải thích bằng tiếng Việt, ví dụ và bài luyện tập.';
}

/** Unique tab/search title for a public page, or null to keep the route title. */
export function publicPageTitle(pathname: string): string | null {
  if (!isPublicPath(pathname)) return null;
  const lesson = pathname.match(/\/bunpo\/(\d+)/)?.[1];
  return lesson ? `Ngữ pháp JLPT N5 – Bài ${Number(lesson)}` : 'Ngữ pháp JLPT N5 – 25 bài';
}
