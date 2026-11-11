export interface ShadowingCue {
  id: string;
  text: string;
  start: number | null;
  end: number | null;
  timings?: ShadowingTextTiming[];
  readings?: { word: string; reading: string; offset?: number }[];
  translation?: string;
}

export interface ShadowingTextTiming {
  text: string;
  textStart: number;
  textEnd: number;
  start: number;
  end: number;
}

/** Reject stale/mismatched alignment rather than painting a different transcript. */
export function validShadowingTimings(cue: ShadowingCue): boolean {
  if (!Array.isArray(cue.timings) || !cue.timings.length || cue.start === null || cue.end === null) return false;
  let previousOffset = 0;
  let previousTime = cue.start;
  return cue.timings.every(t => {
    if (!t || !Number.isInteger(t.textStart) || !Number.isInteger(t.textEnd) || t.textStart < previousOffset ||
        t.textEnd <= t.textStart || cue.text.slice(t.textStart, t.textEnd) !== t.text ||
        !Number.isFinite(t.start) || !Number.isFinite(t.end) || t.start < previousTime || t.end < t.start ||
        t.end > cue.end! + 0.001) return false;
    previousOffset = t.textEnd; previousTime = t.end;
    return true;
  }) && cue.text.replace(/\s/g, '') === cue.timings.map(t => t.text).join('').replace(/\s/g, '');
}

/** Character/word onsets come from audio alignment, never sentence-length estimates. */
export function shadowingTextFill(time: number, offset: number, timings: ShadowingTextTiming[]): number {
  const timing = timings.find(t => offset >= t.textStart && offset < t.textEnd);
  return timing && Number.isFinite(time) && time >= timing.start ? 100 : 0;
}

/** Native captions supply onsets only; aligned audio can also supply word ends. */
export function currentShadowingWord(time: number, cueEnd: number | null, timings: ShadowingTextTiming[]): ShadowingTextTiming | undefined {
  if (!Number.isFinite(time) || cueEnd === null || time >= cueEnd) return undefined;
  const word = [...timings].reverse().find(t => time >= t.start);
  return word && (word.end === word.start || time < word.end) ? word : undefined;
}

/** Visual interpolation only: never store these estimates as measured word timing. */
export function karaokeVisualFill(time: number, offset: number, timings: ShadowingTextTiming[], cueEnd: number | null): number {
  const index = timings.findIndex(t => offset >= t.textStart && offset < t.textEnd);
  if (index < 0 || !Number.isFinite(time) || cueEnd === null) return 0;
  const word = timings[index];
  if (time < word.start) return 0;
  const finish = word.end > word.start ? word.end : Math.min(timings[index + 1]?.start ?? cueEnd, cueEnd, word.start + 0.9);
  if (finish <= word.start || time >= finish) return 100;
  const progress = (time - word.start) / (finish - word.start);
  const characters = Array.from(word.text);
  let position = 0, characterIndex = 0;
  for (const char of characters) { if (position >= offset - word.textStart) break; position += char.length; characterIndex++; }
  return Math.max(0, Math.min(100, (progress * characters.length - characterIndex) * 100));
}

export function parseShadowingAlignment(value: any, videoId: string): ShadowingCue[] {
  if (value?.version !== 1 || value.videoId !== videoId || !Array.isArray(value.cues) || !value.cues.length || value.cues.length > 500) throw new Error('Invalid alignment');
  if (!value.cues.every((cue: ShadowingCue) => cue && typeof cue.id === 'string' && typeof cue.text === 'string' && cue.text.length <= 1000 &&
      Number.isFinite(cue.start) && cue.start! >= 0 && Number.isFinite(cue.end) && cue.end! > cue.start! &&
      (cue.timings === undefined || validShadowingTimings(cue)))) throw new Error('Invalid alignment');
  if (!value.cues.some((cue: ShadowingCue) => validShadowingTimings(cue))) throw new Error('Missing measured timestamps');
  const cues: ShadowingCue[] = [...value.cues].sort((a, b) => a.start! - b.start!);
  if (cues.some((cue, i) => i > 0 && cue.start! < cues[i - 1].end! - 0.001)) throw new Error('Overlapping audio alignment');
  return cues;
}

