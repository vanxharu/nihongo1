import type { Express } from 'express';
import { firebaseDb } from './firebaseStore';
import { requireAuth, verifiedToken } from '../middleware/auth';
import { vnDate } from '../utils/streak';
import { quizFor, quizIndexFor } from '../data/dailyQuiz';

// "Poko đố hôm nay": mỗi người trả lời một lần mỗi ngày; máy chủ đếm số người chọn từng đáp án để hiện tỉ lệ %.
// daily_quiz/<YYYY-MM-DD> = { q, counts: [a, b, c, d] }, daily_quiz/<ngày>/answers/<uid> = { choice, at }.
const day = (d: string) => firebaseDb().collection('daily_quiz').doc(d);
const EMPTY = [0, 0, 0, 0];
const countsOf = (data: any): number[] => (Array.isArray(data?.counts) && data.counts.length === 4 ? data.counts.map((n: any) => Number(n) || 0) : EMPTY);

let cache: { day: string; at: number; counts: number[] } | null = null;
async function readCounts(today: string) {
  if (!cache || cache.day !== today || Date.now() - cache.at > 15_000) {
    cache = { day: today, at: Date.now(), counts: countsOf((await day(today).get()).data()) };
  }
  return cache.counts;
}

export function registerDailyQuiz(app: Express) {
  // Tỉ lệ đã trả lời của câu hôm nay, kèm lựa chọn của chính người hỏi nếu đã đăng nhập.
  app.get('/api/daily-quiz', async (req, res) => {
    const today = vnDate();
    try {
      const token = await verifiedToken(req).catch(() => null);
      const [counts, mine] = await Promise.all([
        readCounts(today),
        token?.uid ? day(today).collection('answers').doc(token.uid).get().then(s => (s.exists ? Number(s.data()?.choice) : null)) : Promise.resolve(null),
      ]);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ success: true, day: today, q: quizIndexFor(today), counts, mine });
    } catch (e: any) {
      console.error('[daily-quiz]', String(e?.message || e).slice(0, 200));
      res.status(503).json({ success: false, error: 'Chưa tải được câu đố.' });
    }
  });

  // Trả lời câu hôm nay. Chỉ lần đầu được tính; trả lại tỉ lệ mới và đáp án đúng.
  app.post('/api/daily-quiz/answer', requireAuth, async (req: any, res) => {
    const today = vnDate();
    const choice = Number(req.body?.choice);
    if (![0, 1, 2, 3].includes(choice)) return res.status(400).json({ success: false, error: 'Đáp án không hợp lệ.' });
    // Câu của ngày người học đang thấy: nếu đã sang ngày mới thì không tính, để không lẫn tỉ lệ hai câu.
    if (req.body?.day && req.body.day !== today) return res.status(409).json({ success: false, error: 'Đã sang câu đố mới, hãy tải lại trang.' });
    const uid = String(req.user.uid);
    try {
      const ref = day(today), mineRef = ref.collection('answers').doc(uid);
      const result = await firebaseDb().runTransaction(async tx => {
        const [doc, prev] = await Promise.all([tx.get(ref), tx.get(mineRef)]);
        const counts = countsOf(doc.data());
        if (prev.exists) return { counts, mine: Number(prev.data()?.choice), first: false };
        const next = counts.map((n, i) => (i === choice ? n + 1 : n));
        tx.set(ref, { q: quizIndexFor(today), counts: next }, { merge: true });
        tx.set(mineRef, { choice, at: new Date().toISOString() });
        return { counts: next, mine: choice, first: true };
      });
      cache = { day: today, at: Date.now(), counts: result.counts };
      res.json({ success: true, day: today, ...result, correct: result.mine === quizFor(today).answer });
    } catch (e: any) {
      console.error('[daily-quiz/answer]', String(e?.message || e).slice(0, 200));
      res.status(503).json({ success: false, error: 'Chưa lưu được câu trả lời, hãy thử lại.' });
    }
  });
}
