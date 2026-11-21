// Kính ngữ (敬語): toàn bộ câu và dạng tiếng Nhật lấy từ 『敬語の指針』(文化審議会答申, 2007, 文化庁).
// Nội dung website 文化庁 theo 文部科学省ウェブサイト利用規約 (政府標準利用規約 2.0, tương thích CC BY 4.0):
// được sao chép/chỉnh sửa, phải ghi nguồn và ghi rõ đã chỉnh sửa. Phần tiếng Việt là bản dịch + giải thích của app.

export const KEIGO_SOURCE = {
  title: '敬語の指針（文化審議会答申・平成19年2月2日）',
  publisher: '文化庁',
  url: 'https://www.bunka.go.jp/seisaku/bunkashingikai/kokugo/hokoku/pdf/keigo_tosin.pdf',
  terms: 'https://www.mext.go.jp/b_menu/1351168.htm',
  credit: '出典：文化庁「敬語の指針」（https://www.bunka.go.jp/seisaku/bunkashingikai/kokugo/hokoku/pdf/keigo_tosin.pdf）を加工して作成',
};

export type KeigoKind = 'sonkei' | 'kenjou1' | 'kenjou2' | 'teinei' | 'bika';

export interface KeigoExample { ja: string; vi: string; plain?: string }

export interface KeigoType {
  id: KeigoKind;
  name: string;      // 尊敬語
  reading: string;   // そんけいご
  pattern: string;   // 「いらっしゃる・おっしゃる」型
  vi: string;        // tên tiếng Việt
  definition: string; // định nghĩa gốc
  definitionVi: string;
  words: string[];   // 該当語例
  examples: KeigoExample[];
  points: string[];  // giải thích tiếng Việt
  page: number;      // trang trong 指針
}

export const KEIGO_TYPES: KeigoType[] = [
  {
    id: 'sonkei', name: '尊敬語', reading: 'そんけいご', pattern: '「いらっしゃる・おっしゃる」型', vi: 'Tôn kính ngữ',
    definition: '相手側又は第三者の行為・ものごと・状態などについて，その人物を立てて述べるもの。',
    definitionVi: 'Nói về hành động, sự vật, trạng thái của phía người nghe hoặc người thứ ba, nâng người đó lên.',
    words: ['いらっしゃる', 'おっしゃる', 'なさる', '召し上がる', 'お使いになる', '御利用になる', '読まれる', '始められる', 'お名前', '御住所', 'お忙しい', '御立派'],
    examples: [
      { ja: '先生は来週海外へいらっしゃるんでしたね。', plain: '先生は来週海外へ行くんでしたね。', vi: 'Tuần sau thầy đi nước ngoài phải không ạ.' },
      { ja: '先生はお忙しいようですね。', vi: 'Thầy có vẻ bận nhỉ.' },
      { ja: '先生が御指導くださる。', vi: 'Thầy chỉ dạy cho (mình được nhờ ơn).' },
    ],
    points: [
      'Dùng cho hành động của NGƯỜI KHÁC mà mình muốn nâng lên (người nghe, người nhà của họ, hoặc người thứ ba đáng kính).',
      'Không chỉ động từ: danh từ (お名前 – tên của người đó) và tính từ (お忙しい – người đó bận) cũng có dạng tôn kính.',
      '「くださる」 vừa nâng người làm, vừa thể hiện mình nhận được ơn từ hành động đó.',
    ],
    page: 14,
  },
  {
    id: 'kenjou1', name: '謙譲語Ⅰ', reading: 'けんじょうご いち', pattern: '「伺う・申し上げる」型', vi: 'Khiêm nhường ngữ I',
    definition: '自分側から相手側又は第三者に向かう行為・ものごとなどについて，その向かう先の人物を立てて述べるもの。',
    definitionVi: 'Nói về hành động của phía mình HƯỚNG TỚI người khác, để nâng người được hướng tới.',
    words: ['伺う', '申し上げる', 'お目に掛かる', '差し上げる', 'お届けする', '御案内する', '（立てるべき人物への）お手紙', '御説明'],
    examples: [
      { ja: '先生のところに伺いたいんですが……。', plain: '先生のところに行きたいんですが……。', vi: 'Em muốn đến chỗ thầy ạ…' },
      { ja: 'あ，先生，そのかばん，私がお持ちします。', vi: 'A, thầy ơi, cái cặp đó để em cầm cho ạ.' },
      { ja: '先生に御指導いただく。', vi: 'Được thầy chỉ dạy (mình nhận ơn).' },
    ],
    points: [
      'Phải có một người "được hướng tới" đáng nâng: 先生のところに伺います được, nhưng 弟のところに伺います là sai (em trai mình không cần nâng).',
      'Nâng NGƯỜI ĐƯỢC HƯỚNG TỚI, không phải người đang nghe mình nói.',
      'Có thể dùng không kèm ます: 明日先生のところに伺う(よ) vẫn tự nhiên.',
    ],
    page: 15,
  },
  {
    id: 'kenjou2', name: '謙譲語Ⅱ（丁重語）', reading: 'けんじょうご に（ていちょうご）', pattern: '「参る・申す」型', vi: 'Khiêm nhường ngữ II (lời trang trọng)',
    definition: '自分側の行為・ものごとなどを，話や文章の相手に対して丁重に述べるもの。',
    definitionVi: 'Nói về hành động của phía mình một cách trang trọng với NGƯỜI ĐANG NGHE.',
    words: ['参る', '申す', 'いたす', 'おる', '拙著', '小社'],
    examples: [
      { ja: '明日から海外へ参ります。', plain: '明日から海外へ行きます。', vi: 'Từ mai tôi đi nước ngoài ạ.' },
      { ja: 'あ，バスが参りました。', vi: 'A, xe buýt đến rồi ạ.' },
      { ja: '弟のところに参ります。', vi: 'Tôi đến chỗ em trai ạ. (đúng – trang trọng với người nghe)' },
    ],
    points: [
      'Hướng tới NGƯỜI NGHE, nên dùng được cả khi không có ai đáng nâng: 弟のところに参ります là đúng.',
      'Thường đi kèm ます; 明日先生のところに参る(よ) nghe không tự nhiên.',
      'KHÔNG dùng cho hành động của người cần nâng: 「先生は来週海外へ参ります」「どちらから参りましたか」 đều sai.',
      'Dùng được cho sự vật/người thứ ba không cần nâng: バスが参りました, 夜も更けて参りました.',
      '「お(ご)……いたす」 (お待ちいたします) = vừa là khiêm nhường ngữ I vừa là II.',
    ],
    page: 18,
  },
  {
    id: 'teinei', name: '丁寧語', reading: 'ていねいご', pattern: '「です・ます」型', vi: 'Lịch sự ngữ',
    definition: '話や文章の相手に対して丁寧に述べるもの。',
    definitionVi: 'Nói lịch sự với người nghe/người đọc.',
    words: ['です', 'ます', '（で）ございます'],
    examples: [
      { ja: '次は来月十日です。', plain: '次は来月十日だ。', vi: 'Lần tới là ngày 10 tháng sau.' },
      { ja: '６時に起きます。', plain: '６時に起きる。', vi: 'Tôi dậy lúc 6 giờ.' },
    ],
    points: [
      '「(で)ございます」 lịch sự hơn です, ngang mức khiêm nhường ngữ II.',
      'Khác khiêm nhường ngữ II: です・ます dùng cho mọi nội dung, không chỉ việc của phía mình.',
      'Tính từ + ございます: たかい→たこうございます, おいしい→おいしゅうございます, かるい→かるうございます, おもい→おもうございます.',
    ],
    page: 20,
  },
  {
    id: 'bika', name: '美化語', reading: 'びかご', pattern: '「お酒・お料理」型', vi: 'Mỹ hóa ngữ',
    definition: 'ものごとを，美化して述べるもの。',
    definitionVi: 'Nói về sự vật một cách đẹp, nhã nhặn hơn.',
    words: ['お酒', 'お料理', '御祝儀'],
    examples: [
      { ja: 'お酒は百薬の長なんだよ。', vi: 'Rượu là thuốc tốt nhất trong trăm loại thuốc đấy.' },
      { ja: '先生はお酒を召し上がりますか。', vi: 'Thầy có dùng rượu không ạ?' },
    ],
    points: [
      'Không nâng ai cả, chỉ làm lời nói đẹp hơn.',
      'Khi nói với người cần kính trọng thì nên dùng: 「先生はお酒を召し上がりますか」 hay hơn 「先生は酒を召し上がりますか」.',
    ],
    page: 21,
  },
];

