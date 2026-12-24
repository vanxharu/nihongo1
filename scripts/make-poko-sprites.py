"""Makes Poko's animation strips for the web and the Android app from public/mascot/poko/gif/*.gif
(white background) or assets/poko-sheets/*.png (4x4 grid, transparent; wins over a GIF of the same name).

One strip = 16 frames of 160x160 side by side, 70 ms a frame, cut out with a white sticker edge so Poko reads on dark pages.
Also copies src/data/pokoReactions.json into the app. Needs Pillow + numpy: python3 scripts/make-poko-sprites.py
"""
import json, shutil
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps, ImageSequence

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / 'public/mascot/poko/strip'
APP = ROOT / 'android-native/app/src/main'
N, SIZE, STEP = 16, 160, 70


def cut_out(frame):
    """Removes the white around Poko (flood fill from the border, so the white belly stays)."""
    im = ImageOps.expand(frame.convert('RGB'), 2, 'white')
    ImageDraw.floodfill(im, (0, 0), (255, 0, 255), thresh=40)
    a = np.array(im)[2:-2, 2:-2]
    alpha = np.where((a == (255, 0, 255)).all(axis=2), 0, 255).astype('uint8')
    return Image.fromarray(np.dstack([np.array(frame.convert('RGB')), alpha]), 'RGBA')


def sticker(im):
    im = im.resize((SIZE - 8, SIZE - 8), Image.LANCZOS)
    canvas = Image.new('RGBA', (SIZE, SIZE))
    canvas.paste(im, (4, 4))
    edge = canvas.getchannel('A').filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(0.7))
    white = Image.new('RGBA', (SIZE, SIZE), 'white')
    white.putalpha(edge)
    return Image.alpha_composite(white, canvas)


def frames(path):
    im = Image.open(path)
    if path.suffix == '.png':
        w, h = im.width // 4, im.height // 4
        return [im.convert('RGBA').crop((c * w, r * h, c * w + w, r * h + h)) for r in range(4) for c in range(4)]
    out = []
    for f in ImageSequence.Iterator(im):  # a long last frame is held
        out += [cut_out(f)] * round(f.info['duration'] / STEP)
    assert len(out) == N, (path, len(out))
    return out


reactions = ROOT / 'src/data/pokoReactions.json'
used = {s for r in json.loads(reactions.read_text())['moods'].values() for s in r['sprites']}
used |= set(json.loads(reactions.read_text())['idle'].values())
sources = {p.stem: p for d, ext in (('public/mascot/poko/gif', 'gif'), ('assets/poko-sheets', 'png')) for p in (ROOT / d).glob(f'*.{ext}')}
WEB.mkdir(exist_ok=True)
for name in sorted(used):
    strip = Image.new('RGBA', (SIZE * N, SIZE))
    for i, f in enumerate(frames(sources[name])):
        strip.paste(sticker(f), (i * SIZE, 0))
    strip.save(WEB / f'{name}.webp', quality=72, method=6)
    shutil.copy(WEB / f'{name}.webp', APP / f'res/drawable-nodpi/poko_strip_{name}.webp')
    print(name, (WEB / f'{name}.webp').stat().st_size // 1024, 'KB')
shutil.copy(reactions, APP / 'assets/data/pokoReactions.json')
