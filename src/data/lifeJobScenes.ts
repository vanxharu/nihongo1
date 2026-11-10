// "Sống ở Nhật" — các màn riêng của từng diện nghề (đào củ sen, nhà kính dâu, thủy sản, giàn giáo).
// `replaces`: thay màn chung cùng vị trí (màn chỉ hợp với nhà máy); `after`: chèn thêm sau màn đó.
// place 'factory' trong màn chung = "nơi làm" và được đổi sang nơi làm của diện (xem scenesFor).
import type { LifeChoice, LifeJob, LifeLine, LifeScene } from './lifeStory';

export type JobScene = LifeScene & { job: Exclude<LifeJob, 'kojo'>; replaces?: string; after?: string };

const L = (who: string, ja: string, vi: string): LifeLine => ({ who, ja, vi });
const ok = (ja: string, vi: string, note: string, k?: string[], reply?: LifeLine): LifeChoice => ({ ja, vi, ok: true, k, note, reply });
const no = (ja: string, vi: string, note: string, reply?: LifeLine): LifeChoice => ({ ja, vi, ok: false, note, reply });

/** Shared "report done → mistake found → apologise" scene, worded for each job. */
const houkoku = (job: JobScene['job'], place: LifeScene['place'], ask: string, done: string, doneVi: string, k: string[], found: string, foundVi: string, tip: string, tipVi: string): JobScene => ({
  id: `c2-houkoku-${job}`, job, replaces: 'c2-houkoku', chapter: 2, place, time: 'Ngày 3 · 14:00', title: 'Báo cáo và xin lỗi', goal: 'Báo xong việc, nhận lỗi khi làm sai.', reward: { ja: 15, trust: 10 },
  beats: [
    { lines: [L('yamamoto', ask, 'Nguyễn này, chỗ đó xong hết chưa?')],
      ask: { q: 'Bạn đã làm xong. Báo cáo lịch sự.', choices: [
        ok(`はい、${done}。{確認|かくにん}をお{願|ねが}いします。`, `Vâng, ${doneVi}. Nhờ anh kiểm tra giúp.`, 'Báo xong + 確認をお願いします: cấp trên sẽ rất hài lòng.', k, L('yamamoto', found, foundVi)),
        no('うん、{終|お}わった。', 'Ừ, xong rồi.', 'Nói với cấp trên nên dùng thể ます.'),
        no('たぶん{終|お}わりました。', 'Chắc là xong rồi.', 'Báo cáo phải chắc chắn; たぶん làm cấp trên lo.'),
      ] } },
    { lines: [L('yamamoto', '{次|つぎ}から{気|き}をつけてね。', 'Lần sau chú ý nhé.')],
      ask: { q: 'Nhận lỗi và hứa lần sau cẩn thận.', choices: [
        ok('{申|もう}し{訳|わけ}ありません。{次|つぎ}から{気|き}をつけます。', 'Tôi rất xin lỗi. Lần sau tôi sẽ chú ý.', '申し訳ありません là xin lỗi trang trọng, dùng trong công việc.', ['もうしわけありません', 'moushiwakearimasen'], L('yamamoto', tip, tipVi)),
        no('{私|わたし}のせいじゃないです。', 'Không phải lỗi của tôi.', 'Đổ lỗi làm mất uy tín ngay lập tức.'),
        no('ごめんね。', 'Xin lỗi nha.', 'ごめんね chỉ dùng với bạn bè.'),
      ] } },
  ],
});

