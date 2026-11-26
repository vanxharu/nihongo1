import test from 'node:test';
import assert from 'node:assert/strict';
import exams from '../src/data/readingExams.json';

const strip = (f: string) => f.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1');
const EDITOR_NOTE = /原本|PDF|巻末|自動採点|以前のデータ/;

test('reading exams: translated, explained, furigana in sync, no editor notes', () => {
  for (const e of exams as any[]) for (const p of e.parts) {
    assert.doesNotMatch(p.title + p.instruction, EDITOR_NOTE, `${e.id} ${p.title}`);
    for (const it of p.items) {
      if (it.intro) assert.equal(strip(it.introF || it.intro), it.intro, `${e.id} intro furigana`);
      for (const l of it.lines) {
        assert.ok(l.vi.trim(), `${e.id}: no translation for ${l.jp}`);
        assert.equal(strip(l.f), l.jp, `${e.id}: furigana out of sync for ${l.jp}`);
        assert.doesNotMatch(l.jp, EDITOR_NOTE, `${e.id}: ${l.jp}`);
      }
      for (const q of it.questions) {
        assert.ok(q.answer >= 0 && q.answer < q.options.length, `${e.id} câu ${q.n}`);
        assert.equal(new Set(q.options).size, q.options.length, `${e.id} câu ${q.n}: duplicate options`);
        assert.ok(q.exp.trim(), `${e.id} câu ${q.n}: no explanation`);
        assert.doesNotMatch(q.q + q.exp, EDITOR_NOTE, `${e.id} câu ${q.n}`);
        assert.equal(strip(q.qF), q.q);
        q.options.forEach((o: string, i: number) => assert.equal(strip(q.optionsF[i]), o));
      }
    }
  }
});
