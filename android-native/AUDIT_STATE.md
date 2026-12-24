# AUDIT_STATE

## Đợt 5 (24/12, ba đội xoay vòng, Đội 2 làm app)

- Nhánh android/improve-5 (từ main 75c4741b). Không đụng các file của PR #214, nên chưa tăng versionName: phải tăng trước khi gộp để máy học viên được mời cập nhật.
- Sửa: chuỗi đồng bộ hồ sơ ghi đè thay đổi vừa lưu; đăng xuất làm mất lịch sử học trên máy (giờ cất riêng theo tài khoản, LocalStudy.kt); thông báo hoàn thành Ôn tập SRS không bao giờ hiện; Tự động lật thẻ dừng sau một thẻ; phiên ôn trống sau khi xoay màn hình; Đọc hiểu mất đáp án khi xoay / đổi tab; video Shadowing phát tiếp khi rời app; điểm câu cuối của Ôn hôm nay biến mất; Kaiwa và Luyện dịch nhận câu trả lời AI của lượt cũ; VIP không ngày hạn vẫn được mời mua gói (mua là bị rút ngắn).
- Mới, chỉ có trên Android: nút Quay lại về Trang chủ trước khi thoát; giữ chỗ khi đổi tab; giữ biểu tượng app để mở nhanh Từ vựng / Từ điển / Dịch câu / Luyện thi; bôi đen chữ ở app khác chọn "Tra Poko"; thông báo từ vựng nhắc giữ chuỗi từ 17h.
- Khác web có chủ ý: đã nêu ở dòng trên, web không có những chỗ này của hệ điều hành.

## Đợt 4 (23/12, chiều tối, nối tiếp đợt 3)
- Từ 17:00 đến khoảng 19:25 (giờ Việt Nam). Nhánh android/improve-4, tách từ đầu nhánh improve-3; sau khi Văn chọn "Gộp luôn" (PR 210 gộp lúc 17:14, f6de35d7) đã dời lên main.
- Bản .04 trên main đã dựng và mời cập nhật (bước "Offer the update to installed apps" đạt).
- Nhật ký đợt 4:
  - 28ecc2fa Dịch câu: ba ô số liệu cao bằng nhau, chữ đơn vị nhỏ hơn, không cắt trên máy hẹp.
  - 43f7bf7b, eb924aa1 Nút chat với admin lùi vào mép khi cuộn xuống, hiện lại khi cuộn lên hoặc sang trang khác. Khác web: web không có nút nổi che cuối trang. Chưa thử cuộn trên máy thật (Paparazzi không cuộn được).
  - 7051af6b, c71f1106, 476da6eb Chữ Nhật có furigana: canh theo chân chữ; 。、 kana nhỏ không đứng đầu dòng; ngoặc mở dính chữ sau; chỗ trống ( ) không tách dòng (CellsTest).
  - a0e3345c Ô nhập Kaiwa, Trợ lý kính ngữ giãn tới 4 dòng.
  - 0fa93088, 50a539f9 Trò chơi, Sách của tôi: chip/nút/thẻ kiểu chung.
  - de0b621d, b9791e3e Thanh bài thi: cỡ nút như web bản di động (10px, px-1.5) nên vừa điện thoại; chữ lớn thì mờ mép trái thay vì cắt nút.
  - 7b80605a Hồ sơ: ô mục tiêu "Công sở" xuống dòng như lưới 6 cột của web khi chữ lớn.
  - b5b1abd7 Bảng cao độ (85 KB) đọc ngoài luồng giao diện.
  - b9b07301, 19e75b0c, 0ad93295 Hàng chip cuộn ngang mờ dần ở mép (Modifier.fadingHorizontalScroll / fadeEdges trong WebUi.kt). Khác web: web cắt thẳng; Android thêm gợi ý còn nội dung.
  - 0abf708f Hộp gõ DAT LAI nhận cả "đặt lại" có dấu, chữ thường (ConfirmTest).
  - df681f7f, 6a926710 Ô bình luận Bảng tin như web (hộp --ui-soft bo tròn, ➤ đỏ bên trong); hết ô Material ở Bảng tin.
  - 0d7afdad Hội thoại đọc hai giọng như web speakJapanese (parseDialogueTurns / assignDialogueVoices, DialogueTest).
  - e17b11e2 Câu chưa có giọng tạo sẵn báo /api/voice/miss một lần mỗi phiên như web.
  - Đã xem lại, không sửa: thanh chế độ Từ vựng cắt chữ ("Trắc n…") giống web (truncate), app có thêm tab Danh sách (đã ghi ở WEB_PARITY). Chip nhỏ hơn 48dp như web.

