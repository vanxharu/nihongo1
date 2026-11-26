"""One-off quality pass over src/data/readingExams.json (Đọc hiểu).

Fixes OCR/typing errors, removes editor notes ("原本", "PDF 37", "自動採点用に変換"…) that leaked into
titles, instructions, passages, questions and explanations, removes a line that gave answers away,
rewrites explanations that were only a page reference, and turns English vocabulary glosses into
Japanese-only entries (the Vietnamese gloss is already in `vi`).
Furigana (f, qF, optionsF, introF) is regenerated afterwards by scripts/refuriganaReading.mts.
"""
import json
import re

P = 'src/data/readingExams.json'
d = json.load(open(P, encoding='utf8'))
ex = {e['id']: e for e in d}


def lines(eid):
    return [l for p in ex[eid]['parts'] for it in p['items'] for l in it['lines']]


def questions(eid):
    return [q for p in ex[eid]['parts'] for it in p['items'] for q in it['questions']]


def q(eid, n):
    return next(x for x in questions(eid) if x['n'] == n)


def replace_text(eid, old, new):
    """Replace in every Japanese text field of an exam; fails loudly if nothing matched."""
    hit = 0
    for p in ex[eid]['parts']:
        for it in p['items']:
            if old in it.get('intro', ''):
                it['intro'] = it['intro'].replace(old, new); hit += 1
            for l in it['lines']:
                if old in l['jp']:
                    l['jp'] = l['jp'].replace(old, new); hit += 1
            for x in it['questions']:
                if old in x['q']:
                    x['q'] = x['q'].replace(old, new); hit += 1
                for i, o in enumerate(x['options']):
                    if old in o:
                        x['options'][i] = o.replace(old, new); hit += 1
    assert hit, (eid, old)


# ── 1. Typos and OCR errors ────────────────────────────────────────────────
for eid, old, new in [
    ('n4-blog', 'パーティーをしますす。', 'パーティーをします。'),
    ('n4-blog', 'その本やに', 'その本屋に'),
    ('n4-blog', '本屋やを作りたかった', '本屋を作りたかった'),
    ('n4-blog', '紙を五あげました', '紙を五枚あげました'),
    ('n4-blog', '全部の小野を着あった場所に置くのです', '全部のものを決まった場所に置くのです'),
    ('n4-blog', 'この文章を聞いた人', 'この文章を書いた人'),
    ('n4-kosei', '会社、「工場では', '会社は、「工場では'),
    ('n4-kosei', 'おぜい', 'おおぜい'),
    ('n4-kosei', '動いだり', '動いたり'),
    ('n4-kosei', '今はきれい川', '今はきれいな川'),
    ('n4-kosei', '川の水をきれいにして約束', '川の水をきれいにして戻す約束'),
    ('minna-topikku-46', '名前とりうちを聞きました', '名前とうちを聞きました'),
]:
    replace_text(eid, old, new)

# Lines split in the middle of a sentence: 「恋人の日」 / と呼ばれる日です。
for eid in ['n4-blog']:
    for p in ex[eid]['parts']:
        for it in p['items']:
            out = []
            for l in it['lines']:
                if out and re.match(r'^と(呼ばれる|言って)', l['jp']):
                    out[-1]['jp'] += l['jp']
                    out[-1]['vi'] = (out[-1]['vi'] + ' ' + l['vi']).strip()
                else:
                    out.append(l)
            it['lines'] = out

# 第26課: an interviewer question was garbled into the astronaut's answer.
ls = ex['minna-topikku-26']['parts'][0]['items'][0]['lines']
i = next(k for k, l in enumerate(ls) if '一緒に寝たんですが' in l['jp'])
ls[i:i + 1] = [
    {'jp': 'でも、トイレはドアがありますから、一人になることができます。', 'f': '', 'vi': ''},
    {'jp': '――聞いたんですが、宇宙で生活すると、背が高くなるんですか。', 'f': '', 'vi': ''},
]

