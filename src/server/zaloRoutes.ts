import type { Express } from 'express';
import { firebaseDb } from './firebaseStore';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { notifyAdmin, userLines } from './telegram';
import { tooFast } from './rateLimit';
import { refreshRuntimeConfig } from './runtimeConfig';
import { displayPhone, normalizeVnPhone, sendZns, zaloAccessToken, zaloAvailable, zaloConfigured, zaloLastError, zaloTemplateId, ZALO_TEMPLATE_KEYS, type ZaloJob } from './zalo';

const users = () => firebaseDb().collection('app_users');

export function registerZalo(app: Express) {
  // Trang Tài khoản: hiện mục "Nhắc học qua Zalo" khi admin đã cấu hình xong.
  app.get('/api/user/zalo', requireAuth, (req: any, res) => {
    res.set('Cache-Control', 'no-store').json({ available: zaloAvailable(), on: req.dbUser.zaloOn === true, phone: displayPhone(req.dbUser.zaloPhone) });
  });

  // Bật/tắt và lưu số điện thoại Zalo. Bật mà chưa có số thì bắt buộc nhập số.
  app.post('/api/user/zalo', requireAuth, async (req: any, res) => {
    const uid = req.dbUser.uid;
    if (tooFast(`zalo-prefs:${uid}`, 10)) return res.status(429).json({ success: false, error: 'Bạn thao tác quá nhanh, thử lại sau ít phút.' });
    const on = req.body?.on === true;
    let phone: string | null = req.dbUser.zaloPhone || null;
    if (typeof req.body?.phone === 'string' && req.body.phone.trim()) {
      phone = normalizeVnPhone(req.body.phone);
      if (!phone) return res.status(400).json({ success: false, error: 'Số điện thoại chưa đúng. Nhập số di động Việt Nam, vd 0912 345 678.' });
    }
    if (on && !phone) return res.status(400).json({ success: false, error: 'Nhập số điện thoại dùng Zalo để bật nhắc học.' });
    if (on && !zaloAvailable()) return res.status(503).json({ success: false, error: 'Nhắc học qua Zalo chưa mở, thử lại sau.' });
    try {
      await users().doc(uid).update({ zaloOn: on, ...(phone && { zaloPhone: phone }), zaloUpdatedAt: new Date().toISOString() });
      const changedPhone = phone !== (req.dbUser.zaloPhone || null);
      if (on !== (req.dbUser.zaloOn === true) || changedPhone) {
        await notifyAdmin(on ? '💬 Học viên bật nhắc học qua Zalo' : '🔕 Học viên tắt nhắc học qua Zalo', userLines(req.dbUser), { 'SĐT Zalo': displayPhone(phone || undefined), ...(changedPhone && { 'Đổi số': 'có' }) });
      }
      res.json({ success: true, on, phone: displayPhone(phone || undefined) });
    } catch { res.status(503).json({ success: false, error: 'Không lưu được, thử lại sau.' }); }
  });

  // Admin: trạng thái + gửi thử một tin ZNS (mẫu của khung giờ đã chọn) tới số admin nhập. Tin thử cũng bị Zalo tính phí.
  app.get('/api/admin/zalo/status', requireAuth, requireAdmin, async (_req, res) => {
    const templates = Object.fromEntries((Object.keys(ZALO_TEMPLATE_KEYS) as ZaloJob[]).map(j => [j, zaloTemplateId(j) || '']));
    let subscribers: number | null = null;
    try { subscribers = (await users().where('zaloOn', '==', true).count().get()).data().count; } catch { /* chỉ là thống kê */ }
    res.set('Cache-Control', 'no-store').json({ configured: zaloConfigured(), available: zaloAvailable(), templates, subscribers, lastError: zaloLastError() });
  });
  app.post('/api/admin/zalo/test', requireAuth, requireAdmin, async (req: any, res) => {
    await refreshRuntimeConfig(true);
    const job = (['evening', 'nag', 'dawn'] as ZaloJob[]).includes(req.body?.job) ? req.body.job as ZaloJob : 'evening';
    if (!zaloConfigured()) return res.json({ success: false, error: 'Thiếu App ID, App secret hoặc refresh token Zalo: điền rồi bấm Lưu trước.' });
    const phone = normalizeVnPhone(req.body?.phone);
    if (!phone) return res.json({ success: false, error: 'Nhập số điện thoại nhận tin thử (số di động Việt Nam).' });
    if (!await zaloAccessToken()) return res.json({ success: false, error: zaloLastError() || 'Không lấy được access token Zalo.' });
    const templateId = zaloTemplateId(job);
    if (!templateId) return res.json({ success: true, tokenOnly: true, message: 'Token Zalo hoạt động. Chưa có mã mẫu cho khung giờ này nên chưa gửi tin thử.' });
    const r = await sendZns(phone, templateId, { customer_name: req.dbUser.name || 'Admin', streak: '5', due_count: '12', date: new Date().toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) }, `test-${Date.now()}`);
    res.json(r.ok ? { success: true, message: `Đã gửi tin thử tới ${displayPhone(phone)}. Mở Zalo để xem.` } : { success: false, error: r.reason });
  });
}