## Đợt 3 (23/12, chiều)
- Bắt đầu: 13:32 (giờ Việt Nam) = 06:32 UTC. Kết thúc: 17:32 (giờ Việt Nam) = 10:32 UTC.
- Văn: "chạy xoay vòng 4 tiếng để cải tiến, fix lỗi app, tuần hoàn". Nhánh android/improve-3 từ main @ 9011c443 (bản 26.12.23.03, đã có cập nhật trong app).
- Merge vào main = mọi máy đã cài được mời cập nhật, nên cuối đợt chỉ mở PR, merge khi Văn duyệt.
- Nhật ký đợt 3:
  - 76810ec4 Test Shadowing trên giả lập CI (ShadowingPlayerTest, chạy trong emulator-smoke của PR).
  - 7dba409f Đọc hiểu (từ vựng): furigana quanh chỗ trống.
  - 2b0ab36d, 4cb1f8a7 Lật thẻ theo bố cục web (☆, ‹ ›, thanh ✗ n/tổng ✓, vuốt, mặt Ví dụ đục lỗ, mặt sau có vạch và 🔊).
  - e51ebc02 Luyện dịch theo trang web; thêm WebButton/WebChip/WebField/WebCard (WebUi.kt).
  - 575c163e Sổ tay: ô tìm, chọn cấp độ, tab trạng thái, ô trống có Poko như web.
  - df0eacdb Đọc hiểu bài dài: tab gạch chân, ô tìm trần, tiêu đề hàng, bài làm (hộp đoạn văn, nút radio, thanh Nộp bài).
  - 55c82d11 Gõ từ làm như web cram: hiện nghĩa, ô từng chữ kana, 💡 Gợi ý (trước đây hiện chữ và hỏi cách đọc).
  - bdc2ec55 Chia từ theo web: chọn kiểu trả lời, viên thể, thanh tiến độ hồng, NHÓM, động từ ở thể ます (trước đây thể từ điển).
  - 1613da5b Danh sách đề thi: thẻ hàng gọn có sọc màu cấp độ như web.
  - CI PR 210: ShadowingPlayerTest đạt trên giả lập API 33 (domStorage bật → ready; tắt → lỗi -1). Đã báo Văn.
  - ab1ea21a Tài khoản: phần hồ sơ theo hộp hồ sơ của web.
  - 4484263b Điền từ (ô nhập nằm trong câu), Ghép câu (khay nét đứt, mảnh đánh số), Viết Hán theo web.
  - c05b4ad7 VIP: ô mã giảm giá, số tiền và nút mua không còn kiểu Material.
  - Giấy đề N4: màu app đã khớp n4PaperPractice.css (web dùng mã màu riêng, không phải lớp Tailwind), không cần sửa. Quản trị: chỉ còn 1 màu gốc (amber, web cũng giữ); nút/ô Material ở Quản trị để lại (chỉ admin dùng).
  - 820cedf0…49b4164f Shadowing: chép chính tả (nút, ô nhập, nút KIỂM TRA/TIẾP THEO theo màu web), tab chế độ dạng viên, chip tốc độ, ô tìm/ô link thư viện.
  - f365b44d…98449d4e Từ vựng, Lưu sổ tay, Trợ lý kính ngữ, Kính ngữ: chip/ô/nút kiểu web.
  - Góp ý của Văn từ điện thoại (14:27–14:29 VN):
    - 3222d065 Furigana: ô không có cách đọc dùng dòng rỗng font Latin nên thấp hơn, chữ thường đứng cao hơn chữ Hán có furigana. Sửa ở RubyText (dùng khoảng trắng U+3000), có ảnh trước/sau.
    - 971cc6df Nhãn thanh dưới bị cắt ("Shadowin") với cỡ chữ hệ thống lớn: giới hạn phóng chữ nhãn ở 1.15×. Khác web: web không có cỡ chữ hệ thống.
    - e6ebcdf0 Đổi mật khẩu và Tiến độ học thành màn riêng; Thành tựu chỉ còn huy hiệu; Tài khoản bỏ phần mật khẩu và đặt lại. "Đặt lại toàn bộ tiến độ" là dòng chữ nhỏ, hộp xác nhận bắt gõ DAT LAI; trang Cá nhân chừa 96dp cuối cho nút chat. Khác web theo yêu cầu trực tiếp của Văn.
  - 267db232…953c0fd4 Thành tựu, Lý thuyết, Luyện viết, Bảng tin, Đề thi (thanh câu, lịch sử, kết quả, nộp bài, thẻ ghi nhớ), Sổ tay, Tango, Giới thiệu bạn bè, Xếp hạng, Phân tích Shadowing, Luyện dịch, Cắt ảnh, Giấy đề N4: bỏ nút/ô/chip Material. WebButton nay xuống tối đa 2 dòng thay vì bị cắt.
  - Còn để lại kiểu Material: Quản trị (chỉ admin), Trò chơi (riêng của app, không có trên web), hộp thoại AlertDialog, Đăng nhập/Đăng ký (đã chỉnh từ trước), ô bình luận Bảng tin (thẻ dùng màu giấy cố định), KanaField (cần nút Done của bàn phím).

