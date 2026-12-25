import test from 'node:test';
import assert from 'node:assert/strict';
import { convertRomajiToHiragana as kana, createTelexKeyReader } from '../src/utils/romajiInput';

test('romaji follows IME rules (Kunrei ti/di, n\', nn, sokuon)', () => {
  const cases: Record<string, string> = { ti: 'ち', di: 'ぢ', thi: 'てぃ', "kan'i": 'かんい', konnnichiha: 'こんにちは', shinbun: 'しんぶん', matcha: 'まっちゃ', gakkou: 'がっこう', nyuugaku: 'にゅうがく', hon: 'ほん' };
  for (const [r, k] of Object.entries(cases)) assert.equal(kana(r, true), k, r);
  assert.equal(kana('hon'), 'ほn', 'a trailing n waits while typing');
});

test('Telex on: rebuilds the keys from what the Vietnamese IME wrote', () => {
  // A string is the field after one key press; '|' splits the steps of one Unikey burst (delete, then retype).
  const type = (steps: string[]) => {
    const read = createTelexKeyReader();
    let out = '', t = 0;
    for (const step of steps) {
      t += 200;
      for (const [n, v] of step.split('|').entries()) out = read(v, t + n, v.length);
    }
    return kana(out, true);
  };
  assert.equal(type(['o', 'ot', 'ott', '|ô|ôt|ôtt']), 'おっと', 'otto: the last o turns the first o into ô');
  assert.equal(type(['o', 'ot', 'ott', 'ôtt']), 'おっと', 'otto as one replacement (Windows Telex)');
  assert.equal(type(['k', 'ka', 'k|ká', 'k|kấ']), 'かさ', 'kasa: s, then a, on the same vowel');
  assert.equal(type(['k', 'ko', 'kỏ', 'k|ko|koẻ']), 'これ', 'kore: the tone moves to e');
  assert.equal(type(['k', 'ki', 'kí', 'k|ki|kis', 'kisa']), 'きっさ', 'kissa: ss undoes the tone');
  assert.equal(type(['d', 'de', 'dé', 'déu']), 'です');
  assert.equal(type(['ư', 'ưa']), 'わ', 'w alone becomes ư');
  assert.equal(type(['k', 'ka', 'kă', 'kâ']), 'かわ', 'kawa');
  assert.equal(type(['k', 'ka\u0301']), 'かs', 'decomposed Unicode (Unikey "Unicode tổ hợp")');
  assert.equal(type(['o', 'ot', 'ott', 'otto']), 'おっと', 'Telex off: plain romaji');
  assert.equal(type(['お', 'おっ', 'おっと']), 'おっと', 'Japanese IME kana pass through');
  assert.equal(type(['k', 'ka', 'kas', 'ka']), 'か', 'Backspace removes the last key');
  assert.equal(type(['ư', 'ưa', 'ưat', 'ưata', 'ưatá', 'ưatáh', 'ưatáhi', 'ưatáhi ', 'ưatáhi h', 'ưatáhi ha']), 'わたし は', 'a sentence with a space (Đặt câu)');
});
