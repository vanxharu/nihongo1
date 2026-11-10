import test from 'node:test';
import assert from 'node:assert/strict';
import { AVATAR, BODY, HAIR_COLORS, HAIR_STYLES, SKINS, START_OWNED, START_WEAR, WEAR, WEARS, WEAR_GIFTS, avatarLook, fixAvatar, fixWearing, girthOf, lookKey, occasionBonus, remark, sizeFor, smartness, sold, toggleWear, warmth, weatherEffect } from '../src/components/life/lifeWardrobe';
import { CAST_VOICE, voiceOf } from '../src/components/life/lifeVoices';
import { LIFE_CAST, LIFE_PLACES, LIFE_RESIDENTS } from '../src/data/lifeStory';
import { LOTS } from '../src/components/life/townLayout';

const RUBY_BROKEN = /\{[^}]*$|\{[^|}]*\}/;

test('every character has a voice of its own gender, and no two sound the same', () => {
  const seen = new Map<string, string>();
  for (const who of Object.keys(LIFE_CAST)) if (who !== 'me') {
    const v = CAST_VOICE[who]; assert.ok(v, `no voice for ${who}`);
    assert.equal(/Nanami|Aoi|Mayu|Shiori/.test(v.voice), v.female, `${who}: voice gender`);
    assert.equal(LIFE_CAST[who].voice === 'nanami', v.female, `${who}: cast gender`);
    assert.ok(Math.abs(v.hz) <= 60 && v.rate >= 0.8 && v.rate <= 1.1, who);
    const key = `${v.voice}|${v.hz}|${v.rate}`; assert.ok(!seen.has(key), `${who} sounds exactly like ${seen.get(key)}`); seen.set(key, who);
  }
  // older people speak lower and slower than young people of the same gender
  for (const f of [true, false]) {
    const g = Object.values(CAST_VOICE).filter(v => v.female === f), old = g.filter(v => v.age >= 60), young = g.filter(v => v.age < 30);
    assert.ok(Math.max(...old.map(v => v.hz)) < Math.min(...young.map(v => v.hz)) && Math.max(...old.map(v => v.rate)) < Math.min(...young.map(v => v.rate)));
  }
});

test('the player speaks with a voice that follows the avatar', () => {
  assert.match(voiceOf('me', { female: true }).voice, /Nanami/); assert.match(voiceOf('me', { female: false }).voice, /Keita/);
  assert.ok(voiceOf('me', { female: false, cm: 188 }).hz < voiceOf('me', { female: false, cm: 150 }).hz);
  assert.equal(voiceOf('nobody').female, false);
});

test('avatars from old or broken saves are repaired', () => {
  assert.deepEqual(fixAvatar(null), AVATAR.m); assert.deepEqual(fixAvatar({ female: true }), AVATAR.f);
  const a = fixAvatar({ female: false, cm: 999, kg: 1, skin: 'red', style: 'mohawk' as never, hair: '#000' });
  assert.equal(a.cm, BODY.cm[1]); assert.equal(a.kg, BODY.kg[0]); assert.ok(SKINS.some(s => s.hex === a.skin)); assert.ok(HAIR_STYLES.some(h => h.id === a.style)); assert.ok(HAIR_COLORS.some(h => h.hex === a.hair));
});

test('wardrobe data is complete and sold somewhere reachable', () => {
  assert.equal(new Set(WEARS.map(w => w.id)).size, WEARS.length);
  for (const w of WEARS) { assert.ok(!RUBY_BROKEN.test(w.ja) && w.vi && Object.keys(w.look).length, w.id); assert.equal(w.yen === 0, w.at === 'start' || w.at === 'gift', w.id); }
  assert.ok(sold('super').length >= 8 && sold('fukuya').length >= 8);
  for (const g of Object.values(WEAR_GIFTS)) { assert.equal(WEAR[g.id].at, 'gift'); assert.ok(LIFE_CAST[g.line.who]); }
  for (const p of ['fukuya', 'biyoin'] as const) { assert.ok(LIFE_PLACES[p] && LOTS[p]); assert.ok(LIFE_RESIDENTS[p].every(w => LIFE_CAST[w] && CAST_VOICE[w])); }
  for (const h of HAIR_STYLES) assert.ok(!RUBY_BROKEN.test(h.order) && h.orderVi, h.id);
});

