import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { N4_QUESTION_CONTENT } from '../src/data/n4QuestionContent';
import { N4_PAPER_EXAMS, newPaperAttempt, paperQuestions, paperProgressKey, readPaperAttempt, writePaperAttempt } from '../src/data/n4PaperExams';
import { REAL_EXAMS_N4_OFFICIAL_2018 } from '../src/data/realExamsN4_Official2018';

test('every source question has separate content, source-ordered choices and valid image assets', () => {
  const allQuestions = N4_PAPER_EXAMS.flatMap(e => e.sections.flatMap(s => s.questions.map(q => ({ ...q, section: s.id, pageCount: e.pageCount }))));
  assert.equal(Object.keys(N4_QUESTION_CONTENT).length, 1194);
  assert.deepEqual(new Set(Object.keys(N4_QUESTION_CONTENT)), new Set(allQuestions.map(q => q.id)));
  for (const q of allQuestions) {
    const c = N4_QUESTION_CONTENT[q.id];
    assert.ok(c.question.trim(), q.id);
    assert.equal(c.options.length, q.optionCount, q.id);
    assert.ok(c.options.every(o => o.trim().length > 0), q.id);
    assert.ok(c.sourcePage >= 1 && c.sourcePage <= q.pageCount, q.id);
    if (q.section === 'dokkai' || (q.section === 'bunpou' && q.mondai === 3)) assert.ok(c.contextBlocks.length, `Missing passage ${q.id}`);
    assert.ok(c.promptBlocks.length, `Missing native prompt ${q.id}`);
    if (q.section === 'moji-goi' || (q.section === 'bunpou' && q.mondai !== 3)) assert.equal(c.images.length,0,`Text-only prompt still uses an image: ${q.id}`);
    if (q.section === 'moji-goi' && [1,2].includes(q.mondai)) assert.ok(c.promptBlocks.some(b => b.kind === 'paragraph' && b.runs.some(r => r.underline)),`Missing target underline ${q.id}`);
    if (q.section === 'bunpou' && q.mondai === 2) {
      const slots=c.promptBlocks.flatMap(b => b.kind==='paragraph' ? b.runs.filter(r=>r.blank) : []);
      assert.equal(slots.length,4,q.id);
      assert.equal(slots.filter(r=>r.text==='★').length,1,q.id);
    }
    const normalize=(s:string)=>s.normalize('NFKC').replace(/\s+/g,'');
    c.optionRuns.forEach((runs,i)=>assert.equal(normalize(runs.map(r=>r.text).join('')),normalize(c.options[i]),`${q.id} option ${i+1}`));
    for (const im of [...c.images, ...c.contextImages]) {
      assert.ok(im.width > 10 && im.height > 10 && im.page <= q.pageCount, q.id);
      const file = path.join(process.cwd(), 'public', im.url);
      const bytes = fs.readFileSync(file);
      assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', file);
      assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', file);
    }
  }
});

test('PDF extraction keeps ASCII choice labels, two-column choices and embedded numbers separate', () => {
  assert.deepEqual(N4_QUESTION_CONTENT['n4-paper-2010-moji-goi-3-25'].options, ['さして','おして','あけて','うけて']);
  assert.deepEqual(N4_QUESTION_CONTENT['n4-paper-2013-12-bunpou-2-16'].options, ['食堂は','でも','利用','どなた']);
  const c = N4_QUESTION_CONTENT['n4-paper-2013-12-moji-goi-2-11'];
  assert.match(c.question, /１０ページ/);
  assert.deepEqual(c.options, ['関いて','閉いて','閑いて','開いて']);
  assert.deepEqual(N4_QUESTION_CONTENT['n4-paper-2010-dokkai-4-26'].options, ['2 時までにヨウさんに電話をします。','2 時までにヨウさんにファックスを送ります。','2 時すぎにヨウさんに電話をします。','2 時すぎにヨウさんにファックスをおくります。']);
  // The ４ in ６時４５分 is part of option 3, not the option-4 label.
  assert.deepEqual(N4_QUESTION_CONTENT['n4-paper-2025-12-choukai-1-6'].options,['午前８時','午前８時４５分','午後６時４５分','午後７時']);
});

