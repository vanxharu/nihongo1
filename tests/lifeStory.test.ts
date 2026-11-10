import test from 'node:test';
import assert from 'node:assert/strict';
import { LIFE_SCENES, LIFE_CAST, LIFE_PLACES, typedChoice, normAnswer } from '../src/data/lifeStory';
import { romajiToKana } from '../src/utils/dictation';

test('story data is consistent', () => {
  const ids = new Set<string>();
  for (const s of LIFE_SCENES) {
    assert.ok(!ids.has(s.id), s.id); ids.add(s.id);
    assert.ok(LIFE_PLACES[s.place], s.id);
    for (const b of s.beats) {
      for (const l of b.lines) assert.ok(LIFE_CAST[l.who], `${s.id} ${l.who}`);
      if (b.ask) {
        assert.equal(b.ask.choices.filter(c => c.ok).length, 1, s.id);
        for (const c of b.ask.choices) if (c.reply) assert.ok(LIFE_CAST[c.reply.who], s.id);
      }
      // ruby markup is balanced
      for (const t of [...b.lines.map(l => l.ja), ...(b.ask?.choices.map(c => c.ja) || [])]) assert.ok(!/\{[^}]*$|\{[^|}]*\}/.test(t), t);
    }
  }
});

test('typed answers: kana, romaji, katakana and kanji forms are accepted', () => {
  const beat = LIFE_SCENES[0].beats[0];
  assert.ok(typedChoice(beat, 'はじめまして、グエンです', romajiToKana));
  assert.ok(typedChoice(beat, 'Hajimemashite', romajiToKana));
  assert.ok(!typedChoice(beat, 'おはよう', romajiToKana));
  assert.equal(normAnswer('{大丈夫|だいじょうぶ}です。'), 'だいじょうぶです');
});
