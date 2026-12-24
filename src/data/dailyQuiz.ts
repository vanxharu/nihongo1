// "Poko đố hôm nay" trên Trang chủ: mỗi ngày (giờ Việt Nam) một câu, mọi người cùng một câu.
// Máy chủ và trình duyệt cùng chọn câu theo ngày nên tỉ lệ % là của đúng câu đó.

export type DailyQuizItem = {
  /** Đề bài ngắn bằng tiếng Việt. */
  prompt: string;
  /** Câu tiếng Nhật, chỗ trống ghi （　）; để trống khi đề bài đã đủ. */
  ja: string;
  options: [string, string, string, string];
  /** Vị trí đáp án đúng trong options (0–3). */
  answer: 0 | 1 | 2 | 3;
  /** Giải thích sau khi trả lời. */
  explain: string;
  level: 'N5' | 'N4' | 'N3';
};

export const DAILY_QUIZ: DailyQuizItem[] = [
  { level: 'N5', prompt: 'Chọn trợ từ đúng:', ja: '毎朝コーヒー（　）飲みます。', options: ['に', 'を', 'で', 'が'], answer: 1, explain: 'を đánh dấu tân ngữ của động từ 飲む (uống cà phê).' },
  { level: 'N5', prompt: 'Chọn trợ từ đúng:', ja: 'バス（　）学校へ行きます。', options: ['で', 'に', 'を', 'と'], answer: 0, explain: 'で chỉ phương tiện: đi đến trường bằng xe buýt.' },
  { level: 'N5', prompt: 'Chọn trợ từ đúng:', ja: '友だち（　）映画を見ました。', options: ['を', 'に', 'と', 'で'], answer: 2, explain: 'と nghĩa là "cùng với": xem phim cùng bạn.' },
  { level: 'N5', prompt: 'Chọn trợ từ đúng:', ja: '机の上（　）本があります。', options: ['で', 'を', 'へ', 'に'], answer: 3, explain: 'に chỉ nơi tồn tại với あります / います.' },
  { level: 'N5', prompt: 'Chọn trợ từ đúng:', ja: '図書館（　）勉強します。', options: ['に', 'で', 'を', 'が'], answer: 1, explain: 'で chỉ nơi diễn ra hành động: học ở thư viện.' },
  { level: 'N5', prompt: 'Chọn trợ từ đúng:', ja: '私は猫（　）好きです。', options: ['を', 'に', 'が', 'で'], answer: 2, explain: '好き đi với が: 猫が好きです (thích mèo).' },
  { level: 'N5', prompt: 'Chọn trợ từ đúng:', ja: '７時（　）起きます。', options: ['に', 'で', 'を', 'と'], answer: 0, explain: 'に đi sau giờ cụ thể: thức dậy lúc 7 giờ.' },
  { level: 'N5', prompt: 'Chọn trợ từ đúng:', ja: '日本（　）来ました。', options: ['を', 'で', 'が', 'へ'], answer: 3, explain: 'へ (đọc là "e") chỉ hướng đi tới: đã đến Nhật.' },
  { level: 'N5', prompt: 'Từ này đọc là gì?', ja: '電車', options: ['でんしゃ', 'でんき', 'じどうしゃ', 'でんわ'], answer: 0, explain: '電車 (でんしゃ) là tàu điện. 電気 là điện, 電話 là điện thoại.' },
  { level: 'N5', prompt: 'Từ này đọc là gì?', ja: '先生', options: ['がくせい', 'せんせい', 'せんぱい', 'さきせい'], answer: 1, explain: '先生 (せんせい) là thầy cô giáo.' },
  { level: 'N5', prompt: 'Từ này đọc là gì?', ja: '天気', options: ['でんき', 'げんき', 'てんき', 'てんち'], answer: 2, explain: '天気 (てんき) là thời tiết. 元気 (げんき) là khoẻ.' },
  { level: 'N5', prompt: 'Từ này đọc là gì?', ja: '食べ物', options: ['のみもの', 'かいもの', 'たべもの', 'きもの'], answer: 2, explain: '食べ物 (たべもの) là đồ ăn. 飲み物 là đồ uống.' },
  { level: 'N5', prompt: 'Ngày mùng 1 đọc là gì?', ja: '一日', options: ['いちにち', 'ついたち', 'ひとひ', 'いちび'], answer: 1, explain: 'Ngày mùng 1 trong tháng đọc là ついたち. いちにち là "một ngày".' },
  { level: 'N5', prompt: 'Ngày 20 đọc là gì?', ja: '二十日', options: ['にじゅうにち', 'はつか', 'ふつか', 'はたち'], answer: 1, explain: 'Ngày 20 đọc là はつか. ふつか là ngày 2, はたち là 20 tuổi.' },
  { level: 'N5', prompt: '"Cảm ơn" (lịch sự) là câu nào?', ja: '', options: ['すみません', 'ありがとうございます', 'おはようございます', 'いただきます'], answer: 1, explain: 'ありがとうございます là cảm ơn lịch sự. すみません là xin lỗi hoặc gọi người khác.' },
  { level: 'N5', prompt: 'Trước khi ăn, người Nhật nói gì?', ja: '', options: ['ごちそうさまでした', 'いただきます', 'おやすみなさい', 'いってきます'], answer: 1, explain: 'いただきます nói trước bữa ăn, ごちそうさまでした nói sau khi ăn xong.' },
  { level: 'N5', prompt: 'Chọn dạng đúng:', ja: '昨日は寒（　）。', options: ['いでした', 'かったです', 'くないです', 'いです'], answer: 1, explain: 'Quá khứ của tính từ đuôi い: 寒い → 寒かったです.' },
  { level: 'N5', prompt: 'Chọn dạng đúng:', ja: 'この部屋は（　）です。', options: ['静か', '静かな', '静かい', '静かに'], answer: 0, explain: 'Tính từ đuôi な đứng trước です thì bỏ な: 静かです.' },
  { level: 'N5', prompt: 'Chọn từ đúng:', ja: 'すみません、トイレは（　）ですか。', options: ['だれ', 'なに', 'どこ', 'いつ'], answer: 2, explain: 'どこ là "ở đâu": nhà vệ sinh ở đâu ạ?' },
  { level: 'N5', prompt: 'Chọn từ đúng:', ja: 'これは（　）の傘ですか。', options: ['だれ', 'どこ', 'いくら', 'どう'], answer: 0, explain: 'だれの là "của ai": đây là ô của ai?' },
  { level: 'N5', prompt: 'Chọn từ đúng:', ja: 'このりんごは（　）ですか。…１００円です。', options: ['いくつ', 'いくら', 'なんじ', 'どれ'], answer: 1, explain: 'いくら hỏi giá tiền. いくつ hỏi số lượng hoặc tuổi.' },
  { level: 'N5', prompt: 'Từ trái nghĩa với 高い (cao) là:', ja: '高い ⇔（　）', options: ['安い', '低い', '小さい', '短い'], answer: 1, explain: 'Chiều cao: 高い ⇔ 低い. Còn về giá: 高い (đắt) ⇔ 安い (rẻ).' },
  { level: 'N5', prompt: 'Chọn dạng đúng:', ja: '窓を（　）ください。', options: ['あけて', 'あける', 'あけた', 'あけ'], answer: 0, explain: 'Nhờ ai làm gì: thể て + ください → あけてください.' },
  { level: 'N5', prompt: 'Chọn dạng đúng:', ja: 'ここで写真を（　）もいいですか。', options: ['とる', 'とって', 'とった', 'とり'], answer: 1, explain: 'Xin phép: thể て + もいいですか → とってもいいですか.' },
  { level: 'N5', prompt: 'Chọn dạng đúng:', ja: '一緒に昼ご飯を（　）か。', options: ['食べます', '食べません', '食べました', '食べない'], answer: 1, explain: 'Rủ rê lịch sự: ～ませんか (cùng ăn trưa không?).' },
  { level: 'N5', prompt: 'Kanji nào nghĩa là "núi"?', ja: '', options: ['川', '山', '田', '木'], answer: 1, explain: '山 (やま) là núi, 川 (かわ) là sông, 田 là ruộng, 木 là cây.' },
  { level: 'N5', prompt: 'Kanji nào nghĩa là "nước"?', ja: '', options: ['火', '水', '土', '金'], answer: 1, explain: '水 (みず) là nước. Đây cũng là chữ của 水曜日 (thứ Tư).' },
  { level: 'N5', prompt: '"Thứ Sáu" trong tiếng Nhật là:', ja: '', options: ['木曜日', '金曜日', '土曜日', '火曜日'], answer: 1, explain: '金曜日 (きんようび) là thứ Sáu. 木曜日 là thứ Năm, 土曜日 là thứ Bảy.' },
  { level: 'N5', prompt: 'Đếm 3 cái (đồ vật) là:', ja: '', options: ['みっつ', 'さんにん', 'みっか', 'さんまい'], answer: 0, explain: 'Đếm đồ vật chung: ひとつ, ふたつ, みっつ. みっか là ngày 3.' },
  { level: 'N5', prompt: 'Đếm 2 người là:', ja: '', options: ['ににん', 'ふたり', 'ふたつ', 'にひと'], answer: 1, explain: '1 người: ひとり, 2 người: ふたり, từ 3 người: さんにん.' },
  { level: 'N4', prompt: 'Chọn dạng đúng:', ja: '日本語が少し（　）ようになりました。', options: ['話す', '話せる', '話した', '話して'], answer: 1, explain: '～ようになる đi với thể khả năng: đã có thể nói được một chút.' },
  { level: 'N4', prompt: 'Chọn dạng đúng:', ja: '空が暗いですね。雨が（　）そうです。', options: ['降り', '降って', '降った', '降れ'], answer: 0, explain: 'Có vẻ sắp (nhìn thấy): bỏ ます + そうです → 降りそうです.' },
  { level: 'N4', prompt: 'Chọn dạng đúng:', ja: '天気予報によると、明日は雨が（　）そうです。', options: ['降り', '降る', '降って', '降ら'], answer: 1, explain: 'Nghe nói (truyền đạt): thể thường + そうです → 降るそうです.' },
  { level: 'N4', prompt: 'Chọn dạng đúng:', ja: '宿題を（　）から、遊びに行きます。', options: ['して', 'した', 'する', 'しない'], answer: 0, explain: 'Làm xong việc A rồi mới B: thể て + から.' },
  { level: 'N4', prompt: 'Chọn dạng đúng:', ja: '寝る（　）に、歯をみがきます。', options: ['あと', 'まえ', 'とき', 'ながら'], answer: 1, explain: 'Thể từ điển + まえに: trước khi ngủ thì đánh răng.' },
  { level: 'N4', prompt: 'Chọn dạng đúng:', ja: '音楽を聞き（　）勉強します。', options: ['ながら', 'まえに', 'たり', 'てから'], answer: 0, explain: 'Bỏ ます + ながら: vừa nghe nhạc vừa học.' },
  { level: 'N4', prompt: 'Chọn dạng đúng:', ja: 'お金があったら、旅行に（　）たいです。', options: ['行く', '行き', '行って', '行か'], answer: 1, explain: 'Muốn làm gì: bỏ ます + たい → 行きたい.' },
  { level: 'N4', prompt: 'Chọn dạng đúng:', ja: 'ここに車を（　）はいけません。', options: ['止めて', '止める', '止めた', '止め'], answer: 0, explain: 'Cấm làm gì: thể て + はいけません.' },
  { level: 'N4', prompt: 'Chọn dạng đúng:', ja: '毎日薬を（　）なければなりません。', options: ['飲む', '飲ま', '飲み', '飲んで'], answer: 1, explain: 'Phải làm: thể ない bỏ い + ければなりません → 飲まなければなりません.' },
  { level: 'N4', prompt: 'Chọn dạng đúng:', ja: '富士山に（　）ことがありますか。', options: ['登る', '登った', '登って', '登り'], answer: 1, explain: 'Kinh nghiệm đã từng: thể た + ことがある.' },
  { level: 'N4', prompt: 'Chọn dạng đúng:', ja: '先生に褒め（　）。', options: ['ました', 'られました', 'させました', 'てあげました'], answer: 1, explain: 'Bị động: 褒める → 褒められる (được thầy khen).' },
  { level: 'N4', prompt: 'Chọn dạng đúng:', ja: '母は私に野菜を食べ（　）。', options: ['られました', 'させました', 'てくれました', 'ました'], answer: 1, explain: 'Sai khiến: 食べる → 食べさせる (mẹ bắt tôi ăn rau).' },
  { level: 'N4', prompt: 'Chọn từ đúng:', ja: '友だちが本を貸して（　）。', options: ['あげました', 'くれました', 'もらいました', 'やりました'], answer: 1, explain: 'Người khác làm cho mình: ～てくれる.' },
  { level: 'N4', prompt: 'Chọn từ đúng:', ja: '私は先生に作文を直して（　）。', options: ['くれました', 'もらいました', 'あげました', 'さしあげました'], answer: 1, explain: 'Mình nhận việc ai đó làm cho: Aに～てもらう.' },
  { level: 'N4', prompt: 'Từ này đọc là gì?', ja: '会議', options: ['かいぎ', 'かいき', 'あいぎ', 'えぎ'], answer: 0, explain: '会議 (かいぎ) là cuộc họp.' },
  { level: 'N4', prompt: 'Từ này đọc là gì?', ja: '約束', options: ['やくそく', 'やくたば', 'よくそく', 'やくぞく'], answer: 0, explain: '約束 (やくそく) là lời hứa, cuộc hẹn.' },
  { level: 'N4', prompt: 'Từ này đọc là gì?', ja: '経験', options: ['けいけん', 'きょうけん', 'けいげん', 'きけん'], answer: 0, explain: '経験 (けいけん) là kinh nghiệm. 危険 (きけん) là nguy hiểm.' },
  { level: 'N4', prompt: 'Từ này đọc là gì?', ja: '世界', options: ['せかい', 'よかい', 'せいかい', 'しかい'], answer: 0, explain: '世界 (せかい) là thế giới.' },
  { level: 'N4', prompt: 'Từ này đọc là gì?', ja: '特別', options: ['とくべつ', 'とくべち', 'どくべつ', 'とくへつ'], answer: 0, explain: '特別 (とくべつ) là đặc biệt.' },
  { level: 'N4', prompt: 'Chọn từ đúng:', ja: 'このかばんは（　）そうですね。', options: ['じょうぶ', 'じょうぶな', 'じょうぶだ', 'じょうぶに'], answer: 0, explain: 'Tính từ な + そう: bỏ な → じょうぶそう (trông chắc chắn).' },
  { level: 'N4', prompt: 'Chọn từ đúng:', ja: '部屋を（　）しておきます。', options: ['きれい', 'きれいに', 'きれいな', 'きれいで'], answer: 1, explain: 'Tính từ な + する: thêm に → きれいにする (làm cho sạch).' },
  { level: 'N4', prompt: 'Chọn dạng đúng:', ja: 'もし時間が（　）、手伝ってください。', options: ['あれば', 'あると', 'あって', 'ある'], answer: 0, explain: 'Thể điều kiện ば: ある → あれば (nếu có thời gian).' },
  { level: 'N4', prompt: 'Chọn dạng đúng:', ja: '春に（　）と、桜が咲きます。', options: ['なる', 'なって', 'なった', 'なれ'], answer: 0, explain: '～と chỉ kết quả tất yếu, đi với thể từ điển: 春になると.' },
  { level: 'N4', prompt: 'Kính ngữ của 言う là:', ja: '', options: ['おっしゃる', 'いらっしゃる', 'めしあがる', 'ごらんになる'], answer: 0, explain: '言う → おっしゃる. いらっしゃる là đi/đến/ở, 召し上がる là ăn/uống.' },
  { level: 'N4', prompt: 'Khiêm nhường ngữ của 行く là:', ja: '', options: ['まいります', 'いらっしゃいます', 'おいでになります', 'なさいます'], answer: 0, explain: '行く/来る khiêm nhường là 参ります (まいります).' },
  { level: 'N3', prompt: 'Chọn dạng đúng:', ja: '約束した（　）、彼は来ませんでした。', options: ['のに', 'ので', 'ために', 'ように'], answer: 0, explain: '～のに: "vậy mà". Đã hẹn rồi vậy mà anh ấy không đến.' },
  { level: 'N3', prompt: 'Chọn dạng đúng:', ja: '試験に合格する（　）、毎日勉強しています。', options: ['ように', 'ために', 'ので', 'のに'], answer: 1, explain: 'Mục đích với hành động có chủ ý: thể từ điển + ために.' },
  { level: 'N3', prompt: 'Chọn dạng đúng:', ja: '風邪を引かない（　）、手を洗います。', options: ['ために', 'ように', 'ことに', 'ところ'], answer: 1, explain: 'Mục đích với trạng thái/không chủ ý (thể ない): ～ないように.' },
  { level: 'N3', prompt: 'Chọn dạng đúng:', ja: '今、ご飯を食べている（　）です。', options: ['ところ', 'ばかり', 'はず', 'つもり'], answer: 0, explain: '～ているところ: đang đúng lúc làm việc đó.' },
  { level: 'N3', prompt: 'Chọn dạng đúng:', ja: '３時間前に出たから、彼はもう着いている（　）です。', options: ['つもり', 'はず', 'ところ', 'ばかり'], answer: 1, explain: '～はず: chắc chắn là (suy luận có căn cứ).' },
  { level: 'N3', prompt: 'Từ này đọc là gì?', ja: '必要', options: ['ひつよう', 'ひっよう', 'ひつおう', 'ひよう'], answer: 0, explain: '必要 (ひつよう) là cần thiết. 費用 (ひよう) là chi phí.' },
  { level: 'N3', prompt: 'Từ này đọc là gì?', ja: '環境', options: ['かんきょう', 'かんけい', 'かんきょ', 'けんきょう'], answer: 0, explain: '環境 (かんきょう) là môi trường. 関係 (かんけい) là quan hệ.' },
];

/** Số ngày kể từ 1970 của một ngày YYYY-MM-DD, để câu đổi đúng lúc 0h giờ Việt Nam. */
const dayNumber = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
};

/** Câu đố của một ngày. Xáo theo bước nhảy nguyên tố để các ngày liền nhau không ra câu cùng dạng. */
export function quizIndexFor(ymd: string): number {
  const n = DAILY_QUIZ.length;
  return (((dayNumber(ymd) * 17) % n) + n) % n;
}
export const quizFor = (ymd: string) => DAILY_QUIZ[quizIndexFor(ymd)];
