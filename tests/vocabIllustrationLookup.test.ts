import test from 'node:test';
import assert from 'node:assert/strict';
import { TANGO_N5_VOCABULARY, TANGO_N4_VOCABULARY, TANGO_N3_VOCABULARY } from '../src/data';
import { sanitizeVocabItem } from '../src/utils/japaneseUtils';
import { getVocabularyIllustration } from '../src/components/VocabularyIllustration';
import images from '../src/data/vocabularyIllustrations.json';

test('sanitized vocab items keep their own illustration (〜さん is not さん/3)', () => {
  const ids = new Set((images as { id: string }[]).map(i => i.id));
  for (const raw of [...TANGO_N5_VOCABULARY, ...TANGO_N4_VOCABULARY, ...TANGO_N3_VOCABULARY]) {
    assert.ok(ids.has(raw.id), `Missing illustration: ${raw.id} ${raw.kanji}`);
    assert.equal(getVocabularyIllustration(sanitizeVocabItem(raw))?.id, raw.id, `${raw.id} ${raw.kanji}`);
  }
});
