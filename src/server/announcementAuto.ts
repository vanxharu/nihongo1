import { FieldValue } from 'firebase-admin/firestore';
import { firebaseDb } from './firebaseStore';
import { notifyAdmin, MailBatch, notifyMailBatch } from './telegram';
import { sendTemplateResult } from './mailTemplateStore';
import { runPool } from './mailEvents';
import { runPromoMail } from './promoMail';
import { getVipSale, rawVipSale, setVipSale } from './billing';
import { dropAnnouncementCache, getSettings, postAnnouncement } from './announcements';
import { announcementVars } from './announcementSchedules';
import { type AutoValue, endedTitle, mailPath } from '../data/announcementAuto';
import { ANNOUNCEMENT_TEMPLATES } from '../data/announcementTemplates';
import { fillTokens, unfilled } from '../data/announcementFill';
import { saleUntilText, type VipSale } from '../data/vip';
import { setMaintenance } from './maintenance';
import { createChallenge } from './challenges';

// Việc tự động đi kèm thông báo, liên kết hai chiều với giảm giá VIP và mail:
// - Đăng thông báo (mẫu Khuyến mãi VIP) → bật giảm giá VIP thật, mail mở bán / đếm ngược (promoMail); hết hạn → bài tự bỏ ghim, tắt cửa sổ.
// - Bật giảm giá ở trang Gửi khuyến mãi → tự đăng bài từ mẫu Khuyến mãi VIP; tắt đợt → bài tự kết thúc; xoá bài → tắt đợt.
// - Mẫu khác (bảo trì, sự kiện…) → mail "Thông báo mới" cho học viên; tự kết thúc lúc admin chọn.
// - Mẫu Bảo trì → bật chế độ bảo trì thật (maintenance.ts); mẫu Sự kiện → tạo thử thách thật (challenges.ts). Ngược lại,
//   bật bảo trì / tạo thử thách ở trang Quản trị cũng tự đăng bài từ mẫu (postModeAnnouncement).
// Firestore announcements/{id}.auto = { templateId, sale?, endsAt?, ended?, mail?: 'running'|'done'|'sale', mailSent?, mailLease? }.
// Học viên đã nhận mail bài nào thì ghi app_users.promoLog.ann_<id> (gửi tiếp / gọi lại không trùng).
const anns = () => firebaseDb().collection('announcements');
const users = () => firebaseDb().collection('app_users');
const MAIL_LABEL = 'Thông báo mới';
const LEASE_MS = 70_000;
const logId = (id: string) => `ann_${id}`;

/** Học viên nhận mail của bài: có email, chưa huỷ nhận, chưa nhận bài này. */
export function wantsAnnouncementMail(u: any, id: string) {
  return !!u?.email && !u.emailOptOut && !u.disabled && !u.promoLog?.[logId(id)];
}

export type AutoResult = {
  sale?: { percent: number; until: string }; mail?: { sent: number; total: number; pending: boolean } | 'sale'; endsAt?: string;
  maintenance?: { startsAt: string; endsAt: string }; challenge?: { id: string; title: string };
};

/** Gửi (hoặc gửi tiếp) mail của một bài tới `deadline`. null = bài không cần gửi / đang có lượt khác gửi. */
export async function runAnnouncementMail(id: string, deadline: number): Promise<{ sent: number; total: number; pending: boolean } | null> {
  const ref = anns().doc(id);
  const post = await firebaseDb().runTransaction(async tx => {
    const doc = await tx.get(ref), v = doc.data();
    if (!v || v.auto?.mail !== 'running' || Date.now() - (Number(v.auto?.mailLease) || 0) < LEASE_MS) return null;
    tx.update(ref, { 'auto.mailLease': Date.now() });
    return v;
  });
  if (!post) return null;
  const batch = new MailBatch();
  let total = 0;
  try {
    const todo = (await users().get()).docs.filter(d => wantsAnnouncementMail(d.data(), id));
    total = todo.length;
    const vars = { subject: String(post.title || ''), content: String(post.body || ''), button: String(post.linkLabel || '') || 'Mở app' };
    const path = mailPath(post.linkUrl);
    batch.unfinished = await runPool(todo, 5, deadline, async doc => {
      const u = doc.data();
      try {
        const r = await sendTemplateResult('announcement', { ...u, uid: doc.id }, vars, path);
        if (batch.add(u, MAIL_LABEL, r)) await doc.ref.update({ [`promoLog.${logId(id)}`]: new Date().toISOString() });
      } catch (e: any) { batch.add(u, MAIL_LABEL, { ok: false, reason: `lỗi máy chủ: ${String(e?.message || e).slice(0, 60)}` }); }
    });
    // Đã thử hết mọi người (lỗi SMTP từng người báo Telegram, không thử lại mãi) thì xong.
    const pending = batch.unfinished > 0;
    await ref.update({ 'auto.mail': pending ? 'running' : 'done', 'auto.mailSent': FieldValue.increment(batch.sent), 'auto.mailLease': 0 });
    await notifyMailBatch('📢 Mail thông báo mới', { 'Bài': String(post.title || ''), 'Người nhận': `${total} học viên`, ...(pending && { 'Còn lại': 'gửi tiếp ở lượt cron kế tiếp' }) }, batch).catch(() => {});
    return { sent: batch.sent, total, pending };
  } catch (e) {
    await ref.update({ 'auto.mailLease': 0 }).catch(() => {});
    throw e;
  }
}