export interface KeigoRule { id: string; title: string; vi: string; good: KeigoExample[]; bad: KeigoExample[]; page: number }

export const KEIGO_RULES: KeigoRule[] = [
  {
    id: 'jibun', title: '自分側は立てない — Không nâng phía mình', page: 22,
    vi: '"Phía mình" gồm cả gia đình mình (và đồng nghiệp khi nói với người ngoài). Không dùng tôn kính ngữ hay khiêm nhường ngữ I để nâng họ. Muốn trang trọng thì dùng khiêm nhường ngữ II.',
    good: [{ ja: '父は来週海外へ参ります。', vi: 'Bố tôi tuần sau đi nước ngoài ạ.' }, { ja: '明日父のところに参ります。', vi: 'Mai tôi đến chỗ bố ạ.' }],
    bad: [{ ja: '父は来週海外へいらっしゃいます。', vi: 'Nâng bố mình → sai.' }, { ja: '明日父のところに伺います。', vi: '伺う nâng người được hướng tới (bố mình) → sai.' }],
  },
  {
    id: 'ippankei', title: 'Dạng chung: お(ご)……になる / お(ご)……する', page: 24,
    vi: 'Tôn kính: お＋動詞ます形＋になる (読む→お読みになる), ご＋漢語＋になる (利用する→御利用になる), hoặc ……(ら)れる (読まれる, 来られる). Khiêm nhường I: お(ご)……する (届ける→お届けする, 案内する→御案内する). Quy tắc chung: お＋từ thuần Nhật, ご(御)＋từ Hán.',
    good: [{ ja: 'お読みになる・御利用になる・読まれる', vi: 'Tôn kính (người khác đọc / sử dụng).' }, { ja: 'お届けする・御案内する', vi: 'Khiêm nhường I (mình giao / dẫn đường cho người khác).' }],
    bad: [{ ja: 'お持ちしますか。（相手が持っていくか尋ねる）', vi: 'お……する là khiêm nhường; hỏi người khác có mang không thì phải là お持ちになりますか.' }, { ja: '御利用される・御説明される', vi: 'Theo chuẩn mực, đây không phải dạng tôn kính thích hợp.' }],
  },
  {
    id: 'henkaku', title: 'Dạng đặc biệt của お……になる', page: 25,
    vi: 'Một số động từ không theo khuôn お……になる thông thường, phải học thuộc. Có động từ không ghép được với お(ご).',
    good: [{ ja: '御覧になる（←見る）・おいでになる（←行く・来る・いる）', vi: 'Xem / đi, đến, ở.' }, { ja: 'お休みになる（←寝る）・お召しになる（←着る）', vi: 'Ngủ / mặc.' }, { ja: 'お亡くなりになる・亡くなられる', vi: 'Qua đời (thay cho ×お死にになる).' }, { ja: '失敗なさる・運転なさる', vi: 'Thay cho ×御失敗になる, ×御運転になる.' }],
    bad: [{ ja: 'お死にになる・御失敗になる・御運転になる', vi: 'Không ghép được お(ご) theo thói quen.' }],
  },
  {
    id: 'kanou', title: 'Thể khả năng: chia kính ngữ trước, rồi mới đổi sang khả năng', page: 25,
    vi: 'Tôn kính + khả năng: 召し上がれる, お読みになれる, 御利用になれる. お(ご)……できる là khả năng của khiêm nhường I (mình làm được), không dùng cho người khác.',
    good: [{ ja: '全問正しくお答えになれたら，賞品を進呈します。', vi: 'Nếu quý khách trả lời đúng tất cả, sẽ được tặng quà.' }, { ja: '伺える・お届けできる・御報告できる', vi: 'Khả năng của khiêm nhường I (mình có thể …).' }],
    bad: [{ ja: '全問正しくお答えできたら，賞品を進呈します。', vi: 'お答えできる là "mình có thể trả lời" → sai khi nói về người khác.' }],
  },
  {
    id: 'nijuu', title: '二重敬語 — Kính ngữ chồng hai lần', page: 30,
    vi: 'Dùng cùng một loại kính ngữ hai lần cho một từ thường bị coi là không thích hợp. Một số đã thành thói quen và được chấp nhận.',
    good: [{ ja: 'お召し上がりになる・お見えになる', vi: 'Tôn kính kép đã thành thói quen, chấp nhận được.' }, { ja: 'お伺いする・お伺いいたす・お伺い申し上げる', vi: 'Khiêm nhường kép đã thành thói quen.' }],
    bad: [{ ja: 'お読みになられる', vi: 'お読みになる + られる → hai lần tôn kính.' }],
  },
  {
    id: 'renketsu', title: '敬語連結 — Nối hai kính ngữ bằng 「て」', page: 30,
    vi: 'Mỗi từ được chia kính ngữ riêng rồi nối bằng て thì không phải 二重敬語, về cơ bản chấp nhận được. Nhưng nếu một vế lại nâng nhầm người thì sai.',
    good: [{ ja: 'お読みになっていらっしゃる', vi: '読んでいる → cả 読む và いる đều tôn kính.' }, { ja: '御案内くださる・御案内いただく', vi: 'Thầy dẫn đường cho mình (đúng).' }],
    bad: [{ ja: '先生は私を御案内してくださった。', vi: '御案内する là khiêm nhường → nâng "tôi" → sai. Bỏ して: 御案内くださった.' }, { ja: '先生は私の家に伺ってくださった。', vi: '伺う nâng nơi được hướng tới (nhà tôi) → sai.' }],
  },
  {
    id: 'uchi', title: 'ウチ・ソト — Người trong / người ngoài', page: 43,
    vi: 'Khi nói với người ngoài công ty (khách hàng), cấp trên của mình là "người trong" → không gắn chức danh sau tên, không dùng tôn kính ngữ cho họ.',
    good: [{ ja: '田中・部長の田中', vi: 'Gọi trưởng phòng Tanaka bên mình khi nói với đối tác.' }, { ja: '弊社の部長・うちの部長', vi: 'Không nhắc tên.' }],
    bad: [{ ja: '田中部長', vi: 'Gọi kèm chức danh = không coi là người trong → không thích hợp.' }],
  },
];

export interface KeigoForm { ja: string; kana: string }
export interface KeigoVerb {
  id: string;
  plain: string; plainKana: string; vi: string;
  sonkei: KeigoForm[]; kenjou1: KeigoForm[]; kenjou2: KeigoForm[];
  note?: string;
}

const f = (ja: string, kana = ja): KeigoForm => ({ ja, kana });

