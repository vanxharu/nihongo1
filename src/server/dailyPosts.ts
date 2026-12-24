import type { Express, Response } from 'express';
import { firebaseDb } from './firebaseStore';
import { requireAuth, requireAdmin } from '../middleware/auth';
import { notifyAdmin } from './telegram';
import { callLLM } from './llm';
import { postAnnouncement, dropAnnouncementCache } from './announcements';
import { TANGO_N3_VOCABULARY, TANGO_N4_VOCABULARY, TANGO_N5_VOCABULARY } from '../data.js';
import { N4_GRAMMAR_ITEMS } from '../data/grammarN4Points';
import { KANJI_DICTIONARY } from '../data/kanjiDictionary';
import { cleanText, MAX_BODY, MAX_TITLE } from '../data/announcements';
import { vnClock, ymd } from '../data/announcementFill';
import {
  type DailyPost, type DailySettings, type DailyTopicId, type JeesNews, DAILY_TOPICS, JEES_RELEVANT, NEWS_SOURCES, newsSource, cleanDailySettings, cultureOf, culturePost, dailyTopic, dayNumber,
  examPost, examTipOf, grammarPost, jeesKey, jeesPost, jlptNewsOn, jlptPost, kanjiPost, parseJeesNews, studyPost, studyTipOf, topicsForDay, vocabPost,
} from '../data/dailyPosts';

// Tự đăng bài lên bảng tin Trang chủ mỗi ngày (xem src/data/dailyPosts.ts).
// Firestore: server_settings/announcement_daily (cài đặt), announcement_daily_runs/{ngày-giờ} (giữ lượt, cron gọi mỗi phút cũng không đăng trùng),
// server_settings/announcement_daily_news { seen: [khoá tin JEES / jlpt.jp đã đăng] }. Bài tự đăng có trường daily = { topic, day } để tự xoá sau keepDays ngày.
const db = () => firebaseDb();
const settingsDoc = () => db().collection('server_settings').doc('announcement_daily');
const newsDoc = () => db().collection('server_settings').doc('announcement_daily_news');
const runs = () => db().collection('announcement_daily_runs');
const fail = (res: Response, status: number, error: string) => res.status(status).json({ success: false, error });
const DAY = 86_400_000;

export async function getDailySettings(): Promise<DailySettings> {
  return cleanDailySettings((await settingsDoc().get()).data() || {});
}

// ---- Dữ liệu app ----
const VOCAB = [['N5', TANGO_N5_VOCABULARY], ['N4', TANGO_N4_VOCABULARY], ['N3', TANGO_N3_VOCABULARY]] as const;
const KANJI = Object.values(KANJI_DICTIONARY);
/** Chọn ổn định theo ngày, bước nhảy lớn để hai ngày liền nhau không ra hai từ cạnh nhau trong sách. */
const pick = <T>(list: readonly T[], day: string, salt = 0) => list[((dayNumber(day) + salt) * 7919 % list.length + list.length) % list.length];

function vocabOf(day: string) {
  const [level, list] = VOCAB[dayNumber(day) % VOCAB.length];
  const usable = list.filter(w => w.meaning && w.exampleSentence);
  const w = pick(usable, day);
  return { word: w.kanji || w.hiragana, kana: w.hiragana, meaning: w.meaning, level, ex: w.exampleSentence?.replace(/\s+/g, ''), exMeaning: w.exampleTranslation };
}
function grammarOf(day: string) {
  const g: any = pick(N4_GRAMMAR_ITEMS, day);
  return { structure: g.structure, meaning: g.meaning, explanation: g.explanation, ex: g.exampleSentence, exMeaning: g.exampleTranslation, level: 'N4' };
}
function kanjiOf(day: string) {
  const k = pick(KANJI, day);
  return { kanji: k.kanji, hanViet: k.han_viet, on: k.onyomi, kun: k.kunyomi, meaning: k.meaning, level: k.level, mnemonic: k.mnemonic };
}

