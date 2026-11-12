import React from 'react';
import type { N4QuestionImage, N4RichBlock, N4RichRun } from '../../data/n4QuestionContent';

export function N4RichRuns({ runs, groupSlots = true }: { runs: N4RichRun[]; groupSlots?: boolean }) {
  const firstSlot = runs.findIndex(run => run.blank);
  const lastSlot = runs.map(run => Boolean(run.blank)).lastIndexOf(true);
  if (groupSlots && runs.filter(run => run.blank).length === 4 && runs.slice(firstSlot,lastSlot+1).every(run => run.blank || !run.text.trim())) {
    return <><N4RichRuns runs={runs.slice(0,firstSlot)} /><span className="n4-native-slots"><N4RichRuns runs={runs.slice(firstSlot,lastSlot+1)} groupSlots={false} /></span><N4RichRuns runs={runs.slice(lastSlot+1)} /></>;
  }
  return <>{runs.map((run, i) => {
    if (run.blank) return <span key={i} className="n4-native-slot" data-star={run.text === '★' ? 'true' : 'false'} aria-label={run.text === '★' ? 'Ô có dấu sao ★' : 'Ô trống'}>{run.text || '＿＿＿'}</span>;
    const base = run.underline ? <u>{run.text}</u> : run.text;
    return run.ruby ? <ruby key={i}>{base}<rp>（</rp><rt>{run.ruby}</rt><rp>）</rp></ruby> : <React.Fragment key={i}>{base}</React.Fragment>;
  })}</>;
}

export function N4RichText({ blocks, renderImage }: { blocks: N4RichBlock[]; renderImage: (image: N4QuestionImage, index: number) => React.ReactNode }) {
  return <div className="n4-native-text" lang="ja">{blocks.map((block, i) => block.kind === 'image' ? <React.Fragment key={i}>{renderImage(block.image,i)}</React.Fragment> : <p key={i}><N4RichRuns runs={block.runs} /></p>)}</div>;
}