/** Bài tự kết thúc: bỏ ghim, tắt cửa sổ, thêm "(Đã kết thúc)". */
export async function endAnnouncement(id: string, reason: string) {
  const ref = anns().doc(id), doc = await ref.get(), v = doc.data();
  if (!v || v.auto?.ended) return false;
  await ref.update({ pinned: false, popup: false, title: endedTitle(String(v.title || ''), v.auto?.templateId), 'auto.ended': true, 'auto.endsAt': v.auto?.endsAt || new Date().toISOString(), updatedAt: Date.now() });
  dropAnnouncementCache();
  await notifyAdmin('🏁 Thông báo đã tự kết thúc', { 'Bài': String(v.title || ''), 'Lý do': reason, 'Đã làm': 'bỏ ghim, tắt cửa sổ' }).catch(() => {});
  return true;
}

/**
 * Chạy việc tự động của một bài vừa đăng. runNow: gửi mail ngay trong lượt này (admin bấm đăng), phần còn lại cron gửi tiếp.
 * Bài khuyến mãi: bật đợt giảm giá (thay đợt đang chạy, bài của đợt cũ tự kết thúc); mail do promoMail gửi theo đợt.
 */
export async function applyAuto(id: string, templateId: string, auto: AutoValue, by: string, runNow: boolean): Promise<AutoResult> {
  const info: Record<string, unknown> = { templateId };
  if (auto.sale) info.sale = auto.sale;
  if (auto.endsAt) { info.endsAt = auto.endsAt; info.ended = false; }
  if (auto.mail) { info.mail = auto.sale ? 'sale' : 'running'; info.mailSent = 0; }
  await anns().doc(id).update({ auto: info });
  const out: AutoResult = { ...(auto.sale && { sale: auto.sale }), ...(auto.endsAt && { endsAt: auto.endsAt }) };
  if (auto.sale) {
    const prev = await rawVipSale();
    await setVipSale({ ...auto.sale, by, mail: auto.mail, announcementId: id });
    if (prev?.announcementId && prev.announcementId !== id) await endAnnouncement(prev.announcementId, 'đợt giảm giá mới thay đợt cũ').catch(() => {});
    await notifyAdmin('🏷️ Bật giảm giá VIP (đăng thông báo)', { Admin: by, 'Giảm': `${auto.sale.percent}%`, 'Đến': saleUntilText(auto.sale.until), 'Mail': auto.mail ? 'mở bán + đếm ngược tự gửi' : 'không gửi' }).catch(() => {});
  }
  if (auto.maintenance) {
    await setMaintenance({ ...auto.maintenance, announcementId: id }, by);
    out.maintenance = { startsAt: auto.maintenance.startsAt, endsAt: auto.maintenance.endsAt };
  }
  if (auto.challenge) {
    const c = await createChallenge(auto.challenge, by, id);
    out.challenge = { id: c.id, title: c.title };
  }
  if (auto.mail && auto.sale) {
    out.mail = 'sale';
    if (runNow) await runPromoMail(Date.now() + 40_000).catch(e => console.error('[announcement auto promo]', e?.message || e));
  } else if (auto.mail) {
    out.mail = { sent: 0, total: 0, pending: true };
    if (runNow) out.mail = (await runAnnouncementMail(id, Date.now() + 40_000).catch(e => { console.error('[announcement mail]', e?.message || e); return null; })) || out.mail;
  }
  return out;
}

/**
 * Bật bảo trì / tạo thử thách ở trang Quản trị → tự đăng bài từ mẫu tương ứng, điền số liệu thật (giờ bảo trì, mục tiêu…),
 * kèm mail (tuỳ chọn) và tự kết thúc lúc endsAt. Mẫu còn [chỗ trống] thì không đăng (trả lỗi để admin biết).
 */
export async function postModeAnnouncement(templateId: 'maintenance' | 'event', extra: Record<string, string>, opts: { mail: boolean; endsAt: string }, by: string): Promise<{ id: string } | { error: string }> {
  const t = ANNOUNCEMENT_TEMPLATES.find(x => x.id === templateId)!;
  const vars = { ...(await announcementVars()), ...extra };
  const title = fillTokens(t.title, vars), body = fillTokens(t.body, vars);
  const holes = unfilled(`${title}\n${body}`);
  if (holes.length) return { error: `Mẫu "${t.name}" còn chỗ chưa điền (${[...new Set(holes)].join(', ')}), chưa đăng thông báo.` };
  const id = await postAnnouncement({ title, body, emoji: t.emoji, pose: t.pose, kicker: t.kicker, tone: t.tone, linkUrl: t.linkUrl, linkLabel: t.linkLabel, pinned: !!t.pinned, popup: true }, by);
  await applyAuto(id, templateId, { mail: opts.mail, endsAt: opts.endsAt }, by, true);
  dropAnnouncementCache();
  return { id };
}

