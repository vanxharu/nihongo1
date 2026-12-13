import type { Express, Response } from 'express';
import { firebaseDb } from './firebaseStore';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { notifyAdmin } from './telegram';
import { maskName, type ActivityEvent, type ActivityPromo, type ActivitySettings, DEFAULT_ACTIVITY_SETTINGS } from '../data/activity';
import { getVipSale } from './billing';
import { coupons, describeCoupon } from './coupons';
import { couponError, normalizeCode, type Coupon } from '../data/coupon';

// Thông báo nổi "ai vừa lên VIP / lên level" và số học viên VIP hiện trên tab Nâng cấp.
// Máy chủ ghi sự kiện (tên đã che, học viên tắt hiện tên thì ghi "Một học viên"); trình duyệt hỏi lại vài chục giây một lần.
const users = () => firebaseDb().collection('app_users');
const feed = () => firebaseDb().collection('activity_feed');
const settingsDoc = () => firebaseDb().collection('server_settings').doc('activity');
const fail = (res: Response, status: number, error: string) => res.status(status).json({ success: false, error });
const FEED_WINDOW_MS = 24 * 3600_000;

let settingsCache: { at: number; value: ActivitySettings } | null = null;
export async function getSettings(): Promise<ActivitySettings> {
  if (!settingsCache || Date.now() - settingsCache.at > 30_000) {
    const value = { ...DEFAULT_ACTIVITY_SETTINGS, ...((await settingsDoc().get()).data() || {}) } as ActivitySettings;
    settingsCache = { at: Date.now(), value };
  }
  return settingsCache.value;
}

async function realVipCount() {
  return (await users().where('isVip', '==', true).count().get()).data().count;
}

/** Ghi một sự kiện vào bảng tin. Không bao giờ làm hỏng việc chính (mua VIP, lưu tiến độ). */
export async function recordActivity(user: any, event: { kind: 'vip'; plan: string } | { kind: 'level'; level: number } | { kind: 'rank'; rank: number }) {
  try {
    const s = await getSettings();
    if (event.kind === 'vip' && !s.vipToasts) return;
    if (event.kind === 'level' && (!s.levelToasts || event.level < s.levelMin)) return;
    if (event.kind === 'rank' && !s.rankToasts) return;
    const rawName = user?.name || String(user?.email || '').split('@')[0];
    const row: ActivityEvent & { uid: string } = {
      id: '', uid: String(user?.uid || ''), at: new Date().toISOString(),
      name: user?.hideActivity ? '' : maskName(rawName),
      ...(event.kind === 'vip' ? { kind: 'vip', plan: event.plan } : event.kind === 'rank' ? { kind: 'rank', rank: event.rank } : { kind: 'level', level: event.level }),
    };
    const ref = feed().doc();
    await ref.set({ ...row, id: ref.id });
    feedCache = null;
  } catch (e) { console.error('[activity]', e); }
}

/** Khuyến mãi thật đang chạy: đợt giảm giá còn hạn, mã coupon admin chọn còn dùng được và còn suất (có giới hạn lượt). */
async function readPromo(s: ActivitySettings): Promise<ActivityPromo> {
  const out: ActivityPromo = {};
  const sale = s.saleToasts ? await getVipSale() : null;
  if (sale) out.sale = { percent: sale.percent, until: sale.until };
  const code = normalizeCode(s.promoCoupon);
  if (code) {
    const c = (await coupons().doc(code).get()).data() as Coupon | undefined;
    if (c && c.maxUses != null && !couponError(c)) out.coupon = { code: c.code, text: describeCoupon(c), left: c.maxUses - (Number(c.used) || 0), expiresAt: c.expiresAt || null };
  }
  return out;
}

let feedCache: { at: number; value: { vipCount: number; promo: ActivityPromo; events: (ActivityEvent & { uid?: string })[] } } | null = null;
async function readFeed() {
  if (!feedCache || Date.now() - feedCache.at > 20_000) {
    const since = new Date(Date.now() - FEED_WINDOW_MS).toISOString();
    const s = await getSettings();
    const [snap, count, promo] = await Promise.all([feed().where('at', '>=', since).orderBy('at', 'desc').limit(20).get(), realVipCount(), readPromo(s).catch(() => ({}))]);
    feedCache = { at: Date.now(), value: { vipCount: Math.max(0, count + (Number(s.vipCountOffset) || 0)), promo, events: snap.docs.map(d => d.data() as any) } };
  }
  return feedCache.value;
}

export function registerActivityFeed(app: Express) {
  // Công khai: số VIP hiển thị + sự kiện 24 giờ qua. Không trả uid; chỉ báo sự kiện nào là của chính người hỏi (?me=uid) để khỏi tự thông báo cho mình.
  app.get('/api/activity/feed', async (req, res) => {
    try {
      const { vipCount, promo, events } = await readFeed();
      const s = await getSettings();
      const me = String(req.query.me || '');
      res.set('Cache-Control', 'no-store');
      res.json({ success: true, vipCount, showVipCount: s.showVipCount, promo, events: events.map(({ uid, ...e }) => ({ ...e, ...(me && uid === me && { mine: true }) })) });
    } catch (e) { console.error('[activity feed]', e); fail(res, 503, 'Không tải được thông báo.'); }
  });

  app.post('/api/user/activity-prefs', requireAuth, async (req: any, res) => {
    try {
      const hide = req.body?.hide === true;
      await users().doc(req.dbUser.uid).update({ hideActivity: hide });
      res.json({ success: true, hideActivity: hide });
    } catch { fail(res, 503, 'Không lưu được cài đặt.'); }
  });

  app.get('/api/admin/activity', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const [settings, realCount] = await Promise.all([getSettings(), realVipCount()]);
      res.json({ success: true, settings, realCount, promo: await readPromo(settings).catch(() => ({})) });
    } catch { fail(res, 503, 'Không tải được cài đặt.'); }
  });

  app.post('/api/admin/activity', requireAuth, requireAdmin, async (req: any, res) => {
    const b = req.body || {};
    const offset = Math.round(Number(b.vipCountOffset) || 0), levelMin = Math.round(Number(b.levelMin) || 1);
    if (Math.abs(offset) > 1_000_000 || levelMin < 1 || levelMin > 1000) return fail(res, 400, 'Số không hợp lệ.');
    try {
      const promoCoupon = normalizeCode(b.promoCoupon);
      if (promoCoupon && !(await coupons().doc(promoCoupon).get()).exists) return fail(res, 400, `Không có mã ${promoCoupon}.`);
      const settings: ActivitySettings = { vipCountOffset: offset, showVipCount: b.showVipCount !== false, vipToasts: b.vipToasts !== false, levelToasts: b.levelToasts !== false, levelMin, rankToasts: b.rankToasts !== false, overtakeAlerts: b.overtakeAlerts !== false, saleToasts: b.saleToasts !== false, promoCoupon };
      const before = await getSettings();
      await settingsDoc().set(settings);
      settingsCache = null; feedCache = null;
      if (before.vipCountOffset !== offset) await notifyAdmin('🎛️ Admin chỉnh số VIP hiển thị', { Admin: req.dbUser.email || req.dbUser.uid, 'Cộng thêm': `${offset > 0 ? '+' : ''}${offset}` });
      res.json({ success: true, settings, realCount: await realVipCount(), promo: await readPromo(settings).catch(() => ({})) });
    } catch { fail(res, 503, 'Không lưu được cài đặt.'); }
  });
}