// Chỉ các 特定形 mà 指針 liệt kê (第2章 第2: trang 24–28).
export const KEIGO_VERBS: KeigoVerb[] = [
  { id: 'iku', plain: '行く', plainKana: 'いく', vi: 'đi', sonkei: [f('いらっしゃる'), f('おいでになる')], kenjou1: [f('伺う', 'うかがう')], kenjou2: [f('参る', 'まいる')], note: '伺う chỉ dùng khi đi thăm người cần nâng (= 訪ねる).' },
  { id: 'kuru', plain: '来る', plainKana: 'くる', vi: 'đến', sonkei: [f('いらっしゃる'), f('見える', 'みえる'), f('おいでになる')], kenjou1: [], kenjou2: [f('参る', 'まいる')], note: 'お見えになる là 二重敬語 nhưng đã thành thói quen.' },
  { id: 'iru', plain: 'いる', plainKana: 'いる', vi: 'ở, có mặt', sonkei: [f('いらっしゃる'), f('おいでになる')], kenjou1: [], kenjou2: [f('おる')] },
  { id: 'iu', plain: '言う', plainKana: 'いう', vi: 'nói', sonkei: [f('おっしゃる')], kenjou1: [f('申し上げる', 'もうしあげる')], kenjou2: [f('申す', 'もうす')] },
  { id: 'suru', plain: 'する', plainKana: 'する', vi: 'làm', sonkei: [f('なさる')], kenjou1: [], kenjou2: [f('いたす')] },
  { id: 'taberu', plain: '食べる・飲む', plainKana: 'たべる・のむ', vi: 'ăn, uống', sonkei: [f('召し上がる', 'めしあがる')], kenjou1: [], kenjou2: [] },
  { id: 'kureru', plain: 'くれる', plainKana: 'くれる', vi: 'cho (mình)', sonkei: [f('下さる', 'くださる')], kenjou1: [], kenjou2: [] },
  { id: 'miru', plain: '見る', plainKana: 'みる', vi: 'xem, nhìn', sonkei: [f('御覧になる', 'ごらんになる')], kenjou1: [f('拝見する', 'はいけんする')], kenjou2: [] },
  { id: 'neru', plain: '寝る', plainKana: 'ねる', vi: 'ngủ', sonkei: [f('お休みになる', 'おやすみになる')], kenjou1: [], kenjou2: [] },
  { id: 'kiru', plain: '着る', plainKana: 'きる', vi: 'mặc', sonkei: [f('お召しになる', 'おめしになる')], kenjou1: [], kenjou2: [] },
  { id: 'shitteiru', plain: '知っている', plainKana: 'しっている', vi: 'biết', sonkei: [f('御存じだ', 'ごぞんじだ')], kenjou1: [f('存じ上げている', 'ぞんじあげている')], kenjou2: [f('存じている', 'ぞんじている')], note: 'Phủ định: 存じ上げません / 存じません cũng được dùng.' },
  { id: 'tazuneru', plain: '訪ねる', plainKana: 'たずねる', vi: 'đến thăm', sonkei: [], kenjou1: [f('伺う', 'うかがう')], kenjou2: [] },
  { id: 'kiku', plain: '聞く・尋ねる', plainKana: 'きく・たずねる', vi: 'hỏi, nghe', sonkei: [], kenjou1: [f('伺う', 'うかがう')], kenjou2: [] },
  { id: 'ageru', plain: 'あげる', plainKana: 'あげる', vi: 'cho, tặng', sonkei: [], kenjou1: [f('差し上げる', 'さしあげる')], kenjou2: [] },
  { id: 'morau', plain: 'もらう', plainKana: 'もらう', vi: 'nhận', sonkei: [], kenjou1: [f('頂く', 'いただく')], kenjou2: [] },
  { id: 'au', plain: '会う', plainKana: 'あう', vi: 'gặp', sonkei: [], kenjou1: [f('お目に掛かる', 'おめにかかる')], kenjou2: [] },
  { id: 'miseru', plain: '見せる', plainKana: 'みせる', vi: 'cho xem', sonkei: [], kenjou1: [f('お目に掛ける', 'おめにかける'), f('御覧に入れる', 'ごらんにいれる')], kenjou2: [] },
  { id: 'kariru', plain: '借りる', plainKana: 'かりる', vi: 'mượn', sonkei: [], kenjou1: [f('拝借する', 'はいしゃくする')], kenjou2: [] },
  { id: 'omou', plain: '思う', plainKana: 'おもう', vi: 'nghĩ', sonkei: [], kenjou1: [], kenjou2: [f('存じる', 'ぞんじる')] },
];

export const VERB_COLUMNS: { key: 'sonkei' | 'kenjou1' | 'kenjou2'; name: string; vi: string }[] = [
  { key: 'sonkei', name: '尊敬語', vi: 'Tôn kính' },
  { key: 'kenjou1', name: '謙譲語Ⅰ', vi: 'Khiêm nhường I' },
  { key: 'kenjou2', name: '謙譲語Ⅱ', vi: 'Khiêm nhường II' },
];

export interface KeigoQuestion {
  id: string;
  context: string;           // tình huống (tiếng Việt)
  ja: string;                // câu có ＿＿ (hoặc rỗng nếu chỉ chọn cách nói)
  options: string[];
  answer: number;            // index đáp án đúng
  explain: string;           // giải thích tiếng Việt
  ref: string;               // vị trí trong 指針
}

