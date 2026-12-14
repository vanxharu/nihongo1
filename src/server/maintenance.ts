import type { Express } from 'express';
import { firebaseDb } from './firebaseStore';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { notifyAdmin } from './telegram';
import { endAnnouncement, postModeAnnouncement } from './announcementAuto';
import { type Maintenance, cleanMaintenance, maintenanceState, maintFillVars, vnWhen } from '../data/maintenance';

// Chế độ bảo trì, lưu ở server_settings/maintenance. Liên kết hai chiều với mẫu thông báo "Bảo trì hệ thống":
// - Đăng mẫu có tick "Bật chế độ bảo trì thật" → setMaintenance (announcementAuto.applyAuto).
// - Bật ở trang Quản trị → Bảo trì & thử thách (có tick "Đăng thông báo") → tự đăng bài từ mẫu + mail, bài tự xong khi hết giờ.
// - Tắt sớm → bài đi kèm tự kết thúc; xoá bài → huỷ bảo trì; hết giờ → app tự mở lại, cron dọn trạng thái và báo Telegram.
const doc = () => firebaseDb().collection('server_settings').doc('maintenance');
const fail = (res: any, status: number, error: string) => res.status(status).json({ success: false, error });

let cache: { at: number; value: Maintenance | null } | null = null;
export async function getMaintenance(): Promise<Maintenance | null> {
  if (!cache || Date.now() - cache.at > 10_000) cache = { at: Date.now(), value: ((await doc().get()).data() as Maintenance) || null };
  return cache.value;
}

/** Thông tin công khai cho app (không lộ người bật / id bài). null = không có bảo trì sắp tới. */
export function publicMaintenance(m: Maintenance | null, now = new Date()) {
  const state = maintenanceState(m, now);
  if (state === 'off' || !m) return null;
  return { state, startsAt: m.startsAt, endsAt: m.endsAt, ...(m.message && { message: m.message }) };
}

/** Bật (hoặc thay) lịch bảo trì. Lịch cũ còn bài đi kèm thì bài đó tự kết thúc. */
export async function setMaintenance(m: { startsAt: string; endsAt: string; message?: string; announcementId?: string }, by: string) {
  const prev = (await doc().get()).data() as Maintenance | undefined;
  const next: Maintenance = { on: true, startsAt: m.startsAt, endsAt: m.endsAt, ...(m.message && { message: m.message }), ...(m.announcementId && { announcementId: m.announcementId }), by, updatedAt: new Date().toISOString() };
  await doc().set(next);
  cache = null;
  if (prev?.announcementId && prev.announcementId !== m.announcementId && maintenanceState(prev) !== 'off') {
    await endAnnouncement(prev.announcementId, 'lịch bảo trì mới thay lịch cũ').catch(() => {});
  }
  await notifyAdmin('🛠️ Đã hẹn bảo trì', { Admin: by, 'Từ': vnWhen(next.startsAt), 'Đến': vnWhen(next.endsAt), 'Thông báo': next.announcementId ? 'có bài đi kèm' : 'không' }).catch(() => {});
  return next;
}

/** Tắt bảo trì (admin tắt sớm hoặc xoá bài đi kèm). Bài đi kèm (nếu còn) tự kết thúc. */
export async function stopMaintenance(by: string, reason: string, opts: { keepAnnouncement?: boolean } = {}) {
  const prev = (await doc().get()).data() as Maintenance | undefined;
  if (!prev?.on) return false;
  await doc().set({ ...prev, on: false, by, updatedAt: new Date().toISOString() });
  cache = null;
  if (prev.announcementId && !opts.keepAnnouncement) await endAnnouncement(prev.announcementId, reason).catch(() => {});
  await notifyAdmin('✅ Tắt bảo trì', { Admin: by, 'Lý do': reason }).catch(() => {});
  return true;
}

/** Admin xoá bài đang giữ lịch bảo trì → huỷ bảo trì. */
export async function onMaintenanceAnnouncementDeleted(id: string, by: string) {
  const m = (await doc().get()).data() as Maintenance | undefined;
  if (!m?.on || m.announcementId !== id || maintenanceState(m) === 'off') return false;
  return stopMaintenance(by, 'xoá thông báo bảo trì', { keepAnnouncement: true });
}

/** Cron: hết giờ bảo trì → tắt hẳn và báo Telegram (app đã tự mở lại theo giờ). */
export async function runMaintenanceAuto(now = new Date()): Promise<string | null> {
  const m = (await doc().get()).data() as Maintenance | undefined;
  if (!m?.on || Date.parse(m.endsAt) > now.getTime()) return null;
  await doc().set({ ...m, on: false, updatedAt: now.toISOString() });
  cache = null;
  await notifyAdmin('✅ Hết giờ bảo trì, app đã mở lại', { 'Từ': vnWhen(m.startsAt, now), 'Đến': vnWhen(m.endsAt, now) }).catch(() => {});
  return 'đã hết bảo trì';
}

export function registerMaintenance(app: Express) {
  // Công khai: app hỏi mỗi phút để hiện màn hình bảo trì / dải báo sắp bảo trì.
  app.get('/api/maintenance', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    try { res.json({ success: true, maintenance: publicMaintenance(await getMaintenance()), now: new Date().toISOString() }); }
    catch { res.json({ success: true, maintenance: null }); }
  });

  app.get('/api/admin/maintenance', requireAuth, requireAdmin, async (_req, res) => {
    cache = null;
    const m = await getMaintenance();
    res.json({ success: true, maintenance: m, state: maintenanceState(m) });
  });

  // Bật / hẹn bảo trì; announce: tự đăng bài từ mẫu "Bảo trì hệ thống" (mail tuỳ chọn), bài tự xong khi hết giờ.
  app.post('/api/admin/maintenance', requireAuth, requireAdmin, async (req: any, res) => {
    const by = req.dbUser.email || req.dbUser.uid;
    try {
      if (req.body?.on === false) return res.json({ success: true, stopped: await stopMaintenance(by, 'admin tắt sớm') });
      const parsed = cleanMaintenance(req.body);
      if ('error' in parsed) return fail(res, 400, parsed.error);
      const m = parsed.value;
      let announcementId: string | undefined, warn: string | undefined;
      if (req.body?.announce === true) {
        const r = await postModeAnnouncement('maintenance', maintFillVars(m), { mail: req.body?.mail === true, endsAt: m.endsAt }, by);
        if ('error' in r) warn = r.error; else announcementId = r.id;
      }
      const saved = await setMaintenance({ ...m, announcementId }, by);
      res.json({ success: true, maintenance: saved, state: maintenanceState(saved), ...(announcementId && { announcementId }), ...(warn && { warn }) });
    } catch (e: any) { console.error('[admin maintenance]', e); fail(res, 503, `Không lưu được bảo trì: ${String(e?.message || e).slice(0, 120)}`); }
  });
}
