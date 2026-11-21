import test from 'node:test';
import assert from 'node:assert/strict';
import { voiceItemsFor, isMaleVoice } from '../src/utils/voiceSeed';
import { wavToMp3 } from '../src/utils/wavToMp3';
import { voiceKey } from '../src/server/voiceStore';

test('câu thường: một mục giọng nữ, đã làm sạch', () => {
  assert.deepEqual(voiceItemsFor('<ruby>漢字<rt>かんじ</rt></ruby>を勉強(べんきょう)する').map(x => x.text), ['漢字を勉強する', '漢字を勉強する']);
  assert.deepEqual(voiceItemsFor('Xin chào'), []);
});

test('hội thoại: tách lượt, 男 giọng nam, 女 giọng nữ', () => {
  const items = voiceItemsFor('男：あした、会いませんか。\n女：いいですね。');
  assert.deepEqual(items, [{ text: 'あした、会いませんか。', g: 'm' }, { text: 'いいですね。', g: 'f' }]);
  assert.ok(isMaleVoice('ja-JP-KeitaNeural') && !isMaleVoice('ja-JP-NanamiNeural'));
});

test('WAV 16-bit → mp3 có khung MPEG hợp lệ', () => {
  const rate = 24000, n = rate / 2, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.round(Math.sin(i / 10) * 8000), true);
  const mp3 = wavToMp3(buf);
  assert.ok(mp3.length > 1000);
  assert.equal(mp3[0], 0xff); assert.equal(mp3[1] & 0xe0, 0xe0);
});

test('khóa giọng ổn định và khác theo giới tính', () => {
  assert.equal(voiceKey('はい', 'f'), voiceKey('はい', 'f'));
  assert.notEqual(voiceKey('はい', 'f'), voiceKey('はい', 'm'));
  assert.equal(voiceKey('はい', 'f').length, 24);
});

test('câu lẻ: tạo cả giọng nữ và nam', () => {
  assert.deepEqual(voiceItemsFor('はい、そうです。'), [{ text: 'はい、そうです。', g: 'f' }, { text: 'はい、そうです。', g: 'm' }]);
});

test('bỏ qua từ/câu đã có file mp3 thật (clip Tango, nghe chép có audio)', async () => {
  const { buildVoiceSeed } = await import('../src/utils/voiceSeed');
  const { TANGO_N4_VOCABULARY } = await import('../src/data/tangoN4Vocab');
  const lessons = (await import('../src/data/dictationLessons.json')).default as any[];
  const seed = new Set((await buildVoiceSeed()).map(x => x.text));
  const clipped = TANGO_N4_VOCABULARY.find(v => v.originalNumber === 1)!;
  assert.ok(!seed.has(clipped.exampleSentence!.replace(/\s+/g, ' ').trim()));
  const withFile = lessons.flatMap(l => l.lines).find((l: any) => l.a && !/[:：「]/.test(l.ja));
  assert.ok(withFile && !seed.has(withFile.ja.replace(/\s+/g, ' ').trim()));
});
