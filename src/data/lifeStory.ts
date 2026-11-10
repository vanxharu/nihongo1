// "Sống ở Nhật" — nhập vai thực tập sinh (技能実習生) làm ở nhà máy. Kịch bản viết sẵn, rẽ nhánh theo câu trả lời.
// Ruby: {漢字|かな}. Choice.k = cách đọc chấp nhận khi gõ (kana hoặc romaji).

export type LifeStat = { yen?: number; hp?: number; trust?: number; ja?: number };
export type LifePlace = 'airport' | 'dorm' | 'factory' | 'konbini' | 'station' | 'cityhall' | 'clinic' | 'super';
export interface LifeLine { who: string; ja: string; vi: string }
export interface LifeChoice { ja: string; vi: string; ok: boolean; k?: string[]; note: string; reply?: LifeLine }
export interface LifeBeat { lines: LifeLine[]; ask?: { q: string; choices: LifeChoice[] } }
export interface LifeScene { id: string; chapter: number; place: LifePlace; title: string; goal: string; time: string; beats: LifeBeat[]; reward: LifeStat }

export const LIFE_PLACES: Record<LifePlace, { name: string; ja: string; color: string; sky: [string, string] }> = {
  airport: { name: 'Sân bay', ja: '{空港|くうこう}', color: '#7dd3fc', sky: ['#bfe3ff', '#eaf6ff'] },
  dorm: { name: 'Ký túc xá', ja: '{寮|りょう}', color: '#fca5a5', sky: ['#ffd8b5', '#fff1e0'] },
  factory: { name: 'Nhà máy', ja: '{工場|こうじょう}', color: '#94a3b8', sky: ['#cfd8e3', '#eef2f7'] },
  konbini: { name: 'Konbini', ja: 'コンビニ', color: '#86efac', sky: ['#1e293b', '#334155'] },
  station: { name: 'Nhà ga', ja: '{駅|えき}', color: '#c4b5fd', sky: ['#c7d2fe', '#eef2ff'] },
  cityhall: { name: 'Ủy ban', ja: '{市役所|しやくしょ}', color: '#fde68a', sky: ['#fef3c7', '#fffbeb'] },
  clinic: { name: 'Phòng khám', ja: '{病院|びょういん}', color: '#a5f3fc', sky: ['#e0f7fa', '#f5feff'] },
  super: { name: 'Siêu thị', ja: 'スーパー', color: '#fdba74', sky: ['#ffedd5', '#fff7ed'] },
};

/** Nhân vật: tên hiển thị, màu tóc / áo cho chân dung vẽ bằng SVG, giọng đọc. */
export const LIFE_CAST: Record<string, { name: string; role: string; hair: string; shirt: string; voice: 'nanami' | 'keita' }> = {
  tanaka: { name: '{田中|たなか}さん', role: 'Cán bộ nghiệp đoàn', hair: '#2b2b2b', shirt: '#2563eb', voice: 'keita' },
  kanri: { name: '{鈴木|すずき}さん', role: 'Quản lý ký túc xá', hair: '#6b7280', shirt: '#16a34a', voice: 'nanami' },
  yamamoto: { name: '{山本|やまもと}{班長|はんちょう}', role: 'Tổ trưởng', hair: '#1f2937', shirt: '#f59e0b', voice: 'keita' },
  sato: { name: '{佐藤|さとう}さん', role: 'Đồng nghiệp', hair: '#7c3aed', shirt: '#0ea5e9', voice: 'nanami' },
  tenin: { name: '{店員|てんいん}', role: 'Nhân viên cửa hàng', hair: '#92400e', shirt: '#22c55e', voice: 'nanami' },
  tonari: { name: '{隣|となり}の{人|ひと}', role: 'Hàng xóm', hair: '#d1d5db', shirt: '#b45309', voice: 'nanami' },
  shokuin: { name: '{職員|しょくいん}', role: 'Nhân viên ủy ban', hair: '#374151', shirt: '#64748b', voice: 'keita' },
  isha: { name: '{医者|いしゃ}', role: 'Bác sĩ', hair: '#111827', shirt: '#f8fafc', voice: 'keita' },
  ekiin: { name: '{駅員|えきいん}', role: 'Nhân viên nhà ga', hair: '#1e3a8a', shirt: '#1d4ed8', voice: 'keita' },
  me: { name: 'Bạn', role: '', hair: '', shirt: '', voice: 'keita' },
};

export const LIFE_CHAPTERS = ['Đến Nhật', 'Ngày đầu ở nhà máy', 'Cuộc sống ở Nhật'];

const ok = (ja: string, vi: string, note: string, k?: string[], reply?: LifeLine): LifeChoice => ({ ja, vi, ok: true, k, note, reply });
const no = (ja: string, vi: string, note: string, reply?: LifeLine): LifeChoice => ({ ja, vi, ok: false, note, reply });

