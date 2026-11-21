import type { VocabularyItem } from '../types';
import { conjugate, verbGroup } from './verbConjugation';

// Bộ thẻ Kính ngữ cho màn hình Từ vựng (/kinh-ngu). Chia bài theo loại kính ngữ của 『敬語の指針』.
// Câu ví dụ: ưu tiên 指針 (文化庁, 政府標準利用規約 – tương thích CC BY 4.0); 指針 không có thì lấy câu thật
// từ Tatoeba (CC BY 2.0 FR, ghi số câu + tác giả). Nghĩa, bản dịch và mẹo tiếng Việt do app biên soạn.

type Src = `shishin:${string}` | `tatoeba:${number}:${string}`;
// [từ, cách đọc, nghĩa, loại từ, câu ví dụ, dịch câu, nguồn câu ví dụ, mẹo / dễ nhầm]
type Row = [string, string, string, string, string, string, Src, string];

const LESSONS: { jp: string; vi: string; words: Row[] }[] = [
  { jp: '尊敬語（特定形）', vi: 'Tôn kính ngữ – động từ đặc biệt', words: [
    ['いらっしゃる', 'いらっしゃる', 'đi / đến / ở (tôn kính của 行く・来る・いる)', '動', '先生は来週海外へいらっしゃるんでしたね。', 'Tuần sau thầy đi nước ngoài phải không ạ.', 'shishin:p.14',
      'Một từ thay cho 3 động từ: 行く, 来る, いる.\nます形 là いらっしゃいます (không phải いらっしゃります).\nDễ nhầm với 参る: いらっしゃる cho NGƯỜI KHÁC đi/đến, 参る cho MÌNH đi/đến.'],
    ['おいでになる', 'おいでになる', 'đi / đến / ở (tôn kính, trang trọng hơn)', '動', 'おいでになるのを楽しみにしています。', 'Tôi rất mong ngài đến.', 'tatoeba:161851:small_snow',
      'Dạng お……になる đặc biệt của 行く・来る・いる. Nghĩa giống いらっしゃる, nghe trang trọng hơn.'],
    ['見える', 'みえる', 'đến (tôn kính của 来る)', '動', '榊さんとかいう方がお見えになりました。', 'Có một vị tên là Sakaki đến gặp ạ.', 'tatoeba:170187:small_snow',
      'Chỉ mang nghĩa "đến" khi dùng tôn kính: 先生が見えました = thầy đã đến.\nお見えになる là 二重敬語 nhưng đã thành thói quen, được chấp nhận.'],
    ['おっしゃる', 'おっしゃる', 'nói (tôn kính của 言う)', '動', 'もう一度おっしゃってください。', 'Xin ngài nói lại một lần nữa ạ.', 'tatoeba:194335:small_snow',
      'ます形: おっしゃいます.\nKhông thêm れる: おっしゃられる là 二重敬語.\nNgười phía mình nói → 申す (khiêm nhường).'],
    ['なさる', 'なさる', 'làm (tôn kính của する)', '動', 'コーヒーか紅茶、どちらになさいますか。', 'Quý khách dùng cà phê hay trà ạ?', 'tatoeba:224938:\\N',
      'ます形: なさいます. ～にする (chọn) → ～になさる.\nĐộng từ する Hán Việt: 利用する → 利用なさる.\nMình làm → いたす (khiêm nhường II).'],
    ['召し上がる', 'めしあがる', 'ăn / uống (tôn kính của 食べる・飲む)', '動', '何を召し上がりますか。', 'Ngài dùng món gì ạ?', 'tatoeba:187552:small_snow',
      'Mời ai ăn: どうぞ召し上がってください / お召し上がりください (二重敬語 nhưng đã quen dùng).\nKhông dùng cho chính mình.'],
    ['下さる', 'くださる', 'cho (mình) (tôn kính của くれる)', '動', '迎えに来てくださってありがとうございます。', 'Cảm ơn anh/chị đã đến đón tôi.', 'tatoeba:176021:bunbuku',
      'Vừa nâng người cho, vừa thể hiện mình được nhờ ơn.\nChủ ngữ là người kia: 先生が……てくださる. Đối lại: mình là chủ ngữ → ……ていただく.'],
    ['御覧になる', 'ごらんになる', 'xem (tôn kính của 見る)', '動', 'オリンピックの閉会式は、ご覧になりましたか？', 'Anh/chị đã xem lễ bế mạc Olympic chưa ạ?', 'tatoeba:10188973:small_snow',
      'Mình xem → 拝見する (khiêm nhường I). Cho người trên xem → 御覧に入れる.\nご覧になられる là 二重敬語, nên tránh.'],
    ['お休みになる', 'おやすみになる', 'ngủ / nghỉ (tôn kính của 寝る)', '動', '昨晩はぐっすりお休みになりましたか、と彼は私にたずねた。', 'Anh ấy hỏi tôi: "Tối qua ngài ngủ ngon chứ ạ?"', 'tatoeba:169741:\\N',
      'Dạng お……になる đặc biệt: 寝る không thành お寝になる.'],
    ['お召しになる', 'おめしになる', 'mặc (tôn kính của 着る)', '動', 'シルクのドレスをお召しになっていらっしゃいました。', 'Bà ấy đang mặc một chiếc váy lụa.', 'tatoeba:11524875:small_snow',
      'Đừng nhầm với 召し上がる (ăn uống): cùng chữ 召, khác nghĩa hoàn toàn.'],
    ['御存じだ', 'ごぞんじだ', 'biết (tôn kính của 知っている)', '名', 'シンガポールについてご存じですか。', 'Anh/chị có biết về Singapore không?', 'tatoeba:215175:\\N',
      'Hỏi người khác có biết không: ご存じですか.\nMình biết (người cần nâng) → 存じ上げております; mình biết (sự việc) → 存じております.'],
  ] },
  { jp: '謙譲語Ⅰ', vi: 'Khiêm nhường ngữ I – nâng người được hướng tới', words: [
    ['伺う', 'うかがう', 'đến thăm; hỏi, nghe (khiêm nhường I)', '動', '先生のところに伺いたいんですが……。', 'Em muốn đến chỗ thầy ạ…', 'shishin:p.15',
      'Thay cho 訪ねる, 聞く, 尋ねる: お名前を伺ってもよろしいですか (hỏi tên).\nPhải có người đáng nâng ở nơi đến: 弟のところに伺います là sai.\nKhông dùng cho khách: 担当者に伺ってください ✗ → お聞きください ✓.'],
    ['申し上げる', 'もうしあげる', 'nói (với người cần nâng) (khiêm nhường I)', '動', '社長からごあいさつを申し上げます。', 'Sau đây giám đốc xin gửi lời chào (đến quý khách).', 'shishin:【25】p.44',
      'Nâng người nghe lời nói. 申す (khiêm nhường II) chỉ trang trọng với người đang nghe.\nTiệc nội bộ: 社長からごあいさつを頂きます (nâng giám đốc). Có khách ngoài: 申し上げます.'],
    ['存じ上げる', 'ぞんじあげる', 'biết (người cần nâng) (khiêm nhường I)', '動', 'スミスさんは、よく存じ上げております。', 'Tôi biết rõ ông Smith ạ.', 'tatoeba:10774789:small_snow',
      'Dùng ở dạng 存じ上げている / おります. Thường nói về việc biết một NGƯỜI.\nBiết sự việc → 存じております (khiêm nhường II).'],
    ['差し上げる', 'さしあげる', 'cho, tặng (khiêm nhường I của あげる)', '動', '飲み物を差し上げましょうか。', 'Tôi mang đồ uống cho ngài nhé?', 'tatoeba:189953:\\N',
      '……てさしあげる nói thẳng với người trên có thể nghe như kể công; khi phục vụ khách hay dùng お……します thay thế.'],
    ['頂く', 'いただく', 'nhận (khiêm nhường I của もらう)', '動', 'まだ、お父様から手紙の返事をいただいておりません。', 'Tôi vẫn chưa nhận được thư trả lời của bác (bố anh/chị).', 'tatoeba:13697745:small_snow',
      'Mình là chủ ngữ, người cho đi với に/から. Đối lại くださる: người cho là chủ ngữ.\n先生に御指導いただく = 先生が御指導くださる (cùng nâng thầy).'],
    ['お目に掛かる', 'おめにかかる', 'gặp (khiêm nhường I của 会う)', '動', 'またお目にかかれてうれしいです。', 'Rất vui được gặp lại ngài.', 'tatoeba:195505:tommy_san',
      'Dạng khả năng: お目にかかれる. Không dùng cho người trên gặp ai: 先生がお目にかかる ✗ → お会いになる.'],
    ['御覧に入れる', 'ごらんにいれる', 'cho xem (khiêm nhường I của 見せる)', '動', 'ご覧に入れましょう！', 'Để tôi cho ngài xem!', 'tatoeba:12022958:small_snow',
      'Cùng nghĩa: お目に掛ける.\nĐừng nhầm với 御覧になる (người trên xem).'],
    ['拝見する', 'はいけんする', 'xem (khiêm nhường I của 見る)', '動', 'パスポートを拝見してよろしいですか。', 'Cho tôi xem hộ chiếu của quý khách được không ạ?', 'tatoeba:198079:tommy__san',
      'Mình xem đồ của người khác. Người trên xem → 御覧になる.\n拝見させていただく hay gặp nhưng thừa; 拝見します là đủ.'],
    ['拝借する', 'はいしゃくする', 'mượn (khiêm nhường I của 借りる)', '動', 'ペンを拝借できますか。', 'Tôi mượn bút của anh/chị được không ạ?', 'tatoeba:196593:small_snow',
      'Khả năng: 拝借できますか. Lịch sự hơn お借りできますか.'],
  ] },
  { jp: '謙譲語Ⅱ（丁重語）', vi: 'Khiêm nhường ngữ II – trang trọng với người nghe', words: [
    ['参る', 'まいる', 'đi / đến (khiêm nhường II của 行く・来る)', '動', '明日から海外へ参ります。', 'Từ mai tôi đi nước ngoài ạ.', 'shishin:p.18',
      'Thường đi với ます. Dùng được cả khi không có ai để nâng: 弟のところに参ります ✓.\nKhông dùng cho người trên: 先生は海外へ参ります ✗.\nPhép thử "em trai": vẫn tự nhiên → khiêm nhường II.'],
    ['申す', 'もうす', 'nói, tên là (khiêm nhường II của 言う)', '動', 'こんにちは。小川と申します。', 'Xin chào, tôi tên là Ogawa.', 'tatoeba:640536:arihato',
      'Tự giới thiệu: ～と申します.\nKể lời cấp trên của mình với người cao hơn: 課長は，このように申しておりました.'],
    ['いたす', 'いたす', 'làm (khiêm nhường II của する)', '動', '明日の朝に電話をいたします。', 'Sáng mai tôi sẽ gọi điện ạ.', 'tatoeba:80525:bunbuku',
      'Động từ Hán + する → ……いたす: 発表いたします, 利用いたします.\nお(ご)……いたす vừa là khiêm nhường I vừa là II.'],
    ['おる', 'おる', 'ở, có mặt (khiêm nhường II của いる)', '動', '田中はおりません。', 'Tanaka không có ở đây ạ.', 'shishin:【23】p.43',
      '……ている → ……ております.\nNói với khách về đồng nghiệp: không thêm さん/先生/部長, dùng おる.\nNgười khác → いらっしゃる.'],
    ['存じる', 'ぞんじる', 'nghĩ; biết (khiêm nhường II của 思う・知る)', '動', 'お会いできて光栄に存じます。', 'Tôi rất vinh dự được gặp ngài.', 'tatoeba:9969110:bunbuku',
      'Biết: 存じております / 存じません. Nghĩ: 光栄に存じます.\nPhân biệt 存じ上げる (I, biết một người cần nâng).'],
    ['弊社', 'へいしゃ', 'công ty chúng tôi (danh từ khiêm nhường)', '名', '弊社の公用語は日本語です。', 'Ngôn ngữ chính thức của công ty chúng tôi là tiếng Nhật.', 'tatoeba:10014632:small_snow',
      'Cùng nhóm: 小社, 拙著 (sách của tôi), 愚見 (ý kiến của tôi) – chủ yếu dùng trong văn viết.\nCông ty đối phương: 御社 (nói), 貴社 (viết).'],
  ] },
  { jp: '一般形', vi: 'Dạng chung: お……になる / お……する', words: [
    ['お……になる', 'お……になる', 'khuôn tôn kính (động từ thuần Nhật)', '句', '課長，そのファイルも会議室にお持ちになりますか。', 'Trưởng phòng có mang tập hồ sơ đó đến phòng họp không ạ?', 'shishin:【11】p.37',
      'お＋ます形 bỏ ます＋になる: 読む → お読みになる.\nMẹo: NARU cho người, SURU cho mình.\nお持ちしますか = "để em mang nhé?" – không phải hỏi việc của cấp trên.'],
    ['ご……になる', 'ご……になる', 'khuôn tôn kính (từ Hán)', '句', '主なクレジットカードは全てご利用になれます。', 'Quý khách có thể dùng tất cả các loại thẻ tín dụng chính.', 'tatoeba:148711:\\N',
      'ご＋từ Hán＋になる: 利用する → 御利用になる. Khả năng: 御利用になれる.\nご……される (御利用される) bị coi là không thích hợp.'],
    ['……れる・……られる', '……れる・……られる', 'tôn kính bằng thể bị động', '句', '先生も行かれますか。', 'Thầy cũng đi chứ ạ?', 'shishin:【35】p.50',
      'Dễ chia nhất nhưng mức kính trọng thấp hơn: ở Tokyo nói 先生もいらっしゃいますか thì tự nhiên hơn.\nKhông chồng lên động từ đặc biệt: おっしゃられる ✗.'],
    ['……なさる', '……なさる', 'tôn kính của động từ する Hán', '句', 'お兄さんが結婚なさったのですね。', 'Anh trai anh/chị đã kết hôn rồi nhỉ.', 'tatoeba:227197:\\N',
      'Chỉ dùng với động từ dạng ……する: 利用する → 利用なさる / 御利用なさる.'],
    ['お……ください', 'お……ください', 'mời / xin người khác làm (tôn kính)', '句', '担当者にお聞きください。', 'Xin quý khách hỏi người phụ trách.', 'shishin:【10】p.37',
      'Khuôn đúng: お＋ます形 bỏ ます＋ください.\nSai hay gặp: 伺ってください, お聞きしてください (khiêm nhường).'],
    ['ご……くださる', 'ご……くださる', 'người trên làm cho mình (tôn kính + nhờ ơn)', '句', '先生が御指導くださる。', 'Thầy chỉ dạy cho (em được nhờ ơn).', 'shishin:p.14',
      'Không có して: 御案内くださる ✓, 御案内してくださる ✗ (して biến thành khiêm nhường).'],
    ['お……する', 'お……する', 'khuôn khiêm nhường I (động từ thuần Nhật)', '句', 'あ，先生，そのかばん，私がお持ちします。', 'A, thầy ơi, cái cặp đó để em cầm cho ạ.', 'shishin:p.16',
      'Chỉ dùng khi hành động HƯỚNG TỚI người cần nâng: お食べする ✗ (ăn không hướng tới ai).\nKhả năng: お届けできる (mình có thể giao).'],
    ['ご……する', 'ご……する', 'khuôn khiêm nhường I (từ Hán)', '句', 'エレベーターまでご案内しましょう。', 'Để tôi đưa quý khách đến thang máy.', 'tatoeba:227885:\\N',
      'ご＋từ Hán＋する: 案内する → 御案内する, 説明する → 御説明する.\nKhông dùng cho người khác: 御在宅する必要 ✗ → 御在宅の必要 ✓.'],
    ['お……申し上げる', 'お……もうしあげる', 'khuôn khiêm nhường I (trang trọng nhất)', '句', '日頃のご愛顧にお礼申し上げます。', 'Xin chân thành cảm ơn quý khách đã luôn ủng hộ.', 'tatoeba:122872:\\N',
      'Mức cao hơn お……する; hay dùng trong thư, phát biểu: お願い申し上げます, お祈り申し上げます.'],
    ['お……いたす', 'お……いたす', 'khiêm nhường I kiêm II', '句', '駅で先生をお待ちいたします。', 'Em sẽ đợi thầy ở ga ạ.', 'shishin:p.20',
      'お待ちする (I, nâng thầy) + いたす (II, trang trọng với người nghe).'],
    ['ご……いただく', 'ご……いただく', 'mình nhận ơn khi người khác làm (khiêm nhường I)', '句', '御利用いただきましてありがとうございます。', 'Cảm ơn quý khách đã sử dụng.', 'shishin:【17】p.40',
      'Cùng đúng với 御利用くださいまして. が＋くださる, に＋いただく.'],
    ['……させていただく', '……させていただく', 'xin phép làm (khiêm nhường I)', '句', 'コピーを取らせていただけますか。', 'Cho tôi photo (cuốn sách) được không ạ?', 'shishin:【18】p.40',
      'Hợp khi (1) cần người kia cho phép và (2) mình được nhờ ơn.\nKhông cần xin phép → ……いたします cho gọn: 発表いたします.'],
  ] },
  { jp: '丁寧語・美化語・名詞の敬語', vi: 'Lịch sự ngữ, mỹ hóa ngữ & danh từ kính ngữ', words: [
    ['でございます', 'でございます', 'là (lịch sự hơn です)', '句', 'キッチン用品は、地下一階でございます。', 'Đồ dùng nhà bếp ở tầng hầm 1 ạ.', 'tatoeba:11561274:small_snow',
      'Mức trang trọng ngang khiêm nhường II. Hay dùng ở cửa hàng, khách sạn.\nTính từ: たかい → たこうございます, おいしい → おいしゅうございます.'],
    ['お名前', 'おなまえ', 'tên (của người khác)', '名', 'お名前は何とおっしゃいましたか。', 'Quý danh của ngài là gì ạ?', 'tatoeba:226567:bunbuku',
      'Tôn kính của danh từ: nâng người sở hữu.\nKhông nói 私のお名前 (tự nâng mình).'],
    ['御住所', 'ごじゅうしょ', 'địa chỉ (của người khác)', '名', 'お名前とご住所をお書きください。', 'Xin quý khách ghi tên và địa chỉ.', 'tatoeba:226582:mookeee',
      'お＋từ thuần Nhật (お名前), ご＋từ Hán (御住所).'],
    ['お忙しい', 'おいそがしい', 'bận (người khác bận – tôn kính)', '形', '先生はお忙しいようですね。', 'Thầy có vẻ bận nhỉ.', 'shishin:p.14',
      'Tính từ cũng có tôn kính: お忙しい, 御立派. Không gắn お được thì dùng ……でいらっしゃる: 積極的でいらっしゃる.'],
    ['お手紙', 'おてがみ', 'thư (từ / gửi người cần nâng)', '名', '親切なお手紙を有り難うございます。', 'Cảm ơn lá thư ân cần của ngài.', 'tatoeba:144793:\\N',
      'Thư TỪ thầy → tôn kính; thư GỬI thầy → khiêm nhường I. Cùng một dạng お手紙.'],
    ['お酒', 'おさけ', 'rượu (mỹ hóa ngữ)', '名', 'お酒は百薬の長なんだよ。', 'Rượu là thuốc tốt nhất trong trăm loại thuốc đấy.', 'shishin:p.21',
      'Không nâng ai, chỉ làm lời nói đẹp hơn. Cùng nhóm: お料理, お菓子, 御祝儀.'],
    ['……でいらっしゃる', '……でいらっしゃる', 'là (tôn kính của 名詞＋だ)', '句', '先生は努力家でいらっしゃる。', 'Thầy là người rất chăm chỉ.', 'shishin:p.26',
      'Hỏi về người khác: 先生でいらっしゃいますか. Về mình: ……でございます.'],
  ] },
  { jp: '間違えやすい表現', vi: 'Cách nói hay sai', words: [
    ['御乗車になれません', 'ごじょうしゃになれません', 'quý khách không thể lên tàu', '句', '御乗車になれません。', 'Quý khách không thể lên tàu.', 'shishin:【8】p.36',
      '✗ 御乗車できません – ご……できる là khả năng của khiêm nhường I.\nChia kính ngữ trước, đổi khả năng sau. Cũng đúng: 御乗車いただけません, 御乗車はできません.'],
    ['お答えになれる', 'おこたえになれる', '(người khác) có thể trả lời', '句', '「全問正しくお答えできたら，賞品を進呈します。」は不適切で，「お答えになれたら」とするのが適切である。', '"Nếu (quý khách) trả lời đúng tất cả sẽ được tặng quà" mà dùng お答えできたら là không thích hợp; nên dùng お答えになれたら.', 'shishin:p.25',
      '✗ お答えできたら – nghĩa là "nếu tôi trả lời được".'],
    ['お分かりになりにくい', 'おわかりになりにくい', 'khó hiểu (đối với người khác)', '句', '「分かりにくい」や「読みやすい」といった言葉を尊敬語にするなら，それぞれ，「お分かりになりにくい」，「お読みになりやすい」とすれば良い。', 'Muốn nói tôn kính của "khó hiểu", "dễ đọc" thì dùng お分かりになりにくい, お読みになりやすい.', 'shishin:【9】p.37',
      '✗ お分かりにくい. Chỉ chia phần động từ: お分かりになる + にくい.'],
    ['御在宅の必要', 'ございたくのひつよう', 'cần có mặt ở nhà (người nhận thông báo)', '句', '「御在宅なさる必要…」あるいは，より簡潔に「御在宅の必要…」などと尊敬語を用いるべきである。', 'Nên dùng tôn kính ngữ: 御在宅なさる必要…, hoặc gọn hơn 御在宅の必要….', 'shishin:【12】p.38',
      '✗ 御在宅する必要 – ご……する là khuôn khiêm nhường. Cũng đúng: 御在宅なさる必要.'],
    ['そろいましたでしょうか', 'そろいましたでしょうか', 'đã ra đủ chưa ạ (món ăn)', '句', '御注文の品は，そろいましたでしょうか。', 'Món quý khách gọi đã ra đủ chưa ạ?', 'shishin:【34】p.50',
      '✗ おそろいになりましたでしょうか – đang dùng tôn kính để nâng "món ăn".'],
    ['お疲れ様でございました', 'おつかれさまでございました', 'anh/chị vất vả rồi (với cấp trên)', '句', 'お疲れ様でございました。', 'Anh/chị đã vất vả rồi ạ.', 'shishin:【27】p.45',
      '✗ 御苦労様でした – lời của người trên nói với người dưới.\nNgười dạy việc cho mình → ありがとうございました.'],
    ['部長の田中', 'ぶちょうのたなか', 'trưởng phòng Tanaka (bên mình, nói với khách)', '句', '部長の田中', 'Trưởng phòng Tanaka (của công ty tôi).', 'shishin:【24】p.44',
      '✗ 田中部長 khi nói với đối tác. Cấp trên bên mình là "người trong" (ウチ).\nCũng đúng: 田中, 弊社の部長.'],
    ['申しておりました', 'もうしておりました', 'đã nói (người phía mình, với người cao hơn)', '句', '課長は，このように申しておりました。', 'Trưởng phòng đã nói như thế này ạ.', 'shishin:【26】p.44',
      'Nói với trưởng ban về trưởng phòng: trưởng phòng không phải người cần nâng trước mặt trưởng ban.\nCó quan điểm cho phép おっしゃっていました / 言われていました.'],
    ['お話しになりますか', 'おはなしになりますか', 'ngài có nói (tiếng …) không ạ', '句', 'フランス語もお話しになりますか。', 'Ngài cũng nói tiếng Pháp chứ ạ?', 'shishin:【30】p.47',
      '✗ お話しになれるんですか – hỏi thẳng năng lực của người trên là thất lễ.\nTương tự: ✗ お飲みになりたいですか → コーヒーをお飲みになりますか.'],
    ['していただけますか', 'していただけますか', 'anh/chị làm giúp được không', '句', 'この仕事をしていただけますか。', 'Anh/chị làm giúp việc này được không?', 'shishin:【31】p.48',
      '✗ この仕事をしていただきます – nghe như mình có quyền ra lệnh.'],
    ['お聞きください', 'おききください', 'xin hãy hỏi (nói với khách)', '句', '担当者にお尋ねください。', 'Xin quý khách hỏi người phụ trách.', 'shishin:【10】p.37',
      '✗ 担当者に伺ってください – 伺う là khiêm nhường, lại nâng người phụ trách bên mình.'],
  ] },
];

