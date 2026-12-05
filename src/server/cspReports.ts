import { createHash } from 'node:crypto';
import type { Request, Response } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { firebaseDb } from './firebaseStore';

/** One row per (directive, blocked origin, page path): enough to classify a violation, no query strings or user data. */
export function cspKey(report: any): { directive: string; blocked: string; page: string } | null {
  if (!report || typeof report !== 'object') return null;
  const directive = String(report['effective-directive'] || report['violated-directive'] || report.effectiveDirective || '').split(' ')[0].slice(0, 40);
  if (!/^[a-z-]+$/.test(directive)) return null;
  const raw = String(report['blocked-uri'] ?? report.blockedURL ?? '');
  let blocked = raw.slice(0, 40);
  try { const u = new URL(raw); blocked = u.protocol.startsWith('http') || u.protocol.startsWith('ws') ? u.origin : u.protocol; } catch { /* inline, eval, data… */ }
  let page = '';
  try { page = new URL(String(report['document-uri'] ?? report.documentURL ?? '')).pathname.slice(0, 80); } catch { /* keep empty */ }
  return { directive, blocked, page };
}

const lastWrite = new Map<string, number>();
export async function cspReport(req: Request, res: Response) {
  res.status(204).end();
  const body = req.body;
  const reports = Array.isArray(body) ? body.map(r => r?.body) : [body?.['csp-report']];
  for (const r of reports.slice(0, 5)) {
    const key = cspKey(r);
    if (!key) continue;
    console.warn('[CSP report-only]', key.directive, key.blocked, key.page);
    const id = createHash('sha1').update(`${key.directive}|${key.blocked}|${key.page}`).digest('hex').slice(0, 20);
    // Anyone can POST here: at most one write per row per minute per instance, and a hard cap on rows kept in memory.
    if (Date.now() - (lastWrite.get(id) || 0) < 60_000 || lastWrite.size > 500) continue;
    lastWrite.set(id, Date.now());
    firebaseDb().collection('csp_reports').doc(id)
      .set({ ...key, count: FieldValue.increment(1), lastSeen: new Date().toISOString() }, { merge: true })
      .catch(() => { /* logging must never fail a page */ });
  }
}

export async function adminCspReports(_req: Request, res: Response) {
  try {
    const snap = await firebaseDb().collection('csp_reports').orderBy('lastSeen', 'desc').limit(200).get();
    return res.json({ reports: snap.docs.map(d => d.data()) });
  } catch { return res.status(503).json({ error: 'Chưa đọc được báo cáo CSP.' }); }
}
