import React from 'react';
import './streak.css';

/** Ngọn lửa chuỗi ngày: xám khi hôm nay chưa học, cháy đỏ khi đã học. Hình giống StreakFlame trong app Android. */
export default function StreakFlame({ lit, className = '' }: { lit: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 100 118" aria-hidden="true" className={`streak-flame ${lit ? 'is-lit' : ''} ${className}`}>
      <path className="streak-flame-out" d="M50 4C54 22 84 38 84 72C84 98 68 114 50 114C32 114 16 98 16 72C16 56 24 46 31 38C33 46 37 50 41 50C46 40 42 22 50 4Z" />
      <path className="streak-flame-in" d="M51 52C54 64 68 70 68 87C68 100 60 107 50 107C40 107 32 100 32 88C32 79 38 74 42 68C44 73 46 75 48 74C51 68 49 60 51 52Z" />
    </svg>
  );
}
