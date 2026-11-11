"""Transcribe the official N4 sample recordings with Whisper (word timestamps), to fix the scripts that
scripts/align-dictation-audio.py could not cut. Output: scripts/voices/whisper/<file>.json"""
import glob, json, os, subprocess
import numpy as np
from faster_whisper import WhisperModel


def load(path):
    # Decode with ffmpeg (16 kHz mono float32): avoids the PyAV version faster-whisper expects.
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', path, '-f', 's16le', '-ac', '1', '-ar', '16000', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(np.float32) / 32768.0

model = WhisperModel('medium', device='cpu', compute_type='int8')
os.makedirs('scripts/voices/whisper', exist_ok=True)
for path in sorted(glob.glob(os.environ.get('WHISPER_GLOB', 'public/audio/n4_2018_p[12]_q*.mp3'))):
    segs, _ = model.transcribe(load(path), language='ja', word_timestamps=True, vad_filter=False, beam_size=5)
    out = [{'start': round(s.start, 2), 'end': round(s.end, 2), 'text': s.text,
            'words': [[round(w.start, 2), round(w.end, 2), w.word] for w in (s.words or [])]} for s in segs]
    name = os.path.basename(path)[:-4]
    json.dump(out, open(f'scripts/voices/whisper/{name}.json', 'w', encoding='utf8'), ensure_ascii=False, indent=0)
    print(name, len(out), 'segments', flush=True)
