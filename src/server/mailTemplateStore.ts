import type { Express } from 'express';
import { firebaseDb } from './firebaseStore';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { APP_URL, sendMail, sendMailResult, unsubscribeUrl } from './mailer';
import { MAIL_DEFS, MAIL_KEYS, LANGS, OPT_OUT_KEYS, defaultTemplate, renderMail, SAMPLE_WORD, type MailKey, type WordOfDay, type MailTemplate, type MailVars, type Lang } from '../data/mailTemplates';

// Mẫu mail admin sửa: lưu ở Firestore mail_templates/{key}, đè lên mặc định trong code. Cache 60 giây mỗi instance.
const col = () => firebaseDb().collection('mail_templates');
let cache: { at: number; map: Map<string, any> } | null = null;

/** Bản admin lưu từ trước khi đổi thương hiệu: đổi Shiba/Nihongo cũ sang Poko/PokoNihongo. */
export const poko = (t: string) => t.replace(/Nihon Shiba/g, 'Poko').replace(/(?<![A-Za-z])Shiba(?![A-Za-z])/g, 'Poko').replace(/柴犬/g, 'ポコ')
  .replace(/vẫy đuôi/g, 'vỗ cánh').replace(/🐕|🐾/gu, '🐧').replace(/(?<![A-Za-z])(NihonGo!|Nihongo)(?![A-Za-z])/g, 'PokoNihongo').replace(/\/brand\/nihon-shiba-[\w-]+\.(png|svg|webp)/g, '/brand/poko-mail-180.png');

/** Gộp bản lưu với mặc định: luôn đủ 3 ngôn ngữ, chỉ nhận trường hợp lệ. */
export function mergeTemplate(key: MailKey, saved: any): MailTemplate {
  const base = defaultTemplate(key);
  if (!saved || typeof saved !== 'object') return base;
  const langs = Array.isArray(saved.langs) ? saved.langs.filter((l: any): l is Lang => LANGS.some(x => x.id === l)) : [];
  const text = { ...base.text };
  for (const { id } of LANGS) {
    const t = saved.text?.[id];
    if (t && typeof t === 'object') text[id] = { ...text[id], ...Object.fromEntries(['subject', 'title', 'body', 'cta'].filter(f => typeof t[f] === 'string').map(f => [f, poko(t[f]).slice(0, f === 'body' ? 8000 : 300)])) };
  }
  const html = saved.html && typeof saved.html.html === 'string' ? { subject: poko(String(saved.html.subject || '')).slice(0, 300), html: poko(saved.html.html).slice(0, 100_000) } : undefined;
  return { langs: [...new Set(langs)].length ? [...new Set(langs)] as Lang[] : base.langs, mode: saved.mode === 'html' && html?.html ? 'html' : 'text', text, html, enabled: saved.enabled !== false };
}

async function savedMap() {
  if (!cache || Date.now() - cache.at > 60_000) cache = { at: Date.now(), map: new Map((await col().get()).docs.map(d => [d.id, d.data()])) };
  return cache.map;
}
export async function getTemplate(key: MailKey) {
  try { return mergeTemplate(key, (await savedMap()).get(key)); } catch { return defaultTemplate(key); }
}

// Từ của ngày cho mail học tập; server.ts gắn nguồn từ vựng (tránh nạp bộ từ vào module này).
let wordOfDay: () => WordOfDay | undefined = () => undefined;
export const setWordOfDay = (fn: typeof wordOfDay) => { wordOfDay = fn; };

/** Gửi mail theo mẫu. user cần email; uid để tạo link huỷ nhận (chỉ với mail học tập / khuyến mãi). */
/** Như sendTemplate nhưng trả kèm lý do không gửi (dùng cho báo cáo Telegram theo đợt). */
export async function sendTemplateResult(key: MailKey, user: { uid?: string; email?: string; name?: string; emailOptOut?: boolean; [k: string]: any }, vars: MailVars, path?: string): Promise<{ ok: boolean; reason?: string }> {
  const optional = OPT_OUT_KEYS.includes(key);
  if (!user?.email) return { ok: false, reason: 'không có email' };
  if (optional && user.emailOptOut) return { ok: false, reason: 'học viên đã huỷ nhận mail' };
  const tpl = await getTemplate(key);
  if (tpl.enabled === false) return { ok: false, reason: 'mẫu mail đang tắt' };
  const unsub = optional && user.uid ? unsubscribeUrl(user.uid) : undefined;
  const mail = renderMail(tpl, MAIL_DEFS[key], { user: user.name || user.email.split('@')[0], email: user.email, ...vars }, { appUrl: APP_URL, path, unsubscribeUrl: unsub, word: wordOfDay() });
  return sendMailResult(user.email, mail, unsub ? user.uid : undefined);
}

