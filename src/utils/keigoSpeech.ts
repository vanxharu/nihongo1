/** Bỏ ghi chú trong ngoặc trước khi đọc to. */
export const speakable = (s: string) => s.replace(/（[^）]*）/g, '').replace(/\([^)]*\)/g, '').trim();
