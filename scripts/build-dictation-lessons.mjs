// Builds src/data/dictationLessons.json (Nghe chép) from the listening scripts already in the repo.
// Run: node scripts/build-dictation-lessons.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const collect = (node, out = []) => {
  if (Array.isArray(node)) node.forEach(n => collect(n, out));
  else if (node && typeof node === 'object') {
    if (typeof node.audioScript === 'string' && node.audioScript.trim()) out.push(node);
    Object.values(node).forEach(v => collect(v, out));
  }
  return out;
};

const SPEAKER = /^([^：:\s]{1,6})[：:]\s*/;
const clean = s => s.replace(/\\'/g, "'").replace(/\\n/g, '\n').replace(/[ 　]+/g, '').trim();

function toLines(script) {
  const raw = clean(script).split('\n').map(s => s.trim()).filter(Boolean);
  const labelled = raw.some(l => SPEAKER.test(l));
  let alt = 0;
  return raw.map((text, i) => {
    const m = text.match(SPEAKER);
    if (m) {
      const who = m[1];
      const sp = /女|母|妻|姉|妹/.test(who) ? 'F' : /男|父|夫|兄|弟/.test(who) ? 'M' : 'X';
      return { sp, who, ja: text.slice(m[0].length) };
    }
    // Labelled scripts: an unlabelled first line is the narrator's question.
    if (labelled) return { sp: 'N', who: '', ja: text };
    // Unlabelled conversations alternate between two speakers.
    const sp = alt++ % 2 === 0 ? 'M' : 'F';
    return { sp, who: '', ja: text, i };
  }).map(({ sp, who, ja }) => ({ sp, who, ja }));
}

// Unknown labels (店員, 先生, 学生…) take the voice not used by the previous line.
function resolveVoices(lines) {
  let prev = 'F';
  for (const l of lines) {
    if (l.sp === 'X') l.sp = prev === 'M' ? 'F' : 'M';
    if (l.sp !== 'N') prev = l.sp;
  }
  return lines;
}

const lessons = [];
const add = (id, level, source, question, script) => {
  const lines = resolveVoices(toLines(script)).filter(l => l.ja);
  if (lines.length < 3) return;
  lessons.push({ id, level, source, q: clean(question || '').split('\n')[0], lines });
};

const success = collect(JSON.parse(readFileSync('src/data/jlptSuccessN4.json', 'utf8')));
const seen = new Set();
for (const q of success) {
  if (seen.has(q.audioScript)) continue;
  seen.add(q.audioScript);
  add(`js_${q.id}`, 'N4', 'JLPT Success', '', q.audioScript);
}
for (const q of collect(JSON.parse(readFileSync('src/data/ozaqExams.json', 'utf8')))) {
  const level = (q.id.match(/_n([1-5])_/) || [])[1];
  if (!level || seen.has(q.audioScript)) continue;
  seen.add(q.audioScript);
  add(`oz_${q.id.replace(/^oz_/, '')}`, `N${level}`, 'Đề luyện', q.question, q.audioScript);
}

// Real-exam banks are TypeScript: read id / question / audioScript literals.
for (const [file, level] of [['src/data/realExamsN5.ts', 'N5'], ['src/data/realExamsN1.ts', 'N1']]) {
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(/audioScript:\s*'((?:[^'\\]|\\.)*)'/g)) {
    const before = src.slice(0, m.index);
    const id = [...before.matchAll(/id:\s*'([^']+)'/g)].pop()?.[1];
    const question = ([...before.matchAll(/question:\s*'((?:[^'\\]|\\.)*)'/g)].pop()?.[1] || '').replace(/【[^】]*】/g, '');
    if (!id || seen.has(m[1])) continue;
    seen.add(m[1]);
    // The spoken intro ("男の人と女の人が話しています。…") is the first line, read by the narrator.
    add(`ex_${id}`, level, 'Đề thi thật', question, `${question ? `${question}\n` : ''}${m[1]}`);
  }
}