export const KEIGO_EXAMPLE_SOURCE = (src: string) => {
  if (src.startsWith('shishin:')) return `文化庁「敬語の指針」${src.slice(8)}`;
  const [, id, by] = src.split(':');
  return `Tatoeba #${id}${by && by !== '\\N' ? ` · ${by}` : ''} (CC BY 2.0 FR)`;
};

// Thẻ hiện thể ます (người học quen thể lịch sự trước); thể từ điển giữ ở dictKanji/dictKana cho chế độ Chia từ.
const PATTERN_MASU: Record<string, string> = {
  'お……になる': 'お……になります', 'ご……になる': 'ご……になります', '……れる・……られる': '……れます・……られます',
  '……なさる': '……なさいます', 'お……ください': 'お……ください', 'ご……くださる': 'ご……くださいます', 'お……する': 'お……します',
  'ご……する': 'ご……します', 'お……申し上げる': 'お……申し上げます', 'お……いたす': 'お……いたします', 'ご……いただく': 'ご……いただきます',
  '……させていただく': '……させていただきます', '……でいらっしゃる': '……でいらっしゃいます', '御存じだ': '御存じです',
};
const PATTERN_MASU_KANA: Record<string, string> = { 'お……もうしあげる': 'お……もうしあげます', 'ごぞんじだ': 'ごぞんじです' };