/** Shared "a defect was found → own up → say the fix" scene. */
const furyo = (job: JobScene['job'], place: LifeScene['place'], found: string, foundVi: string, blame: string, blameVi: string, fix: string, fixVi: string, k: string[], fixNote: string, praise: string, praiseVi: string, lax: string, laxVi: string): JobScene => ({
  id: `c4-furyo-${job}`, job, replaces: 'c4-furyo', chapter: 4, place, time: 'Tháng 2 · 10:00', title: 'Lỡ làm hỏng hàng', goal: 'Xin lỗi đúng cách và nói cách khắc phục.', reward: { ja: 15, trust: 4 },
  beats: [
    { lines: [L('yamamoto', found, foundVi)],
      ask: { q: 'Là bạn làm. Nhận lỗi thế nào?', choices: [
        ok('{私|わたし}です。{申|もう}し{訳|わけ}ありません。', 'Là tôi ạ. Tôi thành thật xin lỗi.', 'Nhận lỗi ngay bằng 申し訳ありません giúp giữ uy tín.', ['もうしわけありません', 'moushiwakearimasen'], L('yamamoto', '{正直|しょうじき}でいい。{次|つぎ}はどうする？', 'Thành thật là tốt. Lần sau làm thế nào?')),
        no('{知|し}りません。', 'Tôi không biết.', 'Giấu lỗi bị coi là tệ hơn cả mắc lỗi.'),
        no(blame, blameVi, 'Đổ lỗi cho đồ vật khi chưa kiểm tra sẽ mất lòng tin.'),
      ] } },
    { lines: [],
      ask: { q: 'Nói cách khắc phục.', choices: [
        ok(fix, fixVi, fixNote, k, L('yamamoto', praise, praiseVi)),
        no('{次|つぎ}も{頑張|がんば}ります。', 'Lần sau tôi cũng sẽ cố gắng.', 'Quá chung chung, không nói sẽ làm gì khác.'),
        no(lax, laxVi, 'Xem nhẹ chất lượng là điều cấm kỵ ở chỗ làm Nhật.'),
      ] } },
  ],
});

/** Safety briefing: two rules, ask the meaning of a word, then one "what do you do if…" question. */
const anzen = (job: JobScene['job'], place: LifeScene['place'], title: string, rules: LifeLine[], word: string, wordKana: string, wordRomaji: string, meaning: string, meaningVi: string, refuse: string, refuseVi: string, q: LifeLine, qVi: string, good: LifeChoice, bad: LifeChoice[]): JobScene => ({
  id: `c2-anzen-${job}`, job, replaces: 'c2-anzen', chapter: 2, place, time: 'Ngày 3 · 09:00', title, goal: 'Hiểu quy định an toàn, hỏi khi không biết từ.', reward: { ja: 15, trust: 10 },
  beats: [
    { lines: rules,
      ask: { q: `Bạn không biết từ 「${word}」. Hỏi nghĩa thế nào?`, choices: [
        ok(`すみません、「${wordKana}」は{何|なん}ですか。`, `Xin lỗi, "${wordRomaji}" là gì ạ?`, 'Mẫu 「〜」は何ですか để hỏi nghĩa từ. Hiểu sai quy định an toàn rất nguy hiểm.', [`${wordKana}はなんですか`, `${wordRomaji}hanandesuka`], L('yamamoto', meaning, meaningVi)),
        no('はい。', 'Vâng.', 'Gật đầu khi chưa hiểu quy định an toàn là nguy hiểm nhất.'),
        no(refuse, refuseVi, 'Không được từ chối quy định an toàn.'),
      ] } },
    { lines: [q], ask: { q: qVi, choices: [good, ...bad] } },
  ],
});

