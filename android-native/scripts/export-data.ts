// Exports the web app's bundled study data to JSON assets of the native app (offline first start).
// The app refreshes the same data from the site's /api at runtime; these files are the fallback.
// Usage (repo root): npx tsx android-native/scripts/export-data.ts
import fs from 'node:fs';
import path from 'node:path';
import { GRAMMAR_DATA } from '../../src/data/coreData';
import { FALLBACK_PATTERNS, LESSON_THEMES_MAP } from '../../src/components/grammarData';
import { deduplicateGrammars } from '../../src/utils/grammarDeduplicator';
import GRAMMAR_AI from '../../src/data/grammarAiContents.json';

const out = path.resolve(new URL('../app/src/main/assets/data', import.meta.url).pathname);
fs.mkdirSync(out, { recursive: true });
const write = (name: string, data: unknown) => {
  fs.writeFileSync(path.join(out, name), JSON.stringify(data));
  console.log(name, (fs.statSync(path.join(out, name)).size / 1024).toFixed(0) + ' KB');
};

// Same list as GrammarPractice's LOCAL_GRAMMARS.
const localGrammars = GRAMMAR_DATA.length ? GRAMMAR_DATA : Object.entries(FALLBACK_PATTERNS).flatMap(([level, lessons]) =>
  Object.entries(lessons as Record<string, any[]>).flatMap(([lesson, patterns]) => patterns.map((p, i) => ({
    ...p, id: `local_${level}_${lesson}_${i}`, level, lessonNumber: Number(lesson), lessonName: `Bài ${lesson}`,
  }))));
write('grammars.json', deduplicateGrammars(localGrammars as any));
write('grammar-ai.json', GRAMMAR_AI);
write('grammar-themes.json', LESSON_THEMES_MAP);
// Dấu nhấn âm (Kanjium, CC BY-SA 4.0), như utils/pitchAccent.ts của web.
import { PITCH_ACCENTS } from '../../src/data/pitchAccents';
write('pitch-accents.json', PITCH_ACCENTS);

// Kính ngữ: the deck (same row format as words.json; "level" holds the lesson name) and the theory pages.
import * as KEIGO from '../../src/data/keigo';
import { KEIGO_VOCABULARY } from '../../src/data/keigoVocab';
import { KEIGO_FURIGANA } from '../../src/data/keigoFurigana';
import { getSentenceFuriganaParts, alignWordFurigana } from '../../src/utils/japaneseUtils';

type Part = string | [string, string];
const ruby = (parts: { text: string; furigana?: string }[]): Part[] => {
  const out: Part[] = [];
  for (const p of parts) {
    if (!p.text) continue;
    if (p.furigana && p.furigana !== p.text) out.push([p.text, p.furigana]);
    else if (typeof out[out.length - 1] === 'string') out[out.length - 1] += p.text;
    else out.push(p.text);
  }
  return out;
};
const plain = (parts: Part[]) => parts.map((p) => (typeof p === 'string' ? p : p[0])).join('');
await new Promise((r) => setTimeout(r, 300)); // japaneseUtils loads its dictionaries asynchronously
const keigoDeck = (KEIGO_VOCABULARY as any[]).map((v) => {
  const word = v.kanji, reading = v.hiragana === v.kanji ? '' : v.hiragana;
  let wr: Part[] = reading ? ruby(alignWordFurigana(word, reading)) : [word];
  if (plain(wr) !== word) wr = [word];
  const ex = v.exampleSentence || '';
  let er: Part[] = ex ? ruby(getSentenceFuriganaParts(ex, { kanji: v.kanji, hiragana: v.hiragana }, KEIGO_VOCABULARY as any)) : [];
  if (plain(er) !== ex) er = ex ? [ex] : [];
  return [v.id, word, reading, v.meaning, v.lessonName, ex, v.exampleTranslation || '', wr, er, 0, '', v.notes || '', v.exampleCredit || ''];
});
write('keigo-deck.json', keigoDeck);
write('keigo.json', {
  types: KEIGO.KEIGO_TYPES, rules: KEIGO.KEIGO_RULES, verbs: KEIGO.KEIGO_VERBS, columns: KEIGO.VERB_COLUMNS,
  situations: KEIGO.KEIGO_SITUATIONS, decision: KEIGO.KEIGO_DECISION, tips: KEIGO.KEIGO_TIPS,
  confusions: KEIGO.KEIGO_CONFUSIONS, lineVi: KEIGO.KEIGO_LINE_VI, source: KEIGO.KEIGO_SOURCE, furigana: KEIGO_FURIGANA,
});