export function keigoMasu(kanji: string, kana: string, pos: string): { kanji: string; kana: string } {
  if (pos === '動') {
    const g = verbGroup(kanji, kana);
    return { kanji: conjugate(kanji, g, 'masu', true), kana: conjugate(kana, g, 'masu') };
  }
  return { kanji: PATTERN_MASU[kanji] ?? kanji, kana: PATTERN_MASU_KANA[kana] ?? PATTERN_MASU[kana] ?? kana };
}

export const KEIGO_VOCABULARY: VocabularyItem[] = LESSONS.flatMap((lesson, l) => {
  const lessonName = `Bài ${l + 1}: ${lesson.vi}`;
  return lesson.words.map(([dictKanji, dictKana, meaning, partOfSpeech, exampleSentence, exampleTranslation, src, notes], i) => {
    const { kanji, kana: hiragana } = keigoMasu(dictKanji, dictKana, partOfSpeech);
    const changed = kanji !== dictKanji;
    return {
    id: `kg_c${l + 1}_${i + 1}`,
    lessonId: `kg_c${l + 1}`,
    lessonName,
    lessonTitleJp: lesson.jp,
    chapter: lessonName,
    section: lessonName,
    kanji,
    hiragana,
    dictKanji,
    dictKana,
    meaning: changed ? `${meaning} · thể từ điển: ${dictKanji}` : meaning,
    partOfSpeech,
    exampleSentence,
    exampleTranslation,
    notes,
    exampleCredit: `Nguồn câu ví dụ: ${KEIGO_EXAMPLE_SOURCE(src)}`,
    exampleSource: src,
    // shortcut: như bộ Công sở, gắn N3 chỉ để khớp kiểu cấp JLPT; bộ này không lọc theo cấp.
    level: 'N3',
    curriculum: 'tango',
  } as VocabularyItem;
  });
});
