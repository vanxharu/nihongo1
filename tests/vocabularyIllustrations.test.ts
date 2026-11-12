import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import VocabularyIllustration, { getVocabularyIllustration } from '../src/components/VocabularyIllustration';
import images from '../src/data/vocabularyIllustrations.json';
import { TANGO_N5_VOCABULARY } from '../src/data/tangoN5Vocab';

test('N5 flashcards display their own generated illustration while unillustrated words stay empty', () => {
  const word=TANGO_N5_VOCABULARY[0];
  const image=getVocabularyIllustration(word);
  assert.ok(image?.src.startsWith('/vocabulary-illustrations/n5/'));
  assert.match(renderToStaticMarkup(React.createElement(VocabularyIllustration,{item:word})),/tango_n5_1\.webp/);
  const missing={...word,id:'not-in-the-index',kanji:'no-matching-word',hiragana:'no-matching-reading'};
  assert.equal(getVocabularyIllustration(missing),undefined);
  assert.equal(renderToStaticMarkup(React.createElement(VocabularyIllustration,{item:missing})), '');
  assert.equal(getVocabularyIllustration({...word,level:'N2'}),undefined);
});

test('illustration index contains unique word IDs and valid local WebP images for every indexed level', () => {
  assert.equal(new Set(images.map(i=>i.id)).size,images.length);
  for(const image of images) {
    assert.match(image.id,/^tango_n[345]_\d+$/);
    const file=path.join(process.cwd(),'public',image.src);
    const buffer=fs.readFileSync(file);
    assert.equal(buffer.toString('ascii',0,4),'RIFF',image.id);
    assert.equal(buffer.toString('ascii',8,12),'WEBP',image.id);
  }
});