/** Bài đăng từ mẫu Khuyến mãi VIP cho một đợt giảm giá (admin bật ở trang Gửi khuyến mãi). Trả id bài. */
export async function postSaleAnnouncement(sale: { percent: number; until: string }, by: string): Promise<string> {
  const t = ANNOUNCEMENT_TEMPLATES.find(x => x.id === 'sale')!;
  const vars = await announcementVars({ sale });
  const id = await postAnnouncement({
    title: fillTokens(t.title, vars), body: fillTokens(t.body, vars), emoji: t.emoji, pose: t.pose, kicker: t.kicker, tone: t.tone,
    linkUrl: t.linkUrl, linkLabel: t.linkLabel, pinned: true, popup: true,
  }, by);
  await anns().doc(id).update({ auto: { templateId: 'sale', sale, endsAt: sale.until, ended: false } });
  return id;
}

/**
 * Bảng xếp hạng ↔ Vinh danh: vừa chốt thưởng top tuần/tháng thì tự đăng bài Vinh danh với top 3 thật.
 * Tắt được ở Thông báo → Cài đặt; bỏ qua bảng nào đã có lịch Vinh danh đang bật (để không đăng trùng).
 */
export async function postHonorAfterSettle(settled: { kind: 'week' | 'month'; winners: unknown[] }[]): Promise<string[]> {
  const list = settled.filter(p => p.winners.length);
  if (!list.length || !(await getSettings()).autoHonor) return [];
  const t = ANNOUNCEMENT_TEMPLATES.find(x => x.id === 'honor')!;
  const scheds = (await firebaseDb().collection('announcement_schedules').where('templateId', '==', 'honor').get()).docs.map(d => d.data());
  const out: string[] = [];
  for (const p of list) {
    if (scheds.some(s => s.on !== false && (s.board || 'week') === p.kind)) continue;
    const vars = await announcementVars({ board: p.kind });
    const title = fillTokens(t.title, vars), body = fillTokens(t.body, vars);
    if (unfilled(`${title}\n${body}`).length) continue;
    const id = await postAnnouncement({ title, body, emoji: t.emoji, pose: t.pose, kicker: t.kicker, tone: t.tone, linkUrl: t.linkUrl, linkLabel: t.linkLabel, popup: true }, 'tự động (chốt bảng xếp hạng)');
    await anns().doc(id).update({ auto: { templateId: 'honor' } });
    out.push(id);
    await notifyAdmin('🌟 Đã tự đăng bài Vinh danh', { 'Bảng': p.kind === 'week' ? 'tuần' : 'tháng', 'Tiêu đề': title }).catch(() => {});
  }
  return out;
}

/** Đợt giảm giá đổi ở trang Gửi khuyến mãi: bài của đợt cũ tự kết thúc. */
export async function onSaleReplaced(prev: VipSale, next: VipSale) {
  if (prev?.announcementId && prev.announcementId !== next?.announcementId) await endAnnouncement(prev.announcementId, next ? 'đợt giảm giá mới thay đợt cũ' : 'admin tắt giảm giá').catch(() => {});
}

/** Admin xoá bài đang giữ đợt giảm giá → tắt đợt. Trả true nếu đã tắt. */
export async function onAnnouncementDeleted(id: string, by: string) {
  const sale = await getVipSale();
  if (!sale || sale.announcementId !== id) return false;
  await setVipSale({ percent: 0, until: new Date(0).toISOString(), by });
  await notifyAdmin('🏷️ Tắt giảm giá VIP', { Admin: by, 'Lý do': 'xoá thông báo của đợt giảm giá' }).catch(() => {});
  return true;
}

/** Cron mỗi giờ / mỗi phút: kết thúc bài quá hạn, gửi tiếp mail còn dở. */
export async function runAnnouncementAuto(deadline: number, now = new Date()): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const due = await anns().where('auto.endsAt', '<=', now.toISOString()).get();
  for (const d of due.docs) {
    if (d.data().auto?.ended) continue;
    try { if (await endAnnouncement(d.id, d.data().auto?.sale ? 'hết đợt giảm giá' : 'tới giờ kết thúc')) out[d.id] = 'đã kết thúc'; }
    catch (e: any) { out[d.id] = `lỗi kết thúc: ${String(e?.message || e).slice(0, 80)}`; }
  }
  const mailing = await anns().where('auto.mail', '==', 'running').limit(5).get();
  for (const d of mailing.docs) {
    if (Date.now() > deadline - 5_000) break;
    try { const r = await runAnnouncementMail(d.id, deadline); if (r) out[d.id] = `mail ${r.sent}/${r.total}${r.pending ? ', còn lại gửi tiếp' : ''}`; }
    catch (e: any) { out[d.id] = `lỗi mail: ${String(e?.message || e).slice(0, 80)}`; }
  }
  return out;
}