# 第27課: OCR merged two sentences into nonsense.
ls = ex['minna-topikku-27']['parts'][0]['items'][0]['lines']
i = next(k for k, l in enumerate(ls) if l['jp'].startswith('映画や漫画では忍者は'))
ls[i]['jp'] = ('映画や漫画では、忍者は空を飛んだり、水の上を歩いたりする。でも、実際は普通の人だった。'
               'ただ、とても速く動いたり、いろいろな道具を使ったりした。そして、普通の人ができないことができたのだ。')
q('minna-topikku-27', 3)['exp'] = '空を飛んだり水の上を歩いたりするのは映画や漫画の中の忍者です。実際は普通の人でした。'

# ── 2. Editor notes inside passages ────────────────────────────────────────
NOTE_LINES = {
    'minna-topikku-32': {
        '科学技術の世紀：': '科学技術の世紀：ラジオ放送、飛行機、安い自動車、テレビ放送（1928年）、コンピューター（1946年）。',
        '宇宙の世紀：': '宇宙の世紀：宇宙飛行士ガガーリンが宇宙へ（1961年）。宇宙船「アポロ11号」が月へ（1969年）。国際宇宙ステーション（1998年～）。',
        'アジア・アフリカ独立の世紀：': 'アジア・アフリカ独立の世紀：1999年の独立国はアジア38、アフリカ53。',
    },
    'minna-topikku-40': {
        '1. 朝起きたら': '1. 朝起きたら、すぐ、冷たい水をコップ1杯飲む。胃と腸が動き始める。',
        '2. 音楽を聞きながら': '2. 音楽を聞きながら食事する。楽しい音楽を聞くと、気分がよくなる。',
        '3. 毎日鏡を見て': '3. 毎日鏡を見て笑う。笑うと、気分が明るくなる。',
        '4. 大股で歩く': '4. 大股で歩く。足の筋肉が強くなる。歩幅は背の高さ×0.4cmぐらいがいい。',
        '5. 寝るまえに': '5. 寝るまえに、足の裏を5分マッサージする。',
    },
    'minna-topikku-42': {
        '原本の図は、三つの流れ': 'どの流れも、最後は「地球から人がいなくなる！」になる。',
    },
    'minna-topikku-43': {
        'インドネシアに1950年代には': 'インドネシアに1950年代には80万匹もいたオランウータンが、今2万匹になっている。（2000年2月3日の新聞記事）',
        '同じページの地図には': '地図には、世界の絶滅しそうな動物として、オランウータン、アムールトラ、ガラパゴスゾウガメ、スミレコンゴウ、クロサイ、アイアイ、インドガビアル、クロアシイタチが紹介されている。',
    },
}
DROP_LINES = {
    'minna-topikku-40': ['原本の区分：'],
    'minna-topikku-42': ['原本の自己評価区分：'],
    'minna-topikku-46': ['俳句の季語：'],  # gave away the answers of the four haiku questions
}
for eid, rules in NOTE_LINES.items():
    for start, text in rules.items():
        l = next(l for l in lines(eid) if l['jp'].startswith(start))
        l['jp'] = text
for eid, starts in DROP_LINES.items():
    for p in ex[eid]['parts']:
        for it in p['items']:
            it['lines'] = [l for l in it['lines'] if not any(l['jp'].startswith(s) for s in starts)]

# ── 3. Questions that mention the source book or a picture we do not show ──
for x in [x for e in d for x in questions(e['id'])]:
    x['q'] = (x['q'].replace('原本の年表では、', '年表では、').replace('原本のグラフで、', 'グラフで、')
              .replace('原本のグラフでは、', 'グラフでは、').replace('原本の資料では、', '資料では、')
              .replace('原本の生活習慣で、', 'この習慣で、').replace('原本の広告', '広告')
              .replace('（原本の図）', '').replace('（原本資料）', '').replace('原文の外国語一覧', '本文の外国語の中')
              .replace('原本の2000年の記事で、', '2000年の記事で、').replace('原本に載っているカレーの商品', '資料に出てくるカレーの商品')
              .replace('原本の', ''))
    assert '原本' not in x['q'], x['q']

