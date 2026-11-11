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
  // The files are JSON-style ("key": "value"); older copies used single-quoted TS literals.
  for (const m of src.matchAll(/"?audioScript"?:\s*(['"])((?:(?!\1)[^\\]|\\.)*)\1/g)) {
    const before = src.slice(0, m.index);
    const id = [...before.matchAll(/"?id"?:\s*['"]([^'"]+)['"]/g)].pop()?.[1];
    const question = ([...before.matchAll(/"?question"?:\s*(['"])((?:(?!\1)[^\\]|\\.)*)\1/g)].pop()?.[2] || '').replace(/【[^】]*】/g, '');
    if (!id || seen.has(m[2])) continue;
    seen.add(m[2]);
    // The spoken intro ("男の人と女の人が話しています。…") is the first line, read by the narrator.
    add(`ex_${id}`, level, 'Đề thi thật', question, `${question ? `${question}\n` : ''}${m[2]}`);
  }
}

// Longer conversations written for Nghe chép (each line already carries its Vietnamese translation).
const long = JSON.parse(readFileSync('scripts/dictation-long.json', 'utf8'));
for (const l of long) {
  lessons.push({ id: l.id, level: l.level, source: 'Hội thoại dài', q: l.q, lines: l.lines.map(([sp, who, ja, vi]) => ({ sp, who, ja, vi })) });
}

// Irodori 初級1 (The Japan Foundation): their own recordings, cut into lines by Whisper (scripts/dictation-irodori.json).
// Their terms allow free teaching material built on it when the source is credited, so every lesson links back.
// Audio plays from irodori.jpf.go.jp; it is not copied into this repo.
if (existsSync('scripts/dictation-irodori.json')) {
  for (const r of JSON.parse(readFileSync('scripts/dictation-irodori.json', 'utf8'))) {
    lessons.push({ id: r.id, level: 'N4', source: `Irodori 初級1 · Bài ${r.lesson}`, q: r.q, audio: r.audio,
      credit: { text: `いろどり 生活の日本語 初級1 第${r.lesson}課「${r.lessonTitle}」 ©The Japan Foundation`, url: `https://www.irodori.jpf.go.jp/elementary01/audio/lesson${String(r.lesson).padStart(2, '0')}.html` },
      lines: r.lines.map(l => ({ sp: 'R', who: l.who, ja: l.ja, t: l.t })) });
  }
}

// Real JLPT recordings cut into sentences by scripts/align-dictation-whisper.py (lines carry [start, end] seconds).
// Each one ends with the real exam question of that recording (official N4 samples 2018 and 2012, with their 正答).
const officialSrc = ['src/data/realExamsN4_Official2018.ts', 'src/data/realExamsN4_Official2012.ts'].map(f => readFileSync(f, 'utf8')).join('\n');
const officialQuestion = id => {
  const at = officialSrc.indexOf(`"id": "${id}"`);
  if (at < 0) return null;
  let start = officialSrc.lastIndexOf('{', at), depth = 0, end = start;
  for (; end < officialSrc.length; end++) {
    if (officialSrc[end] === '{') depth++;
    else if (officialSrc[end] === '}' && --depth === 0) break;
  }
  return JSON.parse(officialSrc.slice(start, end + 1));
};
const recorded = JSON.parse(readFileSync('scripts/dictation-audio.json', 'utf8'));
for (const r of recorded) {
  const q = r.lines.find(l => /か[?？]?$/.test(l.ja))?.ja || r.lines[0].ja;
  const exam = officialQuestion(r.id);
  const quiz = exam && Array.isArray(exam.options) && Number.isInteger(exam.correctIndex)
    ? { q, options: exam.options, correct: exam.correctIndex, image: exam.imageUrl || undefined, note: exam.explanation || undefined }
    : undefined;
  lessons.push({ id: `rec_${r.id}`, level: 'N4', source: r.audio.includes('2012') ? 'Đề mẫu JLPT 2012 · giọng thật' : 'Đề mẫu JLPT · giọng thật', q, audio: r.audio, quiz, lines: r.lines.map(l => ({ sp: 'R', who: l.who || '', ja: l.ja, t: l.t })) });
}

// Vietnamese translations of the exam scripts (scripts/dictation-vi.json, keyed by the Japanese line).
const vi = JSON.parse(readFileSync('scripts/dictation-vi.json', 'utf8'));
const missing = [];
for (const l of lessons) for (const line of l.lines) {
  line.vi ||= vi[line.ja] || '';
  if (!line.vi) missing.push(line.ja);
}
if (missing.length) console.warn('No translation for', missing.length, 'lines:', missing.slice(0, 5));

// VOICEVOX files made by scripts/voices/generate.py (GitHub Actions): attach the ones that match the
// current text (the file name carries the same hash as src/utils/lineHash.ts), plus the voice credits.
const lineHash = text => {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
};
const credits = existsSync('public/audio/dictation/voices.json') ? JSON.parse(readFileSync('public/audio/dictation/voices.json', 'utf8')) : {};
let voiced = 0;
for (const l of lessons) {
  if (l.audio) continue;
  l.lines.forEach((line, i) => {
    const file = `/audio/dictation/${l.id}/${i}-${lineHash(line.ja)}.mp3`;
    if (existsSync(`public${file}`)) { line.a = file; voiced++; }
  });
  if (credits[l.id]) l.voices = credits[l.id];
}
console.log('VOICEVOX lines:', voiced);

const order = { N5: 0, N4: 1, N3: 2, N2: 3, N1: 4 };
// Per level: long conversations first, then the short exam scripts.
// Per level: real recordings first, then long conversations, then the short exam scripts.
const rank = l => (l.audio ? 2 : l.lines.length >= 10 ? 1 : 0);
lessons.sort((a, b) => order[a.level] - order[b.level] || rank(b) - rank(a));
writeFileSync('src/data/dictationLessons.json', JSON.stringify(lessons) + '\n');
console.log(lessons.length, 'lessons', Object.entries(lessons.reduce((m, l) => (m[l.level] = (m[l.level] || 0) + 1, m), {})));