// JLPT: the exam library of DailyExamQuiz (custom exams from /api/custom-exams are added at runtime).
import { REAL_EXAMS_N4_OFFICIAL } from '../../src/data/realExamsN4_Official';
import { REAL_EXAMS_N4_OFFICIAL_2018 } from '../../src/data/realExamsN4_Official2018';
import { REAL_EXAMS_N4_OFFICIAL_2012 } from '../../src/data/realExamsN4_Official2012';
import { N4_PRACTICE_MOCKS } from '../../src/data/n4PracticeMocks';
import { JLPTSUCCESS_N4_EXAMS } from '../../src/data/jlptSuccessN4';
import { ensureFullExamQuestions } from '../../src/data/jlptExamGenerator';
const exams = [REAL_EXAMS_N4_OFFICIAL_2018, REAL_EXAMS_N4_OFFICIAL_2012, REAL_EXAMS_N4_OFFICIAL, ...JLPTSUCCESS_N4_EXAMS, ...N4_PRACTICE_MOCKS]
  .map(ensureFullExamQuestions as any)
  .filter((e: any) => e.category === 'mock_daily' || e.questions.length >= 10);
write('exams.json', exams);

// Nghe chép: lessons with each line already split into words (server kuromoji + the web's chunkTokens)
// and the hidden words for every level, so the app needs no tokenizer and hides exactly what the web hides.
import DICTATION from '../../src/data/dictationLessons.json';
import { chunkTokens, pickBlanks, DICTATION_RATIOS } from '../../src/utils/dictation';
import { sentenceTokens } from '../../src/server/shadowing';
const dictation = [];
for (const lesson of DICTATION as any[]) {
  const lines = [];
  for (const [i, line] of lesson.lines.entries()) {
    const chunks = chunkTokens(await sentenceTokens(line.ja));
    const blanks = Object.fromEntries(DICTATION_RATIOS.map((r) => [r, pickBlanks(chunks, r, `${lesson.id}:${i}:${r}`)]));
    lines.push({ ...line, chunks: chunks.map((c) => [c.text, c.reading, ruby(c.parts)]), blanks });
  }
  dictation.push({ ...lesson, lines });
}
write('dictation.json', dictation);

// Chat AI: the conversation partners of JapaneseAiChat (a module-private constant there, so read from its source).
{
  const src = fs.readFileSync(new URL('../../src/components/JapaneseAiChat.tsx', import.meta.url), 'utf8');
  const start = src.indexOf('[', src.indexOf('const JAPANESE_PERSONAS'));
  const list = src.slice(start, src.indexOf('\n];', start) + 2);
  // Icons and image imports are not needed: any unknown name evaluates to null.
  const scope = new Proxy({}, { has: () => true, get: () => null });
  const personas = new Function('scope', `with (scope) { return ${list}; }`)(scope) as any[];
  write('chat-personas.json', personas.map(({ id, name, japaneseName, role, roleJapanese, description, speakingStyle, greeting }) =>
    ({ id, name, japaneseName, role, roleJapanese, description, speakingStyle, greeting })));
}

// Thành tích: the 100 badges (the app works out the metrics from the profile like achievementMetrics).
import { ACHIEVEMENTS_LIST } from '../../src/data/achievementsData';
write('achievements.json', ACHIEVEMENTS_LIST.map(({ id, number, title, description, category, categoryName, metric, threshold }) =>
  ({ id, number, title, description, category, categoryName, metric, threshold })));

