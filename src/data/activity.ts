// Dùng chung client + server: bảng tin "ai vừa lên VIP / lên level".

export type ActivityEvent = { id: string; at: string; name: string; mine?: boolean } & ({ kind: 'vip'; plan: string } | { kind: 'level'; level: number });

export type ActivitySettings = {
  /** Số cộng thêm (có thể âm) vào số VIP thật khi hiển thị cho học viên. */
  vipCountOffset: number;
  showVipCount: boolean;
  vipToasts: boolean;
  levelToasts: boolean;
  /** Chỉ báo lên level từ cấp này trở lên (cấp thấp lên rất nhanh, báo hết sẽ bị loãng). */
  levelMin: number;
};
export const DEFAULT_ACTIVITY_SETTINGS: ActivitySettings = { vipCountOffset: 0, showVipCount: true, vipToasts: true, levelToasts: true, levelMin: 5 };

/** Che tên: giữ chữ đầu + chữ cái đầu của chữ cuối ("Minh Tuấn" → "Minh T***"); một chữ thì giữ tối đa 2 ký tự đầu ("Lan" → "La***"). */
export function maskName(raw: unknown): string {
  const words = String(raw || '').trim().split(/\s+/).filter(Boolean).map(w => [...w]);
  if (!words.length) return '';
  if (words.length === 1) return words[0].slice(0, Math.min(2, Math.max(1, words[0].length - 1))).join('') + '***';
  return `${words[0].join('')} ${words[words.length - 1][0]}***`;
}

export function activityText(e: ActivityEvent): string {
  const who = e.name || 'Một học viên';
  return e.kind === 'vip' ? `${who} vừa nâng cấp VIP ${e.plan}` : `${who} vừa lên cấp ${e.level}`;
}