// ---- Tin từ trang chính thức JLPT (JEES, jlpt.jp) ----
let newsCache: { at: number; list: JeesNews[] } | null = null;
async function fetchSource(src: typeof NEWS_SOURCES[number]): Promise<JeesNews[]> {
  try {
    const r = await fetch(src.url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; PokoNihongoBot/1.0)' }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error(`${src.name} ${r.status}`);
    return parseJeesNews(await r.text(), src.url, src.id);
  } catch (e: any) { console.warn('[daily news]', src.id, String(e?.message || e).slice(0, 80)); return []; }
}
async function fetchNews(): Promise<JeesNews[]> {
  if (newsCache && Date.now() - newsCache.at < 30 * 60_000) return newsCache.list;
  const list = (await Promise.all(NEWS_SOURCES.map(fetchSource))).flat();
  newsCache = { at: Date.now(), list };
  return list;
}
/** Tin mới (trong 7 ngày, liên quan kỳ thi, chưa đăng; hai trang cùng đăng một tin thì chỉ lấy một). Lỗi → null. */
async function freshJees(today: string): Promise<JeesNews | null> {
  try {
    const seen = new Set<string>(((await newsDoc().get()).data()?.seen || []) as string[]);
    const seenTitles = new Set([...seen].map(k => k.split('|').slice(1).join('|')));
    const since = ymd(new Date(Date.parse(today) - 7 * DAY));
    return (await fetchNews()).filter(n => n.date >= since && JEES_RELEVANT.test(n.title) && !seen.has(jeesKey(n)) && !seenTitles.has(n.title.slice(0, 60)))
      .sort((a, b) => a.date.localeCompare(b.date))[0] || null;
  } catch (e: any) { console.warn('[daily news]', String(e?.message || e).slice(0, 80)); return null; }
}
async function markJees(n: JeesNews) {
  await db().runTransaction(async tx => {
    const seen: string[] = (await tx.get(newsDoc())).data()?.seen || [];
    tx.set(newsDoc(), { seen: [...seen.filter(k => k !== jeesKey(n)), jeesKey(n)].slice(-100) });
  });
}

// ---- AI viết bài ----
const SYSTEM = `Bạn là Poko, linh vật của app học tiếng Nhật PokoNihongo cho người Việt. Viết một bài đăng ngắn cho bảng tin Trang chủ.
- Tiếng Việt tự nhiên, thân thiện, vui vẻ; có thể chen 1–2 câu tiếng Nhật ngắn. Không dùng hashtag.
- Tiêu đề tối đa 80 ký tự. Nội dung 60–160 chữ, Markdown đơn giản: **in đậm** và gạch đầu dòng "- ". Không dùng tiêu đề #, bảng, link.
- CHỈ dùng sự thật trong DỮ LIỆU. Không thêm ngày tháng, số liệu, sự kiện, địa điểm hay tin tức nào không có trong DỮ LIỆU.
- Kết bài bằng một câu rủ học viên bình luận hoặc luyện tập.
Trả về JSON: {"title": "...", "body": "..."}`;
async function aiWrite(topic: DailyTopicId, facts: unknown, draft: DailyPost): Promise<DailyPost | null> {
  const t = dailyTopic(topic)!;
  try {
    const text = await callLLM({
      systemInstruction: SYSTEM, json: true, maxTokens: 1200,
      prompt: `CHỦ ĐỀ: ${t.name} (${t.hint})\nDỮ LIỆU: ${JSON.stringify(facts)}\nBẢN NHÁP (viết lại hay hơn, giữ đúng nội dung): ${JSON.stringify(draft)}`,
    });
    const j = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''));
    const title = cleanText(j?.title, MAX_TITLE), body = cleanText(j?.body, MAX_BODY);
    // Bài mẫu có chữ Nhật (từ, kanji, câu ví dụ) thì bản AI phải giữ lại, tránh AI đổi từ khác.
    const keep = (facts as any)?.word || (facts as any)?.kanji;
    if (title.length < 4 || body.length < 40 || (keep && !`${title}${body}`.includes(keep))) return null;
    return { title, body };
  } catch (e: any) { console.warn('[daily ai]', topic, String(e?.message || e).slice(0, 80)); return null; }
}