ok = q('minna-topikku-44', 9)
ok['q'] = 'お好み焼きを作るとき、最初にすることは何ですか。'
ok['options'] = ['小麦粉に、水と卵と塩を入れて混ぜる', 'フライパンを熱くして、油を塗る', 'ソースをつけて、かつおぶしを載せる']
ok['answer'] = 0

# ── 4. Explanations: drop page references and internal notes, rewrite the empty ones ──
META = re.compile(r'PDF|原本|巻末|以前のデータ|公式解答|印刷|書籍では')
EXP = {
    ('minna-topikku-28', 5): '中村さんは「安いし、それにメニューを見ると、料理のカロリーがわかる」と言っています。',
    ('minna-topikku-28', 6): '岡本さんは「おいしいし、静かだし、サービスもいい」と言っています。',
    ('minna-topikku-28', 7): 'チャンさんは「メニューも多いし、あまり高くない」と言っています。',
    ('minna-topikku-28', 8): '元太君は「僕は嫌いなおかずは友達にあげます」と言っています。',
    ('minna-topikku-34', 7): '人の前や間を歩くときは、手を立てて上げたり下げたりします（「ちょっとすみません」）。',
    ('minna-topikku-34', 8): '人を呼ぶとき、日本人は手のひらを下に向けて振ります。',
    ('minna-topikku-34', 9): '手を顔の前で横に振ると「わかりません」「できません」という意味です。',
    ('minna-topikku-35', 1): '飲み物の販売機がいちばん多く、265万台あります。',
    ('minna-topikku-35', 2): '2番目はサービスをする自動販売機で、123万台です。',
    ('minna-topikku-35', 3): '3番目はたばこの販売機で、53万台です。',
    ('minna-topikku-35', 4): '4番目は食べ物の販売機で、17万台です。',
    ('minna-topikku-35', 5): '切符の販売機は4万台です。',
    ('minna-topikku-35', 6): '全部で554万台なので、554－265－123－53－17－4＝92万台です。',
    ('minna-topikku-35', 7): '熱くて甘いコーヒーは、まず①「あつい・コーヒー」を押し、次に⑩「さとう多い」を押します。',
    ('minna-topikku-35', 8): '冷たいコーヒー（⑤）を選んでから、⑭「こおりなし」を押します。',
    ('minna-topikku-35', 11): '砂糖を多くするボタンは⑩「さとう多い」です。',
    ('minna-topikku-37', 5): '金栗は「長い試合でした」と言って、55年まえのストックホルム大会を思い出しています。',
    ('minna-topikku-37', 6): 'マラソンの日はとても暑くて、走っていてだんだん気分が悪くなりました。',
    ('minna-topikku-37', 7): '倒れたあと、近くに住んでいた親切な人に助けられて、その人のうちに泊まりました。',
    ('minna-topikku-37', 8): '捜していた人はみんな、金栗を見てとても喜んでくれました。',
    ('minna-topikku-37', 9): 'みんな喜んでくれましたが、金栗は恥ずかしかったのです。',
    ('minna-topikku-38', 1): '男の人も女の人も、いちばん多いのは今までにした恥ずかしいことでした。',
    ('minna-topikku-38', 2): '男の人は2番目が借りたお金、3番目が悪い政治家です。',
    ('minna-topikku-38', 3): '女の人も、いちばん消したいのは恥ずかしいことです。',
    ('minna-topikku-38', 4): '女の人の2番目は顔にあるにきびやしみです。',
    ('minna-topikku-38', 5): '子どもは1番が学校の成績、2番目が入学試験です。',
    ('minna-topikku-38', 11): '4位の「禁煙の場所でたばこを吸う」は6.6%です。',
    ('minna-topikku-39', 1): 'タイタニックは氷山にぶつかって沈みました。',
    ('minna-topikku-39', 2): '楽団の人は最後まで音楽を演奏しました。',
    ('minna-topikku-39', 3): '助けられた705人の中に日本人の男の人が1人いました。',
    ('minna-topikku-39', 4): 'ボートが十分になかったので、705人しか助けられませんでした。',
    ('minna-topikku-39', 5): 'タイタニックは北の冷たい海の底に沈みました。',
    ('minna-topikku-39', 6): '乗っていた人は2,212人（お客さん1,320人、船で働いていた人892人）です。',
    ('minna-topikku-39', 7): '船で働いていた人は892人です。',
    ('minna-topikku-39', 8): '助けられた人は705人で、全乗船者の32%です。',
    ('minna-topikku-39', 9): '一等のお客さんは62%が助けられました。',
    ('minna-topikku-39', 10): '資料では、助けられた女の人の割合は74%です。',
    ('minna-topikku-40', 5): '1番は「朝起きたら、すぐ、冷たい水をコップ1杯飲む」です。',
    ('minna-topikku-40', 6): '3番は「毎日鏡を見て笑う」です。',
    ('minna-topikku-40', 7): '5番は「寝るまえに、足の裏を5分マッサージする」です。',
    ('minna-topikku-42', 1): '牛や羊や豚、鶏などは世界の人口の3倍もいます。',
    ('minna-topikku-42', 2): '牛や羊の草地を作るために、世界中の森の木が切られています。',
    ('minna-topikku-42', 4): '肉を作るのに、水やエネルギーをたくさん使います。',
    ('minna-topikku-42', 5): '人が食べられる麦やとうもろこしを動物のえさにたくさん使うので、食べる物がない人たちがいます。',
    ('minna-topikku-42', 8): '何でも燃やすと、ダイオキシンが出ます。',
    ('minna-topikku-42', 9): 'エネルギーをたくさん使うと、二酸化炭素が増えて、地球が暖かくなります。',
    ('minna-topikku-42', 10): '古い電気製品を壊すと、フロンガスが出て、オゾン層が壊れます。',
    ('minna-topikku-43', 10): '新聞記事に「日本からインドネシアへ返された4匹の赤ちゃん」とあります。',
    ('minna-topikku-44', 6): '1960年から1970年の間に、生産量は3倍以上になりました。',
    ('minna-topikku-44', 7): '辛いスパイスを食べると体の温度が上がりますが、その後だんだん下がります。',
    ('minna-topikku-44', 8): '資料の「いろいろなカレー」にカレーヌードルがあります。',
    ('minna-topikku-44', 9): '1）小麦粉に、水と卵と塩を入れて混ぜる、が最初です。',
    ('minna-topikku-45', 1): '急に病気になったり、大きなけがをしたりしたら、すぐ119番に電話をかけます。',
    ('minna-topikku-45', 3): '大切なことの②は「名前と住所を言う」です。',
    ('minna-topikku-45', 5): '道に置かれた自転車は、通る人の邪魔になります。',
    ('minna-topikku-45', 6): '大声で騒いでいる人たちは、うるさいです。',
    ('minna-topikku-45', 7): '木から下に落ちそうなときは「落ちる！」と言います。',
    ('minna-topikku-45', 8): '車が壁に当たるときは「ぶつかる！」と言います。',
    ('minna-topikku-46', 5): '両親の顔を見て、大きな声で泣いてしまいました。',
    ('minna-topikku-46', 8): '本文に警官のことばはありませんが、両親は警官にしかられました。小さい子どもを一人にしたからだと考えられます。',
    ('minna-topikku-47', 7): '仕様に「ガソリン1リットルで走れる距離6.3km」とあります。',
    ('minna-topikku-47', 8): '仕様に「飛べる距離1440km」とあります。',
    ('minna-topikku-48', 6): '竹の中には小さな、かわいい女の子がいました。',
    ('minna-topikku-48', 7): 'かぐや姫は月から来た車に乗って、月へ帰りました。',
    ('minna-topikku-49', 1): '「1993年にさくら大学を卒業なさって」とあります。',
    ('minna-topikku-49', 2): '1993年に銀行に入られ、2年目にアメリカの大学に留学なさいました（1995年）。',
    ('minna-topikku-49', 3): '2050年が結婚50周年なので、結婚したのは2000年です。',
    ('minna-topikku-49', 6): '2050年は結婚50周年のお祝いです。',
    ('minna-topikku-49', 7): '1971年生まれで2018年に退職したので、47歳です。',
    ('minna-topikku-49', 9): '葬儀のスピーチに「去年先にいかれた奥様」とあるので、花子さんが先に亡くなりました。',
}
for e in d:
    for x in questions(e['id']):
        key = (e['id'], x['n'])
        if key in EXP:
            x['exp'] = EXP[key]
        elif META.search(x['exp']):
            kept = [s for s in re.split(r'(?<=[。．])', x['exp']) if s.strip() and not META.search(s)]
            assert kept, key
            x['exp'] = ''.join(kept)
        assert not META.search(x['exp']), (key, x['exp'])

