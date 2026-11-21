import test from 'node:test';
import assert from 'node:assert/strict';
import { KEIGO_CONFUSIONS, KEIGO_DECISION, KEIGO_SITUATIONS, KEIGO_SOURCE, KEIGO_TIPS, KEIGO_TYPES } from '../src/data/keigo';
import { KEIGO_EXAMPLE_SOURCE, KEIGO_VOCABULARY } from '../src/data/keigoVocab';
import { speakable } from '../src/utils/keigoSpeech';
import { sanitizeVocabItem } from '../src/utils/japaneseUtils';
import { conjugate, verbsFromItems } from '../src/data/verbConjugation';
import { keigoPrompt } from '../src/server/keigoAssist';
import { getTabFromPathname, TAB_TO_ROUTE_MAP } from '../src/routes/routesConfig';

test('lý thuyết: 5 loại theo 指針, có nguồn và ghi chú đã chỉnh sửa', () => {
  assert.deepEqual(KEIGO_TYPES.map(t => t.id), ['sonkei', 'kenjou1', 'kenjou2', 'teinei', 'bika']);
  assert.match(KEIGO_SOURCE.credit, /加工して作成/);
});

test('bộ thẻ: 6 bài theo loại, id duy nhất, thẻ đủ nghĩa + câu ví dụ + dịch + mẹo', () => {
  assert.equal(new Set(KEIGO_VOCABULARY.map(v => v.lessonId)).size, 6);
  assert.equal(new Set(KEIGO_VOCABULARY.map(v => v.id)).size, KEIGO_VOCABULARY.length);
  for (const v of KEIGO_VOCABULARY) {
    assert.ok(v.kanji && v.hiragana && v.meaning && v.exampleSentence && v.exampleTranslation && v.notes, v.id);
    assert.match(v.exampleSource, /^(shishin:|tatoeba:\d+:)/, v.id);
  }
});

test('bộ thẻ: mỗi câu ví dụ ghi nguồn (指針 hoặc số câu Tatoeba) ngay trên thẻ', () => {
  for (const v of KEIGO_VOCABULARY) { assert.equal(v.exampleCredit, `Nguồn câu ví dụ: ${KEIGO_EXAMPLE_SOURCE(v.exampleSource)}`, v.id); assert.ok(!v.notes.includes('Ví dụ:'), v.id); }
  assert.equal(KEIGO_EXAMPLE_SOURCE('tatoeba:187552:small_snow'), 'Tatoeba #187552 · small_snow (CC BY 2.0 FR)');
  assert.equal(KEIGO_EXAMPLE_SOURCE('tatoeba:224938:\\N'), 'Tatoeba #224938 (CC BY 2.0 FR)');
});

test('bộ thẻ: bộ lọc chữ của màn hình Từ vựng không làm mất chữ trên thẻ', () => {
  for (const v of KEIGO_VOCABULARY) {
    const s = sanitizeVocabItem(v);
    assert.equal(s.kanji, v.kanji, v.id);
    assert.equal(s.hiragana, v.hiragana, v.id);
  }
});

test('chế độ Chia từ: động từ kính ngữ chia đúng thể ます', () => {
  const verbs = verbsFromItems(KEIGO_VOCABULARY);
  const masu = (kana: string) => { const v = verbs.find(x => x.kana === kana)!; return conjugate(v.kana, v.g, 'masu'); };
  assert.equal(masu('いらっしゃる'), 'いらっしゃいます');
  assert.equal(masu('おっしゃる'), 'おっしゃいます');
  assert.equal(masu('くださる'), 'くださいます');
  assert.equal(masu('まいる'), 'まいります');
  assert.equal(masu('もうしあげる'), 'もうしあげます');
  assert.equal(masu('はいけんする'), 'はいけんします');
});

test('dễ nhầm & mẹo: đủ nội dung, cặp không trùng', () => {
  assert.equal(KEIGO_DECISION.length, 3);
  assert.ok(KEIGO_TIPS.every(t => t.examples.length));
  assert.equal(new Set(KEIGO_CONFUSIONS.map(c => c.id)).size, KEIGO_CONFUSIONS.length);
  for (const c of KEIGO_CONFUSIONS) assert.ok(c.good.ja && c.trap && c.fix && c.who.length === 2, c.id);
});

