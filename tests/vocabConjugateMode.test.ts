import assert from 'node:assert/strict';
import { describe, it, test } from 'node:test';
import { verbsFromItems, conjugate, verbGroup, formApplies } from '../src/data/verbConjugation';
import type { VocabularyItem } from '../src/types';

const it_ = (kanji: string, hiragana: string, partOfSpeech = '動') => ({ kanji, hiragana, meaning: 'x', partOfSpeech } as VocabularyItem);
describe('verbsFromItems', () => {
  it('phân nhóm và lọc thẻ không phải động từ', () => {
    const v = verbsFromItems([it_('座る', 'すわる'), it_('帰る', 'かえる'), it_('食べる', 'たべる'), it_('勉強〈する〉', 'べんきょうする'), it_('来る', 'くる'), it_('本', 'ほん', '名'), it_('(心配を) かける', 'かける')]);
    assert.deepEqual(v.map(x => x.g), [1, 1, 2, 3, 3, 2]);
    assert.equal(v[3].kanji, '勉強する');
    assert.equal(v[5].kanji, 'かける');
  });
});


test('group: つくる・おくる are group 1, not 来る; compounds of 切る; kana-only godan', () => {
  assert.equal(verbGroup('作る', 'つくる'), 1);
  assert.equal(verbGroup('送る', 'おくる'), 1);
  assert.equal(verbGroup('来る', 'くる'), 3);
  assert.equal(verbGroup('持って来る', 'もってくる'), 3);
  assert.equal(verbGroup('横切る', 'よこぎる'), 1);
  assert.equal(verbGroup('着る', 'きる'), 2);
  assert.equal(verbGroup('しゃべる', 'しゃべる'), 1);
  assert.equal(verbGroup('勉強する', 'べんきょうする'), 3);
  assert.equal(verbGroup('刷る', 'する'), 1);
});

test('irregular forms', () => {
  assert.equal(conjugate('作る', 1, 'masu', true), '作ります');
  assert.equal(conjugate('ある', 1, 'nai'), 'ない');
  assert.equal(conjugate('いらっしゃる', 1, 'masu'), 'いらっしゃいます');
  assert.equal(conjugate('くださる', 1, 'imperative'), 'ください');
  assert.equal(conjugate('くれる', 2, 'imperative'), 'くれ');
  assert.equal(conjugate('連れて行く', 1, 'te', true), '連れて行って');
  assert.equal(conjugate('つれていく', 1, 'ta'), 'つれていった');
  assert.equal(conjugate('きく', 1, 'te'), 'きいて');
  assert.ok(!formApplies({ kanji: 'できる', kana: 'できる', g: 2, vi: '' }, 'potential'));
  assert.ok(formApplies({ kanji: '食べる', kana: 'たべる', g: 2, vi: '' }, 'potential'));
});