export type BuiltPost = DailyPost & { topic: DailyTopicId; by: 'ai' | 'mẫu'; linkUrl?: string; linkLabel?: string; news?: JeesNews };
/** Soạn bài cho một chủ đề hôm nay. null = chủ đề không có gì để đăng (vd tin kỳ thi hôm nay không có mốc). */
export async function buildDailyPost(topic: DailyTopicId, today: string, s: DailySettings, opts: { news?: JeesNews | null } = {}): Promise<BuiltPost | null> {
  let facts: any, draft: DailyPost;
  let link: { linkUrl?: string; linkLabel?: string } = {};
  if (topic === 'vocab') { facts = vocabOf(today); draft = vocabPost(facts); }
  else if (topic === 'grammar') { facts = grammarOf(today); draft = grammarPost(facts); }
  else if (topic === 'kanji') { facts = kanjiOf(today); draft = kanjiPost(facts); }
  else if (topic === 'study') { facts = studyTipOf(today); draft = studyPost(today); }
  else if (topic === 'exam') { facts = examTipOf(today); draft = examPost(today); }
  else if (topic === 'culture') { facts = cultureOf(today); draft = culturePost(today); }
  else if (opts.news) {
    facts = { ...opts.news, nguon: newsSource(opts.news.source || 'jees').about, hom_nay: today };
    draft = jeesPost(opts.news);
    link = { linkUrl: opts.news.url, linkLabel: `Xem trên trang ${newsSource(opts.news.source || 'jees').name}` };
  } else {
    const n = jlptNewsOn(today, s.milestones);
    if (!n) return null;
    facts = { ...n, hom_nay: today }; draft = jlptPost(n);
  }
  const written = s.ai ? await aiWrite(topic, facts, draft) : null;
  return { ...(written || draft), topic, by: written ? 'ai' : 'mẫu', ...link, ...(opts.news && { news: opts.news }) };
}

async function publish(p: BuiltPost, day: string, author: string): Promise<string> {
  const t = dailyTopic(p.topic)!;
  const id = await postAnnouncement({
    title: p.title, body: p.body, emoji: t.emoji, pose: t.pose, kicker: t.kicker, tone: t.tone,
    linkUrl: p.linkUrl ?? t.linkUrl ?? '', linkLabel: p.linkLabel ?? t.linkLabel ?? '', pinned: false, popup: false,
  }, author);
  // Bài đã lên bảng tin: lỗi ghi nhãn không được làm lượt này chạy lại và đăng trùng.
  await db().collection('announcements').doc(id).update({ daily: { topic: p.topic, day, by: p.by } }).catch(e => console.error('[daily label]', id, e?.message));
  if (p.news) await markJees(p.news).catch(() => {});
  dropAnnouncementCache();
  return id;
}

/** Xoá bài tự đăng cũ hơn keepDays ngày (kèm bình luận). */
async function cleanupOld(s: DailySettings, today: string): Promise<number> {
  if (!s.keepDays) return 0;
  const cutoff = ymd(new Date(Date.parse(today) - s.keepDays * DAY));
  const old = await db().collection('announcements').where('daily.day', '<', cutoff).limit(20).get();
  for (const d of old.docs) await db().recursiveDelete(d.ref);
  if (old.size) dropAnnouncementCache();
  return old.size;
}

