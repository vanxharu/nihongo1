"""Transcribe the official N4 sample recordings with Whisper (word timestamps), to fix the scripts that
scripts/align-dictation-audio.py could not cut. Output: scripts/voices/whisper/<file>.json"""
import glob, json, os
from faster_whisper import WhisperModel

model = WhisperModel('medium', device='cpu', compute_type='int8')
os.makedirs('scripts/voices/whisper', exist_ok=True)
for path in sorted(glob.glob('public/audio/n4_2018_p[12]_q*.mp3')):
    segs, _ = model.transcribe(path, language='ja', word_timestamps=True, vad_filter=False, beam_size=5)
    out = [{'start': round(s.start, 2), 'end': round(s.end, 2), 'text': s.text,
            'words': [[round(w.start, 2), round(w.end, 2), w.word] for w in (s.words or [])]} for s in segs]
    name = os.path.basename(path)[:-4]
    json.dump(out, open(f'scripts/voices/whisper/{name}.json', 'w', encoding='utf8'), ensure_ascii=False, indent=0)
    print(name, len(out), 'segments', flush=True)
