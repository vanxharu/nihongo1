"""Find where each script line of the いろどり tracks starts and ends in its recording.

The recordings are not edited; only the [start, end] seconds of each line are stored.

1. The Whisper word timestamps (scripts/voices/whisper, made by scripts/voices/whisper.py) are matched to
   the script text character by character, which says roughly when each line is spoken.
2. The loudness of the recording gives the exact stretches of speech between pauses. Each stretch goes to
   the line it overlaps most, so a line starts and ends in silence instead of at Whisper's estimate.
3. MANUAL holds the few lines checked by hand against the loudness curve (background noise, sound effects).

Run: python3 scripts/irodori/align.py [track ...]  ->  scripts/irodori/times.json  ({track: [[start, end], ...]})
Tracks named on the command line are also printed with their loudness curve around every cut.
"""
import difflib, importlib.util, json, subprocess, sys
import numpy as np

spec = importlib.util.spec_from_file_location('base', 'scripts/align-dictation-whisper.py')
base = importlib.util.module_from_spec(spec); spec.loader.exec_module(base)

FRAME = 0.05
# {track: {line index: [start, end]}}; None keeps the computed value.
MANUAL = {
    # Conversation in a car: engine noise all the way through, so the pauses cannot be heard in the loudness
    # and the cuts are Whisper's (scripts/align-dictation-whisper.py), with the two scene changes moved by hand.
    '06-13': dict(enumerate([[1.3, 3.87], [4.73, 5.48], [5.48, 7.29], [7.81, 12.29], [13.03, 16.17], [16.25, 20.65],
                             [27.95, 32.09], [32.09, 36.25], [36.53, 38.7], [43.85, 50.57], [53.77, 54.63], [58.47, 60.37],
                             [60.37, 61.78], [61.93, 64.45], [66.83, 68.75], [69.33, 72.25], [72.58, 75.15]])),
}


def loudness(path):
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', path, '-f', 's16le', '-ac', '1', '-ar', '16000', '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.int16).astype(float) / 32768
    n = int(16000 * FRAME)
    return 20 * np.log10(np.sqrt((x[:len(x) // n * n].reshape(-1, n) ** 2).mean(1)) + 1e-6)


def stretches(db):
    """[start, end] of every stretch of sound; pauses shorter than 0.25 s stay inside a stretch."""
    floor = np.percentile(db[int(3 / FRAME):], 10)
    loud = db > max(-40, floor + 8)
    out, start, quiet = [], None, 0
    for i, on in enumerate(list(loud) + [False] * 6):
        if on:
            if start is None: start = i
            quiet = 0
        elif start is not None:
            quiet += 1
            if quiet >= 5:
                out.append([start * FRAME, (i - quiet + 1) * FRAME]); start = None
    return out


def spans(lines, words):
    """Rough [start, end] of each line from the Whisper words."""
    wchars, wtimes = [], []
    for start, end, w in words:
        cs = base.norm(w)
        for k, c in enumerate(cs):
            wchars.append(c); wtimes.append((start + (end - start) * k / len(cs), start + (end - start) * (k + 1) / len(cs)))
    schars, owner = [], []
    for i, l in enumerate(lines):
        for c in base.norm(l): schars.append(c); owner.append(i)
    hit = {}
    for a, b, n in difflib.SequenceMatcher(None, schars, wchars, autojunk=False).get_matching_blocks():
        for k in range(n): hit[a + k] = b + k
    out = []
    for i in range(len(lines)):
        idx = [k for k, o in enumerate(owner) if o == i]
        found = [hit[k] for k in idx if k in hit]
        if not found: out.append(None); continue
        first, last = min(found), max(found)
        # Script characters Whisper wrote differently (へー / へぇ) still belong to this line.
        nxt = min((hit[k] for k in hit if owner[k] > i), default=len(wchars))
        if idx[-1] not in hit: last = max(last, nxt - 1)
        out.append([wtimes[first][0], wtimes[last][1]])
    return out


def align(lines, words, db):
    rough = spans(lines, words)
    if any(s is None for s in rough): return None
    mine = [[] for _ in lines]
    for a, b in stretches(db):
        overlap = [max(0, min(b, e) - max(a, s)) for s, e in rough]
        shared = [i for i, o in enumerate(overlap) if o >= 0.3]
        if len(shared) >= 2:
            # Two speakers without a pause: cut between the Whisper spans.
            for n, i in enumerate(shared):
                left = a if n == 0 else (rough[shared[n - 1]][1] + rough[i][0]) / 2
                right = b if n == len(shared) - 1 else (rough[i][1] + rough[shared[n + 1]][0]) / 2
                mine[i].append([left, right])
            continue
        best = max(range(len(lines)), key=lambda i: overlap[i])
        if overlap[best] <= 0:
            # Sound outside every Whisper span. Before the first line it is a chime or a sound effect; later
            # it is a short word Whisper timed a little off ("はい", "え?"), so the nearest line takes it.
            if b <= rough[0][0]: continue
            gap = [max(s - b, a - e) for s, e in rough]
            best = min(range(len(lines)), key=lambda i: gap[i])
            if gap[best] > 0.6: continue
        mine[best].append([a, b])
    times = []
    for i, parts in enumerate(mine):
        a, b = (min(p[0] for p in parts), max(p[1] for p in parts)) if parts else rough[i]
        times.append([a - 0.12, b + 0.2])
    for i in range(1, len(times)):
        if times[i][0] < times[i - 1][1]:
            mid = (times[i][0] + times[i - 1][1]) / 2
            times[i - 1][1] = mid; times[i][0] = mid
    return [[round(max(0, a), 2), round(b, 2)] for a, b in times]


def curve(db, a, b):
    return ''.join('#' if v > -25 else '+' if v > -32 else '-' if v > -40 else '.' for v in db[int(max(0, a) / FRAME):int(b / FRAME)])


def main():
    data = json.load(open('scripts/irodori/scripts.json', encoding='utf8'))
    out, skipped = {}, []
    for t in data['tracks']:
        words = [w for seg in json.load(open(f"scripts/voices/whisper/{t['file'][:-4]}.json", encoding='utf8')) for w in seg['words']]
        lines = [ja for _, ja, _ in t['lines']]
        db = loudness('public/audio/irodori/' + t['file'])
        times = align(lines, words, db)
        if not times: skipped.append(t['track']); continue
        for i, fix in MANUAL.get(t['track'], {}).items():
            times[i] = [times[i][k] if v is None else v for k, v in enumerate(fix)]
        if any(b - a < 0.3 for a, b in times) or any(times[i][0] < times[i - 1][1] for i in range(1, len(times))):
            skipped.append(t['track']); continue
        out[t['track']] = times
        if t['track'] in sys.argv[1:] or 'all' in sys.argv[1:]:
            print('==', t['track'])
            for l, (a, b) in zip(lines, times):
                print(f'  {a:6.2f}-{b:6.2f} {curve(db, a - 0.5, a)}[{curve(db, a, min(a + 0.5, b))}…{curve(db, max(a, b - 0.5), b)}]{curve(db, b, b + 0.5)} {(b - a) / len(l):.2f} {l[:16]}')
    json.dump(out, open('scripts/irodori/times.json', 'w', encoding='utf8'), indent=1)
    print(len(out), 'aligned; skipped', skipped)


if __name__ == '__main__':
    main()
