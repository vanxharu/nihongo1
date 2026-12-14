import type { Express } from 'express';
import { firebaseDb } from './firebaseStore';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { sendTemplateResult } from './mailTemplateStore';
import { MAIL_DEFS, type MailKey, type MailVars } from '../data/mailTemplates';
import { activeSale, LIFETIME, type VipSale } from '../data/vip';
import { isNewUser, type Coupon } from '../data/coupon';
import { balanceText, getVipSale, saleMailVars } from './billing';
import { coupons, redemptions, describeCoupon } from './coupons';
import { jpyToVnd } from './exchangeRate';
import { MailBatch, notifyMailBatch } from './telegram';
import { runPool } from './mailEvents';

// Mail khuyến mãi tự động theo sự kiện thật: mở đợt giảm giá VIP, đếm ngược trước giờ kết thúc, mã coupon sắp hết suất.
// Cron mỗi giờ (/api/cron/tick) gọi runPromoMail. Mỗi "đợt" có id riêng; học viên đã nhận đợt nào thì ghi promoLog.<id>
// nên chạy tiếp (hết 50 giây) hay gọi lại nhiều lần cũng không gửi trùng. Mail học tập / khuyến mãi tôn trọng "huỷ nhận".

export type PromoMailSettings = { saleStart: boolean; saleHours: number[]; coupon: boolean; couponLeft: number };
export const DEFAULT_PROMO_SETTINGS: PromoMailSettings = { saleStart: true, saleHours: [24, 3], coupon: true, couponLeft: 10 };
const settingsDoc = () => firebaseDb().collection('server_settings').doc('promo-mail');
const runsDoc = () => firebaseDb().collection('server_settings').doc('promo-mail-runs');
const users = () => firebaseDb().collection('app_users');

export function cleanPromoSettings(raw: any): PromoMailSettings {
  const d = DEFAULT_PROMO_SETTINGS;
  const list = Array.isArray(raw?.saleHours) ? raw.saleHours : typeof raw?.saleHours === 'string' ? raw.saleHours.split(/[,\s]+/) : d.saleHours;
  const hours = [...new Set<number>(list.map((h: any) => Math.round(Number(h))).filter((h: number) => h >= 1 && h <= 168))].sort((a, b) => b - a).slice(0, 4);
  const left = Math.round(Number(raw?.couponLeft));
  return {
    saleStart: raw?.saleStart === undefined ? d.saleStart : raw.saleStart !== false,
    saleHours: raw?.saleHours === undefined ? d.saleHours : hours,
    coupon: raw?.coupon === undefined ? d.coupon : raw.coupon !== false,
    couponLeft: left >= 1 && left <= 100_000 ? left : d.couponLeft,
  };
}
let settingsCache: { at: number; value: PromoMailSettings } | null = null;
export async function getPromoSettings(): Promise<PromoMailSettings> {
  if (settingsCache && Date.now() - settingsCache.at < 60_000) return settingsCache.value;
  try { settingsCache = { at: Date.now(), value: cleanPromoSettings((await settingsDoc().get()).data() || {}) }; }
  catch { return DEFAULT_PROMO_SETTINGS; }
  return settingsCache.value;
}

/** Một đợt mail cần gửi. done: các id khác được tính là đã xong khi đợt này xong (vd mail mở bán thay cho mốc đếm ngược đã qua). */
export type PromoTrigger = { id: string; key: MailKey; label: string; vars: MailVars; newUsersOnly?: boolean; coupon?: string; done: string[] };

const safeId = (s: string) => s.replace(/[^A-Za-z0-9_]/g, '_');
const vnTime = (iso: string) => new Date(iso).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }).replace(',', '');
/** "3 giờ" / "45 phút" theo thời gian còn lại thật. */
export function timeLeftText(ms: number): Record<'vi' | 'en' | 'ja', string> {
  const h = ms / 3_600_000;
  if (h >= 1) { const n = Math.round(h); return { vi: `${n} giờ`, en: `${n} hour${n > 1 ? 's' : ''}`, ja: `${n}時間` }; }
  const m = Math.max(1, Math.round(ms / 60_000));
  return { vi: `${m} phút`, en: `${m} minutes`, ja: `${m}分` };
}

