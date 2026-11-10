"""Read every Nghe chép conversation line with VOICEVOX (free, no API key) and save MP3 files.

Runs in GitHub Actions next to the VOICEVOX engine container (.github/workflows/dictation-voices.yml).
Output: public/audio/dictation/<lesson>/<line>-<hash>.mp3 and public/audio/dictation/voices.json
(which VOICEVOX character read which speaker, for the required "VOICEVOX:<name>" credit).
Lines whose text changes get a new hash, so stale files are removed and regenerated.
"""
import json, os, subprocess, sys, time, urllib.parse, urllib.request

ENGINE = os.environ.get('VOICEVOX_URL', 'http://localhost:50021')
OUT = 'public/audio/dictation'
# Calm adult voices first; the first available name in each list is used.
MALE = ['玄野武宏', '白上虎太郎', '剣崎雌雄', '雀松朱司', '麒ヶ島宗麟']
FEMALE = ['冥鳴ひまり', '四国めたん', '九州そら', '春日部つむぎ', '雨晴はう']
NARRATOR = [('No.7', 'アナウンス'), ('No.7', 'ノーマル'), ('冥鳴ひまり', 'ノーマル')]


def line_hash(text):
    h = 2166136261
    for c in text:  # same as String.charCodeAt(0) per code point in src/utils/lineHash.ts
        o = ord(c); o = o if o < 0x10000 else 0xD800 + ((o - 0x10000) >> 10)
        h = ((h ^ o) * 16777619) & 0xFFFFFFFF
    digits, out = '0123456789abcdefghijklmnopqrstuvwxyz', ''
    while True:
        h, r = divmod(h, 36); out = digits[r] + out
        if not h: return out


def call(path, method='GET', body=None, **params):
    url = f'{ENGINE}{path}' + ('?' + urllib.parse.urlencode(params) if params else '')
    data = json.dumps(body).encode() if body is not None else (b'' if method == 'POST' else None)
    req = urllib.request.Request(url, data=data, method=method, headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def wait_engine():
    for _ in range(90):
        try: call('/version'); return
        except Exception: time.sleep(2)
    sys.exit('VOICEVOX engine did not start')


def style_ids():
    ids = {}
    for sp in json.loads(call('/speakers')):
        for st in sp['styles']:
            ids[(sp['name'], st['name'])] = st['id']
    return ids


def utf16_len(s):
    return len(s.encode('utf-16-le')) // 2


def main():
    wait_engine()
    ids = style_ids()
    pick = lambda names: [(n, ids[(n, 'ノーマル')]) for n in names if (n, 'ノーマル') in ids]
    male, female = pick(MALE), pick(FEMALE)
    narrator = next(((n, ids[(n, s)]) for n, s in NARRATOR if (n, s) in ids), None)
    if not male or not female or not narrator: sys.exit(f'voices missing: {male} {female} {narrator}')
    female = [v for v in female if v[0] != narrator[0]] or female
    print('male', male, 'female', female, 'narrator', narrator, flush=True)

    lessons = json.load(open('src/data/dictationLessons.json', encoding='utf8'))
    credits, keep, made = {}, set(), 0
    for lesson in lessons:
        if lesson.get('audio'): continue  # real recording
        order = []
        for l in lesson['lines']:
            k = f"{l['sp']}:{l['who']}"
            if l['sp'] != 'N' and k not in order: order.append(k)
        used = {}
        for i, line in enumerate(lesson['lines']):
            k = f"{line['sp']}:{line['who']}"
            if line['sp'] == 'N':
                voice = narrator
            else:
                same = [o for o in order if o.startswith(line['sp'] + ':')]
                pool = female if line['sp'] == 'F' else male
                voice = pool[same.index(k) % len(pool)]
            used[voice[0]] = True
            name = f"{OUT}/{lesson['id']}/{i}-{line_hash(line['ja'])}.mp3"
            keep.add(name)
            if os.path.exists(name): continue
            os.makedirs(os.path.dirname(name), exist_ok=True)
            q = json.loads(call('/audio_query', 'POST', text=line['ja'], speaker=voice[1]))
            q.update(speedScale=0.92 if line['sp'] == 'N' else 0.97, intonationScale=1.1,
                     prePhonemeLength=0.1, postPhonemeLength=0.2, outputSamplingRate=24000)
            wav = call('/synthesis', 'POST', body=q, speaker=voice[1])
            subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', '-', '-ac', '1', '-b:a', '48k', name], input=wav, check=True)
            made += 1
        credits[lesson['id']] = sorted(used)
    # Remove files of lines that changed or lessons that are gone.
    removed = 0
    for root, _, files in os.walk(OUT):
        for f in files:
            p = os.path.join(root, f)
            if f.endswith('.mp3') and p not in keep: os.remove(p); removed += 1
    json.dump(credits, open(f'{OUT}/voices.json', 'w', encoding='utf8'), ensure_ascii=False, indent=0)
    print(f'generated {made}, kept {len(keep)}, removed {removed}')


if __name__ == '__main__':
    main()

