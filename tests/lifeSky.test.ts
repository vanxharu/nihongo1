import test from 'node:test';
import assert from 'node:assert/strict';
import { hourOf, skyAt } from '../src/components/life/life3d';
import { LIFE_SCENES } from '../src/data/lifeStory';

test('scene times parse to hours and map to day, dusk and night', () => {
  assert.equal(hourOf('Ngày 1 · 07:30'), 7.5);
  assert.equal(hourOf('Tháng 6 · 19:00'), 19);
  assert.equal(hourOf(undefined), 12);
  assert.ok(skyAt(21).night && skyAt(3).night && !skyAt(12).night);
  assert.ok(skyAt(17).dusk);
  for (const s of LIFE_SCENES) assert.ok(/\d{1,2}:\d{2}/.test(s.time), `${s.id} has no clock time`);
  assert.ok(LIFE_SCENES.some(s => skyAt(hourOf(s.time)).night), 'the story has at least one night scene');
});

test('the sky changes smoothly: no jumps between consecutive minutes', () => {
  let prev = skyAt(0);
  for (let m = 1; m <= 24 * 60; m++) {
    const s = skyAt(m / 60);
    assert.ok(Math.abs(s.sunI - prev.sunI) < 0.05 && Math.abs(s.glow - prev.glow) < 0.05, `jump at ${m / 60}h`);
    prev = s;
  }
  assert.deepEqual(skyAt(25), skyAt(1));
});