/** Các đợt đến lúc gửi (hàm thuần, để test). finished = id các đợt đã gửi xong. */
export function dueTriggers(settings: PromoMailSettings, sale: VipSale | undefined, list: Coupon[], finished: Record<string, unknown>, now = new Date()): PromoTrigger[] {
  const out: PromoTrigger[] = [];
  const s = activeSale(sale, now);
  // Đợt bật kèm thông báo có thể tắt mail riêng (mail: false), hoặc bắt gửi mail mở bán dù cài đặt chung tắt (mail: true).
  if (s && s.mail !== false) {
    const sid = `sale_${Date.parse(s.until)}`, left = Date.parse(s.until) - now.getTime();
    const hourIds = settings.saleHours.map(h => ({ h, id: `${sid}_h${h}` }));
    const passed = hourIds.filter(x => left <= x.h * 3_600_000).map(x => x.id); // các mốc đếm ngược đã tới
    const base = { ...saleMailVars(s), sale_until: vnTime(s.until) };
    const startId = `${sid}_start`;
    if (left < 30 * 60_000) { /* sắp hết giờ: mail tới nơi thì đợt đã đóng */ }
    else if ((settings.saleStart || s.mail === true) && !finished[startId]) {
      out.push({ id: startId, key: 'sale_start', label: MAIL_DEFS.sale_start.label, vars: base, done: passed });
    } else {
      // Chỉ gửi mốc gần nhất đã tới (bỏ qua các mốc xa hơn đã lỡ), và chưa gửi đợt nào cho mốc này.
      const next = hourIds.filter(x => passed.includes(x.id)).sort((a, b) => a.h - b.h)[0];
      if (next && !finished[next.id]) out.push({ id: next.id, key: 'sale_ending', label: `${MAIL_DEFS.sale_ending.label} · mốc ${next.h} giờ`, vars: { ...base, time_left: timeLeftText(left) }, done: passed });
    }
  }
  if (settings.coupon) {
    for (const c of list) {
      if (!c.announce || c.active === false || c.maxUses == null) continue;
      if (c.expiresAt && Date.parse(c.expiresAt) <= now.getTime()) continue;
      const left = c.maxUses - (Number(c.used) || 0), id = safeId(`coupon_${c.code}_low`);
      if (left <= 0 || left > settings.couponLeft || finished[id]) continue;
      out.push({ id, key: 'coupon_low', label: `${MAIL_DEFS.coupon_low.label} · ${c.code}`, coupon: c.code, newUsersOnly: !!c.newUsersOnly, done: [],
        vars: { coupon: c.code, offer: describeCoupon(c), left, coupon_until: c.expiresAt ? vnTime(c.expiresAt) : { vi: 'không giới hạn', en: 'no expiry', ja: '期限なし' } } });
    }
  }
  return out;
}

/** Người nhận một đợt: có email, chưa huỷ nhận, chưa nhận đợt này; mail giảm giá bỏ qua VIP trọn đời; mã coupon bỏ qua ai đã dùng mã. */
export function wantsPromo(t: Pick<PromoTrigger, 'id' | 'key' | 'newUsersOnly'>, u: any, usedCoupon = false) {
  if (!u?.email || u.emailOptOut || u.promoLog?.[t.id] || u.disabled) return false;
  if (t.key !== 'coupon_low') return u.vipUntil !== LIFETIME;
  return !usedCoupon && (!t.newUsersOnly || isNewUser(u));
}

/** Giữ chỗ chạy (chống hai lượt cron cùng lúc); trả danh sách id đã xong. */
async function claimRun(): Promise<Record<string, unknown> | null> {
  return firebaseDb().runTransaction(async tx => {
    const runs = (await tx.get(runsDoc())).data() || {};
    if (Date.now() - (Number(runs.lease) || 0) < 70_000) return null;
    tx.set(runsDoc(), { lease: Date.now() }, { merge: true });
    return runs.done || {};
  });
}

