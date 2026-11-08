"""Cut real JLPT recordings into sentences for Nghe chép.

For each recording with a line-by-line script, ffmpeg's silencedetect gives the pauses; a small dynamic
program picks one pause between every two script lines so each line's length matches its expected
reading time. Lessons whose cut does not fit (a line far too short or too long) are left out.

Run: python3 scripts/align-dictation-audio.py  ->  scripts/dictation-audio.json
"""
import json, math, re, subprocess

SRC = 'src/data/realExamsN4_Official2018.ts'
# Fixes to the automatic transcripts: misheard words, and spoken intros the transcript left out.
FIXES = {
    '/audio/n4_2018_p2_q4.mp3': [('今月発火金曜日', '今月二十日金曜日'), ('毎週目曜', '毎週月曜')],
}
PREPEND = {
    '/audio/n4_2018_p2_q7.mp3': ['男の人と女の人が話しています。', '男の人は、どうして東公園がいいと言っていますか?'],
}
NUMBER_LINE = re.compile(r'^([一二三四五六七八九十0-9]+番|[0-9]+)$')


def weight(text):
    if NUMBER_LINE.match(text): return 2.5
    """Rough speaking time of a line: kanji take ~2 morae, kana 1, punctuation a short pause."""
    w = 0.0
    for ch in text:
        if re.match(r'[㐀-鿿々]', ch): w += 1.9
        elif re.match(r'[ぁ-んァ-ヶー]', ch): w += 1.0
        elif ch in '、。？?!！': w += 0.8
        elif ch.isdigit(): w += 1.5
    return max(w, 1.0)


def silences(path, noise='-35dB', min_d=0.22):
    out = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-af', f'silencedetect=noise={noise}:d={min_d}', '-f', 'null', '-'],
                         capture_output=True, text=True).stderr
    dur = re.search(r'Duration: (\d+):(\d+):([\d.]+)', out)
    total = int(dur.group(1)) * 3600 + int(dur.group(2)) * 60 + float(dur.group(3))
    starts = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', out)]
    ends = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', out)]
    if len(ends) < len(starts): ends.append(total)
    return total, list(zip(starts, ends))


def align(lines, total, sil):
    # Speech runs from the end of the leading silence to the start of the trailing one.
    speech_start = sil[0][1] if sil and sil[0][0] < 0.3 else 0.0
    speech_end = sil[-1][0] if sil and sil[-1][1] > total - 0.3 else total
    inner = [s for s in sil if s[0] > speech_start + 0.2 and s[1] < speech_end - 0.2]
    n, m = len(lines), len(inner)
    if m < n - 1: return None
    w = [weight(l) for l in lines]
    per = (speech_end - speech_start - sum(e - s for s, e in inner) * 0.5) / sum(w)
    exp = [x * per for x in w]

    def seg_cost(i, a, b):
        # line i from boundary a (time) to b (time)
        d = b - a
        return ((d - exp[i]) / (exp[i] + 0.8)) ** 2

    bound_start = [speech_start] + [e for s, e in inner]  # speech resumes after pause k
    bound_end = [s for s, e in inner] + [speech_end]      # speech stops at pause k
    bonus = [0.35 * math.log1p((e - s) * 3) for s, e in inner]
    INF = float('inf')
    # dp[i][k]: lines 0..i placed, line i ends at pause k (k in 0..m-1), or k == m for the end.
    dp = [[INF] * (m + 1) for _ in range(n)]
    back = [[-1] * (m + 1) for _ in range(n)]
    for k in range(m + 1):
        if n == 1 and k != m: continue
        dp[0][k] = seg_cost(0, speech_start, bound_end[k]) - (bonus[k] if k < m else 0)
    for i in range(1, n):
        for k in range(i, m + 1):
            if i == n - 1 and k != m: continue
            if i < n - 1 and k == m: continue
            best, arg = INF, -1
            for j in range(i - 1, k):
                if dp[i - 1][j] == INF: continue
                c = dp[i - 1][j] + seg_cost(i, bound_start[j + 1], bound_end[k]) - (bonus[k] if k < m else 0)
                if c < best: best, arg = c, j
            dp[i][k], back[i][k] = best, arg
    if dp[n - 1][m] == INF: return None
    cuts, k = [], m
    for i in range(n - 1, 0, -1):
        k = back[i][k]; cuts.append(k)
    cuts.reverse()
    times = []
    for i in range(n):
        a = speech_start if i == 0 else bound_start[cuts[i - 1] + 1]
        b = speech_end if i == n - 1 else bound_end[cuts[i]]
        times.append((round(max(0, a - 0.12), 2), round(min(total, b + 0.18), 2)))
    ratios = [(b - a) / e for (a, b), e in zip(times, exp)]
    return times, ratios


def main():
    src = open(SRC, encoding='utf8').read()
    items = re.findall(r'"id": "([^"]+)"[^{}]*?"audioUrl": "(/audio/n4_2018_p[12]_q\d+\.mp3)",\s*"audioScript": "((?:[^"\\]|\\.)*)"', src)
    lessons, skipped = [], []
    for qid, url, script in items:
        text = json.loads('"' + script + '"')
        for a, b in FIXES.get(url, []): text = text.replace(a, b)
        lines = PREPEND.get(url, []) + [l.strip() for l in text.split('\n')[1:] if l.strip()]
        # Number lines (一番) are spoken, so they take part in the cut, then are dropped from the lesson.
        # Try a few pause detectors; keep the first cut where every line has a believable length.
        found, why = None, 'not enough pauses'
        for noise, min_d in (('-35dB', 0.22), ('-30dB', 0.18), ('-40dB', 0.25), ('-28dB', 0.15)):
            total, sil = silences('public' + url, noise, min_d)
            res = align(lines, total, sil)
            if not res: continue
            times, ratios = res
            bad = [round(r, 2) for r in ratios if r < 0.45 or r > 2.0]
            if not bad: found = times; break
            why = f'line length off {bad}'
        if not found: skipped.append((url, why)); continue
        times = found
        kept = [(l, t) for l, t in zip(lines, times) if not NUMBER_LINE.match(l)]
        lessons.append({'id': qid, 'audio': url, 'lines': [{'ja': l, 't': list(t)} for l, t in kept]})
    json.dump(lessons, open('scripts/dictation-audio.json', 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    print(len(lessons), 'aligned;', len(skipped), 'skipped')
    for s in skipped: print('  skip', *s)


if __name__ == '__main__':
    main()
