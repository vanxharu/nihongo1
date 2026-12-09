import React from 'react';

export type MascotState = 'idle' | 'correct' | 'wrong' | 'surrender' | 'thinking';

interface Props {
  state: MascotState;
  size?: number;
}

const webp: Record<MascotState, string> = {
  idle:      '/mascot/poko/hero.webp',
  correct:   '/mascot/poko/yatta.webp',
  wrong:     '/mascot/poko/e.webp',
  surrender: '/mascot/poko/muri.webp',
  thinking:  '/mascot/poko/question.webp',
};


export default function ShibaMascot({ state, size = 120 }: Props) {
  return (
    <picture>
      <img
        src={webp[state]}
        alt={`mascot-${state}`}
        width={size}
        height={size}
        style={{ objectFit: 'contain' }}
        draggable={false}
      />
    </picture>
  );
}