// Mỗi câu: cách nói đúng/sai đều là ví dụ chính 指針 nêu, không tự đặt câu mới.
export const KEIGO_QUESTIONS: KeigoQuestion[] = [
  { id: 'q11', context: 'Bạn muốn hỏi xem trưởng phòng có tự mang tập hồ sơ đến phòng họp không.', ja: '課長，そのファイルも会議室に＿＿か。', options: ['お持ちになります', 'お持ちします'], answer: 0,
    explain: 'お持ちする là khiêm nhường I → nghe như "để em mang nhé?", nên trưởng phòng mới đáp "ừ, nhờ cậu". Hỏi việc của cấp trên phải dùng tôn kính お持ちになる.', ref: '【11】 p.37' },
  { id: 'q10', context: 'Lễ tân hướng dẫn khách hỏi người phụ trách.', ja: '担当者に＿＿ください。', options: ['お聞き', '伺って', 'お聞きして'], answer: 0,
    explain: '伺う và お聞きする đều là khiêm nhường I → lại nâng người phụ trách (người bên mình), không nâng khách. Đúng: お聞きください hoặc お尋ねください.', ref: '【10】 p.37' },
  { id: 'q08', context: 'Thông báo ở ga: khách không thể lên tàu này.', ja: '御乗車＿＿。', options: ['になれません', 'できません'], answer: 0,
    explain: 'ご……できる là thể khả năng của khiêm nhường I (mình làm được). Việc của khách phải dùng tôn kính: 御乗車になれません. Cũng có thể nói 御乗車いただけません hoặc 御乗車はできません.', ref: '【8】 p.36' },
  { id: 'kanou', context: 'Thông báo trò chơi có thưởng cho khách.', ja: '全問正しく＿＿たら，賞品を進呈します。', options: ['お答えになれ', 'お答えでき'], answer: 0,
    explain: 'Muốn thêm nghĩa khả năng vào tôn kính ngữ: chia お答えになる trước rồi đổi sang khả năng → お答えになれる. お答えできる là "mình có thể trả lời".', ref: '第2章 第2 1(1)② p.25' },
  { id: 'q09', context: 'Muốn nói kính ngữ của 「分かりにくい」 (người nghe là người trên).', ja: '', options: ['お分かりになりにくい', 'お分かりにくい'], answer: 0,
    explain: 'Với dạng 動詞＋にくい/やすい, chỉ đổi phần động từ sang tôn kính: 分かる→お分かりになる + にくい. Tương tự: お読みになりやすい.', ref: '【9】 p.37' },
  { id: 'q07', context: 'Hỏi thầy giáo có hay dùng (đến) quán này không.', ja: '先生もこの店をよく＿＿んですか。', options: ['御利用になる', '御利用される'], answer: 0,
    explain: 'Theo chuẩn mực, 御利用される (ご……する＋れる) không được coi là tôn kính ngữ thích hợp. Dạng đúng: 利用される・利用なさる・御利用になる・御利用なさる.', ref: '【7】 p.36' },
  { id: 'q12', context: 'Tờ thông báo kiểm tra thiết bị phòng cháy gửi các hộ dân.', ja: '来週の日曜日に消防設備等の点検に伺いますが，＿＿必要はありません。', options: ['御在宅の', '御在宅する'], answer: 0,
    explain: 'ご……する là khuôn khiêm nhường I, không dùng cho việc của người nhận thông báo. Đúng: 御在宅の必要 hoặc 御在宅なさる必要.', ref: '【12】 p.38' },
  { id: 'q13', context: 'Nói với thầy Katō, muốn nâng thầy Tanaka (một người thầy khác).', ja: '明日は，田中先生のところに＿＿。', options: ['伺います', '参ります'], answer: 0,
    explain: '参る (khiêm nhường II) chỉ trang trọng với người đang nghe (thầy Katō), không nâng thầy Tanaka. Muốn nâng người được hướng tới thì dùng 伺う (khiêm nhường I).', ref: '【13】 p.38' },
  { id: 'jibun', context: 'Nói với người ngoài về bố mình.', ja: '父は来週海外へ＿＿。', options: ['参ります', 'いらっしゃいます'], answer: 0,
    explain: 'Không nâng người nhà mình bằng tôn kính ngữ. Muốn trang trọng với người nghe thì dùng khiêm nhường II: 参ります (hoặc đơn giản 行きます).', ref: '第2章 第1 6 p.22' },
  { id: 'otouto', context: 'Nói với người trên rằng mình sẽ đến chỗ em trai.', ja: '弟のところに＿＿。', options: ['参ります', '伺います'], answer: 0,
    explain: '伺う nâng người được hướng tới → nâng em trai mình là sai. 参る trang trọng với người nghe, không nâng em → đúng.', ref: '【13】 p.38' },
  { id: 'sensei', context: 'Nói về chuyến đi nước ngoài của thầy giáo.', ja: '先生は来週海外へ＿＿。', options: ['いらっしゃいます', '参ります'], answer: 0,
    explain: 'Khiêm nhường II chỉ dùng cho phía mình; dùng 参る cho hành động của thầy là không thích hợp.', ref: '第2章 第1 3 p.18' },
  { id: 'dochira', context: 'Hỏi khách từ đâu đến.', ja: '', options: ['どちらからいらっしゃったんですか。', 'どちらから参りましたか。'], answer: 0,
    explain: '参る là khiêm nhường II, không dùng cho hành động của người nghe. Hỏi khách dùng tôn kính いらっしゃる.', ref: '第2章 第1 3 p.18' },
  { id: 'nijuu', context: 'Dạng tôn kính đúng (không phải 二重敬語) của 「読む」.', ja: '', options: ['お読みになる', 'お読みになられる'], answer: 0,
    explain: 'お読みになられる = お読みになる + られる, chồng hai lần tôn kính → thường bị coi là không thích hợp.', ref: '第2章 第2 6(2) p.30' },
  { id: 'annai', context: 'Kể rằng thầy giáo đã dẫn đường cho mình.', ja: '先生は私を＿＿。', options: ['御案内くださった', '御案内してくださった'], answer: 0,
    explain: '御案内する là khiêm nhường I → nâng "tôi", nên 御案内してくださった sai. Bỏ して thành khuôn ご……くださる: 御案内くださった.', ref: '第2章 第2 6(3) p.31' },
  { id: 'q24', context: 'Nói với nhân viên công ty đối tác về trưởng phòng Tanaka bên mình.', ja: '', options: ['部長の田中', '田中部長'], answer: 0,
    explain: 'Với người ngoài, cấp trên bên mình là "người trong" (ウチ): gọi 田中 hoặc 部長の田中. 田中部長 không phải cách gọi người trong.', ref: '【24】 p.44' },
  { id: 'q25a', context: 'Dẫn chương trình tiệc có nhiều khách ngoài công ty, mời giám đốc phát biểu.', ja: '社長からごあいさつを＿＿。', options: ['申し上げます', '頂きます'], answer: 0,
    explain: 'Có khách ngoài → giám đốc là người trong, không nâng. 申し上げる nâng người nghe lời chào (khách).', ref: '【25】 p.44' },
  { id: 'q25b', context: 'Dẫn chương trình tiệc cuối năm chỉ có nhân viên trong công ty.', ja: '社長からごあいさつを＿＿。', options: ['頂きます', '申し上げます'], answer: 0,
    explain: 'Chỉ có người trong công ty → nâng giám đốc: 頂きます (khiêm nhường I, hướng tới giám đốc).', ref: '【25】 p.44' },
  { id: 'q27', context: 'Cấp trên vừa xong việc làm hồ sơ cùng bạn và ra về.', ja: '', options: ['お疲れ様でございました。', '御苦労様でした。'], answer: 0,
    explain: '御苦労様 là lời hỏi thăm của người trên với người dưới, không dùng với cấp trên. お疲れ様でございました dùng được với mọi người. Với người dạy việc cho mình thì nói ありがとうございました.', ref: '【27】 p.45' },
  { id: 'q30a', context: 'Muốn hỏi trưởng phòng (giỏi tiếng Anh) có nói được tiếng Pháp không.', ja: '部長は，フランス語も＿＿か。', options: ['お話しになります', 'お話しになれるんです'], answer: 0,
    explain: 'Hỏi thẳng năng lực của người trên (〜になれるか) dễ bị thất lễ. Hỏi như hỏi sự việc: お話しになりますか.', ref: '【30】 p.47' },
  { id: 'q30b', context: 'Muốn mời trưởng phòng uống cà phê.', ja: '', options: ['コーヒーをお飲みになりますか。', '課長もお飲みになりたいですか。'], answer: 0,
    explain: 'Hỏi thẳng mong muốn của người trên (〜たいですか) là đi sâu vào lòng họ. Nói お飲みになりますか hoặc コーヒーいかがですか.', ref: '【30】 p.47' },
  { id: 'q31', context: 'Nhờ đồng nghiệp một việc, mình không phải người phụ trách.', ja: 'この仕事をして＿＿。', options: ['いただけますか', 'いただきます'], answer: 0,
    explain: 'していただきます nghe như mình có quyền quyết định → gắt. Để người kia tự quyết: していただけますか, お願いできますか.', ref: '【31】 p.48' },
  { id: 'q34', context: 'Nhân viên nhà hàng xác nhận món đã ra đủ chưa.', ja: '御注文の品は＿＿でしょうか。', options: ['そろいました', 'おそろいになりました'], answer: 0,
    explain: 'お……になる là tôn kính → lại đi nâng "món ăn". Đúng: そろいましたでしょうか hoặc 以上でよろしいでしょうか.', ref: '【34】 p.50' },
  { id: 'q16', context: 'Nói về chuyến du lịch của chính mình.', ja: '', options: ['私の旅行', '私の御旅行'], answer: 0,
    explain: 'Không gắn お/御 để nâng việc của chính mình (私のお考え, 私の御旅行 là sai). Nhưng お待ちする, 御説明する (khiêm nhường I) thì đúng.', ref: '【16】 p.39' },
  { id: 'q20', context: 'Bạn chủ trì cuộc họp, muốn hỏi ý kiến anh Satō (đàn anh hơn 1 năm).', ja: '＿＿はどう考えますか。', options: ['佐藤さん', 'あなた'], answer: 0,
    explain: 'あなた hiện nay thường dùng với người ngang hoặc dưới mình, khó dùng với người trên. Gọi tên, hoặc nói お考えをお聞かせください.', ref: '【20】 p.42' },
  { id: 'q21', context: 'Ghi địa chỉ người nhận trên phong bì gửi thầy Yamada.', ja: '', options: ['○○中学校 山田一郎先生', '○○中学校 山田一郎先生御中'], answer: 0,
    explain: '御中 dùng khi gửi cho cả tổ chức, không ghi tên người cụ thể. Đã có tên thì chỉ ghi 山田一郎先生.', ref: '【21】 p.43' },
];