/** Gửi các đợt đến hạn trong thời gian còn lại; báo Telegram mỗi đợt có gửi. Trả tóm tắt cho /api/cron/tick. */
export async function runPromoMail(deadline: number): Promise<Record<string, string>> {
  const settings = await getPromoSettings();
  const [sale, couponSnap] = await Promise.all([getVipSale(), settings.coupon ? coupons().where('announce', '==', true).get() : null]);
  if (!settings.saleStart && !settings.saleHours.length && !settings.coupon && sale?.mail !== true) return {};
  const peek = (await runsDoc().get()).data()?.done || {};
  if (!dueTriggers(settings, sale, couponSnap?.docs.map(d => d.data() as Coupon) || [], peek).length) return {};
  const finished = await claimRun();
  if (!finished) return { promo: 'đang chạy ở lượt khác' };
  const out: Record<string, string> = {};
  const doneNow: Record<string, string> = {};
  try {
    const triggers = dueTriggers(settings, sale, couponSnap?.docs.map(d => d.data() as Coupon) || [], finished);
    const { rate } = await jpyToVnd();
    const all = (await users().get()).docs;
    for (const t of triggers) {
      if (Date.now() > deadline) { out[t.id] = 'để lượt sau'; continue; }
      const used = t.coupon ? new Set((await redemptions().where('code', '==', t.coupon).get()).docs.map(d => d.data().uid)) : new Set();
      const todo = all.filter(d => wantsPromo(t, d.data(), used.has(d.id)));
      const batch = new MailBatch();
      batch.unfinished = await runPool(todo, 5, deadline, async doc => {
        const u = doc.data();
        try {
          const r = await sendTemplateResult(t.key, { ...u, uid: doc.id }, { ...t.vars, balance: balanceText(u.coins, rate) }, MAIL_DEFS[t.key].path);
          // Ghi cả khi không gửi được vì lý do của học viên (huỷ nhận…) là không cần: wantsPromo đã lọc; lỗi SMTP thì để lượt sau thử lại.
          if (batch.add(u, t.label, r)) await doc.ref.update({ [`promoLog.${t.id}`]: new Date().toISOString() });
        } catch (e: any) { batch.add(u, t.label, { ok: false, reason: `lỗi máy chủ: ${String(e?.message || e).slice(0, 60)}` }); }
      });
      const complete = !batch.unfinished;
      if (complete) for (const id of [t.id, ...t.done]) doneNow[id] = new Date().toISOString();
      out[t.id] = `${batch.sent}/${todo.length} mail${complete ? '' : ', còn lại gửi tiếp lượt sau'}`;
      if (batch.items.length || complete) {
        const info: Record<string, string | number> = { 'Đợt': t.label, 'Người nhận': `${todo.length} học viên` };
        if (t.key !== 'coupon_low') info['Giảm'] = `${t.vars.percent}% đến ${t.vars.sale_until}`;
        else info['Mã'] = `${t.coupon} còn ${t.vars.left} suất`;
        if (!complete) info['Còn lại'] = 'gửi tiếp ở lượt cron kế tiếp';
        await notifyMailBatch('📣 Mail khuyến mãi tự động', info, batch);
      }
    }
  } finally {
    await runsDoc().set({ lease: 0, ...(Object.keys(doneNow).length && { done: doneNow }) }, { merge: true });
  }
  return out;
}

export function registerPromoMail(app: Express) {
  app.get('/api/admin/promo-mail', requireAuth, requireAdmin, async (_req, res) => {
    settingsCache = null;
    try {
      const [settings, runs] = await Promise.all([getPromoSettings(), runsDoc().get()]);
      res.json({ success: true, settings, sent: Object.keys(runs.data()?.done || {}).length });
    } catch { res.status(503).json({ success: false, error: 'Không tải được cài đặt mail khuyến mãi.' }); }
  });
  app.post('/api/admin/promo-mail', requireAuth, requireAdmin, async (req: any, res) => {
    try {
      const settings = cleanPromoSettings(req.body || {});
      await settingsDoc().set(settings);
      settingsCache = null;
      res.json({ success: true, settings });
    } catch (e: any) { res.status(503).json({ success: false, error: `Không lưu được: ${String(e?.message || e).slice(0, 120)}` }); }
  });
}
