import test from 'node:test';
import assert from 'node:assert/strict';
import { BIN, NET_PAY, PAYSLIP, bondLevel, changeCoins, makeShift, monthOf, sayScore, seasonOf, shiftAnswer, shiftPay, weatherFor, yenKanji } from '../src/components/life/lifeSystems';
import { LIFE_SCENES } from '../src/data/lifeStory';

test('seasons and weather follow the story calendar', () => {
  assert.equal(monthOf('Ngày 1 · 07:30'), 4);
  assert.equal(monthOf('Tháng 12 · 08:00'), 12);
  assert.deepEqual([1, 4, 7, 10].map(seasonOf), ['winter', 'spring', 'summer', 'autumn']);
  for (const s of LIFE_SCENES) { const w = weatherFor(s.id, monthOf(s.time)); assert.ok(seasonOf(monthOf(s.time)) === 'winter' || w !== 'snow', `${s.id}: snow outside winter`); }
  assert.ok(LIFE_SCENES.some(s => weatherFor(s.id, monthOf(s.time)) === 'rain'), 'some rain in the story');
});

test('factory shift: rules change half-way, rejects always go to 不良品, pay counts correct parts', () => {
  const s = makeShift(42);
  assert.equal(new Set(Object.values(s.rules[0])).size, 3, 'each colour has its own box');
  assert.notDeepEqual(s.rules[0], s.rules[1]);
  s.rounds.forEach((r, i) => { assert.equal(r.phase, i >= s.changeAt ? 1 : 0); if (r.defect) assert.equal(shiftAnswer(s, i), 'ng'); else assert.ok(shiftAnswer(s, i) in BIN); });
  assert.match(s.intro.ja, /不良品/); assert.match(s.change.ja, /変更/);
  assert.equal(shiftPay(10, 10), 4500); assert.equal(shiftPay(7, 10), 2450);
});

test('money: prices read in kanji, change in fewest coins, pay slip adds up', () => {
  assert.equal(yenKanji(753), '七百五十三');
  assert.equal(yenKanji(1980), '千九百八十');
  assert.equal(yenKanji(12000), '一万二千');
  assert.equal(yenKanji(110), '百十');
  assert.deepEqual(changeCoins(247), [100, 100, 10, 10, 10, 10, 5, 1, 1]);
  assert.equal(NET_PAY, 94000); assert.equal(PAYSLIP[0].yen, 160000);
});

test('friendship hearts and pronunciation score', () => {
  assert.deepEqual([0, 14, 15, 60, 100].map(bondLevel), [0, 0, 1, 3, 4]);
  const c = { ja: 'はじめまして。グエンです。よろしくお{願|ねが}いします。', vi: '', ok: true, note: '', k: ['はじめまして'] };
  assert.ok(sayScore('はじめましてグエンですよろしくお願いします', c) > 0.95, 'kanji as heard');
  assert.ok(sayScore('はじめまして', c) === 1, 'accepted short form');
  assert.ok(sayScore('おはようございます', c) < 0.5);
});

import { makeWork, WORK } from '../src/components/life/lifeSystems';
import { LIFE_JOBS, scenesFor, placeNpcs, LIFE_CAST as CAST2, sceneNpc as npcOf } from '../src/data/lifeStory';

test('makeWork: deterministic rounds, the right piece is one of three', () => {
  const a = makeWork(7), b = makeWork(7);
  assert.deepEqual(a, b); assert.equal(a.length, 10);
  assert.ok(a.every(y => y >= 0 && y <= 2)); assert.ok(new Set(a).size > 1);
  for (const j of Object.keys(LIFE_JOBS)) if (j !== 'kojo') assert.ok(WORK[j as keyof typeof WORK].rule.ja, j);
});

test('scenesFor: every job keeps the story length order, moves work scenes to its own workplace', () => {
  const base = scenesFor('kojo');
  for (const job of Object.keys(LIFE_JOBS) as (keyof typeof LIFE_JOBS)[]) {
    const list = scenesFor(job), at = LIFE_JOBS[job].place;
    assert.equal(new Set(list.map(s => s.id)).size, list.length, `${job}: unique ids`);
    assert.ok(list.length >= base.length, job);
    if (job !== 'kojo') {
      assert.ok(!list.some(s => s.place === 'factory'), `${job}: no factory scenes left`);
      assert.ok(list.some(s => s.id === `c2-anzen-${job}`) && !list.some(s => s.id === 'c2-anzen'), `${job}: own safety scene`);
      assert.ok(list.filter(s => s.place === at).length >= 8, `${job}: work scenes at ${at}`);
    }
    for (let i = 1; i < list.length; i++) assert.ok(list[i].chapter >= list[i - 1].chapter, `${job}: chapters in order at ${list[i].id}`);
    for (const s of list) assert.ok(CAST2[npcOf(s)]?.hi.length && placeNpcs(s.place, job).includes(npcOf(s)), `${job}/${s.id}: npc present`);
  }
});
