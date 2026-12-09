import crypto from 'node:crypto';
import nodemailer from 'nodemailer';

// Gửi mail qua SMTP. Cấu hình bằng biến môi trường trên Vercel (không bao giờ lưu trong code):
// SMTP_HOST, SMTP_PORT (mặc định 587; 465 = SSL), SMTP_USER, SMTP_PASS, MAIL_FROM (vd "PokoNihongo <no-reply@ten-mien.vn>").
export const APP_URL = (process.env.APP_URL || 'https://nihongojlpt.vercel.app').replace(/\/$/, '');
const secret = () => process.env.MAIL_SECRET || process.env.CRON_SECRET || '';

let transport: ReturnType<typeof nodemailer.createTransport> | null = null;
let transportKey = '';
export const mailConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

function transporter() {
  // Cấu hình SMTP có thể đổi trong trang admin → tạo lại kết nối khi giá trị đổi.
  const key = [process.env.SMTP_HOST, process.env.SMTP_PORT, process.env.SMTP_USER, process.env.SMTP_PASS].join('\n');
  if (!transport || key !== transportKey) {
    transport?.close(); transportKey = key;
    const port = Number(process.env.SMTP_PORT) || 587;
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST, port, secure: port === 465, pool: true, maxConnections: 3,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transport;
}

/** Tên người gửi luôn là PokoNihongo: địa chỉ trần hoặc tên cũ "Nihongo" được gắn tên mới. */
export const senderName = (from: string) => {
  const addr = from.match(/<([^>]+)>/)?.[1] ?? from.trim();
  return /^\s*"?(Nihongo|NihonGo!?)?"?\s*(<|$)/.test(from) || !from.includes('<') ? `PokoNihongo <${addr}>` : from;
};

export type Mail = { subject: string; html: string; text: string };

/** Gửi một mail; trả về false (không ném lỗi) khi chưa cấu hình SMTP hoặc gửi hỏng, để luồng chính không bị chặn. */
export async function sendMail(to: string | undefined, mail: Mail, unsubscribeUid?: string): Promise<boolean> {
  if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return false;
  if (!mailConfigured()) { console.warn('[mail] SMTP chưa cấu hình, bỏ qua:', mail.subject); return false; }
  try {
    await transporter().sendMail({
      from: senderName(process.env.MAIL_FROM || process.env.SMTP_USER || ''), to, subject: mail.subject, html: mail.html, text: mail.text,
      ...(unsubscribeUid && { headers: { 'List-Unsubscribe': `<${unsubscribeUrl(unsubscribeUid)}>` } }),
    });
    return true;
  } catch (e: any) {
    console.error('[mail] gửi lỗi:', String(e?.message || e).slice(0, 200));
    return false;
  }
}

export const unsubscribeToken = (uid: string) => crypto.createHmac('sha256', secret() || 'nihongo-mail').update(`unsub:${uid}`).digest('hex').slice(0, 32);
export const unsubscribeUrl = (uid: string) => `${APP_URL}/api/email/unsubscribe?u=${encodeURIComponent(uid)}&t=${unsubscribeToken(uid)}`;
export function validUnsubscribe(uid: string, token: string) {
  const want = Buffer.from(unsubscribeToken(uid)), got = Buffer.from(String(token || ''));
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}