test('you always wear a top, a bottom and shoes; sets replace both', () => {
  let w = fixWearing({}, START_OWNED); assert.ok(w.top && w.bottom && w.shoes);
  assert.deepEqual(fixWearing({ top: 'suit', outer: 'coat' }, START_OWNED).outer, undefined); // not owned, wrong slot
  assert.deepEqual(toggleWear(START_WEAR, 'longtee'), START_WEAR); // cannot take the only top off
  w = toggleWear(START_WEAR, 'yukata'); assert.equal(w.set, 'yukata');
  const l = avatarLook(AVATAR.f, w); assert.equal(l.outfit, 'yukata'); assert.equal(l.female, true);
  assert.equal(toggleWear(w, 'yukata').set, undefined);
  assert.equal(toggleWear(START_WEAR, 'cap').head, 'cap'); assert.equal(toggleWear(toggleWear(START_WEAR, 'cap'), 'cap').head, undefined);
});

test('body shape and clothing size follow height and weight', () => {
  assert.ok(girthOf(170, 100) > girthOf(170, 63) && girthOf(170, 45) < 1);
  assert.equal(avatarLook({ ...AVATAR.m, cm: 187 }, START_WEAR).scale, 187 / 170);
  assert.equal(sizeFor({ ...AVATAR.m, cm: 158, kg: 50 }), 'S'); assert.equal(sizeFor(AVATAR.m), 'M'); assert.equal(sizeFor({ ...AVATAR.m, cm: 176, kg: 70 }), 'L'); assert.equal(sizeFor({ ...AVATAR.m, cm: 185, kg: 80 }), 'LL');
  assert.equal(sizeFor({ ...AVATAR.m, cm: 168, kg: 95 }), 'L'); // heavy build: one size up
});

test('weather and occasion react to what you wear', () => {
  assert.ok(weatherEffect(START_WEAR, 'winter')!.hp < 0);
  const warm = { ...START_WEAR, top: 'sweater', outer: 'down', neck: 'muffler', head: 'beanie' };
  assert.ok(warmth(warm) >= 4); assert.equal(weatherEffect(warm, 'winter'), null); assert.ok(weatherEffect(warm, 'summer')!.hp < 0);
  assert.equal(weatherEffect(START_WEAR, 'spring'), null);
  assert.equal(occasionBonus('cityhall', START_WEAR), null);
  const suit = { ...START_WEAR, set: 'suit', shoes: 'leather' }; assert.ok(smartness(suit) >= 3); assert.ok(occasionBonus('cityhall', suit)!.trust! > 0);
  assert.ok(occasionBonus('shrine', { ...START_WEAR, set: 'yukata' })!.bond!.length);
});

test('people notice a new look, but not the first time they see you', () => {
  const a = AVATAR.m, before = lookKey(a, START_WEAR);
  assert.equal(remark('sato', undefined, a, START_WEAR, 'spring'), null); assert.equal(remark('sato', before, a, START_WEAR, 'spring'), null);
  const cut = remark('sato', before, { ...a, style: 'buzz' }, START_WEAR, 'spring')!; assert.ok(cut.nice && /髪/.test(cut.line.ja) && cut.line.who === 'sato');
  assert.ok(remark('sato', before, a, { ...START_WEAR, set: 'suit' }, 'spring')!.nice);
  assert.equal(remark('sato', before, a, { ...START_WEAR, top: 'tee', head: 'cap' }, 'winter')!.nice, false); // too thin for winter
});

test('without the neural voices, the device voice still sounds like a man or a woman', async () => {
  const { devicePitch } = await import('../src/utils/audio');
  assert.equal(devicePitch('ja-JP-KeitaNeural', 'Microsoft Ichiro - Japanese (Japan)'), 1);
  assert.ok(devicePitch('ja-JP-KeitaNeural', 'Google 日本語') < 0.75); // only a female voice on the device: clearly lower
  assert.ok(devicePitch('ja-JP-NanamiNeural', 'Microsoft Ichiro - Japanese (Japan)') > 1.3);
  assert.ok(devicePitch('ja-JP-NaokiNeural', 'Google 日本語', -24) < devicePitch('ja-JP-KeitaNeural', 'Google 日本語', 10)); // the old boss is lower than the young station clerk
  assert.ok(devicePitch('ja-JP-ShioriNeural', 'Kyoko', -26) < devicePitch('ja-JP-AoiNeural', 'Kyoko', 18));
});