// Đọc hiểu: the reading library of ReadingExam (furigana stays as "[漢字](かな)"), with cover images.
import READING from '../../src/data/readingExams.json';
import READING_PRACTICE from '../../src/data/readingPracticeN4.json';
import READING_COVERS from '../../src/data/readingIllustrations.json';
{
  const covers = new Map((READING_COVERS as any[]).map((c) => [c.id, c.src]));
  write('reading.json', [...(READING_PRACTICE as any[]), ...(READING as any[])].map((e) => ({ ...e, cover: covers.get(e.id) || '' })));
}

// Shadowing: the built-in video library (captions come from the site per video).
import { SHADOWING_VIDEOS } from '../../src/data/shadowingVideos';
write('shadowing.json', (SHADOWING_VIDEOS as any[]).map((v) => ({ id: v.youtube_video_id, title: v.title, code: v.code, level: v.level, category: v.category,
  source: v.source, duration: v.duration, order: v.order, description: v.description || '', durationSeconds: v.durationSeconds || 0,
  hasAnswers: !!v.has_answers, cueCount: v.cueCount || 0, createdAt: v.createdAt || '' })));

// Luyện viết: the preset exercises of HandwritingPractice (module-private there, read from its source).
{
  const src = fs.readFileSync(new URL('../../src/components/HandwritingPractice.tsx', import.meta.url), 'utf8');
  const start = src.indexOf('{', src.indexOf('const PRESET_EXERCISES'));
  const body = src.slice(start, src.indexOf('\n};', start) + 2);
  write('handwriting.json', new Function(`return ${body};`)());
}

// Cộng đồng (Kaiwa): the role-play situations of Kaiwa.tsx (module-private there, read from its source).
{
  const src = fs.readFileSync(new URL('../../src/components/Kaiwa.tsx', import.meta.url), 'utf8');
  const start = src.indexOf('[', src.indexOf('const TOPICS'));
  write('kaiwa.json', new Function(`return ${src.slice(start, src.indexOf('\n];', start) + 2)};`)());
}

// Admin → Tặng quà: decorations that can be gifted.
import { GIFTABLE_ITEMS } from '../../src/data/gifts';
write('gift-items.json', GIFTABLE_ITEMS.map((i) => ({ id: i.id, name: i.name, icon: i.icon })));

// Admin → Thông báo & bảng tin: post templates and daily-post topics.
import { ANNOUNCEMENT_TEMPLATES } from '../../src/data/announcementTemplates';
import { DAILY_TOPICS } from '../../src/data/dailyPosts';
write('announcement-templates.json', { templates: ANNOUNCEMENT_TEMPLATES, daily: DAILY_TOPICS.map(({ id, name, hint, emoji }) => ({ id, name, hint, emoji })) });

// Admin → Mẫu mail, Gửi khuyến mãi, Cấu hình & API: labels the screens need (CONFIG_META/SMTP_PRESETS are module-private in AdminPanel.tsx).
import { MAIL_DEFS, MAIL_KEYS, MAIL_VARS, LANGS, SEND_NOW_KEYS } from '../../src/data/mailTemplates';
import { VIP_PLANS } from '../../src/data/vip';
import { VIETQR_BANKS } from '../../src/data/vietqrBanks';
{
  const src = fs.readFileSync(new URL('../../src/components/AdminPanel.tsx', import.meta.url), 'utf8');
  const literal = (name: string, open: string, close: string) => {
    const start = src.indexOf(open, src.indexOf('= ', src.indexOf(`const ${name}`)));
    return new Function(`return ${src.slice(start, src.indexOf(close, start) + close.length - 1)};`)();
  };
  write('admin-config.json', {
    mails: MAIL_KEYS.map((k) => ({ key: k, label: MAIL_DEFS[k].label, group: MAIL_DEFS[k].group, path: MAIL_DEFS[k].path ?? null, vars: MAIL_DEFS[k].vars, sendNow: SEND_NOW_KEYS.includes(k) })),
    vars: MAIL_VARS, langs: LANGS, plans: VIP_PLANS.map(({ label, priceVnd }) => ({ label, priceVnd })),
    config: literal('CONFIG_META', '{', '\n};'), smtp: literal('SMTP_PRESETS', '[', '\n];'),
    banks: VIETQR_BANKS.map((b: any) => [b.bin, b.name]),
  });
}

