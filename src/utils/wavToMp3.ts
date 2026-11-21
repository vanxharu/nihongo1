import { Mp3Encoder } from '@breezystack/lamejs';

/** WAV 16-bit (AivisSpeech/VOICEVOX trả về) → mp3 mono 48 kbps. */
export function wavToMp3(buf: ArrayBuffer): Uint8Array {
  const v = new DataView(buf);
  let p = 12, rate = 24000, channels = 1, bits = 16, dataOff = 0, dataLen = 0;
  while (p + 8 <= v.byteLength) {
    const id = String.fromCharCode(v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2), v.getUint8(p + 3));
    const size = v.getUint32(p + 4, true);
    if (id === 'fmt ') { channels = v.getUint16(p + 10, true); rate = v.getUint32(p + 12, true); bits = v.getUint16(p + 22, true); }
    if (id === 'data') { dataOff = p + 8; dataLen = Math.min(size, v.byteLength - dataOff); break; }
    p += 8 + size + (size % 2);
  }
  if (!dataOff || bits !== 16) throw new Error('WAV không đúng định dạng 16-bit.');
  const frames = Math.floor(dataLen / 2 / channels);
  const pcm = new Int16Array(frames);
  for (let i = 0; i < frames; i++) {
    let sum = 0;
    for (let c = 0; c < channels; c++) sum += v.getInt16(dataOff + (i * channels + c) * 2, true);
    pcm[i] = sum / channels;
  }
  const enc = new Mp3Encoder(1, rate, 48);
  const parts: Uint8Array[] = [];
  for (let i = 0; i < pcm.length; i += 1152) { const b = enc.encodeBuffer(pcm.subarray(i, i + 1152)); if (b.length) parts.push(new Uint8Array(b)); }
  const end = enc.flush(); if (end.length) parts.push(new Uint8Array(end));
  const out = new Uint8Array(parts.reduce((a, b) => a + b.length, 0));
  let o = 0; for (const b of parts) { out.set(b, o); o += b.length; }
  return out;
}
