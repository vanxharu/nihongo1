import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDailyQueue, pickSentences, translateCount } from '../src/utils/dailyReview';
import { GRAMMAR_BY_LEVEL, parseGradeInput, parseGradeResult, parseSentence, parseSentenceRequest, sentencePrompt } from '../src/server/translateGrade';
import { calculateSRS, reviewSRS } from '../src/utils/srs';
import { practicedStatus } from '../src/data/achievementsData';

const w = (id: string, extra: any = {}) => ({ id, kanji: id, meaning: 'm', hiragana: id, lessonId: 'l', level: 'N4', ...extra }) as any;
const past = new Date(Date.now() - 86400000).toISOString(), future = new Date(Date.now() + 5 * 86400000).toISOString();

test('hàng ôn: từ đến hạn trước, rồi từ mới, bỏ từ chưa đến hạn', () => {
  const deck = [w('a'), w('b'), w('c'), w('d')];
  const status: any = { b: { interval: 1, easeFactor: 2.5, repetitions: 1, nextReviewDate: past }, c: { interval: 6, easeFactor: 2.5, repetitions: 2, nextReviewDate: future } };
  assert.deepEqual(buildDailyQueue(deck, status, 10).map(x => x.id), ['b', 'a', 'd']);
  assert.deepEqual(buildDailyQueue(deck, status, 2).map(x => x.id), ['b', 'a']);
  assert.equal(translateCount(10), 2);
});

test('câu dịch lấy từ câu ví dụ có bản dịch, ổn định trong ngày', () => {
  const deck = [w('a', { exampleSentence: 'Aです', exampleTranslation: 'Là A' }), w('b')];
  const s = pickSentences(deck, '2026-12-09', 3);
  assert.equal(s.length, 1);
  assert.equal(s[0].ja, 'Aです');
  assert.deepEqual(pickSentences([w('x')], '2026-12-09', 3), []);
});

test('chấm điểm: kiểm tra đầu vào và kẹp điểm', () => {
  assert.equal(parseGradeInput({ source: '', answer: 'x' }), null);
  assert.equal(parseGradeInput({ source: 'a', answer: 'b', dir: 'ja-vi' })?.dir, 'ja-vi');
  const g = parseGradeResult('```json\n{"score": 140, "verdict": "tốt", "errors": ["e1", ""]}\n```', 'ref');
  assert.equal(g.score, 100);
  assert.equal(g.reference, 'ref');
  assert.deepEqual(g.errors, [{ wrong: '', fix: '', why: 'e1', type: '' }]);
  assert.equal(g.criteria.meaning, 100); // thiếu tiêu chí thì lấy theo điểm tổng (đã kẹp)
  const h = parseGradeResult('{"score": 60, "criteria": {"grammar": 30}, "errors": [{"wrong": "を", "fix": "に", "why": "chỉ nơi đến", "type": "Trợ từ"}], "keywords": [{"word": "入る", "reading": "はいる", "meaning": "vào"}, {"word": ""}]}');
  assert.equal(h.criteria.grammar, 30);
  assert.equal(h.errors[0].fix, 'に');
  assert.equal(h.keywords.length, 1);
  assert.throws(() => parseGradeResult('{"score": "abc"}'));
  assert.throws(() => parseSentence('{"ja": ""}'));
});

test('câu AI: một từ, một mẫu ngữ pháp đúng cấp, một tình huống', () => {
  const r = parseSentenceRequest({ level: 'N4', topic: 'school', words: ['留学', '材料費', '割引'] }, () => 0);
  assert.equal(r.word?.word, '留学'); // client cũ gửi nhiều từ: chỉ lấy 1
  assert.ok(GRAMMAR_BY_LEVEL.N4.includes(r.grammar));
  const p = sentencePrompt(r).prompt;
  assert.ok(p.includes(r.grammar) && p.includes(r.scene) && p.includes('留学'));
  assert.ok(!p.includes('材料費'));
  assert.equal(parseSentenceRequest({ level: 'N9', grammar: 'bậy' }, () => 0).level, 'N4');
  assert.equal(parseSentenceRequest({ level: 'N5', word: { word: '雨' } }).scene, ''); // không chọn chủ đề: AI tự chọn cảnh hợp với từ
  assert.ok(sentencePrompt(parseSentenceRequest({ level: 'N5', word: { word: '雨' } })).prompt.includes('tự chọn'));
  assert.equal(parseSentenceRequest({ level: 'N2', topic: 'business' }).biz, true);
  const s = parseSentence('{"context": "Ở ga", "ja": "電車が遅れてしまいました。", "vi": "Tàu bị trễ mất rồi.", "grammar": {"pattern": "～てしまう", "meaning": "lỡ"}, "words": [{"word": "遅れる", "reading": "おくれる", "meaning": "trễ"}, {"word": "x"}]}');
  assert.equal(s.grammar?.pattern, '～てしまう');
  assert.equal(s.words.length, 1);
  assert.equal(parseSentence('{"ja": "a", "vi": "b", "grammar": "x"}').grammar, null);
});

test('đánh dấu "đã thuộc" giữ qua lần ôn, và từ đã ôn được đếm là đã học', () => {
  const s: any = { ...reviewSRS(null, true), status: 'mastered' };
  assert.equal((calculateSRS(s, 5) as any).status, 'mastered');
  assert.ok(practicedStatus(reviewSRS(null, true)));
  assert.ok(!practicedStatus(reviewSRS(null, false)));
});

test('luyện dịch: câu sai quay lại, câu đến hạn lên đầu hàng', async () => {
  const { recordSentence, buildTranslateQueue } = await import('../src/utils/dailyReview');
  const deck = [w('a', { exampleSentence: 'Aです', exampleTranslation: 'Là A' }), w('b', { exampleSentence: 'Bです', exampleTranslation: 'Là B' })];
  let map = recordSentence({}, { ja: 'Bです', vi: 'Là B', word: deck[1] }, 40, 'N4');
  assert.equal(map.b.srs.interval, 1);
  map = recordSentence(map, { ja: 'AI文', vi: 'câu AI' }, 90, 'N4');
  assert.ok(map['ai:AI文']);
  const later = new Date(Date.now() + 2 * 86400000);
  const q = buildTranslateQueue(deck, map, 'N4', later, () => 0);
  assert.equal(q[0].ja, 'Bです'); // đến hạn trước
  assert.equal(q.filter(s => s.ja === 'Bです').length, 1); // không lặp
  assert.equal(q.length, 3); // b + câu AI đến hạn + a
  assert.equal(buildTranslateQueue(deck, map, 'N3', later).length, 2); // trình độ khác: không lấy câu đến hạn của N4
});