/** Read the same catalog sentences without merging IDs needed by static analysis. */
export function parsePreparedShadowingCaptions(value: unknown, videoId: string): ShadowingCue[] {
  const packet = value as { videoId?: unknown; cues?: unknown } | null;
  if (packet?.videoId !== videoId || !Array.isArray(packet.cues) || !packet.cues.length || packet.cues.length > 500) throw new Error('Invalid prepared captions');
  const ids = new Set<string>();
  const cues = packet.cues.map((value: unknown) => {
    const c = value as ShadowingCue | null;
    if (!c || typeof c.id !== 'string' || ids.has(c.id) || typeof c.text !== 'string' || !c.text.trim() || c.text.length > 1000 ||
        !Number.isFinite(c.start) || c.start! < 0 || !Number.isFinite(c.end) || c.end! <= c.start! || c.end! > 86400) throw new Error('Invalid prepared caption');
    ids.add(c.id);
    const cue: ShadowingCue = { id: c.id, text: c.text, start: c.start, end: c.end };
    if (typeof c.translation === 'string') cue.translation = c.translation;
    if (Array.isArray(c.readings) && c.readings.every(r => r && typeof r.word === 'string' && c.text.includes(r.word) && typeof r.reading === 'string' &&
        (r.offset === undefined || (Number.isInteger(r.offset) && r.offset >= 0 && c.text.slice(r.offset, r.offset + r.word.length) === r.word)))) cue.readings = c.readings;
    if (validShadowingTimings(c)) cue.timings = c.timings;
    return cue;
  });
  return normalizeShadowingTimeline(cues);
}

export interface ShadowingAnalysis {
  readings?: { word: string; reading: string; offset?: number }[];
  source: 'ai' | 'dictionary';
  translation: string;
  vocabulary: { word: string; reading: string; meaning: string; type?: string }[];
  kanji: { character: string; meaning: string; onyomi: string; kunyomi: string; radical?: string; components?: string; mnemonic?: string }[];
  grammar: { pattern: string; meaning: string; explanation: string; example?: string }[];
  note?: string;
}

/** Sentence timestamps cannot identify exact speech boundaries; interpolate by character. */
export function karaokeProgress(time: number, start: number | null, end: number | null): number {
  if (start === null || end === null || end <= start || !Number.isFinite(time)) return 0;
  return Math.max(0, Math.min(1, (time - start) / (end - start)));
}

/** Rolling YouTube captions overlap; each sentence owns time until the next starts. */
export function normalizeShadowingTimeline(cues: ShadowingCue[]): ShadowingCue[] {
  const sorted = cues.map(cue => ({ ...cue })).sort((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity));
  return sorted.map((cue, index) => {
    if (cue.start === null || cue.end === null) return cue;
    if (validShadowingTimings(cue)) return cue;
    const next = sorted.slice(index + 1).find(item => item.start !== null && item.start > cue.start!);
    return { ...cue, end: next?.start !== undefined && next.start !== null ? Math.min(cue.end, next.start) : cue.end };
  });
}

export function activeShadowingCue(cues: ShadowingCue[], time: number): number {
  // Prefer the latest starting cue when automatic captions overlap.
  let active = -1;
  cues.forEach((cue, index) => {
    if (cue.start !== null && cue.end !== null && time >= cue.start && time < cue.end &&
      (active < 0 || cue.start >= cues[active].start!)) active = index;
  });
  return active;
}

/** Keep the last caption visible across real gaps without inventing speech timing. */
export function visibleShadowingCue(cues: ShadowingCue[], time: number): number {
  let latest = -1;
  cues.forEach((cue, index) => {
    if (cue.start !== null && cue.start <= time &&
        (latest < 0 || cue.start >= cues[latest].start!)) latest = index;
  });
  return latest >= 0 ? latest : cues.length ? 0 : -1;
}

