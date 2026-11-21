import test from 'node:test';
import assert from 'node:assert/strict';
import explanations from '../src/data/examExplanations.json';
import { REAL_EXAMS_N4_OFFICIAL_2012 } from '../src/data/realExamsN4_Official2012';

test('lời giải đề N4 2012: mỗi mục đủ lý do cho từng phương án, đúng/sai khớp đáp án', () => {
  const map = explanations as Record<string, { e: string; o: string[] }>;
  for (const q of REAL_EXAMS_N4_OFFICIAL_2012.questions) {
    const x = map[q.id];
    assert.ok(x && x.e, q.id);
    assert.equal(x.o.length, q.options.length, q.id);
    assert.equal(q.optionExplanations?.length, q.options.length, q.id);
    q.optionExplanations!.forEach((t, i) => assert.ok(i === q.correctIndex ? /^Đúng/.test(t) : /^Sai/.test(t), `${q.id} #${i + 1}`));
  }
});