export interface KeigoSituation {
  id: string; ref: string; group: string;
  ja: string;      // câu hỏi trong 指針 (nguyên văn)
  vi: string;      // dịch
  bad?: string;    // cách nói có vấn đề
  good: string[];  // cách nói chỉ định
  explain: string; // tóm tắt giải thích
}

// 第3章 (trang 36–50): câu hỏi giữ nguyên văn, phần giải thích tóm tắt bằng tiếng Việt.
export const KEIGO_SITUATIONS: KeigoSituation[] = [
  { id: 's10', ref: '【10】', group: 'Quầy lễ tân',
    ja: '受付の人に，「担当者に伺ってください。」と言われたが，客に対する言い方としては，何だか妙な感じがした。どこが変なのだろうか。',
    vi: 'Lễ tân nói với tôi 「担当者に伺ってください」, nghe là lạ với cách nói với khách. Sai ở đâu?',
    bad: '担当者に伺ってください。', good: ['担当者にお聞きください。', '担当者にお尋ねください。'],
    explain: '伺う là khiêm nhường I, không dùng cho hành động của khách; nó còn nâng người phụ trách (người bên mình). Phải dùng tôn kính お聞きください.' },
  { id: 's11', ref: '【11】', group: 'Công sở',
    ja: '「課長，そのファイルも会議室にお持ちしますか。」と尋ねたところ，「うん，よろしく頼むよ。」と言われてしまった。',
    vi: 'Tôi hỏi trưởng phòng 「お持ちしますか」 (ý hỏi anh ấy có mang không), thì bị đáp "ừ, nhờ cậu nhé".',
    bad: '課長，そのファイルも会議室にお持ちしますか。', good: ['課長，そのファイルも会議室にお持ちになりますか。'],
    explain: 'お持ちする là khiêm nhường I = mình mang. Hỏi về việc của cấp trên phải dùng tôn kính お持ちになる.' },
  { id: 's08', ref: '【8】', group: 'Thông báo nơi công cộng',
    ja: '駅のアナウンスで「御乗車できません。」と言っているが，この敬語の形は適切なのだろうか。',
    vi: 'Loa ở ga nói 「御乗車できません」. Dạng kính ngữ này có đúng không?',
    bad: '御乗車できません。', good: ['御乗車になれません。', '御乗車いただけません。', '御乗車はできません。'],
    explain: 'ご……できる là khả năng của khiêm nhường I. Việc của hành khách dùng tôn kính khả năng ご……になれる. 御乗車はできません được vì は tách 御乗車 khỏi できません.' },
  { id: 's12', ref: '【12】', group: 'Thông báo nơi công cộng',
    ja: '「お知らせ」として配布された文書に，「来週の日曜日に消防設備等の点検に伺いますが，御在宅する必要はありません。」と書いてあった。',
    vi: 'Tờ thông báo ghi 「……御在宅する必要はありません」 (không cần có nhà). Có vấn đề gì?',
    bad: '御在宅する必要はありません。', good: ['御在宅なさる必要はありません。', '御在宅の必要はありません。'],
    explain: 'ご……する là khuôn khiêm nhường I, không dùng cho người nhận thông báo.' },
  { id: 's07', ref: '【7】', group: 'Dạng kính ngữ',
    ja: '「御利用される」「御説明される」のような形はよく使われていると思うし，自分も，例えば「先生もこの店をよく御利用されるんですか。」などと使ってきたのだが，ある人から，変な敬語だと指摘された。',
    vi: 'Tôi hay nói 「先生もこの店をよく御利用されるんですか」 thì bị nhắc là kính ngữ lạ.',
    bad: '御利用される', good: ['利用される', '利用なさる', '御利用になる', '御利用なさる'],
    explain: 'Có thể xem là ご利用する(khiêm nhường I)＋れる(tôn kính), nên theo chuẩn mực không được coi là tôn kính ngữ thích hợp.' },
  { id: 's09', ref: '【9】', group: 'Dạng kính ngữ',
    ja: '「分かりにくい」や「読みやすい」といった言葉を敬語にしようと思い，「お分かりにくい」，「お読みやすい」と言ったら，変な敬語だと言われた。',
    vi: 'Tôi nói 「お分かりにくい」「お読みやすい」 thì bị bảo là kính ngữ lạ.',
    bad: 'お分かりにくい・お読みやすい', good: ['お分かりになりにくい', 'お読みになりやすい'],
    explain: 'Chỉ chia phần động từ sang tôn kính (お分かりになる) rồi mới thêm にくい/やすい.' },
  { id: 's13', ref: '【13】', group: 'Thầy cô',
    ja: '加藤先生に向かって，もう一人の恩師である田中先生のことを話題にして「明日は，田中先生のところに参ります。」と言った。田中先生を十分に高める気持ちで言ったのだが，これで良かったのだろうか。',
    vi: 'Nói với thầy Katō rằng 「明日は，田中先生のところに参ります」 với ý nâng thầy Tanaka. Có được không?',
    bad: '田中先生のところに参ります。（田中先生を立てたい場合）', good: ['田中先生のところに伺います。'],
    explain: '参る chỉ trang trọng với người đang nghe (thầy Katō). Nâng người được hướng tới (thầy Tanaka) phải dùng 伺う.' },
  { id: 's14', ref: '【14】', group: 'Thông báo nơi công cộng',
    ja: '「御持参ください」，「お申し出ください」，「お申し込みください」などといった言い方には，「参る」や「申す」など，本来自分に使う敬語が入っているのでいつも気になっている。',
    vi: 'Các câu 「御持参ください」「お申し出ください」 có chứa 参る, 申す (vốn dùng cho mình) — có đúng không?',
    good: ['御持参ください', 'お申し出ください', 'お持ちください', 'おっしゃってください'],
    explain: '参る, 申す trong các từ này không còn mang nghĩa khiêm nhường II, nên dùng cho người khác vẫn được. Nếu thấy vướng thì đổi thành お持ちください, おっしゃってください.' },
  { id: 's15', ref: '【15】', group: 'Công sở',
    ja: '社長から，課長である私が，部下に企画をもっと積極的に出せと指示しておくように言われた。「はい，そのように申し伝えておきます。」と返事をしたのだが，これでは部下を高めることになってしまうのだろうか。',
    vi: 'Giám đốc bảo tôi (trưởng phòng) nhắc cấp dưới. Tôi đáp 「申し伝えておきます」 — có phải đang nâng cấp dưới không?',
    good: ['はい，そのように申し伝えておきます。'],
    explain: '申す là khiêm nhường II, trang trọng với người nghe (giám đốc), không nâng cấp dưới. Cách nói không có vấn đề.' },
  { id: 's16', ref: '【16】', group: 'Dạng kính ngữ',
    ja: '自分のことに「お」や「御」を付けてはいけないと習ったような気がするが，「お待ちしています」や「御説明をしたいのですが」などと言うときに，自分の動作なのに，「お」や「御」を付けるのは，おかしくないのだろうか。',
    vi: 'Không được gắn お/御 vào việc của mình, vậy 「お待ちしています」「御説明をしたいのですが」 có sai không?',
    bad: '私のお考え・私の御旅行', good: ['（先生を）お待ちする。', '（山田さんに）御説明をしたい。', '私のお菓子（美化語）'],
    explain: 'Khi hành động của mình hướng tới người cần nâng thì お/御 là khiêm nhường I → đúng. Sai là khi gắn お/御 để nâng chính việc của mình.' },
  { id: 's17', ref: '【17】', group: 'Kinh doanh',
    ja: 'いつも，「御利用いただきましてありがとうございます。」と言ったり，書いたりしているのだが，「御利用くださいまして」の方が良いのだろうか。',
    vi: 'Nên nói 「御利用いただきまして」 hay 「御利用くださいまして」?',
    good: ['御利用いただきましてありがとうございます。', '御利用くださいましてありがとうございます。'],
    explain: 'Cả hai đều đúng: いただく (khiêm nhường I, phía mình nhận ơn) và くださる (tôn kính, phía khách cho ơn) cùng nâng khách. Cảm nhận tùy người.' },
  { id: 's18', ref: '【18】', group: 'Kinh doanh',
    ja: '「させていただく」を余り使わない方が良いと聞いたが，実際には，見聞きすることが多い。また，自分でも「それでは，発表させていただきます。」などと言ってしまうが，どう考えれば良いのだろうか。',
    vi: 'Nghe nói không nên lạm dụng 「させていただく」. Tôi hay nói 「発表させていただきます」 thì sao?',
    good: ['コピーを取らせていただけますか。', '発表いたします。', '休業いたします。'],
    explain: 'させていただく hợp khi (a) cần sự cho phép của người kia và (b) mình được nhờ ơn. Thiếu điều kiện (a) thì 発表いたします gọn hơn. 「○○高校を卒業させていただきました」 thường bị coi là không hợp.' },
  { id: 's20', ref: '【20】', group: 'Công sở',
    ja: '会議の司会をしている時に，１年先輩の同僚に，「あなたはどう考えますか。」と言ったのだが，「あなた」は丁寧な言葉だとは思いつつ，ちょっと違和感を覚えた。',
    vi: 'Chủ trì họp, tôi hỏi đàn anh 「あなたはどう考えますか」 và thấy hơi kỳ.',
    bad: 'あなたはどう考えますか。', good: ['佐藤さんはどう考えますか。', 'お考えをお聞かせください。'],
    explain: 'あなた nay thường dùng với người ngang/dưới mình, nghe hơi lạnh. Với người trên, gọi tên hoặc dùng kính ngữ cho hành động của họ.' },
  { id: 's22', ref: '【22】', group: 'Gia đình',
    ja: '自分の家族について改まった場面で話すときには，「父・母」と呼ばなければいけないのだろうか。',
    vi: 'Trong dịp trang trọng, có phải gọi gia đình mình là 父・母 không?',
    bad: 'お父さん・お母さん（面接などで自分の家族を指して）', good: ['父・母・祖父・祖母・兄・姉'],
    explain: 'Trong phỏng vấn hay dịp trang trọng, khi nói về người nhà mình nên dùng 父・母. Nói chuyện thân mật thì 父親, おやじ… cũng được.' },
  { id: 's24', ref: '【24】', group: 'Kinh doanh',
    ja: '自分が日常は敬語を使って話している田中部長のことを，取引先の社員に話すときにウチ扱いにすることは分かるのだが，「田中」と呼び捨てにするのはどうも抵抗がある。',
    vi: 'Biết phải coi trưởng phòng Tanaka là "người trong" khi nói với đối tác, nhưng gọi trống 「田中」 thấy ngại.',
    bad: '田中部長', good: ['田中', '部長の田中', '弊社の部長', 'うちの部長'],
    explain: 'Gọi 田中 là theo quan hệ trong/ngoài, không phải gọi trống không. Có thể nói 部長の田中 hoặc tránh tên: 弊社の部長.' },
  { id: 's25', ref: '【25】', group: 'Kinh doanh',
    ja: '社内の忘年会で司会をすることになった。最初に，社長からのあいさつがあるのだが，その時，「社長からごあいさつを頂きます。」と「社長からごあいさつを申し上げます。」のどちらを言えば良いのだろうか。',
    vi: 'Dẫn tiệc cuối năm: nói 「ごあいさつを頂きます」 hay 「ごあいさつを申し上げます」?',
    good: ['社長からごあいさつを頂きます。（社員だけの会）', '社長からごあいさつを申し上げます。（社外の人が多い会）'],
    explain: 'Chỉ người trong công ty → nâng giám đốc (頂く). Nhiều khách ngoài → giám đốc là người trong, nâng khách (申し上げる).' },
  { id: 's26', ref: '【26】', group: 'Công sở',
    ja: '係長である自分が課長と一緒に部長室に行き，３人で話した。その時に，部長に対して「課長は，このようにおっしゃっていました。」と言ったところ，後で課長に「あのような場面では，わたしには敬語を使わなくていいよ。」と指摘を受けた。',
    vi: 'Tôi (phó phòng) nói với trưởng ban về trưởng phòng: 「課長は，このようにおっしゃっていました」, sau đó trưởng phòng bảo không cần dùng kính ngữ cho anh ấy.',
    good: ['課長は，このように申しておりました。', '課長は，このように言われていました。'],
    explain: 'Trước mặt trưởng ban, trưởng phòng không phải người cần nâng → dùng 申しておりました. Cũng có quan điểm cho phép nâng nhẹ (言われていました).' },
  { id: 's27', ref: '【27】', group: 'Công sở',
    ja: '時間外に仕事を教えてくれた上司に「どうも御苦労様でした。」と言ったら，「御苦労様はないだろう。」と笑われてしまった。',
    vi: 'Tôi nói 「御苦労様でした」 với cấp trên dạy việc ngoài giờ thì bị cười.',
    bad: 'どうも御苦労様でした。', good: ['どうもありがとうございました。', 'お疲れ様でございました。'],
    explain: '御苦労様 là lời của người trên với người dưới. Với cấp trên: cảm ơn (ありがとうございました) hoặc お疲れ様でございました.' },
  { id: 's28', ref: '【28】', group: 'Công sở',
    ja: '講演会の講師に対して，終了後の懇親会で会った時に，「すてきなネクタイですね。」と褒めてもいいのだろうか。',
    vi: 'Có nên khen diễn giả 「すてきなネクタイですね」 trong buổi giao lưu sau hội thảo?',
    bad: 'すてきなネクタイですね。（講師に）', good: ['分かりやすく教えていただき，ありがとうございました。'],
    explain: 'Khen đồ dùng, ngoại hình chỉ hợp giữa người thân. Với người trên, nên nói cảm ơn và nói bài giảng dễ hiểu, hữu ích.' },
  { id: 's29', ref: '【29】', group: 'Công sở',
    ja: '部長から「いい仕事をしたね。」と褒められたので，思わず「とんでもございません。」と言ったのだが，この表現は使わない方が良いとどこかで聞いたことを思い出した。',
    vi: 'Được trưởng ban khen, tôi đáp 「とんでもございません」 — nghe nói không nên dùng?',
    good: ['とんでもございません。', 'とんでもないです。'],
    explain: 'Khi khiêm tốn gạt lời khen, とんでもございません hiện được coi là không có vấn đề. Tránh nói とんでもないことでございます (dễ hiểu thành "lời khen của ngài thật quá đáng").' },
  { id: 's30', ref: '【30】', group: 'Công sở',
    ja: '英語に堪能な部長がフランス語もできるかどうかを尋ねたいのだが，「部長は，フランス語もお話しになれるんですか。」や「部長は，フランス語もお出来になるんですか。」と言うのは失礼なように思う。',
    vi: 'Muốn hỏi trưởng ban có nói được tiếng Pháp không, nhưng 「お話しになれるんですか」 nghe thất lễ.',
    bad: '部長は，フランス語もお話しになれるんですか。', good: ['フランス語もお話しになりますか。', 'コーヒーいかがですか。', '課長は，夏休みにはどちらへいらっしゃいますか。'],
    explain: 'Dạng kính ngữ không sai, nhưng hỏi thẳng năng lực/mong muốn/ý định của người trên là thất lễ. Hỏi như hỏi sự việc.' },
  { id: 's31', ref: '【31】', group: 'Công sở',
    ja: '同僚に仕事を頼む時に，自分が責任者ではなかったが，「この仕事をしていただきます。」と言ったら，きつい言い方だと言われてしまった。',
    vi: 'Nhờ đồng nghiệp: 「この仕事をしていただきます」 bị nói là gắt.',
    bad: 'この仕事をしていただきます。', good: ['この仕事をしていただけますか。', 'これお願いできますか。', 'お願いしてもいいですか。'],
    explain: 'Không có quyền quyết định thì đừng nói như ra lệnh. Để người kia quyết định bằng câu hỏi.' },
  { id: 's32', ref: '【32】', group: 'Công sở',
    ja: '同僚から突然「これ，お願いします。」と書類を置いていかれた時，何だか失礼な頼み方だと感じた。',
    vi: 'Đồng nghiệp bỗng đặt tài liệu xuống nói 「これ，お願いします」, thấy hơi thất lễ.',
    bad: 'これ，お願いします。（前置きなしで）', good: ['（すみませんが）これ，お願いできますか。', '（忙しいところ申し訳ないけど）お願いしてもいいですか。'],
    explain: 'Nhờ việc là làm phiền người khác: thêm lời mở đầu (すみませんが…) và dùng cách nói vòng (お願いできますか).' },
  { id: 's33', ref: '【33】', group: 'Công sở',
    ja: '「それ，取ってもらってもいい（ですか）。」「こちらの書類に書いていただいてもよろしいですか。」というような言い方をよく耳にする。',
    vi: 'Hay nghe 「取ってもらってもいいですか」「書いていただいてもよろしいですか」 — nghe vòng vo.',
    good: ['取ってください。', '書いていただけますか。'],
    explain: 'Đây là đổi lời nhờ thành lời xin phép để bớt ép người nghe, nhưng có thể nghe vòng vo. Khi nhờ đơn giản được thì nói thẳng.' },
  { id: 's34', ref: '【34】', group: 'Nhà hàng, cửa hàng',
    ja: 'レストランで働いているのだが，いつも「御注文の品はおそろいになりましたでしょうか。」と言いながら，何だか変な表現だと思う。',
    vi: 'Làm nhà hàng, tôi hay nói 「御注文の品はおそろいになりましたでしょうか」 và thấy lạ.',
    bad: '御注文の品はおそろいになりましたでしょうか。', good: ['御注文の品は，そろいましたでしょうか。', '御注文の品は，以上でよろしいでしょうか。'],
    explain: 'お……になる là tôn kính → đang nâng "món ăn". Bỏ tôn kính cho món ăn.' },
  { id: 's35', ref: '【35】', group: 'Thầy cô',
    ja: '東京の大学に通う地方出身の大学生だが，先日，クラスのコンパのことで，担任の先生に「先生も行かれますか。」と尋ねたのだが，敬語の使い方として，これで良かったのだろうか。',
    vi: 'Sinh viên tỉnh lẻ học ở Tokyo, hỏi thầy chủ nhiệm 「先生も行かれますか」 có ổn không?',
    good: ['先生もいらっしゃいますか。', '先生も行かれますか。'],
    explain: '行かれる không sai, nhưng ở vùng Tokyo いらっしゃる phổ biến và kính trọng hơn. Ở miền Tây Nhật, 言われる/行かれる dùng nhiều hơn.' },
];

