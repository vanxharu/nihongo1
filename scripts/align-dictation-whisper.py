"""Cut the official N4 sample recordings (2018 and 2012) into script lines using Whisper word timestamps.

scripts/voices/whisper/<file>.json (from scripts/voices/whisper.py) gives each recognised word with its
time. The script text and the recognised text are matched character by character (difflib), so every
script line gets the time of its first and last matched characters; the cut is then moved into the
nearest pause. A lesson is kept only if every line was clearly found in the recording.

Run: python3 scripts/align-dictation-whisper.py  ->  scripts/dictation-audio.json
"""
import difflib, json, re, subprocess, sys

sys.path.insert(0, 'scripts')
SRC = 'src/data/realExamsN4_Official2018.ts'
NUMBER_LINE = re.compile(r'^([一二三四五六七八九十0-9]+番|[0-9]+)$')
FIXES = {'/audio/n4_2018_p2_q4.mp3': [('今月発火金曜日', '今月二十日金曜日'), ('毎週目曜', '毎週月曜')]}
# Recordings cut before the question is repeated at the end.
ENDS_EARLY = {'/audio/n4_2018_p1_q3.mp3'}
# Scripts whose automatic transcript dropped or misheard lines, rewritten from the Whisper transcript.
OVERRIDES = {
    '/audio/n4_2018_p1_q4.mp3': '''4番
日本語学校で事務所の人と男の学生が話しています。
男の学生は何を書きますか?
キムさん、こんにちは。どうしましたか?
あの、先週引っ越しをしたんですが。
そうですか。じゃあ、この紙に名前と新しい住所と電話番号を書いてください。
はい。あの、電話番号も書かなければなりませんか?
変わったのは住所だけです。
じゃあ、電話番号はいいです。
それから、クラスは来週新しいクラスに変わりますから、書かないでください。
はい。
男の学生は何を書きますか?''',
    '/audio/n4_2018_p1_q8.mp3': '''8番
町の体育館で男の人と受付の人が話しています。
男の人は来週の日曜日、体育館に何を持ってこなければなりませんか?
すみません。来週の日曜日、体育館で卓球がしたいんですが。
はい。
卓球は一人2時間300円ですが、何時間しますか?
2時間です。
では、こちらに名前と、利用時間のところに2時間と書いてください。
あの、お金は今日払いますか?
あ、利用するときお願いします。
はい。
それから、卓球をするとき、体育館で履く靴が必要です。
卓球の道具はこちらにありますので、自由に使ってください。
はい、ありがとうございます。
男の人は来週の日曜日、体育館に何を持ってこなければなりませんか?''',
    '/audio/n4_2018_p1_q1.mp3': '''1番
本屋で店の人と女の人が話しています。
店の人は何を使って絵本を包みますか?
いらっしゃいませ。
この絵本をください。贈り物なので、きれいに包んでくれませんか?
はい。包む紙は2種類あります。
こちらの船の絵と花の絵と、どちらがいいでしょうか?
船の絵がいいです。リボンもつけてください。
はい。細いのと太いのがありますが、どちらにしますか?
そうですね。細いのにします。
わかりました。では、少しお待ちください。
店の人は何を使って絵本を包みますか?''',
    '/audio/n4_2018_p1_q6.mp3': '''6番
コンビニで男の店員と女の店員が話しています。
女の店員はこれから何をしなければなりませんか?
田中さん、ご苦労さま。田中さんの仕事は3時までだから、そろそろ終わりだね。
店の中の掃除は終わった?
はい。
店の前は昼に掃除したから、まだきれいだね。
じゃあ、最後にゴミ箱のゴミを店の裏に持っていって。
ゴミを置いておくところはわかる?
はい。
あの、すみません。まだ窓の掃除が終わっていないんです。
それは僕がやるからいいよ。
じゃあ、今頼んだことをやってから帰ってね。
女の店員はこれから何をしなければなりませんか?''',
    '/audio/n4_2018_p2_q1.mp3': '''一番
男の人と女の人が話しています。
女の人は昨日、友達と一緒に何をしたと言っていますか?
昨日はいい天気でしたね。どこかに出かけましたか?
友達と海の近くの店に行って、食事をしました。
学生のとき、よく一緒に山に登っていた友達なんですが、久しぶりに会ったんです。
じゃあ、話すことがたくさんあったでしょう。
ええ。今度また二人で山に登ることにしました。
昨日は暑かったから、海で泳いだんですか?
泳いだり、海岸を散歩したりしたかったんですけど、
友達に用事ができてしまって、食事のあとすぐに帰りました。
残念でしたね。
女の人は昨日、友達と一緒に何をしたと言っていますか?''',
}
KEEP = re.compile(r'[぀-ヿ㐀-鿿々0-9０-９A-Za-z]')


def norm(s):
    out = []
    for ch in s:
        if not KEEP.match(ch): continue
        o = ord(ch)
        if 0x30A1 <= o <= 0x30F6: ch = chr(o - 0x60)  # katakana -> hiragana
        out.append(ch)
    return out


def pauses(path):
    err = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-af', 'silencedetect=noise=-35dB:d=0.2', '-f', 'null', '-'], capture_output=True, text=True).stderr
    starts = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', err)]
    ends = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', err)]
    return list(zip(starts, ends))


def snap(t, sil, side):
    """Move a start into the end of a pause just before it, an end into the start of a pause just after."""
    best = None
    for s, e in sil:
        edge = e if side == 'start' else s
        if abs(edge - t) <= 0.7 and (best is None or abs(edge - t) < abs(best - t)): best = edge
    return best if best is not None else t


