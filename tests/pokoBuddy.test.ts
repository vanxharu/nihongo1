import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import data from '../src/data/pokoReactions.json';
import { pokoIdle, pokoMood, pokoReaction, type PokoRun } from '../src/utils/poko';

test('5 câu đúng liền thì mừng lớn, 3 câu sai liền thì cổ vũ, đúng xen giữa thì đếm lại', () => {
  let run: PokoRun = { right: 0, wrong: 0 };
  const play = (kinds: string) => [...kinds].map(k => { const r = pokoMood(run, k === 'o' ? 'correct' : 'incorrect'); run = r.run; return r.mood; });
  assert.deepEqual(play('ooooo').at(-1), 'combo');
  assert.deepEqual(play('xxoxxx'), ['incorrect', 'incorrect', 'correct', 'incorrect', 'incorrect', 'cheer']);
  assert.deepEqual(pokoMood({ right: 4, wrong: 0 }, 'milestone'), { run: { right: 0, wrong: 0 }, mood: 'milestone' });
});

test('không nói lại câu vừa nói, số câu đúng liền được điền vào', () => {
  const first = pokoReaction('correct', 1, null, () => 0);
  for (const r of [0, 0.3, 0.6, 0.999]) assert.notEqual(pokoReaction('correct', 2, first, () => r).ja, first.ja);
  assert.equal(pokoReaction('combo', 10, null, () => 0).vi, 'Đúng 10 câu liền!');
});

test('mọi ảnh đều có tệp cho web và app, và app dùng đúng bản dữ liệu của web', () => {
  const sprites = new Set([...Object.values(data.moods).flatMap(m => m.sprites), ...Object.values(data.idle), pokoIdle('x')]);
  for (const s of sprites) {
    assert.ok(existsSync(`public/mascot/poko/strip/${s}.webp`), s);
    assert.ok(existsSync(`android-native/app/src/main/res/drawable-nodpi/poko_strip_${s}.webp`), s);
  }
  assert.equal(readFileSync('android-native/app/src/main/assets/data/pokoReactions.json', 'utf8'), readFileSync('src/data/pokoReactions.json', 'utf8'));
});
