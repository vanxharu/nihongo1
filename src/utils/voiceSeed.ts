/**
 * Danh sách câu tiếng Nhật trong app để tạo sẵn giọng AivisSpeech.
 * Bỏ qua câu/từ đã có file mp3 thật (clip Tango, audio đề thi, nghe chép).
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

export const isMaleVoice = (voice: string) => /keita|daichi|naoki|male|^m$/i.test(voice || '');

/** Tách một chuỗi giống hệt speakJapanese: hội thoại → từng lượt theo giọng; câu lẻ → cả giọng nữ và nam (lúc phát chọn ngẫu nhiên). */
export function voiceItemsFor(raw: string): VoiceItem[] {
  if (!raw || !JA.test(raw)) return [];
  const turns = parseDialogueTurns(raw);
  if (turns) {
    const voices = assignDialogueVoices(turns);
    return turns.map((t, i) => ({ text: cleanJapaneseTextForSpeech(t.text), g: (isMaleVoice(voices[i]) ? 'm' : 'f') as VoiceGender }))
      .filter(x => x.text && JA.test(x.text) && x.text.length <= MAX_VOICE_TEXT);
  }
  const text = cleanJapaneseTextForSpeech(raw);
  return text && JA.test(text) && text.length <= MAX_VOICE_TEXT ? [{ text, g: 'f' }, { text, g: 'm' }] : [];
}

const AUDIO_FILE = /\.(mp3|m4a|wav|ogg)(\?|#|$)/i;
// Những trường đã có file mp3 thật thì app phát file đó, không đọc bằng giọng máy → bỏ qua.
const TANGO_FIELDS = new Set(['kanji', 'hiragana', 'exampleSentence']);
let clipNumbers: Set<number> = new Set();

function collect(value: unknown, out: Map<string, VoiceItem>, key = '', depth = 0) {
  if (depth > 12 || value == null) return;
  if (typeof value === 'object' && !Array.isArray(value)) {
    const o = value as Record<string, unknown>;
    // Câu hỏi/lượt thoại có file audio riêng (audioUrl, "a": "/audio/…mp3"): app phát file, không cần giọng máy.
    if (Object.values(o).some(v => typeof v === 'string' && AUDIO_FILE.test(v))) return;
    // Từ Tango có clip thu âm (/audio/tango/<n>.mp3): từ và câu ví dụ đã có file.
    const n = o.curriculum === 'tango' ? (o.audioKey ?? o.originalNumber) : undefined;
    if (typeof n === 'number' && clipNumbers.has(n)) {
      for (const [k, v] of Object.entries(o)) if (!TANGO_FIELDS.has(k)) collect(v, out, k, depth + 1);
      return;
    }
  }
  if (typeof value === 'string') {
    if (!SPOKEN_KEYS.has(key) || VI.test(value)) return;
    for (const item of voiceItemsFor(value)) out.set(`${item.g}|${item.text}`, item);
    return;
  }
  if (Array.isArray(value)) { for (const v of value) collect(v, out, key, depth + 1); return; }
  if (typeof value === 'object') for (const [k, v] of Object.entries(value as Record<string, unknown>)) collect(v, out, k, depth + 1);
}

export async function buildVoiceSeed(): Promise<VoiceItem[]> {
  clipNumbers = (await import('../data/tangoN4AudioClips')).TANGO_CLIP_NUMBERS;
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