/** Cron mỗi giờ (hoặc mỗi phút): tới giờ đăng thì đăng bài của lượt đó; mỗi lượt chỉ đăng một lần. */
export async function runDailyPosts(now = new Date()): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const s = await getDailySettings();
  const clock = vnClock(now), today = ymd(clock), hour = clock.getUTCHours();
  try { const n = await cleanupOld(s, today); if (n) out.cleanup = `đã xoá ${n} bài cũ`; } catch (e: any) { out.cleanup = `lỗi: ${String(e?.message || e).slice(0, 80)}`; }
  const slot = s.hours.indexOf(hour);
  if (!s.on || slot < 0) return out;
  const key = `${today}-${String(hour).padStart(2, '0')}`;
  try { await runs().doc(key).create({ at: Date.now() }); } catch { return out; } // lượt này đã có người đăng / đang đăng
  try {
    // Tin mới từ JEES / jlpt.jp được ưu tiên đăng ở lượt gần nhất (thay chủ đề của lượt đó).
    const news = s.topics.jlpt ? await freshJees(today) : null;
    const planned = topicsForDay(today, s)[slot];
    const topic: DailyTopicId | undefined = news ? 'jlpt' : planned;
    if (!topic) { out[key] = 'không có chủ đề nào đang bật'; return out; }
    const p = await buildDailyPost(topic, today, s, { news });
    if (!p) { out[key] = 'không có gì để đăng'; return out; }
    const id = await publish(p, today, 'tự động (mỗi ngày)');
    await runs().doc(key).update({ id, topic }).catch(() => {});
    out[key] = `đã đăng ${dailyTopic(topic)!.name} (${p.by}) ${id}`;
    await notifyAdmin('🗞️ Đã tự đăng bài mỗi ngày', { 'Chủ đề': dailyTopic(topic)!.name, 'Tiêu đề': p.title, 'Viết bởi': p.by === 'ai' ? 'AI' : 'bản soạn sẵn' }).catch(() => {});
  } catch (e: any) {
    out[key] = `lỗi: ${String(e?.message || e).slice(0, 80)}`;
    await runs().doc(key).delete().catch(() => {}); // lượt sau trong giờ thử lại
  }
  return out;
}

export function registerDailyPosts(app: Express) {
  app.get('/api/admin/daily-posts', requireAuth, requireAdmin, async (_req, res) => {
    try {
      const s = await getDailySettings(), today = ymd(vnClock(new Date()));
      const plan = topicsForDay(today, s).map((topic, i) => ({ hour: s.hours[i], topic }));
      const recent = (await db().collection('announcements').where('daily.day', '>=', ymd(new Date(Date.parse(today) - 7 * DAY))).get()).size;
      res.json({ success: true, settings: s, today, plan, recent, topics: DAILY_TOPICS });
    } catch (e) { console.error('[daily posts]', e); fail(res, 503, 'Không tải được cài đặt.'); }
  });
  app.post('/api/admin/daily-posts', requireAuth, requireAdmin, async (req, res) => {
    try { const s = cleanDailySettings(req.body); await settingsDoc().set(s); res.json({ success: true, settings: s }); }
    catch { fail(res, 503, 'Không lưu được cài đặt.'); }
  });
  // Xem thử (không đăng) hoặc đăng ngay một chủ đề.
  app.post('/api/admin/daily-posts/:action', requireAuth, requireAdmin, async (req: any, res) => {
    const action = String(req.params.action), topic = String(req.body?.topic || '') as DailyTopicId;
    if (!['preview', 'post'].includes(action)) return fail(res, 404, 'Không rõ thao tác.');
    if (!dailyTopic(topic)) return fail(res, 400, 'Chọn chủ đề.');
    try {
      const s = { ...(await getDailySettings()), ...(req.body?.ai !== undefined && { ai: req.body.ai !== false }) };
      const today = ymd(vnClock(new Date()));
      const news = topic === 'jlpt' ? await freshJees(today) : null;
      const p = await buildDailyPost(topic, today, s, { news });
      if (!p) return fail(res, 400, 'Hôm nay chưa có tin kỳ thi nào (không có tin mới từ JEES / jlpt.jp, không trùng mốc đếm ngược hay mốc bạn nhập).');
      if (action === 'preview') return res.json({ success: true, post: p });
      const id = await publish(p, today, req.dbUser.email || req.dbUser.uid);
      res.json({ success: true, id, post: p });
    } catch (e: any) { console.error('[daily posts action]', e); fail(res, 503, `Lỗi: ${String(e?.message || e).slice(0, 120)}`); }
  });
}
