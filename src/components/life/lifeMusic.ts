// Nhạc nền tự tổng hợp bằng Web Audio (không dùng file nhạc có bản quyền): giai điệu ngũ cung nhẹ nhàng.
let ctx: AudioContext | null = null, out: GainNode | null = null, timer = 0;
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16]; // ngũ cung trưởng, 2 quãng tám
const CHORDS = [0, -3, 5, 7]; // I – vi – IV – V (độ lệch bán cung của nốt trầm)
const hz = (semi: number) => 261.63 * 2 ** (semi / 12);

function note(f: number, at: number, len: number, type: OscillatorType, vol: number) {
  const o = ctx!.createOscillator(), g = ctx!.createGain();
  o.type = type; o.frequency.value = f;
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g).connect(out!); o.start(at); o.stop(at + len + 0.05);
}

export function startMusic() {
  if (timer) return;
  try { ctx ??= new AudioContext(); } catch { return; } // no Web Audio: play silently
  void ctx.resume();
  out = ctx.createGain(); out.gain.value = 0.06; out.connect(ctx.destination);
  let step = 0, seed = 11, prev = 2;
  timer = window.setInterval(() => {
    const at = ctx!.currentTime + 0.05, bar = Math.floor(step / 8) % CHORDS.length;
    if (step % 8 === 0) note(hz(CHORDS[bar] - 12), at, 3.2, 'triangle', 0.5);
    seed = (seed * 9301 + 49297) % 233280;
    if (seed % 5 !== 0) { prev = Math.max(0, Math.min(SCALE.length - 1, prev + (seed % 3) - 1)); note(hz(SCALE[prev]), at, 1.1, 'sine', 0.35); }
    step++;
  }, 420);
}

export function stopMusic() {
  clearInterval(timer); timer = 0;
  out?.disconnect(); out = null;
}
