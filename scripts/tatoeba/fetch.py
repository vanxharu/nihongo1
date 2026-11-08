"""Pick Japanese sentences with reusable native-speaker audio from Tatoeba for Nghe chép.

Runs in GitHub Actions (.github/workflows/tatoeba-data.yml): downloads Tatoeba's public exports,
keeps sentences whose audio licence allows reuse on this non-commercial site (CC BY, CC BY-SA, CC BY-NC,
CC0; never ND or unlicensed), estimates a
JLPT level from the kanji used, downloads the chosen recordings to public/audio/tatoeba/ and writes
scripts/tatoeba/selected.json with author, licence and attribution for every clip.

Tatoeba data: https://tatoeba.org/downloads (sentences CC BY 2.0 FR; audio licence per recording).
"""
import bz2, collections, io, json, os, re, sys, tarfile, time, urllib.request

BASE = 'https://downloads.tatoeba.org/exports'
UA = {'User-Agent': 'nihongo-dictation-builder (github.com/vanxharu/nihongo1)'}
OUT_AUDIO = 'public/audio/tatoeba'
PER_LEVEL = {'N5': 130, 'N4': 130, 'N3': 130}
KANJI_LEVEL = json.load(open('scripts/tatoeba/kanji-levels.json', encoding='utf8'))
KANJI = re.compile(r'[㐀-鿿々]')


def get(url):
    print('GET', url, flush=True)
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=300) as r:
        return r.read()


def tsv_bz2(url):
    return bz2.decompress(get(url)).decode('utf8').splitlines()


def tsv_tar_bz2(url):
    with tarfile.open(fileobj=io.BytesIO(get(url)), mode='r:bz2') as t:
        member = next(m for m in t.getmembers() if m.isfile())
        return t.extractfile(member).read().decode('utf8').splitlines()


def reusable(lic):
    lic = (lic or '').upper()
    # The site is non-commercial (owner's decision, 2026-11-08), so NC licences are allowed.
    if not lic or 'ND' in lic: return False
    return lic.startswith('CC BY') or lic.startswith('CC0')


def level_of(text):
    worst = 5
    for ch in KANJI.findall(text):
        lv = KANJI_LEVEL.get(ch)
        if not lv: return None  # kanji above N3 (or unknown)
        worst = min(worst, int(lv[1]))
    return f'N{worst}' if worst >= 3 else None


def main():
    jpn = {}
    for line in tsv_bz2(f'{BASE}/per_language/jpn/jpn_sentences.tsv.bz2'):
        p = line.split('\t')
        if len(p) >= 3: jpn[p[0]] = p[2]
    print('jpn sentences', len(jpn))

    audio_rows = tsv_tar_bz2(f'{BASE}/sentences_with_audio.tar.bz2')
    lic_count, audio = collections.Counter(), {}
    for line in audio_rows:
        p = line.split('\t')
        if p[0] not in jpn: continue
        # sentence_id, audio_id, username, license, attribution_url
        sid, aid, user, lic, attr = (p + [''] * 5)[:5]
        lic_count[lic or '(none)'] += 1
        if reusable(lic) and sid not in audio: audio[sid] = {'audio_id': aid, 'author': user, 'license': lic, 'attribution': attr}
    print('jpn audio licences', dict(lic_count))
    print('jpn sentences with reusable audio', len(audio))

    vie = {}
    try:
        for line in tsv_bz2(f'{BASE}/per_language/vie/vie_sentences.tsv.bz2'):
            p = line.split('\t')
            if len(p) >= 3: vie[p[0]] = p[2]
        try:
            links = tsv_bz2(f'{BASE}/per_language/jpn/jpn-vie_links.tsv.bz2')
        except Exception as e:  # pair file missing: fall back to the full link table
            print('pair links unavailable', e)
            links = tsv_tar_bz2(f'{BASE}/links.tar.bz2')
        vi_of = {}
        for line in links:
            a, b = (line.split('\t') + [''])[:2]
            if a in audio and b in vie and a not in vi_of: vi_of[a] = vie[b]
    except Exception as e:
        print('vietnamese translations unavailable', e); vi_of = {}
    print('with vietnamese translation', len(vi_of))

    by_level, seen = collections.defaultdict(list), set()
    for sid in sorted(audio, key=int):
        text = jpn[sid].strip()
        if text in seen or not (5 <= len(text) <= 36) or re.search(r'[A-Za-zＡ-Ｚａ-ｚ]', text): continue
        lv = level_of(text)
        if not lv: continue
        seen.add(text)
        by_level[lv].append(sid)
    print('candidates per level', {k: len(v) for k, v in by_level.items()})

    chosen = []
    for lv, n in PER_LEVEL.items():
        pool = by_level.get(lv, [])
        # Sentences that already have a Vietnamese translation first, then spread across speakers.
        pool.sort(key=lambda s: (s not in vi_of, int(s)))
        per_author, picked = collections.Counter(), []
        for sid in pool:
            if len(picked) >= n: break
            a = audio[sid]['author']
            if per_author[a] >= max(30, n // 2): continue
            per_author[a] += 1; picked.append(sid)
        chosen += [(lv, s) for s in picked]

    os.makedirs(OUT_AUDIO, exist_ok=True)
    out, failed = [], 0
    for lv, sid in chosen:
        a = audio[sid]
        path = f'{OUT_AUDIO}/{sid}.mp3'
        if not os.path.exists(path):
            try:
                data = get(f'https://tatoeba.org/audio/download/{a["audio_id"]}')
                if len(data) < 1000: raise ValueError('too small')
                open(path, 'wb').write(data)
                time.sleep(0.4)
            except Exception as e:
                print('  audio failed', sid, e); failed += 1; continue
        out.append({'id': sid, 'level': lv, 'ja': jpn[sid].strip(), 'vi': vi_of.get(sid, ''),
                    'audio': f'/audio/tatoeba/{sid}.mp3', 'author': a['author'], 'license': a['license'],
                    'attribution': a['attribution'] or f'https://tatoeba.org/user/profile/{a["author"]}',
                    'source': f'https://tatoeba.org/sentences/show/{sid}'})
    json.dump(out, open('scripts/tatoeba/selected.json', 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    print('saved', len(out), 'clips;', failed, 'failed;', collections.Counter(x['level'] for x in out),
          collections.Counter(x['license'] for x in out), 'with vi:', sum(1 for x in out if x['vi']))
    if not out: sys.exit('nothing selected')


if __name__ == '__main__':
    main()