// ── Phân biệt & mẹo nhớ ─────────────────────────────────────────────────────
// Mẹo và phân tích là của app (tiếng Việt); mọi câu tiếng Nhật minh hoạ vẫn lấy từ 指針.

/** 3 câu tự hỏi trước khi chọn kính ngữ (rút từ 第2章 第1 1–3, 6). */
export const KEIGO_DECISION: { q: string; yes: string; no: string }[] = [
  { q: 'Ai làm hành động này?', yes: 'Người khác (người nghe / người thứ ba) → nghĩ tới 尊敬語.', no: 'Mình hoặc người phía mình (gia đình, đồng nghiệp khi nói với người ngoài) → nghĩ tới 謙譲語.' },
  { q: 'Người làm có phải người cần nâng không? (ウチ・ソト)', yes: 'Dùng 尊敬語: いらっしゃる, お……になる.', no: 'Không nâng. Người nhà mình, món ăn, cấp trên của mình khi nói với khách → dùng dạng thường hoặc 謙譲語Ⅱ.' },
  { q: 'Hành động của mình có HƯỚNG TỚI một người đáng nâng không?', yes: '謙譲語Ⅰ: 伺う, 申し上げる, お……する (nâng người được hướng tới).', no: '謙譲語Ⅱ: 参る, 申す, いたす, おる (chỉ trang trọng với người đang nghe, thường kèm ます).' },
];

