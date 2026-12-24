"""Tạo âm thanh màn mừng streak (web + app Android dùng chung): python3 scripts/make-streak-sound.py (cần numpy, ffmpeg).
Mốc thời gian khớp với hiệu ứng: 0.70s lửa bùng, 1.05s số nhảy, 1.90s ô hôm nay sáng, rồi hợp âm kết."""
import os, subprocess, tempfile, wave
import numpy as np

R = 44100
ROOT = os.path.join(os.path.dirname(__file__), '..')


def note(out, f, t, d, v, overtone=.25):
    n = np.arange(int(d * R)) / R
    env = np.minimum(n / .008, 1) * np.exp(-5 * n / d) * np.minimum((d - n) / .02, 1)
    s = int(t * R)
    out[s:s + len(n)] += v * env * (np.sin(2 * np.pi * f * n) + overtone * np.sin(4 * np.pi * f * n))


def whoosh(out, t, d, v):
    n = int(d * R)
    p = np.linspace(0, 1, n)
    noise = np.random.default_rng(7).normal(size=n)
    low = high = 0.0
    y = np.empty(n)
    cut = 1 - np.exp(-2 * np.pi * (250 + 2600 * np.sin(np.pi * p ** .6)) / R)
    for i in range(n):  # lọc thông dải quét lên rồi xuống
        low += cut[i] * (noise[i] - low)
        high += .02 * (low - high)
        y[i] = low - high
    y *= np.minimum(p / .25, 1) * (1 - p) ** 1.5
    s = int(t * R)
    out[s:s + n] += v * y / np.abs(y).max()


def make(name, big):
    out = np.zeros(int((4.4 if big else 3.4) * R))
    whoosh(out, .62, .75, .5)
    note(out, 196, .70, .35, .35)
    note(out, 659.25, 1.05, .3, .22)
    note(out, 987.77, 1.13, .45, .22)
    note(out, 1318.51, 1.90, .6, .3)
    if big:
        for i, f in enumerate([523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98]):
            note(out, f, 2.2 + i * .09, 1.1, .2)
        for f in (523.25, 783.99, 1046.5, 1318.51):
            note(out, f, 2.85, 1.5, .16)
    else:
        for i, f in enumerate([783.99, 1046.5, 1318.51]):
            note(out, f, 2.15 + i * .08, 1.0, .18)
    pcm = (np.clip(out / np.abs(out).max() * .6, -1, 1) * 32767).astype('<i2')
    with tempfile.NamedTemporaryFile(suffix='.wav') as tmp:
        with wave.open(tmp.name, 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(R); w.writeframes(pcm.tobytes())
        for path in (f'public/audio/ui/{name}.mp3', f'android-native/app/src/main/res/raw/{name}.mp3'):
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp.name, '-b:a', '64k', os.path.join(ROOT, path)], check=True)


make('streak', False)
make('streak_big', True)