export const sendTemplate = async (key: MailKey, user: Parameters<typeof sendTemplateResult>[1], vars: MailVars, path?: string) => (await sendTemplateResult(key, user, vars, path)).ok;

// Giá trị mẫu để admin xem trước / gửi thử.
export const SAMPLE_VARS: MailVars = {
  balance: '125.000 ₫', amount: '100.000 ₫', code: 'NH3F9A2C', due: 18, words: '勉強 · 約束 · 準備', streak: 12, days: 5, learned: 640, due_tomorrow: 22,
  plan: { vi: '1 năm', en: '1 year', ja: '1年' }, until: '09/12/2027', days_left: 3, time: '09/12/2026 19:30', device: 'Chrome · Android', ip: '113.161.0.1',
  subject: 'Giảm 30% gói VIP năm', button: 'Xem ngay', content: 'Chỉ trong tuần này, gói VIP 1 năm còn 105.000 ₫.\n\nNâng cấp ngay để học không giới hạn!',
  change: { vi: 'email và mật khẩu', en: 'email and password', ja: 'メールアドレスとパスワード' }, details: '- Email: mi•••@gmail.com → an•••@gmail.com\n- Mật khẩu: đã đặt mật khẩu mới',
  gifts: '- ¥200 vào ví\n- 7 ngày VIP\n- 🌸 Khung Sakura', message: '💌 Lời nhắn: Chúc cả lớp năm mới học vui!',
  percent: '10', sale_until: '23:59 10/12/2026', prices: '- VIP 1 tháng: 49.000 ₫ → **44.000 ₫**\n- VIP 6 tháng: 239.000 ₫ → **215.000 ₫**\n- VIP 1 năm: 399.000 ₫ → **359.000 ₫**\n- VIP Trọn đời: 999.000 ₫ → **899.000 ₫**',
};

export function registerMailTemplates(app: Express) {
  app.get('/api/admin/mail-templates', requireAuth, requireAdmin, async (_req, res) => {
    try {
      cache = null;
      const map = await savedMap();
      res.json({ success: true, templates: Object.fromEntries(MAIL_KEYS.map(k => [k, mergeTemplate(k, map.get(k))])), customized: MAIL_KEYS.filter(k => map.has(k)), sample: SAMPLE_VARS });
    } catch { res.status(503).json({ success: false, error: 'Không tải được mẫu mail.' }); }
  });
  app.put('/api/admin/mail-templates/:key', requireAuth, requireAdmin, async (req: any, res) => {
    const key = req.params.key as MailKey;
    if (!MAIL_KEYS.includes(key)) return res.status(404).json({ success: false, error: 'Không có mẫu này.' });
    try {
      const tpl = mergeTemplate(key, req.body);
      await col().doc(key).set(JSON.parse(JSON.stringify({ ...tpl, updatedAt: new Date().toISOString(), updatedBy: req.dbUser.email || '' })));
      cache = null;
      res.json({ success: true, template: tpl });
    } catch (e: any) { console.error('[mail-templates save]', key, e); res.status(503).json({ success: false, error: `Không lưu được mẫu: ${String(e?.message || e).slice(0, 160)}` }); }
  });
  app.delete('/api/admin/mail-templates/:key', requireAuth, requireAdmin, async (req, res) => {
    const key = req.params.key as MailKey;
    if (!MAIL_KEYS.includes(key)) return res.status(404).json({ success: false, error: 'Không có mẫu này.' });
    try { await col().doc(key).delete(); cache = null; res.json({ success: true, template: defaultTemplate(key) }); }
    catch { res.status(503).json({ success: false, error: 'Không khôi phục được mẫu.' }); }
  });
  // Gửi thử mẫu (bản đang soạn, chưa cần lưu) tới email admin với dữ liệu mẫu.
  app.post('/api/admin/mail-templates/:key/test', requireAuth, requireAdmin, async (req: any, res) => {
    const key = req.params.key as MailKey;
    if (!MAIL_KEYS.includes(key)) return res.status(404).json({ success: false, error: 'Không có mẫu này.' });
    const tpl = mergeTemplate(key, req.body);
    const mail = renderMail(tpl, MAIL_DEFS[key], { user: req.dbUser.name || 'Admin', email: req.dbUser.email, ...SAMPLE_VARS }, { appUrl: APP_URL, unsubscribeUrl: OPT_OUT_KEYS.includes(key) ? unsubscribeUrl(req.dbUser.uid) : undefined, word: wordOfDay() || SAMPLE_WORD });
    const ok = await sendMail(req.dbUser.email, { ...mail, subject: `[Thử] ${mail.subject}` });
    res.status(ok ? 200 : 503).json({ success: ok, ...(!ok && { error: 'Gửi thử không được: kiểm tra SMTP trong Cài đặt & API.' }) });
  });
}