test('shared passages remain attached to all dependent questions, including tables on the next page', () => {
  const content = (id: string) => N4_QUESTION_CONTENT[id];
  assert.deepEqual(content('n4-paper-2010-bunpou-3-21').contextBlocks, content('n4-paper-2010-bunpou-3-25').contextBlocks);
  assert.deepEqual(content('n4-paper-2010-dokkai-5-30').contextBlocks, content('n4-paper-2010-dokkai-5-32').contextBlocks);
  assert.notDeepEqual(content('n4-paper-2010-dokkai-4-26').contextBlocks, content('n4-paper-2010-dokkai-4-27').contextBlocks);
  assert.deepEqual(content('n4-paper-2010-dokkai-6-34').contextBlocks, content('n4-paper-2010-dokkai-6-35').contextBlocks);
  assert.ok(content('n4-paper-2010-dokkai-6-34').contextImages.some(im => im.page === 17));
  assert.equal(content('n4-paper-ld-01-dokkai-4-29').visualChoices, true);
  const reference=content('n4-paper-ld-01-dokkai-6-34');
  const text=reference.contextBlocks.flatMap(b=>b.kind==='paragraph'?b.runs.map(r=>r.text):[]).join('');
  assert.match(text,/聞こえない/);
  assert.match(text,/「エ」の「→」/);
  assert.match(text,/「エ」の「←」/);
  assert.equal(reference.contextImages.length,2);
  assert.ok(reference.contextImages.every(im=>im.height<im.width*.8),'Scanned instructions should be text, leaving the keyboard and B/C illustrations');
  assert.ok(content('n4-paper-2021-07-dokkai-6-28').contextImages.some(im=>im.page===11),'The four-panel reference grid follows the questions on the same page');
});

test('native text keeps exact ruby readings and star position instead of baking text into images', () => {
  const target=N4_QUESTION_CONTENT['n4-paper-2010-moji-goi-1-1'];
  assert.ok(target.promptBlocks.some(b=>b.kind==='paragraph' && b.runs.some(r=>r.text==='自分' && r.underline)));
  const ruby=N4_QUESTION_CONTENT['n4-paper-2010-bunpou-1-2'].promptBlocks.flatMap(b=>b.kind==='paragraph'?b.runs:[]);
  assert.ok(ruby.some(r=>r.text==='料理' && r.ruby==='りょうり'));
  assert.ok(ruby.some(r=>r.text==='電子' && r.ruby==='でんし'));
  assert.ok(ruby.some(r=>r.text==='レ' && r.ruby==='れ'));
  const star=N4_QUESTION_CONTENT['n4-paper-2010-bunpou-2-16'].promptBlocks.flatMap(b=>b.kind==='paragraph'?b.runs.filter(r=>r.blank):[]);
  assert.deepEqual(star.map(r=>r.text),['','','★','']);
  assert.equal(N4_QUESTION_CONTENT['n4-paper-2010-dokkai-4-26'].contextImages.length,0);
});

test('2018 vocabulary choice text agrees with the independently transcribed existing exam', () => {
  const source = N4_PAPER_EXAMS.find(e => e.id === 'n4-paper-2018')!.sections[0].questions;
  const interactive = REAL_EXAMS_N4_OFFICIAL_2018.questions.filter(q => q.section === 'moji-goi');
  const normalize = (s: string) => s.normalize('NFKC').replace(/\s+/g, '').replace(/[。、]/g, '');
  source.forEach((q, i) => {
    if (q.number === 15) {
      // Visually checked: this source uses 誡 in distractors 1/2; the old sample uses 誠.
      assert.deepEqual(N4_QUESTION_CONTENT[q.id].options, ['誡会','誡合','試会','試合']);
    } else assert.deepEqual(N4_QUESTION_CONTENT[q.id].options.map(normalize), interactive[i].options.map(normalize), q.id);
    assert.equal(normalize(N4_QUESTION_CONTENT[q.id].options[q.correctOption-1]), normalize(interactive[i].options[interactive[i].correctIndex]), q.id);
  });
});

test('current question and answers survive reopening; older saved attempts migrate without losing answers', () => {
  const exam = N4_PAPER_EXAMS[0];
  const data = new Map<string,string>();
  const storage = { getItem: (k:string) => data.get(k) ?? null, setItem: (k:string,v:string) => { data.set(k,v); } };
  const q = paperQuestions(exam, 'dokkai')[3];
  const attempt = { ...newPaperAttempt(exam), questionId: q.id, selectedSection: q.section, answers: { [q.id]: 2 } };
  writePaperAttempt(attempt, storage);
  assert.equal(readPaperAttempt(exam, 'ALL', storage)?.questionId, q.id);
  const { questionId, ...legacy } = attempt;
  storage.setItem(paperProgressKey(exam.id, 'ALL'), JSON.stringify(legacy));
  const migrated = readPaperAttempt(exam, 'ALL', storage)!;
  assert.equal(migrated.questionId, paperQuestions(exam, 'dokkai')[0].id);
  assert.deepEqual(migrated.answers, attempt.answers);
});
