import type { Request, Response } from 'express';

// Per-IP limiter for the standalone Vercel functions (/api/tts, /api/shadowing/analyze) that skip the Express app's limiter.
// shortcut: in-memory, so per serverless instance; move to a shared store (Upstash/Firestore) if abuse continues.
const buckets = new Map<string, { count: number; resetAt: number }>();

export function tooFast(key: string, max: number, now = Date.now(), windowMs = 60_000): boolean {
  if (buckets.size > 5000) for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) { buckets.set(key, { count: 1, resetAt: now + windowMs }); return false; }
  return ++b.count > max;
}

/** Vercel sets x-real-ip itself (clients cannot forge it there); locally falls back to the socket address. */
export const clientIp = (req: Request) => String(req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown');

/** Wraps a handler: answers 429 once an IP passes `max` requests per minute. */
export const limited = (max: number, scope: string, handler: (req: Request, res: Response) => unknown) =>
  (req: Request, res: Response) => {
    if (tooFast(`${scope}:${clientIp(req)}`, max)) { res.setHeader('Retry-After', '60'); return res.status(429).json({ error: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.' }); }
    return handler(req, res);
  };
