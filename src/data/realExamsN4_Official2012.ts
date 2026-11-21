import { DailyExam } from '../types';
import { withExplanations } from './withExplanations';

// Nguồn: https://www.jlpt.jp/samples/sampleindex.html (日本語能力試験公式問題集 2012, N4: đủ 4 phần + mp3 phần nghe).
// Chính sách của jlpt.jp cho phép sao chép cho việc dạy/học tiếng Nhật khi ghi nguồn và không thu phí.
// Ảnh cắt từ PDF gốc; audio cắt từ mp3 gốc; lời thoại phần nghe lấy từ 聴解スクリプト chính thức.
const REAL_EXAMS_N4_OFFICIAL_2012_RAW: DailyExam = {
  "id": "jlpt_n4_official_sample_2012",
  "title": "JLPT N4 – Đề mẫu chính thức 2012 (Japan Foundation / JEES)",
  "level": "N4",
  "year": "2012",
  "session": "Nguồn: 日本語能力試験公式ウェブサイト (https://www.jlpt.jp/) · 公式問題集 2012",
  "category": "official_past",
  "durationMinutes": 125,
  "questions": [
    {
      "id": "n4_12_v1",
      "question": "くつに 【石】が 入って いました。",
      "hint": "Cách đọc Kanji của từ được gạch chân (問題1)",
      "options": [
        "いし",
        "すな",
        "くさ",
        "えだ"
      ],
      "correctIndex": 0,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（いし）。 石 = いし (hòn đá). すな = cát (砂), くさ = cỏ (草), えだ = cành (枝).",
      "paperNo": 1,
      "paperHeading": "もんだい1　＿＿＿の ことばは ひらがなで どう かきますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v2",
      "question": "にほんで いろいろな 【経験】を しました。",
      "hint": "Cách đọc Kanji của từ được gạch chân (問題1)",
      "options": [
        "けいけん",
        "けいげん",
        "けけん",
        "けげん"
      ],
      "correctIndex": 0,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（けいけん）。 経験 = けいけん (kinh nghiệm): 経 đọc けい (âm dài), 験 đọc けん (không đục).",
      "paperNo": 2,
      "paperHeading": "もんだい1　＿＿＿の ことばは ひらがなで どう かきますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v3",
      "question": "【店員】に トイレが どこに あるか 聞きました。",
      "hint": "Cách đọc Kanji của từ được gạch chân (問題1)",
      "options": [
        "てにん",
        "てんにん",
        "ていん",
        "てんいん"
      ],
      "correctIndex": 3,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4（てんいん）。 店員 = てんいん (nhân viên cửa hàng): 店 = てん, 員 = いん.",
      "paperNo": 3,
      "paperHeading": "もんだい1　＿＿＿の ことばは ひらがなで どう かきますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v4",
      "question": "きょうは 【食堂】が こんで いました。",
      "hint": "Cách đọc Kanji của từ được gạch chân (問題1)",
      "options": [
        "しゅくど",
        "しょくどう",
        "しょくど",
        "しゅくどう"
      ],
      "correctIndex": 1,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（しょくどう）。 食堂 = しょくどう (nhà ăn): 食 = しょく, 堂 = どう (âm dài).",
      "paperNo": 4,
      "paperHeading": "もんだい1　＿＿＿の ことばは ひらがなで どう かきますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v5",
      "question": "この まどから 【港】が 見えます。",
      "hint": "Cách đọc Kanji của từ được gạch chân (問題1)",
      "options": [
        "うみ",
        "みなと",
        "みずうみ",
        "いけ"
      ],
      "correctIndex": 1,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（みなと）。 港 = みなと (cảng). うみ = biển (海), みずうみ = hồ (湖), いけ = ao (池).",
      "paperNo": 5,
      "paperHeading": "もんだい1　＿＿＿の ことばは ひらがなで どう かきますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v6",
      "question": "この 【小説】は おもしろかったです。",
      "hint": "Cách đọc Kanji của từ được gạch chân (問題1)",
      "options": [
        "しょせつ",
        "しょぜつ",
        "しょうせつ",
        "しょうぜつ"
      ],
      "correctIndex": 2,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（しょうせつ）。 小説 = しょうせつ (tiểu thuyết): 小 = しょう (âm dài), 説 = せつ (không đục).",
      "paperNo": 6,
      "paperHeading": "もんだい1　＿＿＿の ことばは ひらがなで どう かきますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v7",
      "question": "まいばん 【日記】を 書いて います。",
      "hint": "Cách đọc Kanji của từ được gạch chân (問題1)",
      "options": [
        "にっき",
        "にちき",
        "にっきい",
        "にちきい"
      ],
      "correctIndex": 0,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（にっき）。 日記 = にっき (nhật ký): にち + き biến thành âm ngắt にっき.",
      "paperNo": 7,
      "paperHeading": "もんだい1　＿＿＿の ことばは ひらがなで どう かきますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v8",
      "question": "【夕方】、雨が ふりました。",
      "hint": "Cách đọc Kanji của từ được gạch chân (問題1)",
      "options": [
        "ゆうほう",
        "ゆうがた",
        "ゆほう",
        "ゆがた"
      ],
      "correctIndex": 1,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（ゆうがた）。 夕方 = ゆうがた (chiều tối): 夕 = ゆう, 方 = がた.",
      "paperNo": 8,
      "paperHeading": "もんだい1　＿＿＿の ことばは ひらがなで どう かきますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v9",
      "question": "もうすぐ 【秋】ですね。",
      "hint": "Cách đọc Kanji của từ được gạch chân (問題1)",
      "options": [
        "ふゆ",
        "なつ",
        "はる",
        "あき"
      ],
      "correctIndex": 3,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4（あき）。 秋 = あき (mùa thu). ふゆ = đông (冬), なつ = hè (夏), はる = xuân (春).",
      "paperNo": 9,
      "paperHeading": "もんだい1　＿＿＿の ことばは ひらがなで どう かきますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v10",
      "question": "すずきさんは 【あおい】 シャツを きて います。",
      "hint": "Cách viết Kanji của từ được gạch chân (問題2)",
      "options": [
        "青い",
        "黒い",
        "赤い",
        "白い"
      ],
      "correctIndex": 0,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（青い）。 あおい = 青い (xanh). 黒い = くろい, 赤い = あかい, 白い = しろい.",
      "paperNo": 10,
      "paperHeading": "もんだい2　＿＿＿の ことばは どう かきますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v11",
      "question": "かいぎの 【ばしょ】を おしえて ください。\n（Các lựa chọn 1〜4 là chữ Hán trong hình; đề gốc dùng cả chữ viết sai nên giữ nguyên ảnh.）",
      "hint": "Cách viết Kanji của từ được gạch chân (問題2)",
      "options": [
        "1",
        "2",
        "3",
        "4"
      ],
      "correctIndex": 3,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4。 ばしょ = 場所 (địa điểm): 場 có bộ 土, 所 viết đúng nét. Các lựa chọn khác là chữ viết sai bộ/nét.",
      "paperNo": 11,
      "imageUrl": "/exams/n4_2012_v11.png",
      "paperHeading": "もんだい2　＿＿＿の ことばは どう かきますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v12",
      "question": "わたしの いえは えきから 【あるいて】 5分です。\n（Các lựa chọn 1〜4 là chữ Hán trong hình; đề gốc dùng cả chữ viết sai nên giữ nguyên ảnh.）",
      "hint": "Cách viết Kanji của từ được gạch chân (問題2)",
      "options": [
        "1",
        "2",
        "3",
        "4"
      ],
      "correctIndex": 2,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3。 あるいて = 歩いて (đi bộ). 走 là はしる (chạy); các chữ còn lại viết sai nét.",
      "paperNo": 12,
      "imageUrl": "/exams/n4_2012_v12.png",
      "paperHeading": "もんだい2　＿＿＿の ことばは どう かきますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v13",
      "question": "ちかてつが できて 【べんり】に なりました。\n（Các lựa chọn 1〜4 là chữ Hán trong hình; đề gốc dùng cả chữ viết sai nên giữ nguyên ảnh.）",
      "hint": "Cách viết Kanji của từ được gạch chân (問題2)",
      "options": [
        "1",
        "2",
        "3",
        "4"
      ],
      "correctIndex": 3,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4。 べんり = 便利 (tiện lợi): 便 + 利. 理 (り trong 料理) là chữ khác; các chữ còn lại viết sai bộ.",
      "paperNo": 13,
      "imageUrl": "/exams/n4_2012_v13.png",
      "paperHeading": "もんだい2　＿＿＿の ことばは どう かきますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v14",
      "question": "とても 【ねむかった】ので、コーヒーを 飲みました。\n（Các lựa chọn 1〜4 là chữ Hán trong hình; đề gốc dùng cả chữ viết sai nên giữ nguyên ảnh.）",
      "hint": "Cách viết Kanji của từ được gạch chân (問題2)",
      "options": [
        "1",
        "2",
        "3",
        "4"
      ],
      "correctIndex": 3,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4。 ねむかった = 眠かった (buồn ngủ): okurigana là 眠い → 眠かった, chữ 眠 có bộ 目.",
      "paperNo": 14,
      "imageUrl": "/exams/n4_2012_v14.png",
      "paperHeading": "もんだい2　＿＿＿の ことばは どう かきますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v15",
      "question": "きょうは 【ゆき】が ふって います。",
      "hint": "Cách viết Kanji của từ được gạch chân (問題2)",
      "options": [
        "雪",
        "電",
        "雷",
        "雲"
      ],
      "correctIndex": 0,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（雪）。 ゆき = 雪 (tuyết). 電 = でん (điện), 雷 = かみなり (sấm), 雲 = くも (mây).",
      "paperNo": 15,
      "paperHeading": "もんだい2　＿＿＿の ことばは どう かきますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v16",
      "question": "けさ せんたくした ふくが まだ（　　）いません。",
      "hint": "Chọn từ điền vào chỗ trống (問題3)",
      "options": [
        "ひえて",
        "なおって",
        "ぬれて",
        "かわいて"
      ],
      "correctIndex": 3,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4（かわいて）。 かわく = khô: quần áo giặt sáng nay vẫn chưa khô. ひえる = lạnh đi, なおる = khỏi/sửa xong, ぬれる = ướt.",
      "paperNo": 16,
      "paperHeading": "もんだい3　（　　）に なにを いれますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v17",
      "question": "スミスさんは いつも（　　）べんきょうして います。",
      "hint": "Chọn từ điền vào chỗ trống (問題3)",
      "options": [
        "だいじに",
        "たいせつに",
        "ねっしんに",
        "まっすぐに"
      ],
      "correctIndex": 2,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（ねっしんに）。 ねっしんに = chăm chỉ, nhiệt tình (học). だいじに / たいせつに = giữ gìn, trân trọng; まっすぐに = thẳng.",
      "paperNo": 17,
      "paperHeading": "もんだい3　（　　）に なにを いれますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v18",
      "question": "わたしは にほんの まんがに（　　）が あります。",
      "hint": "Chọn từ điền vào chỗ trống (問題3)",
      "options": [
        "きぶん",
        "きょうみ",
        "こころ",
        "しゅみ"
      ],
      "correctIndex": 1,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（きょうみ）。 〜に きょうみが ある = có hứng thú với ~. きぶん = tâm trạng, こころ = tấm lòng, しゅみ = sở thích (dùng 「しゅみは〜です」).",
      "paperNo": 18,
      "paperHeading": "もんだい3　（　　）に なにを いれますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v19",
      "question": "わたしは テニスの（　　）を よく しりません。",
      "hint": "Chọn từ điền vào chỗ trống (問題3)",
      "options": [
        "アイディア",
        "ルール",
        "あんない",
        "せつめい"
      ],
      "correctIndex": 1,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（ルール）。 ルール = luật chơi: không rõ luật tennis. アイディア = ý tưởng, あんない = hướng dẫn, せつめい = giải thích.",
      "paperNo": 19,
      "paperHeading": "もんだい3　（　　）に なにを いれますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v20",
      "question": "りょこうの にもつは もう（　　）できましたか。",
      "hint": "Chọn từ điền vào chỗ trống (問題3)",
      "options": [
        "やくそく",
        "りよう",
        "せわ",
        "ようい"
      ],
      "correctIndex": 3,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4（ようい）。 ようい = chuẩn bị: hành lý đã chuẩn bị xong chưa. やくそく = hẹn, りよう = sử dụng, せわ = chăm sóc.",
      "paperNo": 20,
      "paperHeading": "もんだい3　（　　）に なにを いれますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v21",
      "question": "おとうとと（　　）して 母に あげる プレゼントを えらびました。",
      "hint": "Chọn từ điền vào chỗ trống (問題3)",
      "options": [
        "さんせい",
        "あいさつ",
        "そうだん",
        "へんじ"
      ],
      "correctIndex": 2,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（そうだん）。 〜と そうだんする = bàn bạc với ~. さんせい = tán thành, あいさつ = chào hỏi, へんじ = trả lời.",
      "paperNo": 21,
      "paperHeading": "もんだい3　（　　）に なにを いれますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v22",
      "question": "この にもつを あそこに（　　）ください。",
      "hint": "Chọn từ điền vào chỗ trống (問題3)",
      "options": [
        "はこんで",
        "つたえて",
        "ひろって",
        "むかえて"
      ],
      "correctIndex": 0,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（はこんで）。 はこぶ = mang, chuyển (hành lý) tới đó. つたえる = truyền đạt, ひろう = nhặt, むかえる = đón.",
      "paperNo": 22,
      "paperHeading": "もんだい3　（　　）に なにを いれますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v23",
      "question": "この きかいは つかいかたを まちがえると とても（　　）です。",
      "hint": "Chọn từ điền vào chỗ trống (問題3)",
      "options": [
        "けっこう",
        "きけん",
        "じゆう",
        "あんぜん"
      ],
      "correctIndex": 1,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（きけん）。 きけん = nguy hiểm: dùng sai cách thì rất nguy hiểm. あんぜん = an toàn (ngược nghĩa), じゆう = tự do.",
      "paperNo": 23,
      "paperHeading": "もんだい3　（　　）に なにを いれますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v24",
      "question": "入口の 前には 車を（　　）ください。",
      "hint": "Chọn từ điền vào chỗ trống (問題3)",
      "options": [
        "やめないで",
        "しめないで",
        "とめないで",
        "きめないで"
      ],
      "correctIndex": 2,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（とめないで）。 車を とめる = đỗ xe → とめないで ください = xin đừng đỗ. やめる = bỏ, しめる = đóng, きめる = quyết định.",
      "paperNo": 24,
      "paperHeading": "もんだい3　（　　）に なにを いれますか。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v25",
      "question": "【バスが しゅっぱつしました。】",
      "hint": "Chọn câu có nghĩa gần giống với câu gạch chân (問題4)",
      "options": [
        "バスが とまりました。",
        "バスが つきました。",
        "バスが でました。",
        "バスが まがりました。"
      ],
      "correctIndex": 2,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（バスが でました。）。 しゅっぱつする = xuất phát = でる (rời đi). とまる = dừng, つく = đến, まがる = rẽ.",
      "paperNo": 25,
      "paperHeading": "もんだい4　＿＿＿の ぶんと だいたい おなじ いみの ぶんが あります。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v26",
      "question": "【もっと ていねいに かいて ください。】",
      "hint": "Chọn câu có nghĩa gần giống với câu gạch chân (問題4)",
      "options": [
        "もっと おおきく かいて ください。",
        "もっと きれいに かいて ください。",
        "もっと ふとく かいて ください。",
        "もっと かんたんに かいて ください。"
      ],
      "correctIndex": 1,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（もっと きれいに かいて ください。）。 ていねいに かく = viết cẩn thận ≈ きれいに かく (viết cho đẹp, gọn).",
      "paperNo": 26,
      "paperHeading": "もんだい4　＿＿＿の ぶんと だいたい おなじ いみの ぶんが あります。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v27",
      "question": "【あには えが うまいです。】",
      "hint": "Chọn câu có nghĩa gần giống với câu gạch chân (問題4)",
      "options": [
        "あには えが じょうずです。",
        "あには えが きらいです。",
        "あには えが へたです。",
        "あには えが すきです。"
      ],
      "correctIndex": 0,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（あには えが じょうずです。）。 うまい = giỏi = じょうず. へた = kém.",
      "paperNo": 27,
      "paperHeading": "もんだい4　＿＿＿の ぶんと だいたい おなじ いみの ぶんが あります。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v28",
      "question": "【きのうは ねぼうしました。】",
      "hint": "Chọn câu có nghĩa gần giống với câu gạch chân (問題4)",
      "options": [
        "きのうは ねるのが おそく なって しまいました。",
        "きのうは はやく ねて しまいました。",
        "きのうは おきるのが おそく なって しまいました。",
        "きのうは はやく おきて しまいました。"
      ],
      "correctIndex": 2,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（きのうは おきるのが おそく なって しまいました。）。 ねぼうする = ngủ quên, dậy muộn = おきるのが おそく なる.",
      "paperNo": 28,
      "paperHeading": "もんだい4　＿＿＿の ぶんと だいたい おなじ いみの ぶんが あります。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v29",
      "question": "【たなかさんは 先生に ほめられました。】",
      "hint": "Chọn câu có nghĩa gần giống với câu gạch chân (問題4)",
      "options": [
        "先生は たなかさんに 「気を つけてね」と 言いました。",
        "先生は たなかさんに 「とても よかったですよ」と 言いました。",
        "先生は たなかさんに 「ちょっと 休みましょう」と 言いました。",
        "先生は たなかさんに 「たいへんですね」と 言いました。"
      ],
      "correctIndex": 1,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（先生は たなかさんに 「とても よかったですよ」と 言いました。）。 ほめられる = được khen → thầy nói 「とても よかったですよ」 (rất tốt).",
      "paperNo": 29,
      "paperHeading": "もんだい4　＿＿＿の ぶんと だいたい おなじ いみの ぶんが あります。1・2・3・4から いちばん いい ものを ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v30",
      "question": "るす",
      "hint": "Chọn cách dùng đúng của từ (問題5)",
      "options": [
        "さいきん いそがしくて、しごとが るすに なりません。",
        "あの デパートは きょうは るすです。",
        "この ひこうきには るすの せきが ありません。",
        "ともだちの いえに 行ったら るすでした。"
      ],
      "correctIndex": 3,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4（ともだちの いえに 行ったら るすでした。）。 るす = (người) vắng nhà. Cửa hàng nghỉ dùng やすみ, ghế trống dùng あいている せき.",
      "paperNo": 30,
      "paperHeading": "もんだい5　つぎの ことばの つかいかたで いちばん いい ものを 1・2・3・4から ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v31",
      "question": "しんせつ",
      "hint": "Chọn cách dùng đúng của từ (問題5)",
      "options": [
        "この りょうりは からだに とても しんせつですよ。",
        "コンビニは 何でも 買えるので とても しんせつです。",
        "この びょういんの おいしゃさんは とても しんせつですよ。",
        "わたしの 母は にわの 花に とても しんせつです。"
      ],
      "correctIndex": 2,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（この びょういんの おいしゃさんは とても しんせつですよ。）。 しんせつ = tử tế, dùng cho thái độ của người với người. Tốt cho cơ thể là からだに いい, tiện là べんり.",
      "paperNo": 31,
      "paperHeading": "もんだい5　つぎの ことばの つかいかたで いちばん いい ものを 1・2・3・4から ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v32",
      "question": "にがい",
      "hint": "Chọn cách dùng đúng của từ (問題5)",
      "options": [
        "かぜを ひいたので、こえが にがいです。",
        "くらい みちを 一人で あるくのは にがいです。",
        "にもつが おもかったので、うでが にがいです。",
        "この くすりは とても にがいです。"
      ],
      "correctIndex": 3,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4（この くすりは とても にがいです。）。 にがい = đắng (vị): thuốc đắng. Sợ là こわい, đau là いたい.",
      "paperNo": 32,
      "paperHeading": "もんだい5　つぎの ことばの つかいかたで いちばん いい ものを 1・2・3・4から ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v33",
      "question": "わる",
      "hint": "Chọn cách dùng đúng của từ (問題5)",
      "options": [
        "おさらを おとして、わって しまいました。",
        "しんぶんを わって、かばんに 入れました。",
        "ようふくを わって、母に おこられました。",
        "この ジャムを 三本の びんに わって ください。"
      ],
      "correctIndex": 0,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（おさらを おとして、わって しまいました。）。 わる = làm vỡ (đĩa, cốc, kính). Gấp báo là おる, làm rách áo là やぶる, chia ra là わける.",
      "paperNo": 33,
      "paperHeading": "もんだい5　つぎの ことばの つかいかたで いちばん いい ものを 1・2・3・4から ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_v34",
      "question": "ちこく",
      "hint": "Chọn cách dùng đúng của từ (問題5)",
      "options": [
        "あの とけいは ちょっと ちこくして います。",
        "じゅぎょうに ちこくして すみません。",
        "10時の でんしゃに ちこくして しまいました。",
        "れんらくが ちこくして すみません。"
      ],
      "correctIndex": 1,
      "section": "moji-goi",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（じゅぎょうに ちこくして すみません。）。 ちこくする = (người) đến muộn giờ học/giờ làm. Đồng hồ chậm là おくれる, lỡ tàu là のりおくれる.",
      "paperNo": 34,
      "paperHeading": "もんだい5　つぎの ことばの つかいかたで いちばん いい ものを 1・2・3・4から ひとつ えらんで ください。"
    },
    {
      "id": "n4_12_g1",
      "question": "わたしの 父は 中国語も 英語（　　）話せます。",
      "hint": "Điền vào chỗ trống (文法 問題1)",
      "options": [
        "を",
        "で",
        "も",
        "が"
      ],
      "correctIndex": 2,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（も）。 AもBも = cả A lẫn B: nói được cả tiếng Trung lẫn tiếng Anh.",
      "paperNo": 1,
      "paperHeading": "もんだい1　（　　）に 何を 入れますか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g2",
      "question": "これは わたしが 米（　　）作った パンです。",
      "hint": "Điền vào chỗ trống (文法 問題1)",
      "options": [
        "に",
        "の",
        "や",
        "で"
      ],
      "correctIndex": 3,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4（で）。 Nguyên liệu + で 作る = làm bằng ~: bánh mì làm bằng gạo.",
      "paperNo": 2,
      "paperHeading": "もんだい1　（　　）に 何を 入れますか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g3",
      "question": "男の子の 顔は 父親より 母親（　　）にると いう 話を 聞いた。",
      "hint": "Điền vào chỗ trống (文法 問題1)",
      "options": [
        "に",
        "へ",
        "も",
        "を"
      ],
      "correctIndex": 0,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（に）。 〜に にる = giống ~: bé trai giống mẹ hơn bố.",
      "paperNo": 3,
      "paperHeading": "もんだい1　（　　）に 何を 入れますか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g4",
      "question": "妹は おしゃべりだ。静かなのは、食事の とき（　　）だ。",
      "hint": "Điền vào chỗ trống (文法 問題1)",
      "options": [
        "しか",
        "だけ",
        "は",
        "の"
      ],
      "correctIndex": 1,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（だけ）。 〜だけだ = chỉ ~: chỉ lúc ăn mới yên lặng. しか phải đi với phủ định.",
      "paperNo": 4,
      "paperHeading": "もんだい1　（　　）に 何を 入れますか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g5",
      "question": "A「誕生日に 田中さんから 何を もらったんですか。」\nB「田中さん（　　）腕時計を もらいました。」",
      "hint": "Điền vào chỗ trống (文法 問題1)",
      "options": [
        "からが",
        "からに",
        "からで",
        "からは"
      ],
      "correctIndex": 3,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4（からは）。 〜からは: lấy 「田中さんから」 làm chủ đề (は) để trả lời \"còn từ anh Tanaka thì nhận đồng hồ\".",
      "paperNo": 5,
      "paperHeading": "もんだい1　（　　）に 何を 入れますか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g6",
      "question": "（会社で）\nA「すみません、山田さんは どこですか。」\nB「山田さんは 会議中ですが、会議は 11時半（　　）終わると 思いますよ。」",
      "hint": "Điền vào chỗ trống (文法 問題1)",
      "options": [
        "までは",
        "までには",
        "までも",
        "までにも"
      ],
      "correctIndex": 1,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（までには）。 〜までに = trước hạn ~ (việc kết thúc một lần); thêm は để nhấn: chậm nhất 11 rưỡi sẽ xong.",
      "paperNo": 6,
      "paperHeading": "もんだい1　（　　）に 何を 入れますか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g7",
      "question": "学生「先生、この 言葉は（　　）意味ですか。」\n先生「『やさしい』と いう 意味です。」",
      "hint": "Điền vào chỗ trống (文法 問題1)",
      "options": [
        "どうやって",
        "どのぐらい",
        "どういう",
        "どう"
      ],
      "correctIndex": 2,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（どういう）。 どういう + danh từ = ~ như thế nào: どういう 意味 = nghĩa là gì.",
      "paperNo": 7,
      "paperHeading": "もんだい1　（　　）に 何を 入れますか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g8",
      "question": "チャン「古川さん、この じゅぎょうの レポート、終わりましたか。」\n古川「はい、一週間 かかりましたが、きのうの 夜、（　　）終わりました。」",
      "hint": "Điền vào chỗ trống (文法 問題1)",
      "options": [
        "やっと",
        "ずっと",
        "もっと",
        "きっと"
      ],
      "correctIndex": 0,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（やっと）。 やっと = cuối cùng cũng (sau khi vất vả): mất một tuần, tối qua cuối cùng cũng xong.",
      "paperNo": 8,
      "paperHeading": "もんだい1　（　　）に 何を 入れますか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g9",
      "question": "A「あした いっしょに ドライブに 行きませんか。」\nB「（　　）、ごめんなさい、あしたは アルバイトが あるんです。」",
      "hint": "Điền vào chỗ trống (文法 問題1)",
      "options": [
        "行きたいから",
        "行きたいけれど",
        "行きたいし",
        "行きたくて"
      ],
      "correctIndex": 1,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（行きたいけれど）。 〜けれど = nhưng: muốn đi nhưng xin lỗi, mai phải làm thêm.",
      "paperNo": 9,
      "paperHeading": "もんだい1　（　　）に 何を 入れますか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g10",
      "question": "子ども「ねえ、ゲームを しても いい？」\n母親「しゅくだいを（　　）あとでね。」",
      "hint": "Điền vào chỗ trống (文法 問題1)",
      "options": [
        "していた",
        "している",
        "する",
        "した"
      ],
      "correctIndex": 3,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4（した）。 Vた + あとで = sau khi làm ~: làm bài tập xong rồi hẵng chơi.",
      "paperNo": 10,
      "paperHeading": "もんだい1　（　　）に 何を 入れますか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g11",
      "question": "この すいかは（　　）すぎて、れいぞうこに 入らない。",
      "hint": "Điền vào chỗ trống (文法 問題1)",
      "options": [
        "大き",
        "大きい",
        "大きく",
        "大きくて"
      ],
      "correctIndex": 0,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（大き）。 Tính từ い bỏ い + すぎる: 大きすぎる = quá to.",
      "paperNo": 11,
      "paperHeading": "もんだい1　（　　）に 何を 入れますか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g12",
      "question": "A「誕生日 おめでとうございます。これ、プレゼントです。どうぞ。」\nB「ありがとうございます。大切に（　　）。」",
      "hint": "Điền vào chỗ trống (文法 問題1)",
      "options": [
        "します",
        "います",
        "なります",
        "あります"
      ],
      "correctIndex": 0,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（します）。 大切に する = giữ gìn, trân trọng (món quà).",
      "paperNo": 12,
      "paperHeading": "もんだい1　（　　）に 何を 入れますか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g13",
      "question": "A「きのうは ひっこしを（　　）、どうも ありがとうございました。」\nB「いいえ、どういたしまして。」",
      "hint": "Điền vào chỗ trống (文法 問題1)",
      "options": [
        "手伝って",
        "手伝ったので",
        "手伝って くれて",
        "手伝ったから"
      ],
      "correctIndex": 2,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（手伝って くれて）。 Vて くれて ありがとう = cảm ơn vì đã làm ~ giúp mình.",
      "paperNo": 13,
      "paperHeading": "もんだい1　（　　）に 何を 入れますか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g14",
      "question": "今日、わたしは えんぴつと 消しゴムを 忘れたので、となりの 人に 貸して（　　）。",
      "hint": "Điền vào chỗ trống (文法 問題1)",
      "options": [
        "やりました",
        "あげました",
        "くれました",
        "もらいました"
      ],
      "correctIndex": 3,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4（もらいました）。 (人)に Vて もらう = được ai làm giúp: tôi được người bên cạnh cho mượn.",
      "paperNo": 14,
      "paperHeading": "もんだい1　（　　）に 何を 入れますか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g15",
      "question": "わたしの 本だなには（　　）読んで いない まんがが たくさん あります。",
      "hint": "Điền vào chỗ trống (文法 問題1)",
      "options": [
        "買うあいだ",
        "買ったまま",
        "買いそうで",
        "買って いる"
      ],
      "correctIndex": 1,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（買ったまま）。 Vた まま = vẫn nguyên trạng thái ~: mua về rồi để đó chưa đọc.",
      "paperNo": 15,
      "paperHeading": "もんだい1　（　　）に 何を 入れますか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g16",
      "question": "A「コンサートには もう 間に合わないですね。」\nB「今すぐ ＿＿＿ ＿＿＿ ＿★＿ ＿＿＿ 行こう。」\n1 タクシーに　2 タクシーで　3 間に合うかもしれないから　4 乗れば",
      "hint": "Sắp xếp rồi chọn từ vào ô ★ (問題2)",
      "options": [
        "タクシーに",
        "タクシーで",
        "間に合うかもしれないから",
        "乗れば"
      ],
      "correctIndex": 2,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（間に合うかもしれないから）。 Thứ tự đúng: 1→4→3→2 (タクシーに 乗れば 間に合うかもしれないから タクシーで 行こう). 〜ば = nếu ~; 〜かもしれないから = vì có thể ~.",
      "paperNo": 16,
      "paperHeading": "もんだい2　＿★＿に 入る ものは どれですか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g17",
      "question": "山田「田中さん、これから 食事でも どうですか。」\n田中「すみません。ちょうど ＿＿＿ ＿＿＿ ＿★＿ ＿＿＿ です。」\n1 なん　2 ところ　3 食べた　4 今",
      "hint": "Sắp xếp rồi chọn từ vào ô ★ (問題2)",
      "options": [
        "なん",
        "ところ",
        "食べた",
        "今"
      ],
      "correctIndex": 1,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（ところ）。 Thứ tự đúng: 4→3→2→1 (ちょうど 今 食べた ところ なん です). Vた ところ = vừa mới làm xong; 〜なんです để giải thích lý do.",
      "paperNo": 17,
      "paperHeading": "もんだい2　＿★＿に 入る ものは どれですか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g18",
      "question": "A「あしたは 大事な おきゃくさまに 会うから、＿＿＿ ＿＿＿ ＿★＿ ＿＿＿ いけませんよ。」\nB「わかりました。あしたは 新しい くつを はいて 来ます。」\n1 くつ　2 は　3 そんな　4 で",
      "hint": "Sắp xếp rồi chọn từ vào ô ★ (問題2)",
      "options": [
        "くつ",
        "は",
        "そんな",
        "で"
      ],
      "correctIndex": 3,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4（で）。 Thứ tự đúng: 3→1→4→2 (そんな くつ で は いけませんよ). 〜では いけません = ~ thì không được.",
      "paperNo": 18,
      "paperHeading": "もんだい2　＿★＿に 入る ものは どれですか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g19",
      "question": "今日は、風が ＿＿＿ ＿＿＿ ＿★＿ ＿＿＿ 出かけたくない。\n1 し　2 だから　3 寒そう　4 強い",
      "hint": "Sắp xếp rồi chọn từ vào ô ★ (問題2)",
      "options": [
        "し",
        "だから",
        "寒そう",
        "強い"
      ],
      "correctIndex": 2,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（寒そう）。 Thứ tự đúng: 4→1→3→2 (風が 強い し 寒そう だから 出かけたくない). 〜し = vừa ~ (kể lý do); Aそうだ = trông có vẻ ~.",
      "paperNo": 19,
      "paperHeading": "もんだい2　＿★＿に 入る ものは どれですか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g20",
      "question": "田中「山田さん。東京の 大学に 行く ことを、もう ご両親に 話しましたか。」\n山田「いいえ。でも、もし 両親に ＿＿＿ ＿＿＿ ＿★＿ ＿＿＿ つもりです。」\n1 反対　2 する　3 東京で 勉強　4 されても",
      "hint": "Sắp xếp rồi chọn từ vào ô ★ (問題2)",
      "options": [
        "反対",
        "する",
        "東京で 勉強",
        "されても"
      ],
      "correctIndex": 2,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（東京で 勉強）。 Thứ tự đúng: 1→4→3→2 (両親に 反対 されても 東京で 勉強 する つもりです). 〜に 反対される = bị ~ phản đối (bị động); 〜ても = dù ~.",
      "paperNo": 20,
      "paperHeading": "もんだい2　＿★＿に 入る ものは どれですか。1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g21",
      "question": "【21】に 入るもの",
      "hint": "Điền vào ô theo ngữ cảnh đoạn văn (問題3)",
      "options": [
        "かうでしょう",
        "かって います",
        "かって いますか",
        "かって いました"
      ],
      "correctIndex": 1,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（かって います）。 Đang nuôi ở hiện tại → Vて います. でしょう là phỏng đoán, いました là quá khứ.",
      "paperNo": 21,
      "readingPassage": "下の 文章は 「家族」に ついての 作文です。\n\n「ポチ」　　林　明\nわたしの 家には 「ポチ」と いう 名前の 犬が います。一か月前に 父が もらって きました。わたしたちは ポチを 家の 中で【21】。ポチが 好きな ところは テレビの 前の ソファーです。ポチは とても かわいいのですが、何でも かむので 少し こまって います。先週は 本当に こまりました。ポチが 父の けいたいでんわを【22】からです。\nわたしは 兄弟が いないので、ずっと さびしかったです。しかし、ポチを かってからは、【23】。わたしたちは いつも いっしょです。ポチは わたしが 家を 出る とき、いつも げんかんまで 出て きます。【24】、元気が ない ときは、そばに 来て くれます。ポチ【25】わたしたちの 大切な 家族の 一員です。",
      "paperHeading": "もんだい3　【21】から【25】に 何を 入れますか。文章の 意味を 考えて、1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g22",
      "question": "【22】に 入るもの",
      "hint": "Điền vào ô theo ngữ cảnh đoạn văn (問題3)",
      "options": [
        "こわした ところだ",
        "こわされて いる",
        "こわして しまった",
        "こわされた"
      ],
      "correctIndex": 2,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（こわして しまった）。 Chủ ngữ là ポチが → thể chủ động; Vて しまった = lỡ làm hỏng mất (tiếc nuối).",
      "paperNo": 22,
      "readingPassage": "下の 文章は 「家族」に ついての 作文です。\n\n「ポチ」　　林　明\nわたしの 家には 「ポチ」と いう 名前の 犬が います。一か月前に 父が もらって きました。わたしたちは ポチを 家の 中で【21】。ポチが 好きな ところは テレビの 前の ソファーです。ポチは とても かわいいのですが、何でも かむので 少し こまって います。先週は 本当に こまりました。ポチが 父の けいたいでんわを【22】からです。\nわたしは 兄弟が いないので、ずっと さびしかったです。しかし、ポチを かってからは、【23】。わたしたちは いつも いっしょです。ポチは わたしが 家を 出る とき、いつも げんかんまで 出て きます。【24】、元気が ない ときは、そばに 来て くれます。ポチ【25】わたしたちの 大切な 家族の 一員です。",
      "paperHeading": "もんだい3　【21】から【25】に 何を 入れますか。文章の 意味を 考えて、1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g23",
      "question": "【23】に 入るもの",
      "hint": "Điền vào ô theo ngữ cảnh đoạn văn (問題3)",
      "options": [
        "さびしく なります",
        "さびしく なくなりました",
        "さびしく なるかもしれません",
        "さびしく なくなったそうです"
      ],
      "correctIndex": 1,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（さびしく なくなりました）。 しかし báo ý ngược lại: từ khi nuôi Pochi thì hết buồn → さびしく なくなりました (chính mình nói nên không dùng そうです).",
      "paperNo": 23,
      "readingPassage": "下の 文章は 「家族」に ついての 作文です。\n\n「ポチ」　　林　明\nわたしの 家には 「ポチ」と いう 名前の 犬が います。一か月前に 父が もらって きました。わたしたちは ポチを 家の 中で【21】。ポチが 好きな ところは テレビの 前の ソファーです。ポチは とても かわいいのですが、何でも かむので 少し こまって います。先週は 本当に こまりました。ポチが 父の けいたいでんわを【22】からです。\nわたしは 兄弟が いないので、ずっと さびしかったです。しかし、ポチを かってからは、【23】。わたしたちは いつも いっしょです。ポチは わたしが 家を 出る とき、いつも げんかんまで 出て きます。【24】、元気が ない ときは、そばに 来て くれます。ポチ【25】わたしたちの 大切な 家族の 一員です。",
      "paperHeading": "もんだい3　【21】から【25】に 何を 入れますか。文章の 意味を 考えて、1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g24",
      "question": "【24】に 入るもの",
      "hint": "Điền vào ô theo ngữ cảnh đoạn văn (問題3)",
      "options": [
        "それに",
        "たとえば",
        "だから",
        "それなら"
      ],
      "correctIndex": 0,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（それに）。 それに = thêm nữa: kể thêm một việc tốt nữa của Pochi.",
      "paperNo": 24,
      "readingPassage": "下の 文章は 「家族」に ついての 作文です。\n\n「ポチ」　　林　明\nわたしの 家には 「ポチ」と いう 名前の 犬が います。一か月前に 父が もらって きました。わたしたちは ポチを 家の 中で【21】。ポチが 好きな ところは テレビの 前の ソファーです。ポチは とても かわいいのですが、何でも かむので 少し こまって います。先週は 本当に こまりました。ポチが 父の けいたいでんわを【22】からです。\nわたしは 兄弟が いないので、ずっと さびしかったです。しかし、ポチを かってからは、【23】。わたしたちは いつも いっしょです。ポチは わたしが 家を 出る とき、いつも げんかんまで 出て きます。【24】、元気が ない ときは、そばに 来て くれます。ポチ【25】わたしたちの 大切な 家族の 一員です。",
      "paperHeading": "もんだい3　【21】から【25】に 何を 入れますか。文章の 意味を 考えて、1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_g25",
      "question": "【25】に 入るもの",
      "hint": "Điền vào ô theo ngữ cảnh đoạn văn (問題3)",
      "options": [
        "が",
        "で",
        "と",
        "は"
      ],
      "correctIndex": 3,
      "section": "bunpou",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4（は）。 ポチは 〜です: nêu Pochi làm chủ đề để kết luận \"Pochi là một thành viên quý của gia đình\".",
      "paperNo": 25,
      "readingPassage": "下の 文章は 「家族」に ついての 作文です。\n\n「ポチ」　　林　明\nわたしの 家には 「ポチ」と いう 名前の 犬が います。一か月前に 父が もらって きました。わたしたちは ポチを 家の 中で【21】。ポチが 好きな ところは テレビの 前の ソファーです。ポチは とても かわいいのですが、何でも かむので 少し こまって います。先週は 本当に こまりました。ポチが 父の けいたいでんわを【22】からです。\nわたしは 兄弟が いないので、ずっと さびしかったです。しかし、ポチを かってからは、【23】。わたしたちは いつも いっしょです。ポチは わたしが 家を 出る とき、いつも げんかんまで 出て きます。【24】、元気が ない ときは、そばに 来て くれます。ポチ【25】わたしたちの 大切な 家族の 一員です。",
      "paperHeading": "もんだい3　【21】から【25】に 何を 入れますか。文章の 意味を 考えて、1・2・3・4から いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_r26",
      "question": "石川さんは、来週、何をすると言っていますか。",
      "hint": "Đọc hiểu (読解)",
      "options": [
        "アリさんに本を2冊返します。",
        "アリさんに本を3冊返します。",
        "アリさんに本を2冊貸します。",
        "アリさんに本を3冊貸します。"
      ],
      "correctIndex": 3,
      "section": "dokkai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4（アリさんに本を3冊貸します。）。 Sách Ali muốn mượn: hôm nay chỉ mang 2 quyển, 「来週、ほかの3冊を持ってきます」 → tuần sau cho Ali mượn 3 quyển.",
      "paperNo": 26,
      "readingPassage": "(1)\nアリさんの机の上に、このメモと本が置いてあります。\n\nアリさん\nアリさんから借りた本を置いておきます。ありがとうございました。\nアリさんが借りたいと言っていた本も、一緒に置きます。重いので、今日は2冊しか持ってきませんでした。来週、ほかの3冊を持ってきます。\n石川",
      "paperHeading": "もんだい4　つぎの(1)から(4)の文章を読んで、質問に答えてください。答えは、1・2・3・4から、いちばんいいものを一つえらんでください。"
    },
    {
      "id": "n4_12_r27",
      "question": "このお知らせから、公園についてわかることは何ですか。",
      "hint": "Đọc hiểu (読解)",
      "options": [
        "午後10時に公園に入ってもいいです。",
        "入り口にオートバイをとめてはいけません。",
        "サッカーの練習をしてはいけません。",
        "たばこを吸ってもいいです。"
      ],
      "correctIndex": 2,
      "section": "dokkai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（サッカーの練習をしてはいけません。）。 「ボールを使って遊ぶこと」 bị cấm → không được tập bóng đá. Công viên chỉ mở tới 9 giờ tối; xe máy để ở lối vào; cấm hút thuốc.",
      "paperNo": 27,
      "readingPassage": "(2)\n公園の入り口に、このお知らせがあります。\n\n公園で遊ぶときの注意\n◆ 公園が開いている時間は、午前6時から午後9時です。これ以外の時間は入れません。\n◆ 自転車やオートバイは、公園の入り口にとめてください。中に入れてはいけません。\n◆ 公園の中で、次のことをしてはいけません。\n　・ボールを使って遊ぶこと\n　・たばこを吸うこと",
      "imageUrl": "/exams/n4_2012_r_notice.png",
      "paperHeading": "もんだい4　つぎの(1)から(4)の文章を読んで、質問に答えてください。答えは、1・2・3・4から、いちばんいいものを一つえらんでください。"
    },
    {
      "id": "n4_12_r28",
      "question": "トムさんは、山田先生に何を知らせなければなりませんか。",
      "hint": "Đọc hiểu (読解)",
      "options": [
        "約束を明日に変えられるかどうか",
        "約束をあさってに変えられるかどうか",
        "トムさんの明日の午後の都合",
        "トムさんのあさっての午前の都合"
      ],
      "correctIndex": 1,
      "section": "dokkai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（約束をあさってに変えられるかどうか）。 Ngày mai là 30, thầy xin đổi hẹn sang 3 giờ chiều ngày 31 = ngày kia (あさって) → Tom phải trả lời có đổi được không.",
      "paperNo": 28,
      "readingPassage": "(3)\nこれは、山田先生からトムさんに届いたメールです。\n\nトムさん\n明日（30日）の約束ですが、会議に出なければならなくなりました。\nそれで、すみませんが、約束を31日の午後3時に変えられませんか。\nトムさんの都合がよければ、オフィスで待っています。\nこのメールを読んだら、返事をください。\n山田",
      "paperHeading": "もんだい4　つぎの(1)から(4)の文章を読んで、質問に答えてください。答えは、1・2・3・4から、いちばんいいものを一つえらんでください。"
    },
    {
      "id": "n4_12_r29",
      "question": "石田さんの仕事【ではない】ものはどれですか。",
      "hint": "Đọc hiểu (読解)",
      "options": [
        "相談に来た人に本について紹介します。",
        "本を置く場所はどこがいいか、考えます。",
        "新聞にのっている、よい本の紹介文をさがします。",
        "小さな子どもたちに、いろいろな絵本を読みます。"
      ],
      "correctIndex": 2,
      "section": "dokkai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（新聞にのっている、よい本の紹介文をさがします。）。 Chị Ishida VIẾT bài giới thiệu sách cho báo của thư viện (紹介文を書いたり), không phải đi tìm bài giới thiệu trên báo.",
      "paperNo": 29,
      "readingPassage": "(4)\n石田さんは、川下図書館で働いています。本についての相談を受けたり、どこにどの本を置くのがいいか考えたりします。それから、図書館の新聞によい本の紹介文を書いたり、小さな子どもたちに絵本を読んだりします。",
      "paperHeading": "もんだい4　つぎの(1)から(4)の文章を読んで、質問に答えてください。答えは、1・2・3・4から、いちばんいいものを一つえらんでください。"
    },
    {
      "id": "n4_12_r30",
      "question": "どんな①【ホテル】に泊まりましたか。",
      "hint": "Đọc hiểu (読解)",
      "options": [
        "山の中の大きなホテル",
        "古いが、中はきれいなホテル",
        "テレビやゲームが楽しめるホテル",
        "いろいろなものがあって、便利なホテル"
      ],
      "correctIndex": 1,
      "section": "dokkai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（古いが、中はきれいなホテル）。 「ホテルは小さくて古かったですが、中はとてもきれいでした」.",
      "paperNo": 30,
      "readingPassage": "今年の夏、わたしは家族で山の中にある①【ホテル】に泊まりました。\n駅からホテルの近くのバス停まで、バスで2時間以上かかりました。バス停からホテルまでは、細い道を30分近く歩きました。ホテルは小さくて古かったですが、中はとてもきれいでした。ホテルに着くと、息子は「テレビが見たい。」「ゲームがしたい。」と言いました。しかし、このホテルにはどちらもありません。それから、冷蔵庫もエアコンもありません。このホテルは便利ではありませんでしたが、山や湖でいろいろなことができました。\n部屋に荷物を置いて窓を開けると、湖から涼しい風が入ってきました。少し休んでから、まだ明るかったので、散歩に出かけました。空気がおいしくて、景色も美しかったです。夜は、星がとてもきれいでした。ホテルにいる間は毎日、みんなで散歩をしたり、湖で泳いだり、虫をとったり、昼寝をしたりしました。\nホテルには1週間いました。わたしたちは「楽しかったね。②【こんな生活】もたまにはいいね。」と話しながら、家に帰りました。",
      "paperHeading": "もんだい5　つぎの文章を読んで、質問に答えてください。答えは、1・2・3・4から、いちばんいいものを一つえらんでください。"
    },
    {
      "id": "n4_12_r31",
      "question": "駅からホテルまでどうやって行きましたか。",
      "hint": "Đọc hiểu (読解)",
      "options": [
        "駅から30分バスに乗って、バス停から2時間以上歩きました。",
        "駅から30分バス停まで歩いて、バスに2時間以上乗りました。",
        "駅から2時間近くバスに乗って、バス停から30分以上歩きました。",
        "駅から2時間以上バスに乗って、バス停から30分近く歩きました。"
      ],
      "correctIndex": 3,
      "section": "dokkai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4（駅から2時間以上バスに乗って、バス停から30分近く歩きました。）。 Xe buýt hơn 2 tiếng (2時間以上), rồi đi bộ gần 30 phút (30分近く).",
      "paperNo": 31,
      "readingPassage": "今年の夏、わたしは家族で山の中にある①【ホテル】に泊まりました。\n駅からホテルの近くのバス停まで、バスで2時間以上かかりました。バス停からホテルまでは、細い道を30分近く歩きました。ホテルは小さくて古かったですが、中はとてもきれいでした。ホテルに着くと、息子は「テレビが見たい。」「ゲームがしたい。」と言いました。しかし、このホテルにはどちらもありません。それから、冷蔵庫もエアコンもありません。このホテルは便利ではありませんでしたが、山や湖でいろいろなことができました。\n部屋に荷物を置いて窓を開けると、湖から涼しい風が入ってきました。少し休んでから、まだ明るかったので、散歩に出かけました。空気がおいしくて、景色も美しかったです。夜は、星がとてもきれいでした。ホテルにいる間は毎日、みんなで散歩をしたり、湖で泳いだり、虫をとったり、昼寝をしたりしました。\nホテルには1週間いました。わたしたちは「楽しかったね。②【こんな生活】もたまにはいいね。」と話しながら、家に帰りました。",
      "paperHeading": "もんだい5　つぎの文章を読んで、質問に答えてください。答えは、1・2・3・4から、いちばんいいものを一つえらんでください。"
    },
    {
      "id": "n4_12_r32",
      "question": "ホテルに着いてから、何をしましたか。",
      "hint": "Đọc hiểu (読解)",
      "options": [
        "部屋に行かないで、すぐに湖に行きました。",
        "部屋に行って、夜までずっと休みました。",
        "部屋でテレビを見てから、星を見に外へ出ました。",
        "部屋で少し休んでから、散歩に行きました。"
      ],
      "correctIndex": 3,
      "section": "dokkai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4（部屋で少し休んでから、散歩に行きました。）。 「少し休んでから、まだ明るかったので、散歩に出かけました」.",
      "paperNo": 32,
      "readingPassage": "今年の夏、わたしは家族で山の中にある①【ホテル】に泊まりました。\n駅からホテルの近くのバス停まで、バスで2時間以上かかりました。バス停からホテルまでは、細い道を30分近く歩きました。ホテルは小さくて古かったですが、中はとてもきれいでした。ホテルに着くと、息子は「テレビが見たい。」「ゲームがしたい。」と言いました。しかし、このホテルにはどちらもありません。それから、冷蔵庫もエアコンもありません。このホテルは便利ではありませんでしたが、山や湖でいろいろなことができました。\n部屋に荷物を置いて窓を開けると、湖から涼しい風が入ってきました。少し休んでから、まだ明るかったので、散歩に出かけました。空気がおいしくて、景色も美しかったです。夜は、星がとてもきれいでした。ホテルにいる間は毎日、みんなで散歩をしたり、湖で泳いだり、虫をとったり、昼寝をしたりしました。\nホテルには1週間いました。わたしたちは「楽しかったね。②【こんな生活】もたまにはいいね。」と話しながら、家に帰りました。",
      "paperHeading": "もんだい5　つぎの文章を読んで、質問に答えてください。答えは、1・2・3・4から、いちばんいいものを一つえらんでください。"
    },
    {
      "id": "n4_12_r33",
      "question": "②【こんな生活】とありますが、どんな生活ですか。",
      "hint": "Đọc hiểu (読解)",
      "options": [
        "山で遊んだり、昼寝をしたりする生活",
        "ゲームをしたり、虫をとったりする生活",
        "散歩をしたり、テレビを見たりする生活",
        "おいしいものを食べて、何もしない生活"
      ],
      "correctIndex": 0,
      "section": "dokkai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（山で遊んだり、昼寝をしたりする生活）。 Mỗi ngày đi dạo, bơi hồ, bắt côn trùng, ngủ trưa → cuộc sống chơi trên núi và ngủ trưa. Khách sạn không có TV, game.",
      "paperNo": 33,
      "readingPassage": "今年の夏、わたしは家族で山の中にある①【ホテル】に泊まりました。\n駅からホテルの近くのバス停まで、バスで2時間以上かかりました。バス停からホテルまでは、細い道を30分近く歩きました。ホテルは小さくて古かったですが、中はとてもきれいでした。ホテルに着くと、息子は「テレビが見たい。」「ゲームがしたい。」と言いました。しかし、このホテルにはどちらもありません。それから、冷蔵庫もエアコンもありません。このホテルは便利ではありませんでしたが、山や湖でいろいろなことができました。\n部屋に荷物を置いて窓を開けると、湖から涼しい風が入ってきました。少し休んでから、まだ明るかったので、散歩に出かけました。空気がおいしくて、景色も美しかったです。夜は、星がとてもきれいでした。ホテルにいる間は毎日、みんなで散歩をしたり、湖で泳いだり、虫をとったり、昼寝をしたりしました。\nホテルには1週間いました。わたしたちは「楽しかったね。②【こんな生活】もたまにはいいね。」と話しながら、家に帰りました。",
      "paperHeading": "もんだい5　つぎの文章を読んで、質問に答えてください。答えは、1・2・3・4から、いちばんいいものを一つえらんでください。"
    },
    {
      "id": "n4_12_r34",
      "question": "自転車を借りて乗りたい人は、いくら払わなければなりませんか。",
      "hint": "Đọc hiểu (読解)",
      "options": [
        "ただ",
        "100円",
        "200円",
        "300円"
      ],
      "correctIndex": 2,
      "section": "dokkai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（200円）。 Xe đạp miễn phí (ただ※) nhưng ghi chú: người mượn xe đạp mất 200 yên.",
      "paperNo": 34,
      "readingPassage": "あおぞら一日スポーツ教室\n5月29日（日）10:00〜17:00　場所　あおぞら運動場\n「あおぞら一日スポーツ教室」では、いろいろなスポーツのルールや、やり方を先生が教えます。みんなでスポーツを楽しみましょう。\n\n（スポーツ／時間／場所／お金）\n① ジョギング／10:00〜12:00／第1運動場／ただ\n① 自転車／13:30〜17:00／第1運動場／ただ※\n① 水泳／10:00〜17:00／プール／300円\n② サッカー／10:00〜17:00／第2運動場／100円\n② バスケットボール／10:00〜17:00／体育館／100円\n※注意　自転車を借りる人は200円かかります。\n\n①ジョギング、自転車、水泳\n　好きな時間に始めることができます。\n②サッカー、バスケットボール\n　午前：ルールや、やり方を先生が教えます。サッカーは第2運動場、バスケットボールは体育館に、10:00までに来てください。\n　午後：グループで試合をします。受付に13:00までに来てください。\n　初めてサッカーやバスケットボールをする人は、ぜひ午前の教室から来てください。\nあおぞら運動場　電話：012-345-6789",
      "imageUrl": "/exams/n4_2012_r_table.png",
      "paperHeading": "もんだい6　右のページの「スポーツ教室」のお知らせを見て、下の質問に答えてください。答えは、1・2・3・4から、いちばんいいものを一つえらんでください。"
    },
    {
      "id": "n4_12_r35",
      "question": "バスケットボールのルールや、やり方を習ってから試合に出たい人は、まずどうしなければなりませんか。",
      "hint": "Đọc hiểu (読解)",
      "options": [
        "10:00までに受付に行きます。",
        "10:00までに体育館に行きます。",
        "13:00までに受付に行きます。",
        "13:00までに体育館に行きます。"
      ],
      "correctIndex": 1,
      "section": "dokkai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（10:00までに体育館に行きます。）。 Buổi sáng thầy dạy luật và cách chơi; bóng rổ thì tới 体育館 trước 10:00. 13:00 ở quầy tiếp tân là cho người chỉ dự trận buổi chiều.",
      "paperNo": 35,
      "readingPassage": "あおぞら一日スポーツ教室\n5月29日（日）10:00〜17:00　場所　あおぞら運動場\n「あおぞら一日スポーツ教室」では、いろいろなスポーツのルールや、やり方を先生が教えます。みんなでスポーツを楽しみましょう。\n\n（スポーツ／時間／場所／お金）\n① ジョギング／10:00〜12:00／第1運動場／ただ\n① 自転車／13:30〜17:00／第1運動場／ただ※\n① 水泳／10:00〜17:00／プール／300円\n② サッカー／10:00〜17:00／第2運動場／100円\n② バスケットボール／10:00〜17:00／体育館／100円\n※注意　自転車を借りる人は200円かかります。\n\n①ジョギング、自転車、水泳\n　好きな時間に始めることができます。\n②サッカー、バスケットボール\n　午前：ルールや、やり方を先生が教えます。サッカーは第2運動場、バスケットボールは体育館に、10:00までに来てください。\n　午後：グループで試合をします。受付に13:00までに来てください。\n　初めてサッカーやバスケットボールをする人は、ぜひ午前の教室から来てください。\nあおぞら運動場　電話：012-345-6789",
      "imageUrl": "/exams/n4_2012_r_table.png",
      "paperHeading": "もんだい6　右のページの「スポーツ教室」のお知らせを見て、下の質問に答えてください。答えは、1・2・3・4から、いちばんいいものを一つえらんでください。"
    },
    {
      "id": "n4_12_c1_1",
      "question": "【問題1】",
      "hint": "Nghe câu hỏi trước, rồi nghe hội thoại và chọn đáp án đúng",
      "options": [
        "1",
        "2",
        "3",
        "4"
      ],
      "correctIndex": 0,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1。 Đi xe hơi mất 10 phút nhưng người nam có xe đạp, người nữ khuyên xe đạp tiện hơn → 「じゃ、そうします」: đi bằng xe đạp (hình 1).",
      "paperNo": 1,
      "audioUrl": "/audio/n4_2012_p1_q1.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n1番\n男の人と女の人が話しています。男の人は、何で美術館へ行きますか。\nＭ：美術館に行きたいんですけど、何で行くのが便利ですか。\nＦ：車で行けば10 分ですよ。\nＭ：そうですか。電車かバスでも行けますか。\nＦ：うーん、行けますけど、時間がかかりますよ。自転車は持っていますか。\nＭ：はい。\nＦ：じゃあ、自転車のほうが便利ですよ。\nＭ：そうですか。分かりました。じゃ、そうします。\n男の人は、何で美術館へ行きますか。",
      "imageUrl": "/exams/n4_2012_l1_1.png",
      "paperHeading": "もんだい1　もんだい1では、まず しつもんを 聞いて ください。それから 話を 聞いて、もんだいようしの 1から4の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c1_2",
      "question": "【問題1】",
      "hint": "Nghe câu hỏi trước, rồi nghe hội thoại và chọn đáp án đúng",
      "options": [
        "1",
        "2",
        "3",
        "4"
      ],
      "correctIndex": 3,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4。 Cốc thì có thể bạn đã có nhiều; khăn (タオル) hợp vì bạn hay chơi thể thao → mua khăn (hình 4).",
      "paperNo": 2,
      "audioUrl": "/audio/n4_2012_p1_q2.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n2番\n男の学生と女の学生が話しています。男の学生は、何を買いますか。\nＭ：来週、佐藤さんの誕生日だね。もうプレゼント、買った？\nＦ：うん。かばん、買った。\nＭ：そうか。僕はまだ決められなくて困っているんだ。\nＦ：そう。じゃあ、カップはどう？佐藤さん、コーヒーが好きで、よく飲んでいるよ。\nＭ：うーん、でも、カップはもうたくさん持っているかもしれないな。\nＦ：じゃあ、タオルはどう？よくスポーツをしているから。\nＭ：そうだね。じゃあ、そうしよう。ありがとう。\n男の学生は、何を買いますか。",
      "imageUrl": "/exams/n4_2012_l1_2.png",
      "paperHeading": "もんだい1　もんだい1では、まず しつもんを 聞いて ください。それから 話を 聞いて、もんだいようしの 1から4の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c1_3",
      "question": "【問題1】",
      "hint": "Nghe câu hỏi trước, rồi nghe hội thoại và chọn đáp án đúng",
      "options": [
        "2まい",
        "4まい",
        "5まい",
        "6まい"
      ],
      "correctIndex": 2,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（5まい）。 Hai người + 4 bạn = 6, nhưng một người bận nên còn 5 người → 5 vé.",
      "paperNo": 3,
      "audioUrl": "/audio/n4_2012_p1_q3.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n3番\n男の人と女の人が話しています。女の人は、チケットを何枚予約しますか。\nＭ：来月のコンサートのチケット、予約してくれる？\nＦ：うん、いいよ。何枚？\nＭ：僕たち二人と、友達四人。\nＦ：じゃあ、6 枚ね。\nＭ：あ、そうだ、ごめん。一人都合が悪くなったから、五人だ。\nＦ：あ、そう。分かった。\nＭ：ありがとう。じゃあ、お願い。\n女の人は、チケットを何枚予約しますか。",
      "paperHeading": "もんだい1　もんだい1では、まず しつもんを 聞いて ください。それから 話を 聞いて、もんだいようしの 1から4の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c1_4",
      "question": "【問題1】",
      "hint": "Nghe câu hỏi trước, rồi nghe hội thoại và chọn đáp án đúng",
      "options": [
        "ア イ",
        "ア エ",
        "イ ウ",
        "イ エ"
      ],
      "correctIndex": 3,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4（イ エ）。 Ảnh biển mặt nhỏ quá, ảnh phòng thì bừa → chọn ảnh núi (イ) và ảnh trước trường đại học (エ).",
      "paperNo": 4,
      "audioUrl": "/audio/n4_2012_p1_q4.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n4番\n女の人と男の人が写真について話しています。女の人は、どの写真を送りますか。\nＦ：国の両親に写真を送りたいんだけど、どれがいいと思う？\nＭ：この海の写真は顔が小さくてよく見えないね。\nＦ：うん。じゃ、だめだね。この山の写真はどう？\nＭ：うん、これ、いいね。\nＦ：じゃ、これ１枚。もう１枚は、この、私の部屋の写真は？\nＭ：部屋があまりきれいじゃないからやめたほうがいいよ。それより、大学の前でとった写真がいいよ。\nＦ：そうだね。この２枚にしよう。\n女の人は、どの写真を送りますか。",
      "imageUrl": "/exams/n4_2012_l1_4.png",
      "paperHeading": "もんだい1　もんだい1では、まず しつもんを 聞いて ください。それから 話を 聞いて、もんだいようしの 1から4の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c1_5",
      "question": "【問題1】",
      "hint": "Nghe câu hỏi trước, rồi nghe hội thoại và chọn đáp án đúng",
      "options": [
        "1",
        "2",
        "3",
        "4"
      ],
      "correctIndex": 2,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3。 Bạn thích đọc sách nên mang sách; hoa quả, hoa chỉ là gợi ý, còn CD thì bạn ít nghe nhạc (hình 3).",
      "paperNo": 5,
      "audioUrl": "/audio/n4_2012_p1_q5.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n5番\n男の留学生と女の人が話しています。男の留学生は、何を持っていきますか。\nＭ：友達がけがをして、入院しているんです。お見舞いに行きたいんですが、日本では何を持っていきますか。\nＦ：そうですね。よく花や果物を持っていきます。病院では時間がたくさんあるから、本もいいと思いますよ。\nＭ：ああ、いいですね。本読むのが好きだから、そうします。\nＦ：あ、それから、若い人なら音楽のＣＤもいいと思いますよ。\nＭ：うーん、でも、音楽はあまり聴きませんから。\n男の留学生は、何を持っていきますか。",
      "imageUrl": "/exams/n4_2012_l1_5.png",
      "paperHeading": "もんだい1　もんだい1では、まず しつもんを 聞いて ください。それから 話を 聞いて、もんだいようしの 1から4の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c1_6",
      "question": "【問題1】",
      "hint": "Nghe câu hỏi trước, rồi nghe hội thoại và chọn đáp án đúng",
      "options": [
        "1",
        "2",
        "3",
        "4"
      ],
      "correctIndex": 1,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2。 Phòng họp đang có người dùng nên xếp ghế để mai; hôm nay chỉ photo tài liệu (hình 2).",
      "paperNo": 6,
      "audioUrl": "/audio/n4_2012_p1_q6.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n6番\n会社で男の人と女の人が話しています。女の人は今日、このあと何をしますか。\nＭ：ちょっと、いい？\nＦ：はい。\nＭ：今部長から電話があって、資料のコピーを頼まれたんだ。お願いしてもいい？\nＦ：分かりました。明日の会議の資料ですね。\nＭ：うん。それから、会議室の準備だけど、いすを並べておいてくれる？\nＦ：はい。でも、会議室は今、使っています。\nＭ：そうか。じゃあ、それは明日だね。\n女の人は今日、このあと何をしますか。",
      "imageUrl": "/exams/n4_2012_l1_6.png",
      "paperHeading": "もんだい1　もんだい1では、まず しつもんを 聞いて ください。それから 話を 聞いて、もんだいようしの 1から4の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c1_7",
      "question": "【問題1】",
      "hint": "Nghe câu hỏi trước, rồi nghe hội thoại và chọn đáp án đúng",
      "options": [
        "8時半に きょうしつ",
        "8時半に たいいくかんの 前",
        "9時に きょうしつ",
        "9時に たいいくかんの 前"
      ],
      "correctIndex": 1,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（8時半に たいいくかんの 前）。 Ngày mai sớm hơn 30 phút: 8 rưỡi, tập trung trước nhà thể chất chứ không phải lớp học.",
      "paperNo": 7,
      "audioUrl": "/audio/n4_2012_p1_q7.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n7番\n教室で、先生が話しています。学生は明日、何時にどこに集まらなければなりませんか。\nＭ：えー、これから、明日のバス旅行について連絡します。明日は、朝８時半までに来てください。\nいつもは９時からですが、30分早いので、間違えないでくださいね。学校の体育館の前に集まってください。いいですか。教室じゃなくて、体育館の前ですよ。\n学生は明日、何時にどこに集まらなければなりませんか。",
      "paperHeading": "もんだい1　もんだい1では、まず しつもんを 聞いて ください。それから 話を 聞いて、もんだいようしの 1から4の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c1_8",
      "question": "【問題1】",
      "hint": "Nghe câu hỏi trước, rồi nghe hội thoại và chọn đáp án đúng",
      "options": [
        "あかと きいろ",
        "あかと しろ",
        "あおと きいろ",
        "あおと しろ"
      ],
      "correctIndex": 0,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（あかと きいろ）。 Muốn chữ to → nút đỏ; muốn đậm hơn → nút vàng. Nút xanh làm chữ nhỏ, nút trắng làm nhạt.",
      "paperNo": 8,
      "audioUrl": "/audio/n4_2012_p1_q8.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n8番\n図書館で男の人と係りの人が話しています。男の人はこのあとどのボタンを押しますか。\nＭ：すみません。ちょっと、コピーの仕方を教えてもらえませんか。青いボタンを押したんですが、字が小さくなってしまったんです。\nＦ：字を大きくするなら、赤いボタンを押してください。\nＭ：あ、はい。それから、もう少し濃くしたいんです。\nＦ：じゃあ、黄色いボタンを押してください。薄くするときは、白いボタンです。\nＭ：そうですか。どうもありがとうございます。\n男の人はこのあとどのボタンを押しますか。",
      "paperHeading": "もんだい1　もんだい1では、まず しつもんを 聞いて ください。それから 話を 聞いて、もんだいようしの 1から4の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c2_1",
      "question": "【問題2】",
      "hint": "Nghe câu hỏi, đọc các lựa chọn, rồi nghe và chọn lý do/nội dung đúng",
      "options": [
        "りょうしん",
        "あね",
        "いもうと",
        "おとうと"
      ],
      "correctIndex": 3,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 4（おとうと）。 「弟と一緒に住んでいるので、大丈夫です」; chị gái thì sống với bố mẹ.",
      "paperNo": 1,
      "audioUrl": "/audio/n4_2012_p2_q1.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n1番\n男の学生と女の学生が話しています。女の学生は、だれと住んでいますか。\nＭ：山田さん、新しい生活はどう？\nＦ：はい、毎日楽しいです。\nＭ：ご両親と一緒じゃなくて、寂しくない？\nＦ：ええ、少し。でも、弟と一緒に住んでいるので、大丈夫です。\nＭ：そうなんだ。兄弟は弟さん一人？\nＦ：姉もいます。姉は両親と一緒に住んでいます。\n女の学生は、だれと住んでいますか。",
      "paperHeading": "もんだい2　もんだい2では、まず しつもんを 聞いて ください。そのあと、もんだいようしを 見て ください。読む 時間が あります。それから 話を 聞いて、もんだいようしの 1から4の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c2_2",
      "question": "【問題2】",
      "hint": "Nghe câu hỏi, đọc các lựa chọn, rồi nghe và chọn lý do/nội dung đúng",
      "options": [
        "今すぐ",
        "今日の 4時",
        "今日の 6時",
        "あしたの ひる"
      ],
      "correctIndex": 1,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（今日の 4時）。 Bây giờ tiền bối có giờ học, 6 giờ có hẹn, mai thì bạn nữ bận → 4 giờ chiều hôm nay.",
      "paperNo": 2,
      "audioUrl": "/audio/n4_2012_p2_q2.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n2番\n大学で、女の学生が男の学生と話しています。女の学生は、いつ、男の学生に相談しますか。\nＦ：先輩、相談したいことがあるんですが、今、いいですか。\nＭ：ごめん。今から授業があるんだ。\nＦ：そうですか。じゃ、今日の夕方はどうですか。\nＭ：６時から約束があるけど、４時頃なら大丈夫だよ。\nＦ：４時ですね。\nＭ：あ、明日の昼でもいいよ。\nＦ：すみません。明日は用事があるんです。\nＭ：そう。じゃあ、やっぱり今日にしよう。\nＦ：はい。お願いします。じゃ、教室で待っています。\n女の学生は、いつ、男の学生に相談しますか。",
      "paperHeading": "もんだい2　もんだい2では、まず しつもんを 聞いて ください。そのあと、もんだいようしを 見て ください。読む 時間が あります。それから 話を 聞いて、もんだいようしの 1から4の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c2_3",
      "question": "【問題2】",
      "hint": "Nghe câu hỏi, đọc các lựa chọn, rồi nghe và chọn lý do/nội dung đúng",
      "options": [
        "りょこうに 行きたいから",
        "デパートで かいものが したいから",
        "日本人の はたらきかたが しりたいから",
        "日本語の べんきょうが したいから"
      ],
      "correctIndex": 2,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（日本人の はたらきかたが しりたいから）。 「日本人の働き方が知りたいんです」. Việc giỏi tiếng Nhật là lời thầy nói thêm.",
      "paperNo": 3,
      "audioUrl": "/audio/n4_2012_p2_q3.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n3番\n学校で、男の先生と女の留学生が話しています。女の留学生は、どうしてアルバイトがしたいですか。\nＭ：もうすぐ冬休みですね。どこかへ旅行に行きますか。\nＦ：いいえ。冬休みは、デパートでアルバイトをするつもりです。\nＭ：あ、そうですか。\nＦ：日本人の働き方が知りたいんです。\nＭ：いい経験になりますね。日本語も上手になると思いますよ。\n女の留学生は、どうしてアルバイトがしたいですか。",
      "paperHeading": "もんだい2　もんだい2では、まず しつもんを 聞いて ください。そのあと、もんだいようしを 見て ください。読む 時間が あります。それから 話を 聞いて、もんだいようしの 1から4の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c2_4",
      "question": "【問題2】",
      "hint": "Nghe câu hỏi, đọc các lựa chọn, rồi nghe và chọn lý do/nội dung đúng",
      "options": [
        "かようび",
        "すいようび",
        "もくようび",
        "きんようび"
      ],
      "correctIndex": 2,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（もくようび）。 「木曜日は一日ずっと雨」. Thứ tư chỉ mưa từ tối.",
      "paperNo": 4,
      "audioUrl": "/audio/n4_2012_p2_q4.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n4番\n天気予報を聞いています。何曜日に、一日中雨が降ると言っていますか。\nＭ：東京の月曜日から１週間の天気予報です。月曜日と火曜日は晴れるでしょう。水曜日は、午前中は晴れますが、午後から曇って、夜には雨になるでしょう。木曜日は一日ずっと雨になるでしょう。金曜日と土日は晴れて、いい天気になるでしょう。\n何曜日に、一日中雨が降ると言っていますか。",
      "paperHeading": "もんだい2　もんだい2では、まず しつもんを 聞いて ください。そのあと、もんだいようしを 見て ください。読む 時間が あります。それから 話を 聞いて、もんだいようしの 1から4の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c2_5",
      "question": "【問題2】",
      "hint": "Nghe câu hỏi, đọc các lựa chọn, rồi nghe và chọn lý do/nội dung đúng",
      "options": [
        "ぜんぜん 読まない",
        "月に 1さつ 読む",
        "月に 3さつ 読む",
        "月に 10さついじょう 読む"
      ],
      "correctIndex": 0,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（ぜんぜん 読まない）。 Người nam: hồi nhỏ đọc hơn 10 quyển, 「最近は全然読んでいません」. 3 quyển là của người nữ, 1 quyển là mong muốn.",
      "paperNo": 5,
      "audioUrl": "/audio/n4_2012_p2_q5.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n5番\n女の人と男の人が話しています。男の人は、最近、どのぐらい本を読んでいますか。男の人です。\nＦ：山田さんは、よく本を読みますか。\nＭ：うーん、子供のときは月に10 冊以上読んでいましたが、最近は全然読んでいませんね。\nＦ：そうですか。\nＭ：ええ、仕事が忙しいんです。田中さんはどうですか。\nＦ：最近は、専門の本を月に３冊ぐらい読んでいます。\nＭ：そうですか。私も月に１冊ぐらいは読みたいんですが。\n男の人は、最近、どのぐらい本を読んでいますか。",
      "paperHeading": "もんだい2　もんだい2では、まず しつもんを 聞いて ください。そのあと、もんだいようしを 見て ください。読む 時間が あります。それから 話を 聞いて、もんだいようしの 1から4の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c2_6",
      "question": "【問題2】",
      "hint": "Nghe câu hỏi, đọc các lựa chọn, rồi nghe và chọn lý do/nội dung đúng",
      "options": [
        "小学校の 先生",
        "ピアニスト",
        "けいさつかん",
        "かんごし"
      ],
      "correctIndex": 1,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（ピアニスト）。 Hồi nhỏ bạn nữ muốn làm nghệ sĩ piano; giáo viên tiểu học là ước mơ bây giờ. Cảnh sát, y tá là của bạn nam.",
      "paperNo": 6,
      "audioUrl": "/audio/n4_2012_p2_q6.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n6番\n男の学生と女の学生が話しています。女の学生は、子供のとき、何になりたかったですか。女の学生です。\nＭ：田中さんは、将来、どんな仕事がしたいですか。\nＦ：将来は、小学校の先生になりたいです。\nＭ：先生ですか。子供のときからですか。\nＦ：子供のときは、ピアニストになりたかったんです。\nＭ：音楽が好きだったんですね。私は子供のとき、警察官になるのが夢でした。\nＦ：警察官ですか。\nＭ：でも、最近は、看護師になりたいんです。\nＦ：へえ、そうなんですか。\n女の学生は、子供のとき、何になりたかったですか。",
      "paperHeading": "もんだい2　もんだい2では、まず しつもんを 聞いて ください。そのあと、もんだいようしを 見て ください。読む 時間が あります。それから 話を 聞いて、もんだいようしの 1から4の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c2_7",
      "question": "【問題2】",
      "hint": "Nghe câu hỏi, đọc các lựa chọn, rồi nghe và chọn lý do/nội dung đúng",
      "options": [
        "10時",
        "10時10分",
        "10時20分",
        "10時30分"
      ],
      "correctIndex": 2,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（10時20分）。 「出発は10時20分の予定です」. 30 phút là thời gian tàu đi quanh đảo, 10 phút là thời gian còn lại.",
      "paperNo": 7,
      "audioUrl": "/audio/n4_2012_p2_q7.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n7番\n港で、船の案内を聞いています。次の船は、何時に出発しますか。\nＦ：皆様、もうすぐ、次の船が出発します。船は、近くの島を30 分で回ります。海からの美しい景色を楽しむことができます。出発は10 時20 分の予定です。出発まで10 分です。チケットは船の中で買うことができます。皆様、乗ってみませんか。\n次の船は、何時に出発しますか。",
      "paperHeading": "もんだい2　もんだい2では、まず しつもんを 聞いて ください。そのあと、もんだいようしを 見て ください。読む 時間が あります。それから 話を 聞いて、もんだいようしの 1から4の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c3_1",
      "question": "【問題3】",
      "hint": "Nhìn tranh, nghe câu hỏi rồi chọn câu đáp đúng (1〜3)",
      "options": [
        "これ、お土産です。どうぞ。",
        "お土産、頂きます。",
        "お土産を買っておきます。"
      ],
      "correctIndex": 0,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（これ、お土産です。どうぞ。）。 Đưa quà cho tiền bối: 「これ、お土産です。どうぞ。」. 頂きます là lời của người nhận.",
      "paperNo": 1,
      "audioUrl": "/audio/n4_2012_p3_q1.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n1番\nお土産を買いました。先輩にあげます。何と言いますか。\nＦ：１．これ、お土産です。どうぞ。\n２．お土産、頂きます。\n３．お土産を買っておきます。",
      "imageUrl": "/exams/n4_2012_l3_1.png",
      "paperHeading": "もんだい3　もんだい3では、えを 見ながら しつもんを 聞いて ください。➡（やじるし）の 人は 何と 言いますか。1から3の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c3_2",
      "question": "【問題3】",
      "hint": "Nhìn tranh, nghe câu hỏi rồi chọn câu đáp đúng (1〜3)",
      "options": [
        "明日、映画に誘いましょう。",
        "明日、映画を見に行きませんか。",
        "明日、映画に行きたいそうですよ。"
      ],
      "correctIndex": 1,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（明日、映画を見に行きませんか。）。 Rủ người đối diện: 「〜ませんか」. 誘いましょう là rủ người thứ ba, 〜そうです là nghe nói.",
      "paperNo": 2,
      "audioUrl": "/audio/n4_2012_p3_q2.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n2番\n明日、二人で映画に行きたいです。何と言いますか。\nＭ：１．明日、映画に誘いましょう。\n２．明日、映画を見に行きませんか。\n３．明日、映画に行きたいそうですよ。",
      "imageUrl": "/exams/n4_2012_l3_2.png",
      "paperHeading": "もんだい3　もんだい3では、えを 見ながら しつもんを 聞いて ください。➡（やじるし）の 人は 何と 言いますか。1から3の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c3_3",
      "question": "【問題3】",
      "hint": "Nhìn tranh, nghe câu hỏi rồi chọn câu đáp đúng (1〜3)",
      "options": [
        "すいません、よく見えません。",
        "すいません、読んでもいいですか。",
        "すいません、書きましょうか。"
      ],
      "correctIndex": 0,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（すいません、よく見えません。）。 Chữ nhỏ không đọc được → báo thầy 「よく見えません」.",
      "paperNo": 3,
      "audioUrl": "/audio/n4_2012_p3_q3.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n3番\n黒板の字が小さくて、読めません。先生に何と言いますか。\nＦ：１．すいません、よく見えません。\n２．すいません、読んでもいいですか。\n３．すいません、書きましょうか。",
      "imageUrl": "/exams/n4_2012_l3_3.png",
      "paperHeading": "もんだい3　もんだい3では、えを 見ながら しつもんを 聞いて ください。➡（やじるし）の 人は 何と 言いますか。1から3の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c3_4",
      "question": "【問題3】",
      "hint": "Nhìn tranh, nghe câu hỏi rồi chọn câu đáp đúng (1〜3)",
      "options": [
        "あのう、いつでしょうか。",
        "ちょっとよろしいでしょうか。",
        "相談してくださいませんか。"
      ],
      "correctIndex": 1,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（ちょっとよろしいでしょうか。）。 Muốn xin thầy chút thời gian ngay bây giờ: 「ちょっとよろしいでしょうか」.",
      "paperNo": 4,
      "audioUrl": "/audio/n4_2012_p3_q4.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n4番\n先生に今、相談したいです。何と言いますか。\nＭ：１．あのう、いつでしょうか。\n２．ちょっとよろしいでしょうか。\n３．相談してくださいませんか。",
      "imageUrl": "/exams/n4_2012_l3_4.png",
      "paperHeading": "もんだい3　もんだい3では、えを 見ながら しつもんを 聞いて ください。➡（やじるし）の 人は 何と 言いますか。1から3の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c3_5",
      "question": "【問題3】",
      "hint": "Nhìn tranh, nghe câu hỏi rồi chọn câu đáp đúng (1〜3)",
      "options": [
        "ペン、貸してもらえる？",
        "ペン、取ってあげる。",
        "ペン、使ってくれる？"
      ],
      "correctIndex": 0,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（ペン、貸してもらえる？）。 Muốn mượn bút: 「貸してもらえる？」 (cho tớ mượn được không). 取ってあげる là mình lấy giúp bạn.",
      "paperNo": 5,
      "audioUrl": "/audio/n4_2012_p3_q5.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n5番\n友達のペンを借りたいです。何と言いますか。\nＭ：１．ペン、貸してもらえる？\n２．ペン、取ってあげる。\n３．ペン、使ってくれる？",
      "imageUrl": "/exams/n4_2012_l3_5.png",
      "paperHeading": "もんだい3　もんだい3では、えを 見ながら しつもんを 聞いて ください。➡（やじるし）の 人は 何と 言いますか。1から3の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c4_1",
      "question": "【問題4】",
      "hint": "Không có tranh — nghe câu rồi chọn câu đáp phù hợp",
      "options": [
        "いってらっしゃい。",
        "ちょっと食事に行ってきます。",
        "気をつけてください。"
      ],
      "correctIndex": 1,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（ちょっと食事に行ってきます。）。 Hỏi \"đi đâu đấy\" → trả lời nơi đi: 「ちょっと食事に行ってきます」.",
      "paperNo": 1,
      "audioUrl": "/audio/n4_2012_p4_q1.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n1番\nＦ：どこに行くんですか。\nＭ：１．いってらっしゃい。\n２．ちょっと食事に行ってきます。\n３．気をつけてください。",
      "paperHeading": "もんだい4　もんだい4では、えなどが ありません。まず ぶんを 聞いて ください。それから、その へんじを 聞いて、1から3の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c4_2",
      "question": "【問題4】",
      "hint": "Không có tranh — nghe câu rồi chọn câu đáp phù hợp",
      "options": [
        "行かなかったよ。",
        "そう、行ったんだ。",
        "うん、１回あるよ。"
      ],
      "correctIndex": 2,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（うん、１回あるよ。）。 Hỏi kinh nghiệm 「行ったことある？」 → 「うん、1回あるよ」.",
      "paperNo": 2,
      "audioUrl": "/audio/n4_2012_p4_q2.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n2番\nＦ：ねえ、京都、行ったことある？\nＭ：１．行かなかったよ。\n２．そう、行ったんだ。\n３．うん、１回あるよ。",
      "paperHeading": "もんだい4　もんだい4では、えなどが ありません。まず ぶんを 聞いて ください。それから、その へんじを 聞いて、1から3の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c4_3",
      "question": "【問題4】",
      "hint": "Không có tranh — nghe câu rồi chọn câu đáp phù hợp",
      "options": [
        "休むかもしれません。",
        "風邪をひいてしまいました。",
        "ゆっくり休んでください。"
      ],
      "correctIndex": 1,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（風邪をひいてしまいました。）。 Hỏi lý do nghỉ học → 「風邪をひいてしまいました」.",
      "paperNo": 3,
      "audioUrl": "/audio/n4_2012_p4_q3.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n3番\nＭ：どうして昨日、授業を休んだんですか。\nＦ：１．休むかもしれません。\n２．風邪をひいてしまいました。\n３．ゆっくり休んでください。",
      "paperHeading": "もんだい4　もんだい4では、えなどが ありません。まず ぶんを 聞いて ください。それから、その へんじを 聞いて、1から3の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c4_4",
      "question": "【問題4】",
      "hint": "Không có tranh — nghe câu rồi chọn câu đáp phù hợp",
      "options": [
        "友達に会うつもりです。",
        "母に会いました。",
        "来月にします。"
      ],
      "correctIndex": 0,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（友達に会うつもりです。）。 Hỏi dự định → 「〜つもりです」. 会いました là quá khứ.",
      "paperNo": 4,
      "audioUrl": "/audio/n4_2012_p4_q4.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n4番\nＭ：夏休みに国へ帰ったら、何をしますか。\nＦ：１．友達に会うつもりです。\n２．母に会いました。\n３．来月にします。",
      "paperHeading": "もんだい4　もんだい4では、えなどが ありません。まず ぶんを 聞いて ください。それから、その へんじを 聞いて、1から3の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c4_5",
      "question": "【問題4】",
      "hint": "Không có tranh — nghe câu rồi chọn câu đáp phù hợp",
      "options": [
        "いつ休むんですか。",
        "はい、連絡します。",
        "電話を待っています。"
      ],
      "correctIndex": 1,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 2（はい、連絡します。）。 Được dặn hãy gọi điện khi nghỉ → 「はい、連絡します」.",
      "paperNo": 5,
      "audioUrl": "/audio/n4_2012_p4_q5.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n5番\nＭ：学校を休むときは電話してください。\nＦ：１．いつ休むんですか。\n２．はい、連絡します。\n３．電話を待っています。",
      "paperHeading": "もんだい4　もんだい4では、えなどが ありません。まず ぶんを 聞いて ください。それから、その へんじを 聞いて、1から3の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c4_6",
      "question": "【問題4】",
      "hint": "Không có tranh — nghe câu rồi chọn câu đáp phù hợp",
      "options": [
        "ありがとう。",
        "もらいましたよ。",
        "え、どれですか。"
      ],
      "correctIndex": 2,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（え、どれですか。）。 Được nhờ lấy \"quyển sách đó\" → hỏi lại 「え、どれですか」.",
      "paperNo": 6,
      "audioUrl": "/audio/n4_2012_p4_q6.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n6番\nＭ：あのう、その本を取ってくれませんか。\nＦ：１．ありがとう。\n２．もらいましたよ。\n３．え、どれですか。",
      "paperHeading": "もんだい4　もんだい4では、えなどが ありません。まず ぶんを 聞いて ください。それから、その へんじを 聞いて、1から3の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c4_7",
      "question": "【問題4】",
      "hint": "Không có tranh — nghe câu rồi chọn câu đáp phù hợp",
      "options": [
        "勉強してください。",
        "分かりました。",
        "少しならできます。"
      ],
      "correctIndex": 2,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 3（少しならできます。）。 Hỏi có nói được tiếng Nhật không → 「少しならできます」 (một chút thì được).",
      "paperNo": 7,
      "audioUrl": "/audio/n4_2012_p4_q7.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n7番\nＦ：ジョンさん、日本語が話せますか。\nＭ：１．勉強してください。\n２．分かりました。\n３．少しならできます。",
      "paperHeading": "もんだい4　もんだい4では、えなどが ありません。まず ぶんを 聞いて ください。それから、その へんじを 聞いて、1から3の 中から、いちばん いい ものを 一つ えらんで ください。"
    },
    {
      "id": "n4_12_c4_8",
      "question": "【問題4】",
      "hint": "Không có tranh — nghe câu rồi chọn câu đáp phù hợp",
      "options": [
        "はい、すぐにやります。",
        "きれいになりましたね。",
        "ここに置きましょう。"
      ],
      "correctIndex": 0,
      "section": "choukai",
      "explanation": "Đáp án theo bảng 正答表 chính thức của JLPT: 1（はい、すぐにやります。）。 Được nhờ xoá bảng → nhận lời: 「はい、すぐにやります」.",
      "paperNo": 8,
      "audioUrl": "/audio/n4_2012_p4_q8.mp3",
      "audioScript": "（聴解スクリプト chính thức）\n8番\nＭ：あ、田中さん、黒板を消しておいてくれませんか。\nＦ：１．はい、すぐにやります。\n２．きれいになりましたね。\n３．ここに置きましょう。",
      "paperHeading": "もんだい4　もんだい4では、えなどが ありません。まず ぶんを 聞いて ください。それから、その へんじを 聞いて、1から3の 中から、いちばん いい ものを 一つ えらんで ください。"
    }
  ]
};

export const REAL_EXAMS_N4_OFFICIAL_2012: DailyExam = withExplanations(REAL_EXAMS_N4_OFFICIAL_2012_RAW);
