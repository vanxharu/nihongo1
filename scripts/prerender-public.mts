// Writes real HTML for the public SEO pages (N5 grammar) into dist/, so the content is in the page source
// before JavaScript runs. React replaces #root on boot; nothing here is interactive.
// Run after `vite build` (see package.json "build").
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { FALLBACK_PATTERNS, LESSON_THEMES_MAP } from '../src/components/grammarData';
import { publicPageDescription, publicPageTitle } from '../src/routes/publicRoutes';

const ORIGIN = 'https://nihongojlpt.vercel.app';
const LESSONS = 25;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const template = readFileSync('dist/index.html', 'utf8');
const themes = LESSON_THEMES_MAP.N5;
const lessons = FALLBACK_PATTERNS.N5;

export function page(path: string, body: string): string {
  const title = `${publicPageTitle(path)} | PokoNihongo`;
  const description = publicPageDescription(path)!;
  let html = template
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"/, `<meta name="description" content="${esc(description)}"`)
    .replace(/<meta property="og:title" content="[^"]*"/, `<meta property="og:title" content="${esc(title)}"`)
    .replace(/<meta property="og:description" content="[^"]*"/, `<meta property="og:description" content="${esc(description)}"`)
    .replace('</head>', `  <link rel="canonical" href="${ORIGIN}${path}" />\n  </head>`)
    .replace('<div id="root"></div>', `<div id="root"><main class="seo-prerender">${body}</main></div>`);
  if (!html.includes('class="seo-prerender"') || !html.includes('rel="canonical"')) throw new Error(`template changed, cannot prerender ${path}`);
  return html;
}

const write = (path: string, html: string) => { mkdirSync(`dist${path}`, { recursive: true }); writeFileSync(`dist${path}/index.html`, html); };

const list = Array.from({ length: LESSONS }, (_, i) => i + 1).map(n =>
  `<li><a href="/bunpo/${n}">Bài ${n} (第${n}課) – ${esc(themes[n])}</a>: ${(lessons[n] || []).map(p => esc(p.structure)).join(' · ')}</li>`).join('');
write('/jlpt/n5/grammar', page('/jlpt/n5/grammar', `<h1>Ngữ pháp JLPT N5</h1><p>25 bài ngữ pháp tiếng Nhật trình độ N5, giải thích bằng tiếng Việt kèm ví dụ.</p><ol>${list}</ol>`));

for (let n = 1; n <= LESSONS; n++) {
  const patterns = (lessons[n] || []).map(p => `<section><h2 lang="ja">${esc(p.structure)}</h2><p><strong>Ý nghĩa:</strong> ${esc(p.meaning)}</p>${p.explanation ? `<p>${esc(p.explanation)}</p>` : ''}${p.exampleSentence ? `<p><span lang="ja">${esc(p.exampleSentence)}</span><br>${esc(p.exampleTranslation)}</p>` : ''}</section>`).join('');
  const nav = [n > 1 ? `<a href="/bunpo/${n - 1}">← Bài ${n - 1}: ${esc(themes[n - 1])}</a>` : '', `<a href="/jlpt/n5/grammar">Danh sách ngữ pháp N5</a>`, n < LESSONS ? `<a href="/bunpo/${n + 1}">Bài ${n + 1}: ${esc(themes[n + 1])} →</a>` : ''].filter(Boolean).join(' · ');
  write(`/bunpo/${n}`, page(`/bunpo/${n}`, `<h1>Ngữ pháp N5 – Bài ${n} (第${n}課): ${esc(themes[n])}</h1>${patterns}<nav>${nav}</nav>`));
}
console.log(`prerendered ${LESSONS + 1} public pages`);
