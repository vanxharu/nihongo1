// One rule everywhere: a study day is a (Vietnam-time) date in studyDays — a day the learner earned XP.
// The streak is the run of consecutive study days ending today, or yesterday while today is not studied yet.
export const vnDate = (d: Date = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);
export const addDays = (day: string, n: number) => { const t = new Date(`${day}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

export function computeStreak(studyDays: unknown, today = vnDate()): number {
  const days = new Set(Array.isArray(studyDays) ? studyDays.filter((d): d is string => typeof d === 'string') : []);
  let day = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(day)) { n++; day = addDays(day, -1); }
  return n;
}

/** The Monday → Sunday week around `today`: each date, whether it was studied, and whether it is today or still ahead. */
export function streakWeek(studyDays: unknown, today = vnDate()) {
  const days = new Set(Array.isArray(studyDays) ? studyDays : []);
  const monday = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  return ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((label, i) => {
    const ymd = addDays(monday, i);
    return { label, ymd, done: days.has(ymd), isToday: ymd === today, future: ymd > today };
  });
}

/** Back after a break: days missed and the streak that ended, or null when yesterday was studied or there is no earlier study day. */
export function comeback(studyDays: unknown, today = vnDate()): { away: number; lost: number } | null {
  const past = (Array.isArray(studyDays) ? studyDays : []).filter((d): d is string => typeof d === 'string' && d < today).sort();
  const last = past[past.length - 1];
  if (!last || last >= addDays(today, -1)) return null;
  const away = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${last}T00:00:00Z`)) / 86_400_000) - 1;
  return { away, lost: computeStreak(past, last) };
}

/** Streaks with the bigger celebration (the Android app has the same list in Rewards.kt). */
export const STREAK_MILESTONES = [7, 14, 30, 50, 100, 200, 365];