export interface KeigoTip { title: string; body: string; examples: KeigoExample[] }

export const KEIGO_TIPS: KeigoTip[] = [
  { title: 'TÔN người – KHIÊM mình',
    body: 'Tôn kính ngữ: nâng NGƯỜI LÀM (người ta làm). Khiêm nhường ngữ: phía MÌNH làm, mình đứng thấp xuống để người kia cao lên. Câu hỏi đầu tiên luôn là "ai làm?".',
    examples: [{ ja: '先生は来週海外へいらっしゃるんでしたね。', vi: 'Thầy đi → tôn kính.' }, { ja: '先生のところに伺いたいんですが……。', vi: 'Mình đi đến chỗ thầy → khiêm nhường.' }] },
  { title: 'NARU cho người – SURU cho mình',
    body: 'お……になる: người ta "trở thành" (なる) bậc cao → tôn kính. お……する: mình "làm" (する) cho người ta → khiêm nhường. Thấy する trong cụm có お/ご mà chủ ngữ là người khác → gần như chắc chắn sai.',
    examples: [{ ja: '課長，そのファイルも会議室にお持ちになりますか。', vi: 'Trưởng phòng mang → になる.' }, { ja: 'あ，先生，そのかばん，私がお持ちします。', vi: 'Em mang cho thầy → する.' }] },
  { title: 'Phép thử "em trai" để tách 謙譲語Ⅰ và Ⅱ',
    body: 'Thay người được hướng tới bằng 弟 (em trai mình). Câu vẫn tự nhiên → từ đó là Ⅱ (chỉ trang trọng với người nghe). Câu thành sai → từ đó là Ⅰ (nâng người được hướng tới).',
    examples: [{ ja: '弟のところに参ります。', vi: 'Tự nhiên → 参る là Ⅱ.' }, { ja: '弟のところに伺います。', vi: 'Sai (nâng em trai) → 伺う là Ⅰ.' }] },
  { title: 'が＋くださる ・ に＋いただく',
    body: 'Cùng nâng người cho mình ân huệ, chỉ khác chủ ngữ. くださる: người kia làm chủ ngữ (先生が). いただく: mình làm chủ ngữ, người kia đi với に. Cả hai đều đúng.',
    examples: [{ ja: '先生が御指導くださる。', vi: 'Thầy chỉ dạy (cho mình).' }, { ja: '先生に御指導いただく。', vi: 'Mình được thầy chỉ dạy.' }] },
  { title: 'Khả năng: chia kính ngữ TRƯỚC, đổi khả năng SAU',
    body: 'Người khác "có thể" → お……になれる. お……できる là khả năng của dạng khiêm nhường (mình có thể làm cho người ta).',
    examples: [{ ja: '御乗車になれません。', vi: 'Khách không thể lên tàu.' }, { ja: 'お届けできる', vi: 'Mình có thể giao (cho khách).' }] },
];

export interface KeigoConfusion {
  id: string;
  pair: [string, string];  // [dạng A, dạng B]
  who: [string, string];   // ai làm / tác dụng của từng dạng
  trap: string;            // vì sao dễ nhầm
  fix: string;             // cách nhớ / cách sửa
  good: KeigoExample;      // ví dụ đúng (từ 指針)
  bad?: KeigoExample;      // ví dụ sai (từ 指針)
  ref: string;
}

