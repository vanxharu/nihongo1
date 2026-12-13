// Dùng chung client + server: bảng tin "ai vừa lên VIP / lên level".

export type ActivityEvent = { id: string; at: string; name: string; mine?: boolean } & ({ kind: 'vip'; plan: string } | { kind: 'level'; level: number } | { kind: 'rank'; rank: number });

export type ActivitySettings = {
  /** Số cộng thêm (có thể âm) vào số VIP thật khi hiển thị cho học viên. */
  vipCountOffset: number;
  showVipCount: boolean;
  vipToasts: boolean;
  levelToasts: boolean;
  /** Chỉ báo lên level từ cấp này trở lên (cấp thấp lên rất nhanh, báo hết sẽ bị loãng). */
  levelMin: number;
  /** Báo khi có người lên top 1-3 bảng xếp hạng tuần. */
  rankToasts: boolean;
  /** Báo riêng cho học viên khi bị người khác vượt trên bảng tuần. */
  overtakeAlerts: boolean;
};
export const DEFAULT_ACTIVITY_SETTINGS: ActivitySettings = { vipCountOffset: 0, showVipCount: true, vipToasts: true, levelToasts: true, levelMin: 5, rankToasts: true, overtakeAlerts: true };

/** Che tên: giữ chữ đầu + chữ cái đầu của chữ cuối ("Minh Tuấn" → "Minh T***"); một chữ thì giữ tối đa 2 ký tự đầu ("Lan" → "La***"). */
export function maskName(raw: unknown): string {
  const words = String(raw || '').trim().split(/\s+/).filter(Boolean).map(w => [...w]);
  if (!words.length) return '';
  if (words.length === 1) return words[0].slice(0, Math.min(2, Math.max(1, words[0].length - 1))).join('') + '***';
  return `${words[0].join('')} ${words[words.length - 1][0]}***`;
}

export function activityText(e: ActivityEvent): string {
  const who = e.name || 'Một học viên';
  if (e.kind === 'rank') return `${who} vừa lên top ${e.rank} bảng xếp hạng tuần`;
  return e.kind === 'vip' ? `${who} vừa nâng cấp VIP ${e.plan}` : `${who} vừa lên cấp ${e.level}`;
}

/** Thông báo riêng "X đã vượt mặt bạn": gộp mọi lần bị vượt chưa xem thành một thông báo. */
export type OvertakeAlert = { at: string; by: string; count: number; rank: number | null };
export function overtakeText(a: OvertakeAlert): string {
  const who = a.by || 'Một học viên';
  const more = a.count > 1 ? ` và ${a.count - 1} người khác` : '';
  return `${who}${more} vừa vượt mặt bạn trên bảng xếp hạng tuần${a.rank ? `, bạn đang hạng #${a.rank}` : ''}`;
}