// Longer conversations written for Nghe chép (each line already carries its Vietnamese translation).
const long = JSON.parse(readFileSync('scripts/dictation-long.json', 'utf8'));
for (const l of long) {
  lessons.push({ id: l.id, level: l.level, source: 'Hội thoại dài', q: l.q, lines: l.lines.map(([sp, who, ja, vi]) => ({ sp, who, ja, vi })) });
}

// Real JLPT recordings cut into sentences by scripts/align-dictation-audio.py (lines carry [start, end] seconds).
const recorded = JSON.parse(readFileSync('scripts/dictation-audio.json', 'utf8'));
for (const r of recorded) {
  const q = r.lines.find(l => /か[?？]?$/.test(l.ja))?.ja || r.lines[0].ja;
  lessons.push({ id: `rec_${r.id}`, level: 'N4', source: 'Đề mẫu JLPT · giọng thật', q, audio: r.audio, lines: r.lines.map(l => ({ sp: 'R', who: '', ja: l.ja, t: l.t })) });
}

// Tatoeba: single sentences read by native speakers (scripts/tatoeba/fetch.py), 10 per lesson, short to long.
// Every line keeps its own clip and credit (speaker, audio licence, sentence page).
// scripts/tatoeba/vi.json: our Vietnamese translations (by sentence id) and sentences left out.
const ttVi = existsSync('scripts/tatoeba/vi.json') ? JSON.parse(readFileSync('scripts/tatoeba/vi.json', 'utf8')) : { vi: {}, drop: [] };
const tidy = s => s.trim().replace(/\s+([?!.,])/g, '$1').replace(/^./, c => c.toUpperCase());
const tatoeba = (existsSync('scripts/tatoeba/selected.json') ? JSON.parse(readFileSync('scripts/tatoeba/selected.json', 'utf8')) : [])
  .filter(s => !ttVi.drop.includes(s.id))
  .map(s => ({ ...s, vi: s.vi ? tidy(s.vi) : ttVi.vi[s.id] || '' }));
for (const level of ['N5', 'N4', 'N3']) {
  const list = tatoeba.filter(s => s.level === level).sort((a, b) => a.ja.length - b.ja.length || Number(a.id) - Number(b.id));
  const size = 10;
  for (let i = 0; i + 5 <= list.length; i += size) {
    const part = list.slice(i, i + size);
    const n = i / size + 1;
    lessons.push({
      id: `tt_${level.toLowerCase()}_${String(n).padStart(2, '0')}`, level, source: 'Tatoeba · giọng thật', q: `Câu ngắn ${level} · bài ${n}`,
      lines: part.map(s => ({ sp: 'R', who: '', ja: s.ja, vi: s.vi || undefined, audio: s.audio, credit: { by: s.author, lic: s.license, url: s.source } })),
    });
  }
}

// Vietnamese translations of the exam scripts (scripts/dictation-vi.json, keyed by the Japanese line).
const vi = JSON.parse(readFileSync('scripts/dictation-vi.json', 'utf8'));
const missing = [];
for (const l of lessons) for (const line of l.lines) {
  line.vi ||= vi[line.ja] || '';
  if (!line.vi) missing.push(line.ja);
}
if (missing.length) console.warn('No translation for', missing.length, 'lines:', missing.slice(0, 5));

const order = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };
// Per level: long conversations first, then the short exam scripts.
// Per level: real recordings first, then long conversations, then the short exam scripts.
const rank = l => (l.audio ? 3 : l.lines[0]?.audio ? 2 : l.lines.length >= 10 ? 1 : 0);
lessons.sort((a, b) => order[a.level] - order[b.level] || rank(b) - rank(a));
writeFileSync('src/data/dictationLessons.json', JSON.stringify(lessons) + '\n');
console.log(lessons.length, 'lessons', Object.entries(lessons.reduce((m, l) => (m[l.level] = (m[l.level] || 0) + 1, m), {})));