test('tình huống: có cách nói đúng và giải thích, id duy nhất', () => {
  assert.equal(new Set(KEIGO_SITUATIONS.map(s => s.id)).size, KEIGO_SITUATIONS.length);
  for (const s of KEIGO_SITUATIONS) assert.ok(s.good.length && s.explain && /^【\d+】$/.test(s.ref), s.id);
});

test('trợ lý AI: chỉ nhận lượt cuối là học viên, cắt lịch sử còn 10 lượt, kèm ngữ cảnh', () => {
  assert.equal(keigoPrompt({}), null);
  assert.equal(keigoPrompt({ messages: [{ role: 'ai', text: 'xin chào' }] }), null);
  const many = Array.from({ length: 15 }, (_, i) => ({ role: i % 2 ? 'ai' : 'user', text: `m${i}` }));
  const p = keigoPrompt({ messages: many, context: '【10】担当者に伺ってください。' })!;
  assert.ok(p.includes('m14') && !p.includes('m3\n') && p.includes('【10】'));
});

test('đọc to: bỏ ghi chú trong ngoặc; route /kinh-ngu', () => {
  assert.equal(speakable('社長からごあいさつを頂きます。（社員だけの会）'), '社長からごあいさつを頂きます。');
  assert.equal(getTabFromPathname('/kinh-ngu'), 'keigo');
  assert.equal(TAB_TO_ROUTE_MAP.keigo, '/kinh-ngu');
});

test('bộ thẻ: mặc định hiện thể ます, giữ thể từ điển cho chế độ Chia từ', () => {
  const byDict = (d: string) => KEIGO_VOCABULARY.find(v => v.dictKanji === d)!;
  assert.equal(byDict('いらっしゃる').kanji, 'いらっしゃいます');
  assert.equal(byDict('申し上げる').hiragana, 'もうしあげます');
  assert.equal(byDict('御存じだ').kanji, '御存じです');
  assert.equal(byDict('お……になる').kanji, 'お……になります');
  for (const v of KEIGO_VOCABULARY.filter(v => v.partOfSpeech === '動')) assert.match(v.kanji, /ます$/, v.id);
  assert.equal(verbsFromItems(KEIGO_VOCABULARY).length, KEIGO_VOCABULARY.filter(v => v.partOfSpeech === '動').length);
});

import { KEIGO_FURIGANA } from '../src/data/keigoFurigana';
import { stripFurigana, withFurigana } from '../src/components/keigo/KeigoRuby';

test('furigana: bỏ đánh dấu ra đúng chữ gốc; mọi câu tình huống / ví dụ đều có furigana; các chỗ sửa tay còn nguyên', () => {
  for (const [k, v] of Object.entries(KEIGO_FURIGANA)) assert.equal(stripFurigana(v), k);
  for (const s of KEIGO_SITUATIONS) assert.notEqual(withFurigana(s.ja), s.ja, s.id);
  for (const t of KEIGO_TYPES) for (const e of t.examples) if (/[一-龯]/.test(e.ja)) assert.notEqual(withFurigana(e.ja), e.ja, e.ja);
  const all = Object.values(KEIGO_FURIGANA).join('\n');
  assert.ok(!all.includes('{御|お}') && !all.includes('{問|とい}'));
  assert.ok(withFurigana('次は来月十日です。').includes('{十日|とおか}'));
  assert.equal(withFurigana('伺う'), '{伺|うかが}う');
});

import { renderToStaticMarkup } from 'react-dom/server';
import React from 'react';
import { R } from '../src/components/keigo/KeigoRuby';

test('furigana: ngoặc {…} thiếu cách đọc từ AI không hiện ra màn hình', () => {
  const html = renderToStaticMarkup(React.createElement(R, { text: '{謙譲語Ⅰ} và {伺|うかが}う' }));
  assert.ok(!html.includes('{') && html.includes('謙譲語Ⅰ') && html.includes('<rt'));
});

import { KEIGO_LINE_VI } from '../src/data/keigo';

test('tình huống: mọi cách nói ✗ / ✓ đều có nghĩa tiếng Việt', () => {
  for (const s of KEIGO_SITUATIONS) for (const line of [s.bad, ...s.good].filter(Boolean) as string[]) assert.ok(KEIGO_LINE_VI[line], `${s.id}: ${line}`);
});
