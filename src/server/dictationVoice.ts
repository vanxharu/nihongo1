// Nghe chép: each conversation line read by a Gemini TTS voice.
// Only lines that exist in the lesson data can be generated (lesson id + line index + text hash), so the
// endpoint cannot be used as a general TTS service. Responses are immutable and cached by the CDN/browser.
import type { Request, Response } from 'express';
import LESSONS from '../data/dictationLessons.json';
import { getGeminiClient, getLlmConfig, DEFAULT_GEMINI_MODEL } from './llm.js';
import { lineHash } from '../utils/lineHash.js';

type Line = { sp: string; who: string; ja: string; t?: number[] };
type Lesson = { id: string; lines: Line[]; audio?: string };
const lessons = new Map((LESSONS as Lesson[]).map(l => [l.id, l]));

const MODELS = ['gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts'];
const MALE = ['Puck', 'Charon', 'Orus', 'Fenrir'];
const FEMALE = ['Kore', 'Leda', 'Zephyr'];
const NARRATOR = 'Aoede';


/** The same speaker keeps one voice through a lesson; different speakers of one sex get different voices. */
function voiceFor(lesson: Lesson, index: number) {
  const line = lesson.lines[index];
  if (line.sp === 'N') return NARRATOR;
  const speakers: string[] = [];
  for (const l of lesson.lines) {
    const key = `${l.sp}:${l.who}`;
    if (l.sp !== 'N' && !speakers.includes(key)) speakers.push(key);
  }
  const key = `${line.sp}:${line.who}`;
  const sameSex = speakers.filter(s => s.startsWith(`${line.sp}:`));
  const pool = line.sp === 'F' ? FEMALE : MALE;
  return pool[Math.max(0, sameSex.indexOf(key)) % pool.length];
}

/** 16-bit mono PCM → WAV. */
function wav(pcm: Buffer, rate = 24000) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8);
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

const memo = new Map<string, Buffer>();
const pending = new Map<string, Promise<Buffer>>();

async function generate(text: string, voice: string, narrator: boolean): Promise<Buffer> {
  // The site's key, or the learner's own key (x-llm-key) when the site has none.
  const ai = getGeminiClient(getLlmConfig().apiKey);
  const style = narrator
    ? 'Read this like the clear, calm announcer of a JLPT listening test'
    : 'Say this naturally, as one line of an everyday Japanese conversation, at a calm pace';
  let lastError: unknown;
  // Newest model first (3.8: verbatim text + style metadata), then the older prompt-styled models.
  const attempts: [string, any, any][] = [
    ['gemini-3.8-flash-tts', [{ role: 'user', parts: [{ text, speech_metadata: { style: narrator ? 'clear, calm test announcer' : 'natural, calm everyday conversation' } }] }], { voice }],
    ...MODELS.map(m => [m, [{ parts: [{ text: `${style}: ${text}` }] }], { prebuiltVoiceConfig: { voiceName: voice } }] as [string, any, any]),
  ];
  for (const [model, contents, voiceConfig] of attempts) {
    try {
      const res = await ai.models.generateContent({ model, contents, config: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig } } as any });
      const part = res.candidates?.[0]?.content?.parts?.find(p => p.inlineData?.data);
      if (!part?.inlineData?.data) throw new Error('no audio in response');
      const rate = Number(/rate=(\d+)/.exec(part.inlineData.mimeType || '')?.[1]) || 24000;
      return wav(Buffer.from(part.inlineData.data, 'base64'), rate);
    } catch (e) { lastError = e; console.warn('dictation voice model failed', model, String((e as any)?.message || e).slice(0, 200)); }
  }
  throw lastError;
}

export async function dictationVoice(req: Request, res: Response) {
  const lesson = lessons.get(String(req.query.l || ''));
  const index = Number(req.query.i);
  const line = lesson?.lines[index];
  res.setHeader('Cache-Control', 'no-store'); // errors must not be cached; success overrides below
  if (!lesson || !line || lesson.audio || String(req.query.h || '') !== lineHash(line.ja)) {
    return res.status(404).json({ error: 'Không có câu này.' });
  }
  const key = `${lesson.id}:${index}:${lineHash(line.ja)}`;
  try {
    let audio = memo.get(key);
    if (!audio && !getLlmConfig().apiKey) return res.status(503).json({ error: 'Chưa có Gemini API key.' });
    if (!audio) {
      let job = pending.get(key);
      if (!job) {
        job = generate(line.ja, voiceFor(lesson, index), line.sp === 'N').finally(() => pending.delete(key));
        pending.set(key, job);
      }
      audio = await job;
      memo.set(key, audio);
      if (memo.size > 300) memo.delete(memo.keys().next().value as string);
    }
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
    return res.send(audio);
  } catch (e) {
    console.error('dictation voice failed', key, e);
    return res.status(502).json({ error: 'Không tạo được giọng đọc.' });
  }
}

// TEMPORARY (remove before merge): Gemini transcript of an official N4 sample recording, one utterance per
// line, used offline to fix the scripts that scripts/align-dictation-audio.py could not cut.
export async function dictationTranscribe(req: Request, res: Response) {
  const f = String(req.query.f || '');
  if (!/^n4_2018_p[12]_q\d$/.test(f)) return res.status(404).json({ error: 'not found' });
  try {
    const mp3 = await fetch(`${req.protocol}://${req.get('host')}/audio/${f}.mp3`).then(r => {
      if (!r.ok) throw new Error(`audio ${r.status}`);
      return r.arrayBuffer();
    });
    const ai = getGeminiClient(getLlmConfig().apiKey);
    const out = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: [{ parts: [
        { inlineData: { mimeType: 'audio/mp3', data: Buffer.from(mp3).toString('base64') } },
        { text: 'Transcribe this Japanese JLPT listening recording exactly as spoken, in Japanese only. Put every utterance (each sentence or each turn of a speaker, and every announcement such as 一番 or the question) on its own line, in order. No speaker names, no timestamps, no translation, no extra text.' },
      ] }],
    });
    return res.json({ f, lines: (out.text || '').split('\n').map(s => s.trim()).filter(Boolean) });
  } catch (e: any) {
    return res.status(502).json({ error: String(e?.message || e) });
  }
}