// Trang chủ: Poko đố hôm nay, câu nói hay (furigana tách sẵn) và nhật ký cập nhật.
import { DAILY_QUIZ } from '../../src/data/dailyQuiz';
import { KOTOWAZA, rubyParts } from '../../src/data/kotowaza';
import { CHANGELOG } from '../../src/data/changelog';
import { SHOP_ITEMS } from '../../src/data/shop';
write('home.json', {
  quiz: DAILY_QUIZ.map(({ prompt, ja, options, answer, explain }) => ({ prompt, ja, options, answer, explain })),
  kotowaza: KOTOWAZA.map((k) => ({ ...k, parts: rubyParts(k.ja).map((p) => (p.ruby ? [p.base, p.ruby] : p.base)) })),
  changelog: CHANGELOG,
  frames: Object.fromEntries(SHOP_ITEMS.filter((i) => i.kind === 'frame').map((i) => [i.id, i.name])),
});

// Luyện tập ngữ pháp: bài tập dịch và sắp xếp ★ dựng sẵn như web (generator không ngẫu nhiên), theo id mẫu; thêm khóa theo cấu trúc cho mẫu tải từ máy chủ.
import { generateVietToJapExercises, generateOrderingExercises } from '../../src/utils/grammarExerciseGenerator';
{
  const practice: Record<string, unknown> = {};
  for (const g of deduplicateGrammars(localGrammars as any) as any[]) {
    const ai = (GRAMMAR_AI as any)[g.id] || (GRAMMAR_AI as any)[g.structure] || (GRAMMAR_AI as any)[String(g.structure).replace(/[〜~]/g, '')];
    // The web takes wordsToReorder's order as the answer, but the data lists the pieces shuffled: sort them by where they sit in correctSentence.
    const pieces: string[] = (g.wordsToReorder || []).filter(Boolean);
    const sentence = String(g.correctSentence || '').replace(/\s/g, '');
    const at = pieces.map((t) => sentence.indexOf(t.replace(/\s/g, '')));
    const ordered = at.every((i) => i >= 0) ? pieces.map((t, i) => [t, at[i]] as const).sort((a, b) => a[1] - b[1]).map((x) => x[0]) : pieces;
    const set = { v2j: generateVietToJapExercises(g, ai), ord: generateOrderingExercises({ ...g, wordsToReorder: ordered }, ai) };
    if (!set.v2j.length && !set.ord.length) continue;
    practice[g.id] = set;
    practice[`s:${g.structure}`] ??= set;
  }
  write('grammar-practice.json', practice);
}

// Chia từ: động từ của từng bài Từ vựng (như verbsFromItems của web), [kanji, kana, nhóm, nghĩa].
import { verbsFromItems } from '../../src/data/verbConjugation';
import { TANGO_N5_VOCABULARY } from '../../src/data/tangoN5Vocab';
import { TANGO_N4_VOCABULARY } from '../../src/data/tangoN4Vocab';
import { TANGO_N3_VOCABULARY } from '../../src/data/tangoN3Vocab';
{
  const byLesson = new Map<string, any[]>();
  for (const v of [...TANGO_N5_VOCABULARY, ...TANGO_N4_VOCABULARY, ...TANGO_N3_VOCABULARY] as any[]) {
    if (v.lessonId) byLesson.set(v.lessonId, [...(byLesson.get(v.lessonId) || []), v]);
  }
  const verbs: Record<string, unknown[]> = {};
  for (const [id, items] of byLesson) {
    const list = verbsFromItems(items).map((x) => [x.kanji, x.kana, x.g, x.vi]);
    if (list.length) verbs[id] = list;
  }
  write('verbs.json', verbs);
}

// Công sở deck of Luyện dịch (web: loadDeck('BIZ')): [id, word, reading, meaning, example, exampleVi].
import { BUSINESS_VOCABULARY } from '../../src/data/businessVocab';
write('business.json', BUSINESS_VOCABULARY.map(w => [w.id, w.kanji, w.hiragana, w.meaning, w.exampleSentence, w.exampleTranslation]));