## Đợt 2 (23/12)
- Bắt đầu: 2026-12-23 08:37 (giờ Việt Nam) = 01:37 UTC. Kết thúc: 11:37 (giờ Việt Nam) = 04:37 UTC.
- Nhánh android/web-parity tách lại từ main @ 30ad1bf4 (đã gộp đợt 1). Không push, không phát hành; bản sao lưu bằng git bundle vào thư mục dự án.
- Kết quả gốc (main @ 30ad1bf4): assembleDebug, lintRelease, testReleaseUnitTest đạt.
- Việc còn lại từ đợt 1 (AUDIT_REPORT.md): In đề (P1), Soạn phụ đề Shadowing (Chờ duyệt), nhãn Quản trị (P2), karaoke theo mốc đo (P2), Thích trong cửa sổ thông báo (P2).
- Nhật ký đợt 2:
  - Vòng 1 (việc còn lại): Đề thi có "In đề" (đề, phiếu tô, đáp án, qua hộp in của Android); thả cảm xúc khi giữ nút Thích trong cửa sổ Thông báo; karaoke Shadowing theo mốc đo từng chữ; tệp liên kết từ chỉ đọc một lần.
  - Vòng 2 (kiểm tra F, chữ lớn 150% trên máy 360dp): thanh nút đề thi bị cắt mất nút, nay vuốt ngang được; hộp Lưu vào Sổ tay giữ nguyên chữ Hán; thêm ảnh chụp chữ lớn cho 6 màn.
  - Vòng 3 (C, J, K, I, A): SRS, chấm điểm câu dịch, chuỗi ngày khớp web; quyền, exported, http, edge-to-edge ổn; dữ liệu mở lần đầu khi mất mạng tự thử lại. Huy hiệu: ký hiệu góc vẽ đúng hình web (hết P3). Quản trị: Mẫu mail có Xem trước như web (test so khớp từng ký tự với renderMail của web).
  - Vòng 4 (góc nhìn người luyện thi JLPT, máy tính bảng, người dùng TalkBack): giờ làm đề theo chuẩn JLPT từng phần như web (trước đây chia đều theo số câu); máy tính bảng giữ cột nội dung đọc được, hộp đăng nhập 400dp, nút con mắt mật khẩu như web; tên cho nút ‹ › với TalkBack; Bảng xếp hạng không báo "chưa có ai" khi đang tải; ELF 16 KB đạt.
  - Vòng 5 (việc còn lại, Chờ duyệt cũ): Soạn phụ đề Shadowing cho học viên và "Sửa phụ đề" của Quản trị (chưa thử lưu lên server thật); đăng thông báo bảo trì / sự kiện bật chế độ thật; chữ Quản trị theo web.
  - Vòng 6 (soi từng màn còn lệch): bảng Chi tiết Kanji; thẻ danh sách từ vựng và chữ Kanji như web; chữ báo lỗi Đăng nhập / Tạo tài khoản; Chat AI hiện chữ dần và nút Dừng; Shadowing: sân khấu karaoke, "Hiển thị" Furigana / Dịch, trình phát báo lỗi + tải lại, nhãn TalkBack Chính tả, chuỗi lấy phụ đề như web (bản trên máy, file mốc đo, phụ đề YouTube).
  - Vòng 7 (soi màu như người dùng thật thấy): web luôn bật giao diện (html[data-theme]) và brandUtilities.css / brandTheme.css / aiChat.css tô lại các lớp Tailwind tối thành màu giao diện, nên nhiều màn app chép màu tối gốc là lệch. Đã sửa: thẻ danh sách từ / Kanji, Chi tiết Kanji, thanh chế độ Từ vựng, Liên kết từ, Soạn phụ đề, Chat AI, Chat với admin, Luyện viết. Thêm: karaoke tô dần trong một chữ, Nghe chép bố cục như web, Đề thi bộ lọc / ô tìm / công tắc SRS kiểu web, Shadowing lấy phụ đề như web.
  - Vòng 8 (soi màu tiếp, 10:13–10:20): Đề thi (lịch sử, khung bài nghe, ô số đáp án), Trang chủ (Tuần này: vòng nét đứt ngày hôm nay, dấu ✓ tối; Lịch sử; Từ của ngày; Ôn hôm nay), Ngữ pháp (nút Làm bài tập, ghi nhớ), Chia từ (hộp quy tắc, đáp án, nút), tuỳ chọn chế độ Tango, nút Tiếp tục, trợ giúp bài đọc (câu tô vàng giữ chữ tối như web — trước đây ở giao diện tối chữ sáng trên nền vàng khó đọc).
  - Vòng 8 (tiếp): sửa video Shadowing đen màn hình theo báo lỗi của Văn (DOM storage cho trình phát YouTube); Lưu vào Sổ tay, Từ điển, thông báo cộng đồng theo màu giao diện; Trắc nghiệm Từ vựng bố cục như web.
  - Kết thúc (11:09): build debug/release, lint (0 lỗi), 229 test đạt; AUDIT_REPORT.md viết lại cho đợt 2.

