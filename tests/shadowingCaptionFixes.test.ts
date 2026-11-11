import test from 'node:test';
import assert from 'node:assert/strict';
import { fixCaption, keepCaptionPiece } from '../src/utils/shadowingCaptionFixes';

test('caption fixes: show name, video-specific words, no change elsewhere', () => {
  assert.equal(fixCaption('x', '日本語コン鉄の時間です。'), '日本語con Teppeiの時間です。');
  assert.equal(fixCaption('HgatfkTSbjc', '1人でタに飛行機で行って、タクシーに乗った'), '1人でタイに飛行機で行って、タクシーに乗った');
  assert.equal(fixCaption('HgatfkTSbjc', 'リクロで国境を超える'), '陸路で国境を超える');
  assert.equal(fixCaption('other', '目標を立てる'), '目標を立てる');
  assert.equal(fixCaption('any', 'これからN4の会試験を始めます'), 'これからN4の聴解試験を始めます');
  assert.equal(fixCaption('any', 'これで朝会試験を終わります'), 'これで聴解試験を終わります');
  assert.equal(fixCaption('any', '社会試験'), '社会試験');
  assert.equal(fixCaption('any', '町会N4'), '聴解N4');
  assert.equal(fixCaption('any', '町会の集まり'), '町会の集まり');
});

test('keeps numbers and short codes, drops English sentences', () => {
  assert.ok(keepCaptionPiece('2000') && keepCaptionPiece('N4') && keepCaptionPiece('ATM'));
  assert.ok(!keepCaptionPiece('[音楽]'));
  assert.ok(!keepCaptionPiece('theway,ifyoustudy') && !keepCaptionPiece('SpotifyApplePodcast'));
});
