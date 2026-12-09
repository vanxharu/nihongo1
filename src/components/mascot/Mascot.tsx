import React, { useState, useEffect, useRef } from 'react';
import './mascotMotion.css';
import { authHeaders } from '../../utils/authHeaders';

export type MascotState = 
  | 'default'
  | 'learning'
  | 'studying'
  | 'thinking'
  | 'curious'
  | 'success'
  | 'celebration'
  | 'celebrating'
  | 'achievement'
  | 'level-up'
  | 'listening'
  | 'reading'
  | 'walking'
  | 'flag'
  | 'encourage'
  | 'winking'
  | 'joy'
  | 'empty'
  | 'empty_state'
  | 'warning'
  | 'welcome'
  | 'waving'
  | 'idle';

export interface MascotProps {
  id?: string;
  state?: MascotState;
  /** Backward compatibility with legacy pose prop */
  pose?: MascotState | string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'hero' | number;
  speechBubble?: string;
  speechSub?: string;
  animated?: boolean;
  className?: string;
  onClick?: () => void;
  showBackdrop?: boolean;
  showUploadOption?: boolean;
  alt?: string;
}

// Map any state/pose to the corresponding official Nihon Shiba asset
export function getMascotAssetUrl(stateOrPose: MascotState | string = 'default'): string {
  // One ~22 KB image per pose, cut from the 436 KB atlas (public/mascot/shiba-journey-atlas.webp).
  return `/mascot/poses/${getMascotPoseIndex(stateOrPose)}.webp`;
}
export function getMascotPoseIndex(pose: string): number {
  const poses: Record<string, number> = { learning:1, study:1, studying:1, typing:1, listening:2, reading:3, thinking:4, curious:4, success:5, celebration:5, celebrating:5, joy:5, happy:6, encourage:6, winking:6, wrong_answer:7, warning:7, empty:7, empty_state:7, achievement:8, trophy:8, flag:9, 'level-up':14, walking:13, adventure:18 };
  return poses[pose] ?? 0;
}

const MOTION_BY_STATE: Record<string, string> = {
  celebration: 'hop', celebrating: 'hop', success: 'hop', joy: 'hop', achievement: 'hop', 'level-up': 'hop', trophy: 'hop',
  thinking: 'sway', curious: 'sway', listening: 'bop', walking: 'walk', adventure: 'walk', flag: 'bop',
  studying: 'breathe', learning: 'breathe', reading: 'breathe', typing: 'breathe',
  warning: 'shake', empty: 'shake', empty_state: 'shake', wrong_answer: 'shake',
};
const IDLE_GESTURE_STATES = new Set(['default', 'idle', 'welcome', 'waving', 'encourage', 'winking']);