## Đợt 1 (22/12)

- Bắt đầu: 2026-12-22 22:16 (giờ Việt Nam, UTC+7) = 15:16 UTC
- Kết thúc: 2026-12-23 07:00 (giờ Việt Nam) = 00:00 UTC (Văn kéo dài "tới sáng" lúc 23:34; trước đó 01:16)
- Nhánh: android/web-parity (tách từ claude/android-native @ 38b5210, v26.12.22.05)
- Web chuẩn: mã nguồn Next.js trong cùng repo (src/), chỉ đọc.

## Kết quả gốc (trước vòng 1)
- assembleRelease, testReleaseUnitTest, lintRelease: đạt (38b5210).

## Nhật ký vòng
- 22:16–22:43 Vòng 1: theme màu web sáng/tối + nút đổi, font Plus Jakarta Sans; thay màu gõ cứng bằng token; Xếp hạng (dòng thưởng, đếm ngược, băng rôn phần thưởng); Luyện viết (lịch sử 30 bài); âm thanh đúng/sai như web (Tango, Ngữ pháp, Nghe chép) + công tắc "Âm thanh học tập"; trang Cá nhân theo MobileProfileView.
- 22:43–23:05 Vòng 2: màn Đăng nhập theo AuthModal (so bằng ảnh 390px với web), thanh điều hướng icon Lucide, Shadowing thêm chế độ Chính tả (DictationPanel), Cửa hàng (26 món, khung, màu nhấn) — các màn khác chưa so bằng ảnh (web cần đăng nhập).
- 23:05–23:25 Vòng 3: bảo mật (quyền, exported, http, khóa), Google Play: targetSdk 36 + tắt sao lưu đám mây; SRS: sửa đọc ngày ISO không có mili giây (thẻ không bao giờ đến hạn); giọng đọc như web: giọng thu sẵn /api/voice → Azure /api/tts → giọng máy, báo khi máy thiếu giọng Nhật; Tango/Từ vựng phát file thu âm /audio/tango như web.
- 23:20–23:30 Vòng 3 (tiếp): nút ¥/₫, "Đổi khung" mở Cửa hàng (xếp hạng, thử thách), linh vật Poko + phụ kiện; Sổ tay: Trắc nghiệm, Thêm từ thủ công (WEB_PARITY ghi "Đủ" trước đó là sai, đã sửa).
- Vòng 4 (góc nhìn mới: xoay màn hình / mất tiến trình): sửa thứ tự trộn thẻ Tango bị trộn lại khi xoay (sai thẻ); đáp án trắc nghiệm sổ tay giữ đúng khi xoay.
- Vòng 5 (so từng chữ, từng nút với web): Luyện dịch; Nghe chép (tốc độ, tự phát, câu đệm, câu hỏi đề +10 EXP); Thành tựu (huy hiệu vẽ như web, lọc, hộp chi tiết); Đọc hiểu (thư viện nhóm hàng, nguồn N4); Đề thi (13 đề N4 theo năm, Gợi ý, Lịch sử, lọc, Luyện theo, SRS bật/tắt, Tiếp tục, Hiện đáp án; bỏ Builder không có trên web; sửa SRS câu bỏ trống); Gợi ý 50/50 ở Trắc nghiệm từ vựng và Chia động từ.
- Vòng 5 (tiếp): Kính ngữ (Hỏi AI theo ngữ cảnh, nguồn PDF gốc, tiêu đề trợ lý); Từ điển (khung Todaii, thịnh hành, xóa lịch sử, bố cục kết quả); Bảng xếp hạng (lỗi tải + Thử lại); Luyện viết (tab, thẻ đề, hộp chấm điểm, trình tạo đề).
- Vòng 6: Chat AI (giao diện Messenger tối, cài đặt, gợi ý diễn đạt, phân tích ngữ pháp); Shadowing (thư viện, tiến độ xem, tab Phân tích, thẻ ghi nhớ theo video); Kaiwa (đầu trang, ngăn Thiết lập hội thoại, Chế độ Thử thách, bật/tắt gợi ý và sửa lỗi); Ngữ pháp (trang mở đầu, trang bài, trang mẫu có ghi nhớ / lặp lại ngắt quãng / EXP đọc bài) và trang luyện tập; Từ vựng (bảng Tùy chọn hiển thị & Cài đặt, Dấu nhấn âm); Sổ tay (tạo/xóa sổ, lọc, Flashcard 3D).
- Vòng 7: Nâng cấp VIP (VipPricing), Nạp tiền (TopupPage), dòng AccountSecurity ở Cá nhân. Tiến độ (Ôn hôm nay, vòng kỹ năng, Lịch sử, Từ vựng mỗi ngày, Nhịp học). EXP như web (nhân chuỗi ngày, answerXp theo cấp, giới hạn 400) + "+EXP" bay lên, chúc mừng chuỗi ngày/lên cấp/50 EXP, hộp quà admin. Tab Nạp tiền chưa so bằng ảnh (màn này tải dữ liệu từ server, Paparazzi không tải được). Cá nhân: huy hiệu thử thách, hộp xác nhận đăng xuất/đặt lại; Tài khoản: tải ảnh + cắt ảnh, ảnh Google. Đề JLPT: màn làm đề + kết quả như web. Phân tích AI: tô màu từ/cụm/ngữ pháp như analysisHighlights. Đọc hiểu đề: chạm từ xem nghĩa. Cửa sổ Thông báo mới. Karaoke Shadowing. Tài khoản: tên đăng nhập + 3 ô tổng kết. Màn Bảo trì. Lint sạch (sửa lỗi Android 7).
