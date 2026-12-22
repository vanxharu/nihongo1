// Data the Trò chơi section needs that the app cannot work out itself (it has no Japanese tokenizer):
//   nouns:  ids of words.json that are nouns (Nối từ only allows nouns)
//   pieces: id → lengths of the pieces of the word's example, spaces and final 。 removed (Xếp câu)
// Usage (repo root, after android/overlay/build-words.ts): npx tsx android-native/scripts/export-games.ts
import fs from 'node:fs';
import { chunkTokens } from '../../src/utils/dictation';
import { sentenceTokens } from '../../src/server/shadowing';

const root = new URL('../../', import.meta.url).pathname;
type Part = string | [string, string];
const words = JSON.parse(fs.readFileSync(`${root}android/overlay/app/src/main/assets/words.json`, 'utf8')) as any[][];
const MIN = 4, MAX = 9;
// The tokenizer cannot tell these from nouns, above all when a word is written in kana only.
const NOT_NOUNS = new Set((`はい ええ いいえ ゆっくり よく だいたい ぜんぜん もしもし この その あの どの はく べつべつに ほかに どう じぶんで いかがですか あまり どちらも
  いっしょに みんなで いつ はじめて いちども とても ほんとうに ぜひ もちろん ちょっと では じゃ ぜんぶで まず つぎに おす それから わあ つぎの ずっと いつも たいてい ときどき
  だけ どうやって まっすぐ あう すみません ざんねんですが おだいじに はやく むりな あっ おかげさまで かす えっ もう まだ これから そして あとで また までに もうすぐ すぐ ですから
  そんなに だんだん へえ とくに なかなか そうですね しつれいですが でも どうして そうですか さっき このごろ いつでも いつか ふくざつな わる ちょうどいい がっかり びっくり かならず
  きっと きちんと ちゃんと できるだけ かなり だいぶ もっと たまに けっして ちっとも ほとんど しばらく そのまま そろそろ とうとう やっと たしか どうも たとえば どんどん なるほど
  はじめに もし やはり いかが おおぜい だから それで または それに そのうえ すると けれども それなら ところで しょっちゅう たびたび たまたま めったに たった ついでに とりあえず
  ぶらぶら うろうろ さっそく ざっと ぜひとも たとえ とっくに ぴったり つい そっと じっと けっこう せっかく じょじょに ますます すっかり いっぺんに もともと やっぱり まさか わざと
  いきなり ぐらぐら およそ ついに どきどき わくわく ほっと のんびり ぶつぶつ いちいち うっかり どうか なんとか なんとなく わざわざ こっそり ふと いったい そわそわ さっぱり にこにこ
  にやにや きらきら それほど それぞれ しかも しきりに したがって しばしば すくなくとも すなわち あいにく あらゆる あるいは あんなに あんまり いずれ いつまでも いらいら いわゆる かく
  たぶん 何 何時 何かいも 何こ 何だい 何さい あのー えーっと ある日 実は 直接 全て 深刻 新鮮 慎重 正式 精々 絶対 明らか 新た 或 意外 穏やか 主要 結局 偶然 温暖 否`).split(/\s+/));
const NA_NOUNS = new Set(['はな', 'さかな', 'おんな', 'みんな']);

async function isNoun(word: string) {
  const w = word.replace(/\s*[(〈（]する[)〉）]$/, ''); // する-nouns: 乾燥(する)
  if (!/^[ぁ-んァ-ヶー一-鿿々〆]+$/.test(w) || NOT_NOUNS.has(w) || (/な$/.test(w) && !NA_NOUNS.has(w))) return false;
  const tokens = await sentenceTokens(w), last = tokens[tokens.length - 1];
  if (/[一-鿿]/.test(w) && /[ぁ-ん]$/.test(w) && last.p !== '名詞') return false;
  return !(['動詞', '形容詞', '助動詞'].includes(last.p) && last.s === last.b) && !(tokens.length === 1 && /副詞|接続詞|感動詞|連体詞|助詞/.test(last.p) && /[ぁ-ん]$/.test(w));
}

const nouns: string[] = [], pieces: Record<string, number[]> = {};

const kanaWords = [...new Set(words.flatMap((r) => [r[1], r[2]] as string[]).map((x) => x.replace(/\s*[(〈（](する|な)[)〉）]$/, '')))]
  .filter((x) => /^[ぁ-んァ-ヶー]{3,}$/.test(x) && !/(です|ます)$/.test(x));

for (const row of words) {
  const [id, word, , , , example, exampleVi, , exRuby] = row;
  if (await isNoun(word)) nouns.push(id);

  const text = example.replace(/。$/, '');
  if (!text || !exampleVi || /[「」『』（）()。？！?!A-Za-z…]/.test(text)) continue;
  // Cut points from the tokenizer, in the text without spaces (a space is always a cut).
  let cuts: { end: number; particle: boolean }[] = [], at = 0;
  for (const part of text.split(/\s+/)) {
    for (const c of chunkTokens(await sentenceTokens(part))) {
      at += c.text.length;
      if (/^[、，・]+$/.test(c.text) && cuts.length) cuts[cuts.length - 1].end = at;
      else cuts.push({ end: at, particle: /^(は|が|を|に|へ|で|と|も|の|から|まで|より|や|か|ね|よ)$/.test(c.text) });
    }
  }
  const joined = text.replace(/\s+/g, '');
  // The tokenizer breaks words written in kana (ゆ|しゅつ): no cut inside a vocabulary word that starts and ends at a cut…
  const ends = new Set([0, ...cuts.flatMap((c) => (joined[c.end - 1] === '、' ? [c.end, c.end - 1] : [c.end]))]);
  const inside = new Set<number>();
  for (const v of kanaWords) for (let i = joined.indexOf(v); i >= 0; i = joined.indexOf(v, i + 1))
    if (ends.has(i) && ends.has(i + v.length)) for (let k = 1; k < v.length; k++) inside.add(i + k);
  // …before a small kana, ー, ん or a lone ending, or after a lone kana that is not a particle.
  cuts.forEach((c, i) => {
    const next = joined.slice(c.end, cuts[i + 1]?.end), own = joined.slice(cuts[i - 1]?.end ?? 0, c.end);
    if (own === 'な' && i) { inside.add(cuts[i - 1].end); return; } // きれい|な → きれいな
    if (/^([ぁぃぅぇぉっゃゅょァィゥェォッャュョーんン]|[たて]$)/.test(next) || (/^[ぁ-んァ-ヶ]$/.test(own) && !c.particle && own !== 'だ')) inside.add(c.end);
  });
  // …or inside a furigana group.
  let p = 0;
  for (const r of exRuby as Part[]) {
    const base = (typeof r === 'string' ? r : r[0]).replace(/\s/g, '');
    if (typeof r !== 'string') for (let k = 1; k < base.length; k++) inside.add(p + k);
    p += base.length;
  }
  cuts = cuts.filter((c) => !inside.has(c.end) || c.end === joined.length);
  // Long sentences: particles join the word before them.
  if (cuts.length > MAX) cuts = cuts.filter((_, i) => !cuts[i + 1]?.particle);
  if (cuts.length < MIN || cuts.length > MAX) continue;
  pieces[id] = cuts.map((c, i) => c.end - (cuts[i - 1]?.end ?? 0));
}
const file = `${root}android-native/app/src/main/assets/data/games.json`;
fs.writeFileSync(file, JSON.stringify({ nouns, pieces }));
console.log(nouns.length, 'nouns,', Object.keys(pieces).length, 'sentences,', fs.statSync(file).size, 'bytes');