export const JOB_SCENES: JobScene[] = [
  // ── Đào củ sen (レンコン農家) ──────────────────────────────────────────
  anzen('renkon', 'renkon', 'An toàn ở ruộng sen',
    [L('yamamoto', '{田|た}んぼに{入|はい}る{時|とき}は、{必|かなら}ず{胴長|どうなが}を{着|き}てください。', 'Khi xuống ruộng nhất định phải mặc quần lội ngực (胴長).'),
      L('yamamoto', '{水|みず}のホースは{強|つよ}いから、{人|ひと}に{向|む}けないでね。', 'Vòi nước rất mạnh, đừng chĩa vào người khác nhé.')],
    '胴長', 'どうなが', 'dounaga', 'これだよ。{胸|むね}まである{長靴|ながぐつ}だ。', 'Cái này này. Ủng dài đến tận ngực.', '{胴長|どうなが}はいりません。', 'Tôi không cần quần lội.',
    L('yamamoto', '{泥|どろ}で{足|あし}が{抜|ぬ}けなくなったら、どうする？', 'Nếu chân bị lún trong bùn không rút ra được thì làm sao?'), 'Bùn ruộng sen rất sâu: gọi người giúp, đừng cố một mình.',
    ok('{無理|むり}をしないで、すぐに{周|まわ}りの{人|ひと}を{呼|よ}びます。', 'Tôi không cố quá mà gọi ngay người xung quanh.', 'Cố tự rút chân dễ ngã xuống bùn lạnh. 無理をしない = đừng cố quá sức.', ['まわりのひとをよびます', 'yobimasu'], L('yamamoto', 'そうだ。{一人|ひとり}で{頑張|がんば}らないこと。', 'Đúng. Đừng cố một mình.')),
    [no('{自分|じぶん}で{何|なん}とかします。', 'Tôi tự xoay xở.', 'Ở ruộng sen, tự xoay xở khi bị lún là nguy hiểm.'), no('{休憩|きゅうけい}します。', 'Tôi nghỉ giải lao.', 'Đang bị kẹt thì không thể "nghỉ".')]),
  houkoku('renkon', 'renkon', 'グエンさん、この{列|れつ}、{全部|ぜんぶ}{掘|ほ}った？', '{全部|ぜんぶ}{掘|ほ}りました', 'đã đào hết rồi', ['ぜんぶほりました', 'zenbuhorimashita'],
    'どれどれ…あ、{泥|どろ}がついたまま{箱|はこ}に{入|い}れたね。', 'Để xem… À, cho vào thùng mà còn dính bùn rồi.', 'うん。{洗|あら}ってから{箱|はこ}に{入|い}れてね。', 'Ừ. Rửa xong rồi mới cho vào thùng nhé.'),
  furyo('renkon', 'renkon', 'このレンコン、{折|お}れてるぞ。{誰|だれ}が{掘|ほ}った？', 'Củ sen này gãy rồi. Ai đào thế?', 'ホースが{悪|わる}いです。', 'Tại cái vòi nước.',
    'これから、{水|みず}を{弱|よわ}くして、{手|て}で{泥|どろ}をよけてから{抜|ぬ}きます。', 'Từ giờ tôi sẽ vặn nhỏ nước, lấy tay gạt bùn ra rồi mới rút củ.', ['てでどろをよけてから', 'みずをよわくして'],
    'Củ sen gãy thì bùn lọt vào lỗ, không bán được. Nói cách làm cụ thể (対策).', 'そうだ。それなら{折|お}れない。', 'Đúng. Làm thế thì không gãy.', '{大丈夫|だいじょうぶ}です、{少|すこ}しだけですから。', 'Không sao, gãy chút thôi mà.'),
  {
    id: 'c6-renkon-nenmatsu', job: 'renkon', after: 'c6-matsuri', chapter: 6, place: 'renkon', npc: 'yamamoto', time: 'Tháng 12 · 06:30', title: 'Mùa cao điểm cuối năm', goal: 'Nhận lời đi làm sớm và hỏi cách chống rét.', reward: { ja: 15, trust: 8 },
    beats: [
      { lines: [L('yamamoto', '{年末|ねんまつ}はおせち{料理|りょうり}で、レンコンが{一番|いちばん}{売|う}れるんだ。', 'Cuối năm người ta làm món osechi nên củ sen bán chạy nhất.'),
        L('yamamoto', '{明日|あした}から{朝|あさ}{五時|ごじ}{集合|しゅうごう}だけど、{大丈夫|だいじょうぶ}？', 'Từ mai tập trung lúc 5 giờ sáng, được không?')],
        ask: { q: 'Đồng ý và hỏi nên chống rét thế nào.', choices: [
          ok('はい、{大丈夫|だいじょうぶ}です。{寒|さむ}さ{対策|たいさく}は{何|なに}をすればいいですか。', 'Vâng, được ạ. Chống rét thì tôi nên làm gì ạ?', 'Nhận lời + hỏi cách chuẩn bị: vừa hợp tác vừa chủ động. 〜すればいいですか = nên làm gì.', ['なにをすればいいですか', 'nanisurebaiidesuka'], L('yamamoto', '{胴長|どうなが}の{中|なか}に{厚着|あつぎ}して、{温|あたた}かい{飲|の}み{物|もの}を{持|も}ってきて。', 'Mặc thật dày bên trong quần lội, mang theo đồ uống nóng.')),
          no('{朝|あさ}は{苦手|にがて}なので、{無理|むり}です。', 'Tôi dậy sớm kém nên không được.', 'Mùa cao điểm cả trại cần người; từ chối vì lý do cá nhân nhỏ làm mất lòng tin.'),
          no('{五時|ごじ}は{夜|よる}ですよ。', '5 giờ là đêm mà.', 'Nói đùa kiểu này với cấp trên nghe như than phiền.'),
        ] } },
      { lines: [L('sato', 'レンコンって{穴|あな}が{開|あ}いてるでしょう？「{先|さき}が{見通|みとお}せる」から、{縁起|えんぎ}がいいんだよ。', 'Củ sen có lỗ đúng không? Vì "nhìn thấu được tương lai" nên là điềm lành đấy.')],
        ask: { q: 'Bạn không biết 「縁起がいい」. Hỏi nghĩa.', choices: [
          ok('「えんぎがいい」って、どういう{意味|いみ}ですか。', '"Engi ga ii" nghĩa là gì ạ?', '〜って、どういう意味ですか: hỏi nghĩa một cụm từ, tự nhiên hơn 〜は何ですか.', ['どういういみですか', 'douiuimidesuka'], L('sato', 'いいことがありそう、っていう{意味|いみ}だよ。', 'Nghĩa là có vẻ sẽ gặp điều tốt đấy.')),
          no('{穴|あな}があるのは{不良品|ふりょうひん}ですか。', 'Có lỗ là hàng lỗi à?', 'Lỗ là đặc điểm tự nhiên của củ sen, không phải hàng lỗi.'),
          no('へえ。', 'Hể.', 'Chỉ "hể" mà không hỏi lại thì không học thêm được gì.'),
        ] } },
    ],
  },

  // ── Nhà kính dâu tây (いちご農家) ──────────────────────────────────────
  anzen('ichigo', 'ichigo', 'Nóng trong nhà kính',
    [L('yamamoto', 'ハウスの{中|なか}は{暑|あつ}いから、{熱中症|ねっちゅうしょう}に{気|き}をつけてね。', 'Trong nhà kính nóng lắm, cẩn thận say nắng (熱中症) nhé.'),
      L('yamamoto', '{一時間|いちじかん}に{一回|いっかい}、{必|かなら}ず{水|みず}を{飲|の}んでください。', 'Mỗi tiếng nhất định phải uống nước một lần.')],
    '熱中症', 'ねっちゅうしょう', 'necchuushou', '{暑|あつ}さで{具合|ぐあい}が{悪|わる}くなることだよ。', 'Là bị mệt, choáng vì nóng đấy.', '{水|みず}はいりません。', 'Tôi không cần nước.',
    L('yamamoto', '{気分|きぶん}が{悪|わる}くなったら、どうする？', 'Nếu thấy khó chịu trong người thì làm sao?'), 'Thấy choáng vì nóng: dừng việc và báo ngay.',
    ok('すぐに{作業|さぎょう}を{止|や}めて、{班長|はんちょう}に{言|い}います。', 'Tôi dừng việc ngay và báo tổ trưởng.', 'Ở nhà kính, say nắng có thể rất nặng. Dừng và báo (報告) là đúng.', ['さぎょうをやめて', 'sagyouwoyamete'], L('yamamoto', 'そうだ。{我慢|がまん}しないでね。', 'Đúng. Đừng cố chịu nhé.')),
    [no('{我慢|がまん}して{続|つづ}けます。', 'Tôi cố chịu làm tiếp.', 'Cố chịu (我慢) khi say nắng rất nguy hiểm.'), no('{寝|ね}ます。', 'Tôi đi ngủ.', 'Phải báo cho người khác biết trước đã.')]),
  houkoku('ichigo', 'ichigo', 'グエンさん、この{列|れつ}、{全部|ぜんぶ}{摘|つ}んだ？', '{全部|ぜんぶ}{摘|つ}みました', 'đã hái hết rồi', ['ぜんぶつみました', 'zenbutsumimashita'],
    'どれどれ…あ、これ、まだ{白|しろ}いね。', 'Để xem… À, quả này còn trắng mà.', 'うん。{赤|あか}くなるまで{待|ま}とうね。', 'Ừ. Đợi đến khi đỏ hẳn nhé.'),
  furyo('ichigo', 'ichigo', 'このパック、いちごが{潰|つぶ}れてるぞ。{誰|だれ}が{詰|つ}めた？', 'Hộp này dâu bị dập rồi. Ai xếp thế?', 'いちごが{柔|やわ}らかいからです。', 'Tại dâu mềm quá.',
    'これから、ヘタを{持|も}って、そっと{並|なら}べます。', 'Từ giờ tôi sẽ cầm cuống, xếp thật nhẹ tay.', ['へたをもって', 'そっとならべます'],
    'Dâu chạm tay nhiều là thâm. ヘタ = cuống dâu; そっと = nhẹ nhàng.', 'いいね。いちごは{触|さわ}りすぎると{傷|いた}むからね。', 'Tốt. Dâu chạm vào nhiều là hỏng đấy.', '{見|み}えないから{大丈夫|だいじょうぶ}です。', 'Không nhìn thấy nên không sao.'),
  {
    id: 'c4-ichigo-gari', job: 'ichigo', after: 'c4-furyo-ichigo', chapter: 4, place: 'ichigo', npc: 'tonari', time: 'Tháng 2 · 10:30', title: 'Khách đến hái dâu (いちご狩り)', goal: 'Hướng dẫn khách lịch sự, giới thiệu quả ngon.', reward: { ja: 15, trust: 6 },
    beats: [
      { lines: [L('tonari', 'すみません、いちご{狩|が}りの{受付|うけつけ}はどこですか。', 'Xin lỗi, quầy đăng ký hái dâu ở đâu vậy?')],
        ask: { q: 'Chỉ đường cho khách thật lịch sự.', choices: [
          ok('{受付|うけつけ}はあちらです。ご{案内|あんない}します。', 'Quầy đăng ký ở đằng kia ạ. Tôi xin dẫn đường.', 'あちら lịch sự hơn あっち; ご案内します = khiêm nhường ngữ "tôi xin dẫn".', ['あちらです', 'goannaishimasu'], L('tonari', 'あら、グエンさん！ここで{働|はたら}いてたのね。', 'Ơ kìa, Nguyễn! Thì ra cháu làm ở đây.')),
          no('あっち。', 'Đằng kia.', 'Quá suồng sã với khách.'),
          no('{知|し}らないです。', 'Tôi không biết.', 'Làm ở đây thì phải biết chỉ chỗ cho khách.'),
        ] } },
      { lines: [L('tonari', 'どのいちごが{甘|あま}いの？', 'Quả dâu nào ngọt hả cháu?')],
        ask: { q: 'Giới thiệu: quả đỏ đến tận đầu là ngọt.', choices: [
          ok('{先|さき}まで{真|ま}っ{赤|か}なのが{甘|あま}いですよ。', 'Quả đỏ đến tận đầu là ngọt đấy ạ.', '真っ赤 = đỏ rực. 〜のが + tính từ: "cái mà… thì…".', ['まっかなのがあまいですよ', 'makkanoga'], L('tonari', 'ありがとう。さすがプロね！', 'Cảm ơn cháu. Đúng là dân chuyên!')),
          no('{全部|ぜんぶ}{同|おな}じです。', 'Quả nào cũng như nhau.', 'Trả lời cho qua, khách sẽ thấy hụt hẫng.'),
          no('{白|しろ}いのがおすすめです。', 'Tôi khuyên quả trắng.', 'Quả trắng là chưa chín.'),
        ] } },
    ],
  },

  // ── Chế biến thủy sản (水産加工) ───────────────────────────────────────
  anzen('suisan', 'suisan', 'Vệ sinh và an toàn ở xưởng cá',
    [L('yamamoto', 'ここは{食品|しょくひん}{工場|こうじょう}だから、{衛生|えいせい}が{一番|いちばん}{大切|たいせつ}です。', 'Đây là xưởng thực phẩm nên vệ sinh (衛生) là quan trọng nhất.'),
      L('yamamoto', '{入|はい}る{前|まえ}に、{帽子|ぼうし}とマスクをつけて、{手|て}を{洗|あら}ってください。', 'Trước khi vào, đội mũ, đeo khẩu trang và rửa tay.')],
    '衛生', 'えいせい', 'eisei', '{清潔|せいけつ}にすること。{菌|きん}を{入|い}れないことだよ。', 'Là giữ sạch sẽ, không để vi khuẩn lọt vào.', '{手|て}はきれいだから{洗|あら}いません。', 'Tay tôi sạch nên không rửa.',
    L('yamamoto', '{床|ゆか}が{濡|ぬ}れて{滑|すべ}りやすい。{包丁|ほうちょう}が{落|お}ちそうになったら？', 'Sàn ướt dễ trượt. Nếu con dao sắp rơi thì sao?'), 'Quy tắc: dao rơi thì tránh ra, không chụp.',
    ok('{手|て}で{取|と}ろうとしないで、{離|はな}れます。', 'Tôi không cố chụp mà tránh ra xa.', 'Phản xạ chụp dao rơi gây tai nạn đứt tay rất phổ biến ở xưởng cá.', ['はなれます', 'hanaremasu'], L('yamamoto', 'そうだ。{落|お}ちる{包丁|ほうちょう}はつかむな、だ。', 'Đúng. Dao rơi thì đừng chụp.')),
    [no('すぐにつかみます。', 'Tôi chụp lấy ngay.', 'Rất dễ đứt tay.'), no('{足|あし}で{止|と}めます。', 'Tôi chặn bằng chân.', 'Ủng không chống được lưỡi dao.')]),
  houkoku('suisan', 'suisan', 'グエンさん、この{鮭|さけ}、{全部|ぜんぶ}{終|お}わった？', '{全部|ぜんぶ}{終|お}わりました', 'đã xong hết rồi', ['ぜんぶおわりました', 'zenbuowarimashita'],
    'どれどれ…あ、ここ、{骨|ほね}が{残|のこ}ってるね。', 'Để xem… À, chỗ này còn xương.', 'うん。{指|ゆび}で{触|さわ}って{確|たし}かめるといいよ。', 'Ừ. Lấy ngón tay sờ thử để kiểm tra là được.'),
  furyo('suisan', 'suisan', 'この{箱|はこ}、{重|おも}さが{足|た}りないぞ。{誰|だれ}が{詰|つ}めた？', 'Thùng này thiếu cân rồi. Ai đóng thế?', 'はかりが{悪|わる}いです。', 'Tại cái cân.',
    'これから、{一箱|ひとはこ}ずつはかりで{確認|かくにん}してから{閉|し}めます。', 'Từ giờ tôi sẽ cân kiểm tra từng thùng rồi mới đóng.', ['ひとはこずつ', 'かくにんしてから'],
    'Thiếu cân là sai cam kết với khách. 〜ずつ = từng…; 〜てから = rồi mới.', 'それでいい。お{客|きゃく}さんとの{約束|やくそく}だからな。', 'Thế là được. Vì đó là lời hứa với khách hàng.', '{少|すこ}しだけですから、{大丈夫|だいじょうぶ}です。', 'Thiếu chút thôi, không sao.'),
  {
    id: 'c6-suisan-akisake', job: 'suisan', after: 'c6-matsuri', chapter: 6, place: 'suisan', npc: 'yamamoto', time: 'Tháng 9 · 05:30', title: 'Mùa cá hồi thu', goal: 'Hỏi nghĩa từ lạ, từ chối lời mời khéo léo.', reward: { ja: 15, trust: 6, hp: 5 },
    beats: [
      { lines: [L('yamamoto', '{秋|あき}は{鮭|さけ}の{季節|きせつ}で、{一番|いちばん}{忙|いそが}しい。{今日|きょう}はいくらも{作|つく}るぞ。', 'Mùa thu là mùa cá hồi, bận nhất năm. Hôm nay làm cả ikura nữa đấy.')],
        ask: { q: 'Bạn không biết "ikura" ở đây là gì.', choices: [
          ok('すみません、いくらって{何|なん}ですか。', 'Xin lỗi, ikura là gì ạ?', 'いくら ở đây là trứng cá hồi, không phải "bao nhiêu tiền". Không chắc thì hỏi lại.', ['いくらってなんですか', 'ikuratte'], L('yamamoto', '{鮭|さけ}の{卵|たまご}だよ。{高|たか}いから、{大事|だいじ}に{扱|あつか}ってね。', 'Là trứng cá hồi. Đắt lắm, làm cẩn thận nhé.')),
          no('いくらですか。{値段|ねだん}を{教|おし}えてください。', 'Bao nhiêu tiền ạ? Cho tôi biết giá.', 'Hiểu nhầm いくら (trứng cá hồi) thành "bao nhiêu".'),
          no('はい。', 'Vâng.', 'Gật đầu khi chưa hiểu sẽ làm sai việc.'),
        ] } },
      { lines: [L('sato', '{仕事|しごと}のあと、{一緒|いっしょ}にラーメン{食|た}べに{行|い}かない？', 'Tan làm đi ăn mì ramen cùng không?')],
        ask: { q: 'Bạn quá mệt. Từ chối khéo.', choices: [
          ok('ありがとうございます。でも、{今日|きょう}はちょっと…。また{今度|こんど}お{願|ねが}いします。', 'Cảm ơn. Nhưng hôm nay thì hơi…. Để lần sau nhé.', 'ちょっと… bỏ lửng là cách từ chối mềm nhất; また今度 giữ lời mời cho lần sau.', ['きょうはちょっと', 'mata kondo', 'またこんど'], L('sato', 'うん、わかった。ゆっくり{休|やす}んでね。', 'Ừ, hiểu rồi. Nghỉ ngơi đi nhé.')),
          no('{行|い}きません。', 'Tôi không đi.', 'Từ chối thẳng nghe lạnh lùng.'),
          no('ラーメンは{嫌|きら}いです。', 'Tôi ghét ramen.', 'Chê món người ta mời là kém tế nhị.'),
        ] } },
    ],
  },

  // ── Xây dựng giàn giáo (とび職) ────────────────────────────────────────
  anzen('tobi', 'genba', 'Giàn giáo và họp KY',
    [L('yamamoto', '{現場|げんば}では{必|かなら}ずヘルメットと{安全帯|あんぜんたい}をつけてください。', 'Ở công trường nhất định phải đội mũ bảo hộ và đeo đai an toàn (安全帯).'),
      L('yamamoto', '{高|たか}いところでは、フックを{必|かなら}ずかけてね。', 'Ở trên cao, nhất định phải móc khóa an toàn nhé.')],
    '安全帯', 'あんぜんたい', 'anzentai', 'これだよ。{落|お}ちないように{体|からだ}につけるベルトだ。', 'Cái này này. Đai đeo vào người để không bị rơi.', '{重|おも}いからいりません。', 'Nặng nên tôi không cần.',
    L('yamamoto', '{朝|あさ}のKYだ。{今日|きょう}の{作業|さぎょう}の{危険|きけん}は{何|なん}だと{思|おも}う？', 'Họp KY buổi sáng. Cậu nghĩ việc hôm nay có nguy hiểm gì?'), 'Nêu một nguy cơ và cách phòng (危険予知).',
    ok('{足場|あしば}から{落|お}ちる{危険|きけん}があります。フックを{必|かなら}ずかけます。', 'Có nguy cơ rơi từ giàn giáo. Tôi sẽ luôn móc khóa an toàn.', 'KY (危険予知) mỗi sáng: nêu nguy cơ + cách phòng, rồi cả tổ hô ヨシ!', ['あしばからおちる', 'ふっくをかけます'], L('yamamoto', 'よし！ゼロ{災害|さいがい}で{行|い}こう。ご{安全|あんぜん}に！', 'Tốt! Không tai nạn nào nhé. An toàn nhé!')),
    [no('{特|とく}にありません。', 'Không có gì đặc biệt.', 'Họp KY luôn phải nêu được ít nhất một nguy cơ.'), no('{雨|あめ}が{降|ふ}るかもしれません。', 'Có thể trời mưa.', 'KY cần nêu nguy cơ trong công việc và cách phòng, không phải dự báo thời tiết.')]),
  houkoku('tobi', 'genba', 'グエンさん、{材料|ざいりょう}、{全部|ぜんぶ}{上|あ}げた？', '{全部|ぜんぶ}{上|あ}げました', 'đã chuyển lên hết rồi', ['ぜんぶあげました', 'zenbuagemashita'],
    'どれどれ…あ、パイプが{一本|いっぽん}{足|た}りないね。', 'Để xem… À, thiếu một cây ống.', 'うん。{数|かず}を{数|かぞ}えてから{上|あ}げてね。', 'Ừ. Đếm số lượng rồi mới chuyển lên nhé.'),
  furyo('tobi', 'genba', 'このクランプ、{緩|ゆる}んでるぞ。{誰|だれ}が{締|し}めた？', 'Cái kẹp này lỏng rồi. Ai siết thế?', '{工具|こうぐ}が{悪|わる}いです。', 'Tại dụng cụ.',
    'これから、{締|し}めたら{必|かなら}ず{指差|ゆびさ}し{確認|かくにん}をします。', 'Từ giờ siết xong tôi sẽ luôn chỉ tay xác nhận.', ['ゆびさしかくにん', 'yubisashikakunin'],
    '指差し確認 (chỉ tay + đọc to) là thói quen an toàn ở mọi công trường Nhật.', 'そうだ。{足場|あしば}は{人|ひと}の{命|いのち}を{守|まも}るものだからな。', 'Đúng. Giàn giáo là thứ bảo vệ tính mạng con người.', '{少|すこ}しだけですから{大丈夫|だいじょうぶ}です。', 'Lỏng chút thôi, không sao.'),
  {
    id: 'c4-tobi-uten', job: 'tobi', after: 'c4-furyo-tobi', chapter: 4, place: 'genba', npc: 'yamamoto', time: 'Tháng 3 · 06:40', title: 'Mưa, dừng công trường', goal: 'Hiểu 中止 không phải ngày nghỉ, hỏi giờ tập trung.', reward: { ja: 15, trust: 6 },
    beats: [
      { lines: [L('yamamoto', '{今日|きょう}は{雨|あめ}だから、{現場|げんば}は{中止|ちゅうし}。{代|か}わりに{倉庫|そうこ}で{材料|ざいりょう}の{片付|かたづ}けを{頼|たの}む。', 'Hôm nay mưa nên công trường tạm dừng. Thay vào đó nhờ cậu dọn vật liệu ở kho.')],
        ask: { q: 'Xác nhận và hỏi mấy giờ đến kho.', choices: [
          ok('わかりました。{倉庫|そうこ}には{何時|なんじ}に{行|い}けばいいですか。', 'Tôi hiểu rồi. Mấy giờ tôi nên đến kho ạ?', '〜ばいいですか = nên… thì được. Hỏi giờ cụ thể để không trễ.', ['なんじにいけばいいですか', 'nanjiniikebaiidesuka'], L('yamamoto', '{八時|はちじ}に{来|き}て。{雨|あめ}だから{気|き}をつけてな。', '8 giờ đến nhé. Trời mưa, đi cẩn thận.')),
          no('じゃあ、{今日|きょう}は{休|やす}みですね！', 'Vậy hôm nay được nghỉ nhỉ!', '中止 chỉ là dừng việc ở công trường, vẫn có việc khác.'),
          no('{雨|あめ}の{日|ひ}は{働|はたら}きたくないです。', 'Ngày mưa tôi không muốn làm.', 'Nói thẳng ý muốn cá nhân như vậy làm mất lòng tin.'),
        ] } },
      { lines: [L('sato', 'この{前|まえ}の{現場|げんば}、もうすぐ{完成|かんせい}だね。{自分|じぶん}で{建|た}てたビルを{見|み}ると、うれしいでしょう？', 'Công trình lần trước sắp xong rồi nhỉ. Nhìn tòa nhà mình dựng lên vui đúng không?')],
        ask: { q: 'Nói cảm nghĩ: muốn gửi ảnh cho gia đình.', choices: [
          ok('はい、{完成|かんせい}したら、{家族|かぞく}に{写真|しゃしん}を{送|おく}りたいです。', 'Vâng, xong rồi tôi muốn gửi ảnh cho gia đình.', '〜たら = khi/sau khi…; 〜たいです nói mong muốn lịch sự.', ['しゃしんをおくりたいです', 'shashinwookuritaidesu'], L('sato', 'いいね！{誇|ほこ}りを{持|も}っていい{仕事|しごと}だよ。', 'Hay đấy! Là công việc đáng tự hào mà.')),
          no('{別|べつ}に。', 'Cũng bình thường.', 'Trả lời cộc lốc làm câu chuyện dừng lại.'),
          no('{疲|つか}れるだけです。', 'Chỉ thấy mệt thôi.', 'Than phiền với đồng nghiệp đang khen công việc chung.'),
        ] } },
    ],
  },
];