export function normalizeDictation(text: string): string {
  // Katakana is folded to hiragana so a loanword typed in either script counts the same.
  // [音楽] / [拍手] are caption sound tags, not speech to write down.
  return text.replace(/\[[^\]]*\]/g, '').normalize('NFKC').toLowerCase().replace(/[\u30a1-\u30f6]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/[\s\p{P}\p{S}]/gu, '');
}

export async function readShadowingResponse(response: Response): Promise<any> {
  const body = await response.text();
  let data: any;
  try { data = JSON.parse(body); } catch {
    throw new Error(response.status >= 500
      ? 'Máy chủ xử lý phụ đề hoặc phân tích câu đang gặp lỗi. Hãy thử lại sau ít phút.'
      : 'Máy chủ chưa trả về dữ liệu hợp lệ. Hãy tải lại trang và thử lại.');
  }
  if (!response.ok) throw new Error(typeof data?.error === 'string' ? data.error : 'Không lấy được dữ liệu. Hãy thử lại.');
  return data;
}

export function dictationChunks(text: string): string[] {
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ja', { granularity: 'word' }) : null;
  text = text.replace(/\[[^\]]*\]/g, ''); // sound tags never become chunks
  const parts = segmenter ? Array.from(segmenter.segment(text), part => part.segment) : Array.from(text);
  return parts.filter(part => normalizeDictation(part).length > 0);
}

export function shuffledChunkIds(length: number, random: () => number = Math.random): number[] {
  const ids = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  if (length > 1 && ids.every((id, index) => id === index)) ids.push(ids.shift()!);
  return ids;
}

export function parseShadowingVideoId(input: string): string | null {
  const value = input.trim();
  if (/^[\w-]{11}$/.test(value)) return value;
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol)) return null;
    const host = url.hostname.toLowerCase();
    let id: string | null = null;
    if (host === 'youtu.be') id = url.pathname.split('/')[1];
    else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'].includes(host)) {
      id = url.pathname === '/watch' ? url.searchParams.get('v') : /^\/(embed|shorts|live)\/([\w-]+)/.exec(url.pathname)?.[2] || null;
    }
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch { return null; }
}

export function parseShadowingTime(input: string): number | null {
  const value = input.trim().replace(',', '.');
  if (!/^\d+(?:\.\d+)?$/.test(value) && !/^\d+:\d{2}(?::\d{2})?(?:\.\d+)?$/.test(value)) return null;
  const parts = value.split(':').map(Number);
  if (parts.slice(1).some(p => p >= 60)) return null;
  const time = parts.reduce((sum, part) => sum * 60 + part, 0);
  return Number.isFinite(time) && time >= 0 ? time : null;
}

export function validateShadowingRange(start: number | null, end: number | null, duration?: number): string | null {
  if (start === null || end === null || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) return 'Nhập mốc bắt đầu và kết thúc hợp lệ (ví dụ 00:10 → 00:18).';
  if (end - start > 120) return 'Mỗi đoạn luyện tối đa 2 phút. Hãy chọn một câu hoặc đoạn ngắn hơn.';
  if (duration && end > duration + 0.25) return 'Mốc kết thúc vượt quá thời lượng video.';
  return null;
}

function cleanCaption(text: string): string {
  return text.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
}

export function parseShadowingSubtitles(input: string): ShadowingCue[] {
  if (input.length > 50000) throw new Error('Phụ đề quá dài. Hãy nhập tối đa 50.000 ký tự mỗi lần.');
  const lines = input.replace(/\r/g, '').split('\n');
  const cues: ShadowingCue[] = [];
  const timed = lines.some(line => line.includes('-->'));
  if (!timed) {
    return lines.map(cleanCaption).filter(Boolean).slice(0, 500).map((text, index) => ({ id: `manual-${index}`, text, start: null, end: null }));
  }
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].includes('-->')) continue;
    const match = /^(\S+)\s+-->\s+(\S+)/.exec(lines[i].trim());
    const start = match ? parseShadowingTime(match[1]) : null;
    const end = match ? parseShadowingTime(match[2]) : null;
    if (start === null || end === null || end <= start) throw new Error('Có mốc thời gian phụ đề không hợp lệ. Hãy kiểm tra file SRT/VTT.');
    const textLines: string[] = [];
    while (i + 1 < lines.length && lines[i + 1].trim()) textLines.push(lines[++i]);
    const text = cleanCaption(textLines.join(' '));
    if (text) cues.push({ id: `caption-${cues.length}`, text, start, end });
    if (cues.length >= 500) break;
  }
  return cues.sort((a, b) => a.start! - b.start!);
}