def align(lines, words, sil):
    sil = [x for x in sil]
    wchars, wtimes = [], []
    for start, end, w in words:
        cs = norm(w)
        for k, c in enumerate(cs):
            wchars.append(c)
            wtimes.append(start + (end - start) * k / max(1, len(cs)))
    schars, owner = [], []
    for i, l in enumerate(lines):
        for c in norm(l): schars.append(c); owner.append(i)
    sm = difflib.SequenceMatcher(None, schars, wchars, autojunk=False)
    hit = {}
    for a, b, n in sm.get_matching_blocks():
        for k in range(n): hit[a + k] = wtimes[b + k]
    spans = []
    for i, l in enumerate(lines):
        idx = [k for k, o in enumerate(owner) if o == i]
        found = [hit[k] for k in idx if k in hit]
        # Number lines (一番 / 1番) are dropped from the lesson, so they never block it.
        if NUMBER_LINE.match(l) or (idx and len(found) >= max(1, 0.5 * len(idx))): spans.append([min(found), max(found)] if found else None)
        else: spans.append(None)
    # A line Whisper skipped (a repeated question, a short "うーん") takes the speech between its neighbours.
    speech_end = sil[-1][0] if sil else (words[-1][1] if words else 0)
    for i, sp in enumerate(spans):
        if sp is not None: continue
        prev_end = next((spans[j][1] for j in range(i - 1, -1, -1) if spans[j]), 0.0)
        next_start = next((spans[j][0] for j in range(i + 1, len(spans)) if spans[j]), speech_end)
        a = next((e for s0, e in sil if s0 >= prev_end - 0.05 and e < next_start), prev_end)
        b = next((s0 for s0, e in reversed(sil) if s0 > a and s0 <= next_start + 0.05), next_start)
        expected = 0.13 * len(norm(lines[i])) + 0.3
        if not (0.3 * expected <= b - a <= 3 * expected):
            print('   gap line off', lines[i], round(b - a, 2), round(expected, 2)); return None
        spans[i] = [a, b]
    times = []
    for i, (a, b) in enumerate(spans):
        a = snap(a - 0.05, sil, 'start'); b = snap(b + 0.3, sil, 'end')
        times.append([round(max(0, a - 0.1), 2), round(b + 0.15, 2)])
    for i in range(1, len(times)):  # no overlap between neighbours
        if times[i][0] < times[i - 1][1]:
            mid = round((times[i][0] + times[i - 1][1]) / 2, 2)
            times[i - 1][1] = mid; times[i][0] = mid
    if any(b - a < 0.25 for a, b in times):
        print('   too short', [l for l, (a, b) in zip(lines, times) if b - a < 0.25]); return None
    return times


# (exam file, recordings): the 2018 sample (problems 1-2) and the 2012 sample (all four problems).
SOURCES = [(SRC, r'n4_2018_p[12]_q\d+'), ('src/data/realExamsN4_Official2012.ts', r'n4_2012_p\d_q\d+')]
# Spans checked against the pause map by hand where Whisper squeezed an unscripted read-out into a line.
TRIM = {'/audio/n4_2012_p2_q2.mp3': {'先輩、相談したいこと': (41.36, None), 'はい。お願いします。じゃ': (None, 80.62)}}
LABEL = re.compile(r'^([ＭＦMF])[：:]\s*')


def main():
    lessons, skipped = [], []
    for path, pattern in SOURCES:
        src = open(path, encoding='utf8').read()
        items = re.findall(r'"id": "([^"]+)"[^{}]*?"audioUrl": "(/audio/' + pattern + r'\.mp3)",\s*"audioScript": "((?:[^"\\]|\\.)*)"', src)
        for qid, url, script in items:
            text = json.loads('"' + script + '"')
            for a, b in FIXES.get(url, []): text = text.replace(a, b)
            lines = [l.strip() for l in text.split('\n')[1:] if l.strip()]
            if url in OVERRIDES: lines = OVERRIDES[url].split('\n')
            if url in ENDS_EARLY: lines = lines[:-1]
            # 2012 scripts mark speakers (Ｍ：/Ｆ：); the label is not spoken, so it is kept apart from the text.
            who = [{'Ｍ': '男', 'M': '男', 'Ｆ': '女', 'F': '女'}[m.group(1)] if (m := LABEL.match(l)) else '' for l in lines]
            lines = [re.sub(r'(?<=[0-9０-９]) (?=\S)', '', LABEL.sub('', l)) for l in lines]
            # Spoken answer choices (２．… ３．…) are said by the speaker of choice １.
            for i in range(1, len(lines)):
                if not who[i] and re.match(r'^[2-4２-４][．.]', lines[i]): who[i] = who[i - 1]
            name = url.split('/')[-1][:-4]
            words = [w for seg in json.load(open(f'scripts/voices/whisper/{name}.json', encoding='utf8')) for w in seg['words']]
            times = align(lines, words, pauses('public' + url))
            if not times: skipped.append(url); continue
            for prefix, (a, b) in TRIM.get(url, {}).items():
                i = next(i for i, l in enumerate(lines) if l.startswith(prefix))
                times[i] = [a if a is not None else times[i][0], b if b is not None else times[i][1]]
            kept = [(l, t, w) for l, t, w in zip(lines, times, who) if not NUMBER_LINE.match(l)]
            lessons.append({'id': qid, 'audio': url, 'lines': [{'ja': l, 't': t, **({'who': w} if w else {})} for l, t, w in kept]})
    json.dump(lessons, open('scripts/dictation-audio.json', 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    print(len(lessons), 'aligned; skipped', skipped)


if __name__ == '__main__':
    main()
