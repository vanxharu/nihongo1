/** Gom dữ liệu các tab và khớp từng từ vựng; dùng bởi build-word-links.mts và tests/wordLinks.test.ts. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TANGO_N5_VOCABULARY } from '../src/data/tangoN5Vocab.ts';
import { TANGO_N4_VOCABULARY } from '../src/data/tangoN4Vocab.ts';
import { TANGO_N3_VOCABULARY } from '../src/data/tangoN3Vocab.ts';
import { FALLBACK_PATTERNS } from '../src/components/grammarData.ts';
import { buildWordMatcher, matches, MAX_SNIPPETS_PER_KIND, type WordLinkEntry, type WordLinkKind, type WordLinkSnippet, type WordLinksIndex } from '../src/utils/wordLinks.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const json = (rel: string) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));

interface Unit { kind: WordLinkKind; key: string; level: string; title: string; sub: string; url: string; lines: { jp: string; vi: string }[] }

export function collectUnits(): Unit[] {
  const units: Unit[] = [];
  // Ngữ pháp N4: nội dung chi tiết (nhiều ví dụ) theo bài 26–50.
  const ai = json('src/data/grammarAiContents.json') as Record<string, any>;
  for (const [id, g] of Object.entries(ai)) {
    const lesson = Number(g.lessonNumber);
    if (!lesson) continue;
    const level = g.level || 'N4';
    units.push({
      kind: 'g', key: `g:${id}`, level, title: String(g.pattern || g.grammar || '').trim(), sub: `Ngữ pháp ${level} · Bài ${lesson}`,
      url: `/bunpo/${lesson}?cap=${level}`,
      lines: (g.examples || []).map((e: any) => ({ jp: String(e.japanese || ''), vi: String(e.vietnamese || '') })),
    });
  }
  // Ngữ pháp N5, N3 (N4 đã có ở trên).
  for (const level of ['N5', 'N3']) {
    for (const [lesson, list] of Object.entries((FALLBACK_PATTERNS as any)[level] || {})) {
      (list as any[]).forEach((p, i) => units.push({
        kind: 'g', key: `g:${level}_${lesson}_${i}`, level, title: String(p.structure || '').trim(), sub: `Ngữ pháp ${level} · Bài ${lesson}`,
        url: `/bunpo/${lesson}?cap=${level}`, lines: [{ jp: String(p.exampleSentence || ''), vi: String(p.exampleTranslation || '') }],
      }));
    }
  }
  // Đọc hiểu: mỗi đề/bài đọc là một bài.
  for (const exam of [...json('src/data/readingPracticeN4.json'), ...json('src/data/readingExams.json')] as any[]) {
    const lines = (exam.parts || []).flatMap((p: any) => (p.items || []).flatMap((it: any) => [
      ...(it.intro ? [{ jp: String(it.intro), vi: String(it.introVi || '') }] : []),
      ...(it.lines || []).map((l: any) => ({ jp: String(l.jp || ''), vi: String(l.vi || '') })),
    ]));
    units.push({ kind: 'r', key: `r:${exam.id}`, level: exam.level, title: String(exam.title || exam.id), sub: `Đọc hiểu ${exam.level}`, url: `/doc-hieu?bai=${encodeURIComponent(exam.id)}`, lines });
  }
  // Nghe chép: mỗi bài nghe.
  for (const l of json('src/data/dictationLessons.json') as any[]) {
    units.push({
      kind: 'd', key: `d:${l.id}`, level: l.level, title: String(l.q || l.lines?.[0]?.ja || l.id), sub: `Nghe chép ${l.level} · ${l.source}`,
      url: `/nghe-chep?bai=${encodeURIComponent(l.id)}`,
      lines: (l.lines || []).map((x: any) => ({ jp: String(x.ja || ''), vi: String(x.vi || '') })),
    });
  }
  return units;
}

export const allWords = () => [...TANGO_N5_VOCABULARY, ...TANGO_N4_VOCABULARY, ...TANGO_N3_VOCABULARY];

const LEVEL_RANK: Record<string, number> = { N5: 5, N4: 4, N3: 3, N2: 2, N1: 1 };

export function buildWordLinks() {
  const units = collectUnits();
  const words = allWords();
  const snippets: WordLinkSnippet[] = [];
  const snippetIds = new Map<string, number>();
  const index: WordLinksIndex = { v: 1, w: {} };
  for (const word of words) {
    const m = buildWordMatcher(word);
    if (!m) continue;
    const hits: Record<WordLinkKind, { unit: Unit; line: number }[]> = { g: [], r: [], d: [] };
    for (const unit of units) {
      const line = unit.lines.findIndex(l => matches(m, l.jp));
      if (line >= 0) hits[unit.kind].push({ unit, line });
    }
    if (!hits.g.length && !hits.r.length && !hits.d.length) continue;
    const near = (lv: string) => Math.abs((LEVEL_RANK[lv] ?? 0) - (LEVEL_RANK[word.level] ?? 0));
    const pick = (kind: WordLinkKind) => hits[kind]
      .map((h, i) => ({ ...h, i })).sort((a, b) => near(a.unit.level) - near(b.unit.level) || a.i - b.i)
      .slice(0, MAX_SNIPPETS_PER_KIND)
      .map(({ unit, line }) => {
        const key = `${unit.key}#${line}`;
        let id = snippetIds.get(key);
        if (id === undefined) {
          id = snippets.length;
          snippetIds.set(key, id);
          snippets.push({ k: unit.kind, t: unit.title, s: unit.sub, jp: unit.lines[line].jp, vi: unit.lines[line].vi, u: unit.url });
        }
        return id;
      });
    const entry: WordLinkEntry = [hits.g.length, pick('g'), hits.r.length, pick('r'), hits.d.length, pick('d')];
    index.w[word.id] = entry;
  }
  return { index, snippets, total: words.length };
}