/** Join caption fragments that split one sentence (no closing punctuation) so a sentence is never shown cut in half. */
export function mergeSentenceCues(cues: ShadowingCue[]): ShadowingCue[] {
  const out: ShadowingCue[] = [];
  for (const cue of cues) {
    const prev = out[out.length - 1];
    if (prev && prev.end !== null && cue.start !== null && cue.end !== null && prev.start !== null &&
        !/[。！？!?.」』）)]\s*$/.test(prev.text) && cue.start - prev.end <= 1.5 && prev.text.length + cue.text.length <= 90) {
      const shift = prev.text.length;
      const timings = validShadowingTimings(prev) && validShadowingTimings(cue)
        ? [...prev.timings!, ...cue.timings!.map(t => ({ ...t, textStart: t.textStart + shift, textEnd: t.textEnd + shift }))] : undefined;
      out[out.length - 1] = { id: `${prev.id}+${cue.id}`, text: prev.text + cue.text, start: prev.start, end: Math.max(prev.end, cue.end), ...(timings && { timings }) };
    } else out.push(cue);
  }
  return out;
}

/** Split caption blocks that contain more than one sentence at 。！？ boundaries so every cue is a single sentence.
 *  Per-part start/end interpolate the cue window by character share (same fallback the karaoke view already uses;
 *  word timings of the source block are dropped because exact per-sentence boundaries cannot be measured). */
export function splitSentenceCues(cues: ShadowingCue[]): ShadowingCue[] {
  const out: ShadowingCue[] = [];
  for (const cue of cues) {
    const text = cue.text;
    const boundaries: number[] = [];
    const boundaryPattern = /[。！？!?]+[」』）)]*/g;
    let match: RegExpExecArray | null;
    while ((match = boundaryPattern.exec(text))) {
      const end = match.index + match[0].length;
      if (end >= text.length) continue;
      const rest = text.slice(end);
      // 「…。」と言った。 / 「…。」って言う — the quote is part of the same sentence.
      if (!/\S/.test(rest) || /^[とっ]/.test(rest.trimStart())) continue;
      boundaries.push(end);
    }
    if (!boundaries.length) { out.push(cue); continue; }
    const segments: { text: string; offset: number }[] = [];
    let cursor = 0;
    for (const boundary of [...boundaries, text.length]) {
      const piece = text.slice(cursor, boundary);
      if (piece.trim()) {
        const leading = piece.match(/^\s*/)?.[0]?.length ?? 0;
        segments.push({ text: piece.slice(leading), offset: cursor + leading });
      }
      cursor = boundary;
    }
    if (segments.length <= 1) { out.push(cue); continue; }
    const timed = cue.start !== null && cue.end !== null && cue.end > cue.start;
    const span = timed ? cue.end! - cue.start! : 0;
    let partStart = cue.start;
    segments.forEach((part, index) => {
      const partEnd = !timed ? cue.end
        : index === segments.length - 1 ? cue.end!
        : Math.round((cue.start! + ((part.offset + part.text.length) / text.length) * span) * 1000) / 1000;
      const sub: ShadowingCue = { id: `${cue.id}s${index}`, text: part.text, start: timed ? partStart : cue.start, end: partEnd };
      out.push(sub);
      partStart = partEnd;
    });
  }
  return out;
}

/** One sentence per cue: join mid-sentence fragments first, then split multi-sentence blocks. */
export function prepareShadowingSentenceCues(cues: ShadowingCue[]): ShadowingCue[] {
  return splitSentenceCues(mergeSentenceCues(cues));
}
