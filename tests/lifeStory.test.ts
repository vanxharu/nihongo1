import test from 'node:test';
import assert from 'node:assert/strict';
import { JOB_SCENES } from '../src/data/lifeJobScenes';
import { LIFE_SCENES, LIFE_CAST, LIFE_PLACES, LIFE_CHAPTERS, LIFE_RESIDENTS, typedChoice, normAnswer, sceneNpc } from '../src/data/lifeStory';
import { romajiToKana } from '../src/utils/dictation';

test('story data is consistent', () => {
  const ids = new Set<string>();
  for (const s of [...LIFE_SCENES, ...JOB_SCENES]) {
    assert.ok(!ids.has(s.id), s.id); ids.add(s.id);
    assert.ok(/\d{1,2}:\d{2}/.test(s.time), s.id);
    assert.ok(LIFE_PLACES[s.place], s.id);
    assert.ok(LIFE_CHAPTERS[s.chapter - 1], s.id);
    assert.ok(LIFE_CAST[sceneNpc(s)]?.hi.length, `${s.id} npc`);
    for (const b of s.beats) {
      for (const l of b.lines) assert.ok(LIFE_CAST[l.who], `${s.id} ${l.who}`);
      if (b.ask) {
        assert.equal(b.ask.choices.filter(c => c.ok).length, 1, s.id);
        // every accepted typed form of the right answer passes, and the wrong answers don't
        const right = b.ask.choices.find(c => c.ok)!;
        for (const k of right.k || []) assert.equal(typedChoice(b, k, x => romajiToKana(x, true)), right, `${s.id} ${k}`);
        for (const c of b.ask.choices) if (!c.ok) assert.notEqual(typedChoice(b, c.ja, x => romajiToKana(x, true)), right, `${s.id} wrong: ${c.ja}`);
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

test('every place has someone to talk to', () => {
  for (const p of Object.keys(LIFE_PLACES)) assert.ok(LIFE_RESIDENTS[p as keyof typeof LIFE_PLACES].every(w => LIFE_CAST[w]?.hi.length), p);
});

test('every NPC has two friendship lines and a gift', () => {
  for (const [who, c] of Object.entries(LIFE_CAST)) if (who !== 'me') {
    assert.equal(c.bond?.length, 2, who); assert.ok(c.gift && Object.keys(c.gift.stat).length, who);
    for (const l of c.bond!) assert.ok(!/\{[^}]*$|\{[^|}]*\}/.test(l.ja), l.ja);
  }
});
