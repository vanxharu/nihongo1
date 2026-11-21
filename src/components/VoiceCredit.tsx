import { useEffect, useState } from 'react';

let cached: Promise<string[]> | null = null;
const loadCredits = () => (cached ??= fetch('/api/voice/credit').then(r => (r.ok ? r.json() : { credits: [] })).then(d => d.credits || []).catch(() => []));

/** Dòng ghi tên giọng đọc (điều khoản VOICEVOX/AivisSpeech yêu cầu). */
export default function VoiceCredit({ className = '' }: { className?: string }) {
  const [credits, setCredits] = useState<string[]>([]);
  useEffect(() => { let on = true; loadCredits().then(c => on && setCredits(c)); return () => { on = false; }; }, []);
  if (!credits.length) return null;
  return <p className={className}>Giọng đọc: {credits.join(', ')}</p>;
}