export const KEIGO_CONFUSIONS: KeigoConfusion[] = [
  { id: 'motsu', pair: ['お持ちになる', 'お持ちする'], who: ['Người trên mang (tôn kính)', 'Mình mang giúp người trên (khiêm nhường I)'],
    trap: 'Cả hai đều có お và nghe đều lịch sự, khác nhau chỉ ở になる / する.', fix: 'NARU cho người, SURU cho mình. Hỏi việc của cấp trên → になる.',
    good: { ja: '課長，そのファイルも会議室にお持ちになりますか。', vi: 'Trưởng phòng có mang tập hồ sơ đó đến phòng họp không ạ?' },
    bad: { ja: '課長，そのファイルも会議室にお持ちしますか。', vi: 'Thành ra "để em mang nhé?"' }, ref: '【11】' },
  { id: 'kiku', pair: ['お聞きください', '伺ってください'], who: ['Khách hỏi (tôn kính)', '伺う là khiêm nhường I: nâng người được hỏi'],
    trap: '伺う nghe rất kính trọng nên hay bị dùng cho khách.', fix: 'Mời khách làm gì → お……ください (tôn kính). Không bao giờ dùng 伺う / お……する cho hành động của khách.',
    good: { ja: '担当者にお聞きください。', vi: 'Xin quý khách hỏi người phụ trách.' },
    bad: { ja: '担当者に伺ってください。', vi: 'Nâng người phụ trách (người bên mình) thay vì khách.' }, ref: '【10】' },
  { id: 'kanou', pair: ['御乗車になれません', '御乗車できません'], who: ['Khách không thể (tôn kính + khả năng)', 'ご……できる = khả năng của khiêm nhường I'],
    trap: 'できる là thể khả năng quen thuộc nên ghép thẳng vào ご……', fix: 'Chia kính ngữ trước (御乗車になる) rồi mới đổi khả năng (なれる). Hoặc nói 御乗車いただけません.',
    good: { ja: '御乗車になれません。', vi: 'Quý khách không thể lên tàu.' },
    bad: { ja: '御乗車できません。', vi: 'Dạng khả năng của khiêm nhường.' }, ref: '【8】' },
  { id: 'ukagau-mairu', pair: ['伺う', '参る'], who: ['Khiêm nhường I: nâng nơi/người mình đến', 'Khiêm nhường II: chỉ trang trọng với người đang nghe'],
    trap: 'Cả hai đều là "đi" của phía mình, sách cũ gộp chung là 謙譲語.', fix: 'Phép thử "em trai": 弟のところに参ります được, 弟のところに伺います sai. Muốn nâng người thứ ba (thầy Tanaka) → 伺う.',
    good: { ja: '田中先生のところに伺います。', vi: 'Tôi sẽ đến chỗ thầy Tanaka (nâng thầy Tanaka).' },
    bad: { ja: '明日父のところに伺います。', vi: 'Nâng bố mình → sai.' }, ref: '【13】' },
  { id: 'irassharu-mairu', pair: ['いらっしゃる', '参る'], who: ['Người khác đi/đến (tôn kính)', 'Mình đi/đến (khiêm nhường II)'],
    trap: 'Cùng là kính ngữ của 行く・来る, chỉ khác ai đi.', fix: 'Ai đi? Thầy, khách → いらっしゃる. Mình, người nhà mình → 参る.',
    good: { ja: '先生は来週海外へいらっしゃるんでしたね。', vi: 'Tuần sau thầy đi nước ngoài phải không ạ.' },
    bad: { ja: '先生は来週海外へ参ります。', vi: '参る cho hành động của thầy → không thích hợp.' }, ref: '第2章 p.18' },
  { id: 'iru-oru', pair: ['いらっしゃる', 'おる'], who: ['Người khác có mặt (tôn kính)', 'Mình / người phía mình có mặt (khiêm nhường II)'],
    trap: 'Khi nghe điện thoại hay nói về đồng nghiệp, theo thói quen nâng cả người bên mình.', fix: 'Người phía mình (với khách) → おる và không thêm 先生/部長 sau tên.',
    good: { ja: '田中はおりません。', vi: 'Tanaka không có ở đây ạ (nói với phụ huynh / khách).' },
    bad: { ja: '父は来週海外へいらっしゃいます。', vi: 'Dùng tôn kính cho người nhà mình.' }, ref: '【23】' },
  { id: 'iu', pair: ['おっしゃる', '申す・申し上げる'], who: ['Người khác nói (tôn kính)', 'Mình / phía mình nói (khiêm nhường II / I)'],
    trap: 'Khi kể lại lời của cấp trên trước mặt cấp trên hơn nữa.', fix: 'Với trưởng ban, trưởng phòng là "phía mình" → 申しておりました.',
    good: { ja: '課長は，このように申しておりました。', vi: 'Trưởng phòng đã nói như thế này ạ (nói với trưởng ban).' },
    bad: { ja: '課長は，このようにおっしゃっていました。', vi: 'Có quan điểm cho phép, nhưng trưởng phòng đã nhắc là không cần.' }, ref: '【26】' },
  { id: 'kudasaru', pair: ['御利用くださる', '御利用いただく'], who: ['Khách làm chủ ngữ (tôn kính)', 'Mình làm chủ ngữ, nhận ơn (khiêm nhường I)'],
    trap: 'Nhiều người nghĩ いただく sai vì người dùng là khách.', fix: 'Cả hai đúng: が＋くださる, に＋いただく. Cùng nâng khách.',
    good: { ja: '御利用いただきましてありがとうございます。', vi: 'Cảm ơn quý khách đã sử dụng.' }, ref: '【17】' },
  { id: 'annai', pair: ['御案内くださる', '御案内してくださる'], who: ['Thầy dẫn đường cho mình (đúng)', 'して biến thành 御案内する (khiêm nhường) → nâng mình'],
    trap: 'Thêm して cho giống ～てくださる quen thuộc.', fix: 'Khuôn đúng: ご＋漢語＋くださる / いただく, không có して.',
    good: { ja: '御案内くださる', vi: '(Thầy) dẫn đường cho.' },
    bad: { ja: '先生は私を御案内してくださった。', vi: 'Nâng "tôi" → sai.' }, ref: '第2章 p.31' },
  { id: 'sareru', pair: ['御利用になる', '御利用される'], who: ['Tôn kính chuẩn', 'ご……する＋れる: không được coi là tôn kính thích hợp'],
    trap: 'Rất hay nghe ngoài đời nên tưởng là đúng.', fix: 'Dùng 御利用になる / 利用なさる / 利用される.',
    good: { ja: '御利用になる', vi: '(Người khác) sử dụng.' },
    bad: { ja: '御利用される', vi: 'Theo chuẩn mực là không thích hợp.' }, ref: '【7】' },
  { id: 'mono', pair: ['そろいました', 'おそろいになりました'], who: ['Nói về món ăn (bình thường)', 'Tôn kính → nâng món ăn'],
    trap: 'Muốn lịch sự với khách nên thêm お……になる vào mọi động từ.', fix: 'Chủ ngữ là đồ vật → không dùng tôn kính. Lịch sự với khách bằng でしょうか.',
    good: { ja: '御注文の品は，そろいましたでしょうか。', vi: 'Món quý khách gọi đã ra đủ chưa ạ?' },
    bad: { ja: '御注文の品はおそろいになりましたでしょうか。', vi: 'Đang nâng "món ăn".' }, ref: '【34】' },
  { id: 'jibun-o', pair: ['お待ちする', '私のお考え'], who: ['Mình chờ NGƯỜI KHÁC (khiêm nhường I) → đúng', 'Nâng chính ý kiến của mình → sai'],
    trap: 'Nhớ máy móc "không gắn お vào việc của mình".', fix: 'お/ご cho việc của mình được, nếu việc đó hướng tới người cần nâng (khiêm nhường I).',
    good: { ja: '（先生を）お待ちする。', vi: 'Em chờ thầy.' },
    bad: { ja: '私のお考え', vi: 'Tự nâng ý kiến của mình.' }, ref: '【16】' },
];