export const LIFE_SCENES: LifeScene[] = [
  // ── Chương 1: Đến Nhật ─────────────────────────────────────────────
  {
    id: 'c1-airport', chapter: 1, place: 'airport', time: 'Ngày 1 · 07:30', title: 'Gặp cán bộ nghiệp đoàn', goal: 'Chào hỏi và giới thiệu bản thân với người đón bạn.', reward: { ja: 10, trust: 5 },
    beats: [
      { lines: [{ who: 'tanaka', ja: 'ベトナムから{来|き}た{方|かた}ですね。{組合|くみあい}の{田中|たなか}です。', vi: 'Bạn là người từ Việt Nam sang phải không. Tôi là Tanaka của nghiệp đoàn.' }],
        ask: { q: 'Lần đầu gặp, bạn chào thế nào?', choices: [
          ok('はじめまして。グエンです。よろしくお{願|ねが}いします。', 'Rất hân hạnh. Tôi là Nguyễn. Mong được giúp đỡ.', 'Câu chào chuẩn khi gặp lần đầu: はじめまして + tên + よろしくお願いします.', ['はじめまして', 'hajimemashite'], { who: 'tanaka', ja: 'こちらこそ、よろしくお{願|ねが}いします。', vi: 'Tôi cũng vậy, mong được giúp đỡ.' }),
          no('おはよう！', 'Chào buổi sáng! (thân mật)', 'おはよう không có ございます là kiểu nói với bạn bè, không dùng với người mới gặp.'),
          no('さようなら。', 'Tạm biệt.', 'さようなら dùng khi chia tay, không phải khi gặp.'),
        ] } },
      { lines: [{ who: 'tanaka', ja: '{長|なが}い{旅|たび}でしたね。{疲|つか}れましたか。', vi: 'Chuyến đi dài nhỉ. Bạn có mệt không?' }],
        ask: { q: 'Bạn hơi mệt nhưng vẫn ổn.', choices: [
          ok('{少|すこ}し{疲|つか}れましたが、{大丈夫|だいじょうぶ}です。', 'Hơi mệt một chút nhưng tôi ổn.', '〜が = nhưng; 大丈夫です = ổn, không sao.', ['すこしつかれましたが、だいじょうぶです', 'だいじょうぶです', 'daijoubudesu'], { who: 'tanaka', ja: 'じゃあ、{車|くるま}で{寮|りょう}へ{行|い}きましょう。', vi: 'Vậy chúng ta đi xe về ký túc xá nhé.' }),
          no('{疲|つか}れません。', 'Tôi không mệt (thể phủ định hiện tại).', 'Hỏi về chuyến đi đã qua thì trả lời bằng quá khứ: 疲れました / 疲れていません.'),
          no('はい、{元気|げんき}じゃないです。', 'Vâng, tôi không khỏe.', 'Nói "không khỏe" sẽ làm người đón lo lắng; nếu chỉ hơi mệt hãy nói 少し疲れました.'),
        ] } },
    ],
  },
  {
    id: 'c1-dorm', chapter: 1, place: 'dorm', time: 'Ngày 1 · 11:00', title: 'Nhận phòng ký túc xá', goal: 'Nghe quy định của ký túc xá và hỏi lại khi chưa hiểu.', reward: { ja: 10, trust: 5 },
    beats: [
      { lines: [{ who: 'kanri', ja: 'ここがあなたの{部屋|へや}です。これが{鍵|かぎ}です。', vi: 'Đây là phòng của bạn. Đây là chìa khóa.' },
        { who: 'kanri', ja: '{夜|よる}{十時|じゅうじ}{以降|いこう}は{静|しず}かにしてください。', vi: 'Sau 10 giờ tối xin hãy giữ yên lặng.' }],
        ask: { q: 'Bạn không nghe rõ "以降". Hỏi lại thế nào cho lịch sự?', choices: [
          ok('すみません、もう{一度|いちど}お{願|ねが}いします。', 'Xin lỗi, xin hãy nói lại lần nữa.', 'Câu cứu cánh quan trọng nhất ở Nhật: もう一度お願いします.', ['すみません、もういちどおねがいします', 'もういちどおねがいします', 'mouichidoonegaishimasu'], { who: 'kanri', ja: '{夜|よる}の{十時|じゅうじ}から、{静|しず}かにしてください。', vi: 'Từ 10 giờ tối, hãy giữ yên lặng nhé.' }),
          no('はい、{分|わ}かりました。', 'Vâng, tôi hiểu rồi.', 'Nói "hiểu rồi" khi chưa hiểu là lỗi hay gặp, dễ vi phạm quy định sau này.'),
          no('え？なに？', 'Hả? Gì cơ?', 'Quá suồng sã với người lớn tuổi, nên dùng すみません、もう一度….'),
        ] } },
      { lines: [{ who: 'kanri', ja: 'ゴミは{月曜日|げつようび}と{木曜日|もくようび}の{朝|あさ}に{出|だ}してください。', vi: 'Rác hãy bỏ vào sáng thứ Hai và thứ Năm.' }],
        ask: { q: 'Xác nhận lại ngày đổ rác.', choices: [
          ok('{月曜日|げつようび}と{木曜日|もくようび}ですね。{分|わ}かりました。', 'Thứ Hai và thứ Năm nhỉ. Tôi hiểu rồi.', 'Nhắc lại thông tin + ですね để xác nhận là thói quen tốt ở Nhật.', ['げつようびともくようびですね', 'getsuyoubitomokuyoubidesune'], { who: 'kanri', ja: 'はい、そうです。{何|なに}かあったら、{言|い}ってくださいね。', vi: 'Đúng vậy. Có chuyện gì cứ nói với tôi nhé.' }),
          no('{毎日|まいにち}ですね。', 'Mỗi ngày nhỉ.', 'Sai thông tin: chỉ thứ Hai và thứ Năm.'),
          no('ゴミはいりません。', 'Tôi không cần rác.', 'Câu này lạc đề; ở Nhật đổ rác sai ngày bị hàng xóm phàn nàn.'),
        ] } },
    ],
  },
  {
    id: 'c1-konbini', chapter: 1, place: 'konbini', time: 'Ngày 1 · 19:00', title: 'Mua bữa tối ở konbini', goal: 'Trả lời nhân viên thu ngân.', reward: { ja: 10, yen: -600 },
    beats: [
      { lines: [{ who: 'tenin', ja: 'いらっしゃいませ。お{弁当|べんとう}、{温|あたた}めますか。', vi: 'Xin mời quý khách. Cơm hộp có cần hâm nóng không ạ?' }],
        ask: { q: 'Bạn muốn hâm nóng cơm hộp.', choices: [
          ok('はい、お{願|ねが}いします。', 'Vâng, nhờ bạn.', 'はい、お願いします = đồng ý một cách lịch sự. Muốn từ chối: いいえ、大丈夫です.', ['はい、おねがいします', 'hai,onegaishimasu', 'haionegaishimasu'], { who: 'tenin', ja: 'かしこまりました。{少々|しょうしょう}お{待|ま}ちください。', vi: 'Vâng ạ. Xin chờ một chút.' }),
          no('{温|あたた}かいです。', 'Nó ấm.', 'Câu hỏi 温めますか cần trả lời có/không, không phải mô tả.'),
          no('いいえ、お{願|ねが}いします。', 'Không, nhờ bạn.', 'Mâu thuẫn: いいえ (không) + お願いします (nhờ).'),
        ] } },
      { lines: [{ who: 'tenin', ja: 'レジ{袋|ぶくろ}はご{利用|りよう}ですか。', vi: 'Quý khách có dùng túi nilon không ạ?' }],
        ask: { q: 'Bạn mang túi riêng rồi, không cần túi.', choices: [
          ok('いいえ、{大丈夫|だいじょうぶ}です。', 'Không, không cần đâu.', 'いいえ、大丈夫です = cách từ chối nhẹ nhàng (túi ở Nhật mất phí 3–5 yên).', ['いいえ、だいじょうぶです', 'daijoubudesu', 'iie,daijoubudesu'], { who: 'tenin', ja: '{六百円|ろっぴゃくえん}になります。ありがとうございました。', vi: 'Của quý khách 600 yên. Cảm ơn quý khách.' }),
          no('{袋|ふくろ}はだめです。', 'Túi thì không được.', 'だめ nghe như cấm đoán, thô với nhân viên.'),
          no('はい、{大丈夫|だいじょうぶ}です。', 'Vâng, không sao.', 'Mơ hồ: nhân viên sẽ không biết bạn có lấy túi hay không. Nên nói いいえ、大丈夫です.'),
        ] } },
    ],
  },
  {
    id: 'c1-tonari', chapter: 1, place: 'dorm', time: 'Ngày 2 · 07:50', title: 'Chào hàng xóm', goal: 'Chào và xin lỗi vì đổ rác nhầm chỗ.', reward: { ja: 10, trust: 5 },
    beats: [
      { lines: [{ who: 'tonari', ja: 'あの、すみません。このゴミ、ここじゃないですよ。', vi: 'À, xin lỗi. Túi rác này không phải để ở đây đâu.' }],
        ask: { q: 'Bạn đã để nhầm chỗ. Bạn nói gì?', choices: [
          ok('すみません。{知|し}りませんでした。どこに{出|だ}しますか。', 'Xin lỗi, tôi không biết. Bỏ ở đâu ạ?', 'Xin lỗi + hỏi cách làm đúng: hàng xóm Nhật đánh giá cao thái độ này.', ['すみません、しりませんでした', 'shirimasendeshita'], { who: 'tonari', ja: 'あそこの{青|あお}いネットの{下|した}ですよ。', vi: 'Dưới tấm lưới màu xanh đằng kia đấy.' }),
          no('ベトナムでは{大丈夫|だいじょうぶ}です。', 'Ở Việt Nam thì không sao.', 'Viện cớ làm mất thiện cảm; ở Nhật hãy theo quy định địa phương.'),
          no('…（{黙|だま}って{行|い}く）', '… (lặng lẽ bỏ đi)', 'Im lặng bỏ đi bị xem là bất lịch sự.'),
        ] } },
      { lines: [{ who: 'tonari', ja: '{最近|さいきん}{引|ひ}っ{越|こ}してきたんですか。', vi: 'Bạn mới chuyển đến à?' }],
        ask: { q: 'Giới thiệu bạn là người mới chuyển đến tầng 2.', choices: [
          ok('はい、{二階|にかい}に{引|ひ}っ{越|こ}してきました。よろしくお{願|ねが}いします。', 'Vâng, tôi mới chuyển đến tầng 2. Mong được giúp đỡ.', '引っ越してきました = đã chuyển đến (Vてくる chỉ hướng về đây).', ['にかいにひっこしてきました', 'hikkoshitekimashita'], { who: 'tonari', ja: 'そうですか。こちらこそ、よろしくね。', vi: 'Vậy à. Tôi cũng vậy, mong được giúp đỡ nhé.' }),
          no('いいえ、{引|ひ}っ{越|こ}しません。', 'Không, tôi không chuyển.', 'Sai ý: bạn đúng là mới chuyển đến.'),
          no('{二階|にかい}です。さようなら。', 'Tầng 2. Tạm biệt.', 'Cụt lủn; thêm よろしくお願いします để tạo quan hệ tốt.'),
        ] } },
    ],
  },
  // ── Chương 2: Ngày đầu ở nhà máy ─────────────────────────────────────
  {
    id: 'c2-chorei', chapter: 2, place: 'factory', time: 'Ngày 3 · 08:00', title: 'Họp sáng (朝礼)', goal: 'Tự giới thiệu trước cả tổ.', reward: { ja: 15, trust: 10 },
    beats: [
      { lines: [{ who: 'yamamoto', ja: 'おはようございます。{今日|きょう}から{新|あたら}しい{実習生|じっしゅうせい}が{来|き}ました。じゃあ、{自己紹介|じこしょうかい}をお{願|ねが}いします。', vi: 'Chào buổi sáng. Từ hôm nay có thực tập sinh mới. Nào, mời bạn tự giới thiệu.' }],
        ask: { q: 'Tự giới thiệu ngắn gọn trước mọi người.', choices: [
          ok('おはようございます。ベトナムから{来|き}ましたグエンです。{一生懸命|いっしょうけんめい}{頑張|がんば}ります。よろしくお{願|ねが}いします。', 'Chào buổi sáng. Tôi là Nguyễn đến từ Việt Nam. Tôi sẽ cố gắng hết sức. Mong mọi người giúp đỡ.', '一生懸命頑張ります = sẽ cố gắng hết sức: câu "phải có" khi ra mắt ở công ty Nhật.', ['いっしょうけんめいがんばります', 'isshoukenmeiganbarimasu'], { who: 'yamamoto', ja: 'はい、みんな、よろしく{頼|たの}むよ。', vi: 'Được rồi, mọi người giúp đỡ cậu ấy nhé.' }),
          no('グエンです。{以上|いじょう}。', 'Tôi là Nguyễn. Hết.', 'Quá cụt; nên chào, nói quê, quyết tâm và よろしくお願いします.'),
          no('{私|わたし}は{日本語|にほんご}が{分|わ}かりません。', 'Tôi không hiểu tiếng Nhật.', 'Tự hạ thấp ngay buổi đầu; nếu chưa giỏi, hãy nói まだ日本語が下手ですが、頑張ります.'),
        ] } },
    ],
  },
  {
    id: 'c2-anzen', chapter: 2, place: 'factory', time: 'Ngày 3 · 09:00', title: 'An toàn lao động', goal: 'Hiểu quy định an toàn, hỏi khi không biết từ.', reward: { ja: 15, trust: 10 },
    beats: [
      { lines: [{ who: 'yamamoto', ja: 'ここでは{必|かなら}ずヘルメットと{手袋|てぶくろ}をつけてください。', vi: 'Ở đây nhất định phải đội mũ bảo hộ và đeo găng tay.' },
        { who: 'yamamoto', ja: '{機械|きかい}が{動|うご}いている{時|とき}は、{絶対|ぜったい}に{手|て}を{入|い}れないでください。', vi: 'Khi máy đang chạy, tuyệt đối không được cho tay vào.' }],
        ask: { q: 'Bạn không biết từ 「手袋」. Hỏi nghĩa thế nào?', choices: [
          ok('すみません、「てぶくろ」は{何|なん}ですか。', 'Xin lỗi, "tebukuro" là gì ạ?', 'Mẫu 「〜」は何ですか để hỏi nghĩa từ. Ở nhà máy, hiểu sai quy định an toàn rất nguy hiểm.', ['てぶくろはなんですか', 'tebukurohanandesuka'], { who: 'yamamoto', ja: 'これだよ。{手|て}につけるものだ。', vi: 'Cái này này. Là đồ đeo vào tay.' }),
          no('はい。', 'Vâng.', 'Gật đầu khi chưa hiểu quy định an toàn là nguy hiểm nhất.'),
          no('{手袋|てぶくろ}はいりません。', 'Tôi không cần găng tay.', 'Không được từ chối đồ bảo hộ.'),
        ] } },
      { lines: [{ who: 'yamamoto', ja: '{機械|きかい}が{止|と}まったら、どうしますか。', vi: 'Nếu máy dừng thì cậu làm gì?' }],
        ask: { q: 'Quy tắc ở xưởng: báo ngay cho tổ trưởng.', choices: [
          ok('すぐに{班長|はんちょう}に{報告|ほうこく}します。', 'Tôi sẽ báo cáo ngay cho tổ trưởng.', 'Văn hóa 報連相 (báo cáo – liên lạc – bàn bạc): có sự cố là báo ngay.', ['すぐにはんちょうにほうこくします', 'houkokushimasu'], { who: 'yamamoto', ja: 'そうだ。{自分|じぶん}で{直|なお}さないでね。', vi: 'Đúng. Đừng tự mình sửa nhé.' }),
          no('{自分|じぶん}で{直|なお}します。', 'Tôi sẽ tự sửa.', 'Tự sửa máy khi chưa được phép là vi phạm an toàn.'),
          no('{休憩|きゅうけい}します。', 'Tôi sẽ nghỉ giải lao.', 'Bỏ mặc sự cố là không được.'),
        ] } },
    ],
  },
  {
    id: 'c2-hiru', chapter: 2, place: 'factory', time: 'Ngày 3 · 12:00', title: 'Ăn trưa với đồng nghiệp', goal: 'Trò chuyện thân thiện, nhận lời mời.', reward: { ja: 15, trust: 5, hp: 10 },
    beats: [
      { lines: [{ who: 'sato', ja: 'グエンさん、{一緒|いっしょ}に{昼|ひる}ご{飯|はん}{食|た}べませんか。', vi: 'Nguyễn ơi, cùng ăn trưa không?' }],
        ask: { q: 'Nhận lời mời.', choices: [
          ok('はい、ぜひ。', 'Vâng, nhất định rồi.', 'Vませんか là lời mời; はい、ぜひ / いいですね là cách nhận lời tự nhiên.', ['はい、ぜひ', 'haizehi', 'いいですね', 'iidesune'], { who: 'sato', ja: 'ベトナム{料理|りょうり}とくらべて、{日本|にほん}の{料理|りょうり}はどう？', vi: 'So với món Việt thì món Nhật thế nào?' }),
          no('いいえ、{食|た}べません。', 'Không, tôi không ăn.', 'Từ chối thẳng nghe lạnh lùng; nếu bận, nói すみません、今日はちょっと….'),
          no('{何|なに}を{食|た}べますか。お{金|かね}を{払|はら}いますか。', 'Ăn gì? Ai trả tiền?', 'Hỏi ngay chuyện tiền khi được mời là kém tế nhị.'),
        ] } },
      { lines: [],
        ask: { q: 'Nói cảm nhận: món Nhật hơi nhạt nhưng ngon.', choices: [
          ok('{少|すこ}し{味|あじ}が{薄|うす}いですが、おいしいです。', 'Vị hơi nhạt nhưng ngon.', '味が薄い = vị nhạt; khen kèm nhận xét nhẹ nhàng bằng 〜が.', ['あじがうすいですが、おいしいです', 'oishiidesu'], { who: 'sato', ja: 'そうなんだ。じゃあ、{今度|こんど}ベトナム{料理|りょうり}を{教|おし}えてね。', vi: 'Vậy à. Lần sau dạy mình nấu món Việt nhé.' }),
          no('{日本|にほん}の{料理|りょうり}はまずいです。', 'Món Nhật dở.', 'まずい (dở) nói thẳng là rất thất lễ.'),
          no('{分|わ}かりません。', 'Tôi không biết.', 'Trả lời cụt khiến câu chuyện dừng lại.'),
        ] } },
    ],
  },
  {
    id: 'c2-houkoku', chapter: 2, place: 'factory', time: 'Ngày 3 · 14:00', title: 'Báo cáo và xin lỗi', goal: 'Báo xong việc, nhận lỗi khi làm sai.', reward: { ja: 15, trust: 10 },
    beats: [
      { lines: [{ who: 'yamamoto', ja: 'グエンさん、この{部品|ぶひん}、{全部|ぜんぶ}{終|お}わった？', vi: 'Nguyễn này, chỗ linh kiện này xong hết chưa?' }],
        ask: { q: 'Bạn đã làm xong. Báo cáo lịch sự.', choices: [
          ok('はい、{全部|ぜんぶ}{終|お}わりました。{確認|かくにん}をお{願|ねが}いします。', 'Vâng, đã xong hết. Nhờ anh kiểm tra giúp.', 'Báo xong + 確認をお願いします: tổ trưởng sẽ rất hài lòng.', ['ぜんぶおわりました', 'zenbuowarimashita'], { who: 'yamamoto', ja: 'どれどれ…あ、ここ、{向|む}きが{逆|ぎゃく}だね。', vi: 'Để xem… À, chỗ này lắp ngược chiều rồi.' }),
          no('うん、{終|お}わった。', 'Ừ, xong rồi.', 'Văn nói với cấp trên nên dùng thể ます: 終わりました.'),
          no('たぶん{終|お}わりました。', 'Chắc là xong rồi.', 'Báo cáo phải chắc chắn; たぶん làm cấp trên lo.'),
        ] } },
      { lines: [{ who: 'yamamoto', ja: '{次|つぎ}から{気|き}をつけてね。', vi: 'Lần sau chú ý nhé.' }],
        ask: { q: 'Nhận lỗi và hứa lần sau cẩn thận.', choices: [
          ok('{申|もう}し{訳|わけ}ありません。{次|つぎ}から{気|き}をつけます。', 'Tôi rất xin lỗi. Lần sau tôi sẽ chú ý.', '申し訳ありません là xin lỗi trang trọng hơn すみません, dùng trong công việc.', ['もうしわけありません', 'moushiwakearimasen'], { who: 'yamamoto', ja: 'うん、{大丈夫|だいじょうぶ}。{最初|さいしょ}はみんな{間違|まちが}えるから。', vi: 'Ừ, không sao. Ban đầu ai cũng sai mà.' }),
          no('{私|わたし}のせいじゃないです。', 'Không phải lỗi của tôi.', 'Đổ lỗi làm mất uy tín ngay lập tức.'),
          no('ごめんね。', 'Xin lỗi nha.', 'ごめんね chỉ dùng với bạn bè.'),
        ] } },
    ],
  },
  // ── Chương 3: Cuộc sống ở Nhật ───────────────────────────────────────
  {
    id: 'c3-shiyakusho', chapter: 3, place: 'cityhall', time: 'Ngày 6 · 10:00', title: 'Đăng ký địa chỉ ở ủy ban', goal: 'Nộp giấy chuyển đến (転入届) trong 14 ngày.', reward: { ja: 20, trust: 5 },
    beats: [
      { lines: [{ who: 'shokuin', ja: '{次|つぎ}の{方|かた}、どうぞ。{今日|きょう}はどうされましたか。', vi: 'Mời người tiếp theo. Hôm nay anh cần gì ạ?' }],
        ask: { q: 'Bạn muốn đăng ký địa chỉ (住所の登録).', choices: [
          ok('{住所|じゅうしょ}の{登録|とうろく}をしたいんですが。', 'Tôi muốn đăng ký địa chỉ ạ.', 'Vたいんですが = cách mở lời nhờ vả mềm mại, phù hợp ở quầy.', ['じゅうしょのとうろくをしたいんですが', 'juushonotourokuwoshitaindesuga'], { who: 'shokuin', ja: 'では、この{用紙|ようし}に{記入|きにゅう}してください。{在留|ざいりゅう}カードはありますか。', vi: 'Vậy anh điền vào tờ khai này. Anh có thẻ cư trú không?' }),
          no('{住所|じゅうしょ}をください。', 'Hãy cho tôi địa chỉ.', 'Sai ý: bạn đi đăng ký địa chỉ, không phải xin địa chỉ.'),
          no('{在留|ざいりゅう}カードです。', 'Thẻ cư trú đây.', 'Chưa nói mục đích, nhân viên không biết bạn cần gì.'),
        ] } },
      { lines: [],
        ask: { q: 'Đưa thẻ cư trú cho nhân viên.', choices: [
          ok('はい、これです。お{願|ねが}いします。', 'Vâng, đây ạ. Nhờ anh.', 'Đưa giấy tờ kèm これです、お願いします; dùng hai tay khi đưa.', ['はい、これです', 'haikoredesu'], { who: 'shokuin', ja: 'ありがとうございます。{少々|しょうしょう}お{待|ま}ちください。', vi: 'Cảm ơn anh. Xin chờ một chút.' }),
          no('ありません。', 'Tôi không có.', 'Bạn có thẻ; trả lời sai làm thủ tục bị dừng.'),
          no('どうぞ、{見|み}て。', 'Đây, xem đi.', 'Thể mệnh lệnh ngắn (見て) với nhân viên công là kém lịch sự.'),
        ] } },
    ],
  },
  {
    id: 'c3-super', chapter: 3, place: 'super', time: 'Ngày 6 · 17:30', title: 'Tìm đồ ở siêu thị', goal: 'Hỏi vị trí món hàng.', reward: { ja: 20, yen: -1500 },
    beats: [
      { lines: [{ who: 'tenin', ja: 'いらっしゃいませ。', vi: 'Xin mời quý khách.' }],
        ask: { q: 'Bạn muốn hỏi nước mắm (ナンプラー) ở đâu.', choices: [
          ok('すみません、ナンプラーはどこにありますか。', 'Xin lỗi, nước mắm ở đâu ạ?', 'Nはどこにありますか = N ở đâu (đồ vật dùng ある).', ['ナンプラーはどこにありますか', 'doko ni arimasuka', 'dokoniarimasuka'], { who: 'tenin', ja: '{調味料|ちょうみりょう}のコーナー、{三番|さんばん}の{棚|たな}にございます。', vi: 'Ở khu gia vị, kệ số 3 ạ.' }),
          no('ナンプラーはどこにいますか。', 'Nước mắm đang ở đâu (dùng いる)?', 'いる chỉ dùng cho người/động vật; đồ vật dùng ある.'),
          no('ナンプラー！', 'Nước mắm!', 'Chỉ nói một từ thì cộc lốc; thêm すみません và câu hỏi.'),
        ] } },
      { lines: [{ who: 'tenin', ja: 'ポイントカードはお{持|も}ちですか。', vi: 'Quý khách có thẻ tích điểm không ạ?' }],
        ask: { q: 'Bạn không có thẻ.', choices: [
          ok('いいえ、{持|も}っていません。', 'Không, tôi không có.', 'お持ちですか (kính ngữ) → trả lời bằng 持っていません.', ['もっていません', 'motteimasen'], { who: 'tenin', ja: 'かしこまりました。{千五百円|せんごひゃくえん}です。', vi: 'Vâng ạ. Của quý khách 1.500 yên.' }),
          no('いいえ、お{持|も}ちです。', 'Không, (tôi) đang cầm (kính ngữ).', 'Không dùng kính ngữ お持ち cho chính mình.'),
          no('カードはいくらですか。', 'Thẻ giá bao nhiêu?', 'Lạc đề; nếu muốn làm thẻ hãy hỏi 作れますか.'),
        ] } },
    ],
  },
  {
    id: 'c3-byoki', chapter: 3, place: 'clinic', time: 'Ngày 8 · 07:00', title: 'Bị ốm, xin nghỉ làm', goal: 'Gọi báo tổ trưởng rồi đi khám.', reward: { ja: 20, hp: 20, yen: -2000 },
    beats: [
      { lines: [{ who: 'yamamoto', ja: 'もしもし、{山本|やまもと}です。', vi: 'A lô, Yamamoto đây.' }],
        ask: { q: 'Bạn bị sốt. Gọi xin nghỉ hôm nay.', choices: [
          ok('グエンです。{熱|ねつ}があるので、{今日|きょう}は{休|やす}ませていただけませんか。', 'Tôi là Nguyễn. Vì bị sốt nên cho tôi xin nghỉ hôm nay được không ạ?', 'Vさせていただけませんか = xin phép rất lịch sự; ので nêu lý do.', ['やすませていただけませんか', 'yasumaseteitadakemasenka', 'ねつがあるので'], { who: 'yamamoto', ja: 'そうか。{病院|びょういん}に{行|い}って、ゆっくり{休|やす}んでね。', vi: 'Vậy à. Đi bệnh viện rồi nghỉ ngơi cho khỏe nhé.' }),
          no('{今日|きょう}、{休|やす}みます。', 'Hôm nay tôi nghỉ.', 'Thông báo cụt, không nêu lý do và không xin phép.'),
          no('…（{連絡|れんらく}しない）', '… (không báo)', 'Nghỉ không báo (無断欠勤) là lỗi rất nặng ở Nhật.'),
        ] } },
      { lines: [{ who: 'isha', ja: 'どうしましたか。', vi: 'Anh bị làm sao?' }],
        ask: { q: 'Mô tả: sốt từ tối qua và đau họng.', choices: [
          ok('{昨日|きのう}の{夜|よる}から{熱|ねつ}があって、のどが{痛|いた}いです。', 'Từ tối qua tôi bị sốt và đau họng.', 'からN = từ khi; Vて nối triệu chứng; のどが痛い = đau họng.', ['のどがいたいです', 'nodogaitaidesu', 'ねつがあって'], { who: 'isha', ja: '{風邪|かぜ}ですね。{薬|くすり}を{出|だ}しますから、{三日|みっか}ぐらい{休|やす}んでください。', vi: 'Cảm rồi. Tôi kê thuốc, anh nghỉ khoảng 3 ngày nhé.' }),
          no('{元気|げんき}です。', 'Tôi khỏe.', 'Đi khám mà nói khỏe thì bác sĩ không biết bệnh.'),
          no('{熱|ねつ}をください。', 'Cho tôi sốt.', 'Sai câu: "có sốt" là 熱がある.'),
        ] } },
    ],
  },
  {
    id: 'c3-eki', chapter: 3, place: 'station', time: 'Ngày 12 · 09:00', title: 'Đi tàu ngày nghỉ', goal: 'Hỏi đường và giờ tàu.', reward: { ja: 20, yen: -480, hp: 10 },
    beats: [
      { lines: [{ who: 'ekiin', ja: 'はい、どうしましたか。', vi: 'Vâng, anh cần gì?' }],
        ask: { q: 'Hỏi đi Nagoya thì đi tuyến nào.', choices: [
          ok('{名古屋|なごや}へ{行|い}きたいんですが、{何番線|なんばんせん}ですか。', 'Tôi muốn đi Nagoya, đi đường ray số mấy ạ?', '〜へ行きたいんですが + 何番線 (sân ga số mấy) là mẫu hỏi đường ở ga.', ['なごやへいきたいんですが', 'nagoyaheikitaindesuga', 'なんばんせんですか'], { who: 'ekiin', ja: '{三番線|さんばんせん}です。{次|つぎ}の{電車|でんしゃ}は{九時|くじ}{十五分|じゅうごふん}{発|はつ}ですよ。', vi: 'Đường ray số 3. Chuyến tiếp theo khởi hành lúc 9 giờ 15.' }),
          no('{名古屋|なごや}はどこですか。', 'Nagoya ở đâu?', 'Hỏi vị trí thành phố, nhân viên ga sẽ khó trả lời; hãy hỏi đường ray / chuyến tàu.'),
          no('{電車|でんしゃ}、ください。', 'Cho tôi tàu.', 'Câu sai nghĩa; mua vé là 切符をください.'),
        ] } },
      { lines: [],
        ask: { q: 'Cảm ơn nhân viên trước khi đi.', choices: [
          ok('ありがとうございました。', 'Cảm ơn anh (đã giúp).', 'ありがとうございました (quá khứ) khi cảm ơn việc vừa được giúp xong.', ['ありがとうございました', 'arigatougozaimashita'], { who: 'ekiin', ja: 'お{気|き}をつけて。', vi: 'Đi cẩn thận nhé.' }),
          no('どういたしまして。', 'Không có gì.', 'Đây là câu đáp lại lời cảm ơn, không phải lời cảm ơn.'),
          no('すみませんでした。', 'Tôi xin lỗi (vì việc đã làm).', 'Xin lỗi không hợp ngữ cảnh ở đây.'),
        ] } },
    ],
  },
];

/** Gõ trả lời: bỏ dấu câu/khoảng trắng, katakana → hiragana, chữ thường. */
export const normAnswer = (s: string) =>
  s.replace(/\{([^|}]+)\|([^}]+)\}/g, '$2').replace(/[\s、。，,.!！?？「」…~〜・]/g, '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)).toLowerCase();

/** Câu gõ đạt khi chứa một cách đọc chấp nhận (kana hoặc romaji) của một lựa chọn đúng. */
export function typedChoice(beat: LifeBeat, typed: string, toKana: (s: string) => string) {
  const t = normAnswer(typed), tk = normAnswer(toKana(typed));
  return beat.ask?.choices.find(c => c.ok && [c.ja, ...(c.k || [])].some(a => { const n = normAnswer(a); return n.length > 1 && (t.includes(n) || tk.includes(n) || n === t); }));
}
