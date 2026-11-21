/**
 * Danh sách câu tiếng Nhật trong app để tạo sẵn giọng AivisSpeech.
 * Mỗi mục là đúng chuỗi mà speakJapanese gửi lên /api/voice (đã làm sạch, hội thoại đã tách lượt),
 * kèm giới tính giọng: 'f' (nữ) hoặc 'm' (nam).
 */
import { cleanJapaneseTextForSpeech, parseDialogueTurns, assignDialogueVoices } from './ttsStatic';

export type VoiceGender = 'f' | 'm';
export interface VoiceItem { text: string; g: VoiceGender }

export const MAX_VOICE_TEXT = 600;
const JA = /[぀-ヿ一-龯]/;
const VI = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;
// Trường chứa câu/từ tiếng Nhật được đọc to trong app.
const SPOKEN_KEYS = new Set(['kanji', 'word', 'reading', 'hiragana', 'kana', 'dictKanji', 'dictKana', 'exampleSentence', 'example', 'japanese', 'ja', 'jp', 'sentence', 'audioScript', 'correctSentence', 'text', 'line', 'question']);

/** Câu lẻ: chia đôi cố định nam/nữ theo nội dung câu (lần nào nghe cũng cùng giọng). */
export function singleGender(text: string): VoiceGender {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % 2 ? 'm' : 'f';
}

export const isMaleVoice = (voice: string) => /keita|daichi|naoki|male|^m$/i.test(voice || '');

/** Tách một chuỗi giống hệt speakJapanese: hội thoại → từng lượt theo giọng, còn lại → một câu, giọng nam/nữ chia đôi cố định. */
export function voiceItemsFor(raw: string): VoiceItem[] {
  if (!raw || !JA.test(raw)) return [];
  const turns = parseDialogueTurns(raw);
  if (turns) {
    const voices = assignDialogueVoices(turns);
    return turns.map((t, i) => ({ text: cleanJapaneseTextForSpeech(t.text), g: (isMaleVoice(voices[i]) ? 'm' : 'f') as VoiceGender }))
      .filter(x => x.text && JA.test(x.text) && x.text.length <= MAX_VOICE_TEXT);
  }
  const text = cleanJapaneseTextForSpeech(raw);
  return text && JA.test(text) && text.length <= MAX_VOICE_TEXT ? [{ text, g: singleGender(text) }] : [];
}

function collect(value: unknown, out: Map<string, VoiceItem>, key = '', depth = 0) {
  if (depth > 12 || value == null) return;
  if (typeof value === 'string') {
    if (!SPOKEN_KEYS.has(key) || VI.test(value)) return;
    for (const item of voiceItemsFor(value)) out.set(`${item.g}|${item.text}`, item);
    return;
  }
  if (Array.isArray(value)) { for (const v of value) collect(v, out, key, depth + 1); return; }
  if (typeof value === 'object') for (const [k, v] of Object.entries(value as Record<string, unknown>)) collect(v, out, k, depth + 1);
}

export async function buildVoiceSeed(): Promise<VoiceItem[]> {
  const mods = await Promise.all([
    import('../data/tangoN5Vocab'), import('../data/tangoN4Vocab'), import('../data/tangoN3Vocab'), import('../data/tangoN3Extra'),
    import('../data/businessVocab'), import('../data/keigoVocab'), import('../data/keigo'),
    import('../data/grammarN4Points'), import('../data/grammarN4Extra'),
    import('../data/realExamsN4_Official'), import('../data/realExamsN4_Official2012'), import('../data/realExamsN4_Official2018'),
    import('../data/jlptSuccessN4'), import('../data/dictationLessons.json'),
    import('../data/lifeStory'), import('../data/lifeJobScenes'),
  ]);
  const out = new Map<string, VoiceItem>();
  for (const m of mods) collect(m, out);
  return [...out.values()];
}
