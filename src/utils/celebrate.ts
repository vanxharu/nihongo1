// Độ "hoành tráng" (1 → 5) của các màn mừng: chuỗi ngày càng dài, làm bài càng đúng thì hiệu ứng càng nhiều.

/** Chuỗi ngày: 1-2 · 3-6 · 7-29 · 30-99 · 100+. */
export const streakTier = (streak: number) => (streak >= 100 ? 5 : streak >= 30 ? 4 : streak >= 7 ? 3 : streak >= 3 ? 2 : 1);

/** Kết quả bài: <50% · 50-79% · 80-94% · 95-99% · 100%. Chỉ xem thẻ, không trả lời → mức 2. */
export function lessonTier(right: number, answered: number) {
  if (answered <= 0) return 2;
  const pct = (right / answered) * 100;
  return pct >= 100 ? 5 : pct >= 95 ? 4 : pct >= 80 ? 3 : pct >= 50 ? 2 : 1;
}

/** Số sao (0-3) cho màn kết quả bài. */
export const lessonStars = (right: number, answered: number) => {
  const t = lessonTier(right, answered);
  return answered <= 0 ? 0 : t >= 5 ? 3 : t >= 3 ? 2 : t >= 2 ? 1 : 0;
};

/** Lên cấp: danh hiệu càng cao càng nhiều hiệu ứng, đổi danh hiệu cộng thêm một mức. */
export const levelTier = (from: number, to: number) => Math.min(5, Math.max(2, levelBand(to)) + (levelBand(from) !== levelBand(to) ? 1 : 0));

/** Danh hiệu theo level, cùng mốc với getPlayerLevelInfo: 0 Tập sự … 6 Huyền thoại. */
export const levelBand = (level: number) => (level >= 36 ? 6 : level >= 26 ? 5 : level >= 19 ? 4 : level >= 13 ? 3 : level >= 8 ? 2 : level >= 4 ? 1 : 0);