# ── 5. Titles and instructions written for learners, not editors ───────────
OX = '本文を読んで、正しいものには〇、正しくないものには×を選んでください。'
ASK = '文章を読んで、質問に答えてください。'
SPECIAL = {
    ('minna-topikku-28', 0): '昼ごはんについての話を読んで、場所と理由を選んでください。',
    ('minna-topikku-30', 1): 'A～Eの書き置きを読んで、だれがだれに書いたか選んでください。',
    ('minna-topikku-31', 2): '表を見て、質問に答えてください。',
    ('minna-topikku-32', 0): '100年まえの「予想1～7」を読んで、今のどんなものに近いか選んでください。',
    ('minna-topikku-32', 1): '年表とグラフを読んで、質問に答えてください。',
    ('minna-topikku-33', 1): '5人の話を読んで、その人に合うことばをA～Eから選んでください。',
    ('minna-topikku-38', 2): 'なぞなぞの答えを選んでください。',
    ('minna-topikku-39', 1): '資料を見て、質問に答えてください。',
    ('minna-topikku-39', 2): '映画の感想を読んで、（a）～（e）に合うことばを選んでください。',
    ('minna-topikku-40', 2): 'あなたに当てはまるものはいくつありますか。数えてみましょう。',
    ('minna-topikku-42', 2): 'あなたはいくつしていますか。数えてみましょう。',
    ('minna-topikku-45', 1): '話を読んで、場面に合うことばを選んでください。',
    ('minna-topikku-46', 1): '俳句を読んで、季節を選んでください。',
    ('minna-topikku-49', 1): 'あいさつ状を読んで、いつ、どんなときに書くか選んでください。',
    ('minna-topikku-50', 1): '4人の話を読んで、だれか選んでください。',
}
for e in d:
    for pi, p in enumerate(e['parts']):
        p['title'] = re.sub(r'\s*[（(]PDF[^）)]*[）)]', '', p['title']).replace('付録語彙：', '語彙：')
        if '語彙' in p['title']:
            p['instruction'] = 'この課の大切なことばです。「Xem bản dịch」で意味を確認しましょう。'
            for it in p['items']:
                for l in it['lines']:
                    l['jp'] = re.split(r'\s+—\s+', l['jp'])[0]  # "宇宙 — space, universe" → "宇宙" (Vietnamese is in vi)
            continue
        if (e['id'], pi) in SPECIAL:
            p['instruction'] = SPECIAL[(e['id'], pi)]
        elif re.search(r'PDF|原本|書籍|変換|収録|自動採点|印刷|置き換', p['instruction']):
            qs = [x for it in p['items'] for x in it['questions']]
            p['instruction'] = OX if qs and all(x['options'][0].startswith('〇') for x in qs) else ASK
        assert not re.search(r'PDF|原本', p['title'] + p['instruction']), (e['id'], pi)

open(P, 'w', encoding='utf8').write(json.dumps(d, ensure_ascii=False))
print('ok')