export const Mascot: React.FC<MascotProps> = ({
  id,
  state,
  pose,
  size = 'md',
  speechBubble,
  speechSub,
  animated = true,
  className = '',
  onClick,
  showBackdrop = false,
  showUploadOption = false,
  alt = 'Nihon Shiba Mascot'
}) => {
  const activeState = (state || pose || 'default') as MascotState;
  const primaryUrl = getMascotAssetUrl(activeState);
  
  const [imgSrc, setImgSrc] = useState<string>(primaryUrl);
  const [hasError, setHasError] = useState<boolean>(false);
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const [isUploading, setIsUploading] = useState<boolean>(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const [override, setOverride] = useState<number | null>(null); // temporary gesture frame
  const [clicked, setClicked] = useState(0);
  const [sparks, setSparks] = useState<number[]>([]);
  const basePose = getMascotPoseIndex(activeState);
  const poseIdx = override ?? basePose;
  const motion = MOTION_BY_STATE[activeState] || 'idle';

  // Occasional wink / hello gesture while idle
  useEffect(() => {
    if (!animated || !IDLE_GESTURE_STATES.has(activeState)) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let t1: number, t2: number;
    const loop = () => {
      t1 = window.setTimeout(() => {
        if (!document.hidden) setOverride(basePose === 6 ? 5 : 6);
        t2 = window.setTimeout(() => { setOverride(null); loop(); }, 1000);
      }, 4500 + Math.random() * 4500);
    };
    loop();
    return () => { clearTimeout(t1); clearTimeout(t2); setOverride(null); };
  }, [animated, activeState, basePose]);

  // Head/body subtly follows the pointer (desktop only)
  useEffect(() => {
    const el = rootRef.current;
    if (!animated || !el || typeof window === 'undefined') return;
    if (!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const onMove = (e: PointerEvent) => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) / 400;
        const dy = (e.clientY - (r.top + r.height / 2)) / 400;
        el.style.setProperty('--mx', String(Math.max(-1, Math.min(1, dx))));
        el.style.setProperty('--my', String(Math.max(-1, Math.min(1, dy))));
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => { window.removeEventListener('pointermove', onMove); cancelAnimationFrame(raf); };
  }, [animated]);

  const handleClick = () => {
    if (animated) {
      setClicked(c => c + 1);
      setOverride(5);
      setSparks(Array.from({ length: 4 }, (_, i) => Date.now() + i));
      window.setTimeout(() => { setOverride(null); setSparks([]); }, 900);
    }
    onClick?.();
  };

  // Dimension mapping
  const pxSize = typeof size === 'number' 
    ? size 
    : {
        xs: 40,
        sm: 56,
        md: 80,
        lg: 120,
        xl: 160,
        hero: 220
      }[size] || 80;

  // Sync image source if activeState changes
  React.useEffect(() => {
    setImgSrc(getMascotAssetUrl(activeState));
    setHasError(false);
  }, [activeState]);

  const handleImageError = () => {
    if (imgSrc !== '/brand/nihon-shiba-2026-corrected.svg') {
      setImgSrc('/brand/nihon-shiba-2026-corrected.svg');
    } else {
      setHasError(true);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const base64 = reader.result as string;
        const res = await fetch('/api/mascot/upload', {
          method: 'POST',
          headers: await authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify({ imageBase64: base64, filename: 'custom_mascot.png' })
        });
        if (res.ok) {
          setImgSrc(`/api/mascot/image?t=${Date.now()}`);
        }
      };
      reader.readAsDataURL(file);
    } catch (err) {
      console.error('Failed to upload mascot file:', err);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div 
      id={id || `mascot-${String(activeState).toLowerCase()}`}
      ref={rootRef}
      className={`relative inline-flex flex-col items-center select-none group ${className}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Speech Bubble */}
      {speechBubble && (
        <div 
          className={`mb-2.5 px-3 py-2 bg-white text-[#1F2639] rounded-2xl shadow-md border border-[#E89A3C]/30 text-center max-w-xs transition-all duration-300 relative z-20 ${
            animated ? 'animate-bounce-subtle' : ''
          }`}
        >
          <div className="text-xs sm:text-sm font-black tracking-tight leading-tight flex items-center justify-center gap-1.5">
            <span>{speechBubble}</span>
          </div>
          {speechSub && (
            <p className="text-[10px] text-[#786D5E] mt-0.5 font-medium leading-snug">
              {speechSub}
            </p>
          )}
          {/* Speech Bubble Pointer Arrow */}
          <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-white border-r border-b border-[#E89A3C]/30 rotate-45" />
        </div>
      )}

      {/* Main Mascot Visual Container */}
      <div 
        onClick={animated || onClick ? handleClick : undefined}
        className={`relative flex items-center justify-center cursor-pointer transition-transform duration-300 ${
          onClick ? 'hover:scale-105 active:scale-95' : ''
        }`}
        style={{ width: pxSize, height: pxSize }}
      >
        {/* Decorative Backdrop */}
        {showBackdrop && (
          <div className="absolute inset-0 -m-4 pointer-events-none flex items-center justify-center z-0">
            <div className="w-full h-full rounded-full bg-gradient-to-tr from-[#F39C36]/20 via-[#FFF4E6]/40 to-transparent blur-md" />
          </div>
        )}

        {/* The Official Nihon Shiba Mascot Image Asset */}
        {animated && <span className="mascot-shadow" aria-hidden />}
        {sparks.map((k, i) => <span key={k} className="mascot-spark" style={{ left: `${30 + i * 14}%`, top: '20%', ['--dx' as any]: `${(i - 1.5) * 10}px` }} aria-hidden>{['✨', '🌸', '⭐', '✨'][i]}</span>)}
        <div className={`relative z-10 w-full h-full flex items-center justify-center`}>
          <span className="shiba-acc" style={{ fontSize: Math.max(10, Math.round(pxSize * 0.28)) }} aria-hidden />
          <div key={clicked} className={`mascot-motion ${animated ? `mascot-m-${motion}` : ''} ${clicked ? 'mascot-clicked' : ''}`}><div className={`mascot-look ${animated ? "mascot-enter" : ""}`}>
          {!hasError ? (
            <span className={`shiba-sprite-window ${animated ? 'is-animated' : ''} shiba-pose-${poseIdx}`} style={{ position:'relative', display:'block', width:'100%', height:'100%', overflow:'hidden' }}><img
              src={imgSrc}
              decoding="async"
              draggable={false}
              alt={alt}
              className={animated ? 'shiba-sprite-image' : ''}
              style={imgSrc === '/mascot/shiba-journey-atlas.webp' ? { position:'absolute', width:'500%', height:'400%', maxWidth:'none', left:`${-(poseIdx % 5) * 100}%`, top:`${-Math.floor(poseIdx / 5) * 100}%`, objectFit:'fill' } : { width:'100%', height:'100%', objectFit:'contain' }}
              onError={handleImageError}
              referrerPolicy="no-referrer"
            /></span>
          ) : (
            <img
              src="/brand/nihon-shiba-512.webp"
              alt={alt}
              className="w-full h-full object-contain drop-shadow-md"
              referrerPolicy="no-referrer"
            />
          )}
        </div></div></div>

        {/* Optional Upload / Sync Helper */}
        {showUploadOption && (
          <label 
            title="Đổi ảnh mascot (image.png)"
            className={`absolute -bottom-2 -right-2 z-30 p-1.5 bg-[#D82B3A] text-white rounded-full shadow-md cursor-pointer hover:bg-[#B91C1C] transition-opacity ${
              isHovered ? 'opacity-100 scale-100' : 'opacity-0 scale-75'
            }`}
          >
            <input 
              type="file" 
              accept="image/*" 
              onChange={handleFileUpload} 
              className="hidden" 
              disabled={isUploading}
            />
            <span className="text-[10px] font-bold block px-1">
              {isUploading ? '...' : '📷'}
            </span>
          </label>
        )}
      </div>
    </div>
  );
};

export default Mascot;
