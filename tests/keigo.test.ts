import test from 'node:test';
import assert from 'node:assert/strict';
import { KEIGO_QUESTIONS, KEIGO_SITUATIONS, KEIGO_SOURCE, KEIGO_TYPES, KEIGO_VERBS } from '../src/data/keigo';
import { buildDrill, drillPairs, isTypedKeigoCorrect, speakable } from '../src/utils/keigoDrill';
import { getTabFromPathname, TAB_TO_ROUTE_MAP } from '../src/routes/routesConfig';

test('kính ngữ: 5 loại theo 指針, có nguồn và ghi chú đã chỉnh sửa', () => {
  assert.deepEqual(KEIGO_TYPES.map(t => t.id), ['sonkei', 'kenjou1', 'kenjou2', 'teinei', 'bika']);
  assert.match(KEIGO_SOURCE.credit, /加工して作成/);
  assert.match(KEIGO_SOURCE.url, /^https:\/\/www\.bunka\.go\.jp\//);
});

test('câu hỏi: id duy nhất, đúng một đáp án hợp lệ, phương án không trùng, có giải thích và vị trí trong 指針', () => {
  const ids = new Set<string>();
  for (const q of KEIGO_QUESTIONS) {
    assert.ok(!ids.has(q.id), q.id); ids.add(q.id);
    assert.ok(q.options.length >= 2 && q.answer >= 0 && q.answer < q.options.length, q.id);
    assert.equal(new Set(q.options).size, q.options.length, q.id);
    assert.ok(!q.ja || q.ja.includes('＿＿'), `${q.id} cần chỗ trống`);
    assert.ok(q.explain.length > 20 && q.ref, q.id);
  }
});

test('tình huống: có cách nói đúng và giải thích, id duy nhất', () => {
  assert.equal(new Set(KEIGO_SITUATIONS.map(s => s.id)).size, KEIGO_SITUATIONS.length);
  for (const s of KEIGO_SITUATIONS) assert.ok(s.good.length && s.explain && /^【\d+】$/.test(s.ref), s.id);
});

test('bài động từ: mỗi câu có đúng một phương án đúng, 4 phương án, không lặp', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const items = buildDrill(drillPairs().length, rnd);
  assert.equal(items.length, drillPairs().length);
  for (const it of items) {
    const right = new Set(it.answers.map(a => a.ja));
    assert.equal(it.options.filter(o => right.has(o)).length, 1, it.id);
    assert.equal(it.options.length, 4, it.id);
    assert.equal(new Set(it.options).size, 4, it.id);
  }
});

test('gõ đáp án: nhận kanji, kana, romaji; bỏ だ cuối', () => {
  const iu = KEIGO_VERBS.find(v => v.id === 'iu')!;
  assert.ok(isTypedKeigoCorrect('ossharu', iu.sonkei));
  assert.ok(isTypedKeigoCorrect('おっしゃる', iu.sonkei));
  assert.ok(!isTypedKeigoCorrect('もうす', iu.sonkei));
  assert.ok(isTypedKeigoCorrect('申し上げる', iu.kenjou1));
  const know = KEIGO_VERBS.find(v => v.id === 'shitteiru')!;
  assert.ok(isTypedKeigoCorrect('ごぞんじ', know.sonkei));
  assert.ok(isTypedKeigoCorrect('御存じだ', know.sonkei));
  assert.ok(!isTypedKeigoCorrect('', know.sonkei));
});

test('đọc to: bỏ ghi chú trong ngoặc', () => {
  assert.equal(speakable('社長からごあいさつを頂きます。（社員だけの会）'), '社長からごあいさつを頂きます。');
});

test('route /kinh-ngu', () => {
  assert.equal(getTabFromPathname('/kinh-ngu'), 'keigo');
  assert.equal(TAB_TO_ROUTE_MAP.keigo, '/kinh-ngu');
});

import { KEIGO_CONFUSIONS, KEIGO_DECISION, KEIGO_TIPS } from '../src/data/keigo';
import { keigoPrompt } from '../src/server/keigoAssist';

test('dễ nhầm & mẹo: đủ nội dung, cặp không trùng, mỗi cặp có ví dụ đúng', () => {
  assert.equal(KEIGO_DECISION.length, 3);
  assert.ok(KEIGO_TIPS.every(t => t.examples.length));
  assert.equal(new Set(KEIGO_CONFUSIONS.map(c => c.id)).size, KEIGO_CONFUSIONS.length);
  for (const c of KEIGO_CONFUSIONS) assert.ok(c.good.ja && c.trap && c.fix && c.who.length === 2, c.id);
});

test('trợ lý AI: chỉ nhận lượt cuối là học viên, cắt lịch sử còn 10 lượt, kèm ngữ cảnh', () => {
  assert.equal(keigoPrompt({}), null);
  assert.equal(keigoPrompt({ messages: [{ role: 'ai', text: 'xin chào' }] }), null);
  const many = Array.from({ length: 15 }, (_, i) => ({ role: i % 2 ? 'ai' : 'user', text: `m${i}` }));
  const p = keigoPrompt({ messages: many, context: '【10】担当者に伺ってください。' })!;
  assert.ok(p.includes('m14') && !p.includes('m3\n') && p.includes('【10】'));
  assert.ok(keigoPrompt({ messages: [{ role: 'user', text: 'x'.repeat(5000) }] })!.length < 2000);
});
