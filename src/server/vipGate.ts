import type { Request, Response } from 'express';
import { shadowingDatabase, shadowingOwner } from './shadowingStore';
import { hasVipAccess } from '../data/vip';

/** Wraps a standalone Vercel function (these skip the Express app's gates): signed-in VIP or admin only. */
export const vipOnly = (feature: string, handler: (req: Request, res: Response) => unknown) =>
  async (req: Request, res: Response) => {
    let uid: string;
    try { uid = await shadowingOwner(req); }
    catch { return res.status(401).json({ error: 'Vui lòng đăng nhập.' }); }
    try {
      const user = (await shadowingDatabase().collection('app_users').doc(uid).get()).data();
      if (!hasVipAccess(user as any)) return res.status(403).json({ code: 'VIP_REQUIRED', error: `${feature} dành cho tài khoản VIP. Nâng cấp ở mục Nâng cấp nhé.` });
    } catch {
      return res.status(503).json({ error: 'Không kiểm tra được tài khoản, thử lại sau.' });
    }
    return handler(req, res);
  };
