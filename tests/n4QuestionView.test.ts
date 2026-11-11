import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { load } from 'cheerio';
import N4PaperPractice from '../src/components/exam/N4PaperPractice';
import { N4_PAPER_EXAMS, newPaperAttempt, paperHistorySnapshot, paperProgressKey, paperQuestions } from '../src/data/n4PaperExams';
import { N4_QUESTION_CONTENT } from '../src/data/n4QuestionContent';
import type { ExamHistoryRecord } from '../src/types';

function withStorage(data: Record<string,string>, run: () => void) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable:true, value: { getItem: (k:string) => data[k] ?? null, setItem: (k:string,v:string) => { data[k]=v; } } });
  try { run(); } finally { if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor); else delete (globalThis as any).localStorage; }
}

test('question view shows only the current prompt with four real choices and a navigation palette', () => withStorage({}, () => {
  const exam = N4_PAPER_EXAMS[0];
  const $ = load(renderToStaticMarkup(React.createElement(N4PaperPractice, {exam,mode:'ALL',onExit:()=>{}})));
  assert.equal($('input[type=radio]').length, 4);
  assert.deepEqual($('.n4-option-text').map((_,el)=>$(el).text()).get(), ['じぷん','じぶん','じいぷん','じいぶん']);
  assert.equal($('.n4-question-prompt img').length, 0);
  assert.match($('.n4-question-prompt .n4-native-text').text(),/この ほんだなは 自分で つくりました。/);
  assert.equal($('.n4-question-prompt u').text(),'自分');
  assert.equal($('.n4-question-numbers button').length, 97);
  assert.equal($('.n4-question-navigation button').first().prop('disabled'), true);
  assert.equal($('canvas').length, 0);
}));

test('resuming a reading question restores the exact selected choice and its shared passage', () => {
  const exam = N4_PAPER_EXAMS[0]; const q = paperQuestions(exam,'dokkai')[4];
  const attempt = {...newPaperAttempt(exam),questionId:q.id,selectedSection:q.section,answers:{[q.id]:3}};
  withStorage({[paperProgressKey(exam.id,'ALL')]:JSON.stringify(attempt)}, () => {
    const $ = load(renderToStaticMarkup(React.createElement(N4PaperPractice,{exam,mode:'ALL',onExit:()=>{}})));
    assert.equal($('input[checked]').attr('value'),'3');
    assert.ok($('.n4-question-context .n4-native-text').text().length>100);
    assert.equal($('.n4-question-context img').length,0);
    const base=$('.n4-question-prompt .n4-native-text').clone();base.find('rt,rp').remove();
    assert.equal(base.text().replace(/\s/g,''),N4_QUESTION_CONTENT[q.id].question.replace(/\s/g,''));
    assert.equal($('.n4-paper-sections button[aria-pressed=true]').text(),'Đọc hiểu10');
  });
});

test('submitted history opens as read-only per-question review with the original correct answer', () => withStorage({}, () => {
  const exam=N4_PAPER_EXAMS[0]; const attempt=newPaperAttempt(exam,'moji-goi'); const q=paperQuestions(exam,'moji-goi')[0];
  const record={id:'review',examSnapshot:paperHistorySnapshot(exam,attempt),userAnswers:{[q.id]:0},timeSpentSeconds:1} as ExamHistoryRecord;
  const $=load(renderToStaticMarkup(React.createElement(N4PaperPractice,{exam,mode:'moji-goi',reviewRecord:record,onExit:()=>{}})));
  assert.equal($('input:disabled').length,4);
  assert.equal($('.n4-question-options .is-correct .n4-option-text').text(),'じぶん');
  assert.equal($('.n4-question-options .is-wrong .n4-option-text').text(),'じぷん');
  assert.match($('.n4-question-feedback').text(),/Bạn chọn đáp án 1/);
}));

test('ruby is semantic HTML and the source star stays in the third of four native slots', () => {
  const exam=N4_PAPER_EXAMS[0];
  const render=(id:string)=> {
    const attempt={...newPaperAttempt(exam),questionId:id};let html='';
    withStorage({[paperProgressKey(exam.id,'ALL')]:JSON.stringify(attempt)},()=>{html=renderToStaticMarkup(React.createElement(N4PaperPractice,{exam,mode:'ALL',onExit:()=>{}}));});
    return load(html);
  };
  const r=render('n4-paper-2010-bunpou-1-2');
  assert.ok(r('.n4-question-prompt ruby').toArray().some(el=>r(el).find('rt').text()==='りょうり' && r(el).clone().find('rt,rp').remove().end().text()==='料理'));
  const s=render('n4-paper-2010-bunpou-2-16');
  assert.equal(s('.n4-native-slot').length,4);
  assert.equal(s('.n4-native-slot').eq(2).attr('data-star'),'true');
  assert.equal(s('.n4-native-slots').length,1);
  assert.equal(s('.n4-question-prompt img').length,0);
});

test('listening starts with one question; unavailable 2026 listening does not appear', () => withStorage({}, () => {
  const exam=N4_PAPER_EXAMS[0];
  const $=load(renderToStaticMarkup(React.createElement(N4PaperPractice,{exam,mode:'choukai',onExit:()=>{}})));
  assert.equal($('audio').attr('src'),exam.audioUrl);
  assert.equal($('input[type=radio]').length,4);
  assert.equal($('.n4-question-numbers button').length,27);
  const missing=N4_PAPER_EXAMS.find(e=>e.id==='n4-paper-2026-07')!;
  const m=load(renderToStaticMarkup(React.createElement(N4PaperPractice,{exam:missing,mode:'ALL',onExit:()=>{}})));
  assert.equal(m('.n4-paper-sections button').length,3);
  assert.equal(m('.n4-question-numbers button').length,57);
  assert.equal(m('audio').length,0);
}));
