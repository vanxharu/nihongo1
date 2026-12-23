# WEB_PARITY — đối chiếu app native với web

Web chuẩn: mã nguồn trong cùng repo (`src/`, Vite + React). App: `android-native/` (Kotlin + Compose).
Ký hiệu: **Đủ** = như web · **Thiếu** = chưa có · **Khác** = khác web (có lý do).
Chi tiết từng mục chức năng: xem thêm `PROGRESS.md`.

## 1. Thông số thiết kế

| Token (web `src/brandTheme.css`) | Sáng | Tối | App (`Theme.kt`) | Trạng thái |
|---|---|---|---|---|
| --ui-canvas | #faf5ed | #171d2d | Poko.cream | Đủ |
| --ui-surface | #fffdf9 | #222a3e | Poko.card | Đủ |
| --ui-soft | #f2e9dc | #2b354a | Poko.soft | Đủ |
| --ui-raised | #fff5ee | #30394f | Poko.raised | Đủ |
| --ui-ink | #283149 | #fff1df | Poko.ink | Đủ |
| --ui-muted | #726c67 | #b5b7c4 | Poko.muted | Đủ |
| --ui-line | #e9ddcc | #384156 | Poko.line | Đủ |
| --ui-primary | #c94553 | #f2b35e | Poko.brand / brandDeep | Đủ |
| --ui-on-primary | #fffaf4 | #292334 | Poko.onBrand | Đủ |
| --ui-accent | #a46923 | #f2b35e | Poko.accent | Đủ |
| --ui-tint | #fae9e8 | #423342 | Poko.tint | Đủ |
| --ui-info / --ui-furigana | #44769a / #4a7ea3 | #97c0df / #9cc3e0 | Poko.info / Poko.furigana | Đủ |
| --ui-success(+soft) | #367558 / #e5f1e8 | #9bceac / #253d35 | Poko.success(Soft) | Đủ |
| --ui-error(+soft) | #b0394b / #fbe7ea | #f4a0ac / #492e3b | Poko.error(Soft) | Đủ |
| Dark mode | theo hệ thống, nút đổi, lưu `nihongo-theme` | | theo hệ thống, nút ☾/☀ ở Menu, lưu prefs `ui.theme` | Đủ (nút ở Menu thay cho header web vì app không có header) |
| Font chữ Latin/Việt | Plus Jakarta Sans 400–800 | | `res/font/plus_jakarta_sans.ttf` (bản variable) | Đủ |
| Font chữ Nhật | Noto Sans JP | | Noto Sans CJK của Android (locale ja) | Khác: dùng font hệ thống, tránh +5 MB APK; cùng họ Noto |
| Màu nhấn mua bằng Yên (data-accent), khung avatar (data-frame) | 4 màu × sáng/tối, 14 khung | | Poko.accentId, Avatar(frame) | Đủ (khung vẽ bằng 2 vòng viền thay box-shadow; ánh sáng mờ của khung tháng chưa vẽ) |
| Bo góc thẻ | 14–24px | | 14–24dp | Đủ |
| Đổ bóng --ui-shadow | 0 8px 30px rất nhạt | | không đổ bóng, có viền --ui-line | Khác: bóng 4% gần như không thấy trên điện thoại; Compose shadow tốn vẽ lại |

## 2. Màn hình và chức năng

| Màn hình (web) | File web | File Android | Trạng thái |
|---|---|---|---|
| Đăng nhập / Đăng ký | components/AuthModal.tsx | LoginScreen.kt | Đủ (nút hiện mật khẩu là hình con mắt khép lại có gạch chéo như web, trước đây là chữ "Hiện") |
| Trang chủ (Hôm nay) | routes Home, components/announcements | HomeScreen.kt, HomeFeed.kt | Đủ. "Từ vựng mỗi ngày" chuyển sang Thành tích như web (web không có trên trang chủ). Cửa sổ "Thông báo mới" khi mở app (AnnouncementPopup: 1,5 giây sau khi mở, mỗi thông báo một lần trên máy, ≤14 ngày, Thích / Bình luận mở bảng tin). Nút Thích trong cửa sổ: chạm để Thích, nhấn giữ (web: rê chuột) để chọn cảm xúc khác như ReactionButton |
| Lý thuyết: Ngữ pháp | components/grammar/* | GrammarScreen.kt, GrammarPractice.kt | Đủ: trang luyện tập như GrammarPracticeView (Quay lại mẫu ngữ pháp, Furigana, "Bài tập gồm…", "Đã trả lời x/y câu", 3 tab có số câu, TIẾNG VIỆT / TIẾNG NHẬT, Hiện gợi ý, Kiểm tra, Chấm điểm nhận xét với điểm /10 và nhà cung cấp, Xem đáp án, Sắp xếp ★ có ô ★, Reset); trang mở đầu như TheoryHub (Chào…, Học tiếp, Chuỗi ngày, Ngữ pháp cần ôn, 4 phần, lưới 第n課 có tên chủ đề, Đang học / đã xong); trang bài (Quay lại, bài tiếp, Furigana, thẻ mẫu có giải thích + ví dụ, nút luyện, dải "đến hạn ôn"); trang mẫu (Làm bài tập, Thêm vào ghi nhớ, Lặp lại ngắt quãng (Cấp n), 4 thẻ CẤU TRÚC / GIẢI NGHĨA / PHẠM VI SỬ DỤNG / LƯU Ý, Xem thêm, Ví dụ có furigana, Mẫu liên quan, đọc 30 giây nhận 5 EXP mỗi ngày, Mẫu tiếp). Dải chip Ngữ pháp/Từ vựng/Kanji/Kính ngữ ẩn ở Ngữ pháp vì trang đã có 4 thẻ |
| Lý thuyết: Từ vựng (Tango, 11 chế độ) | components/Tango*, VocabularyPractice.tsx, VocabConjugateMode.tsx | TangoScreen.kt, Conjugate.kt | Đủ (Trắc nghiệm có 50/50 và "Câu này bó tay"; Chia động từ có Gợi ý 50/50 / Nửa đáp án, "Xem đáp án"); bảng "Tùy chọn hiển thị & Cài đặt" như web (Chế độ … + mẹo, Khôi phục mặc định chế độ, Việt-Nhật/Nhật-Việt, Tự chuyển câu, Furigana từ, Furigana ví dụ, Dấu nhấn âm); Dấu nhấn âm (PitchAccentDisplay, dữ liệu Kanjium) ở mặt thẻ và mặt đáp án; danh sách từ của bài có dải "Liên kết:" như WordLinksBar (Kanji / Ngữ pháp / Đọc hiểu / Nghe chép có số bài, bấm xem trước câu có từ được tô, "Xem sơ đồ" mạng nhện, dữ liệu wordLinks của web đóng gói trong app); "Chi tiết Kanji" mở bảng Chi tiết Kanji như web KanjiDetailModal (Hán Việt, nghĩa, Âm On / Kun, số nét, nhóm chủ đề, "Họ từ Kanji" theo N5-N4 / N3 / Kinh tế, bấm từ để mở thẻ của từ đó, kể cả ở bài khác; dữ liệu kanjiHelper/kanjiDictionary đóng gói trong app, rồi /api/vocab/kanji-breakdown như web); khác: ô kanji trong danh sách từ chưa bấm riêng từng chữ (mở qua "Chi tiết Kanji" của dải Liên kết), "Mở bài đầy đủ" mở đúng bài như web (/doc-hieu?bai=, /nghe-chep?bai=, /bunpo/n?cap=); nhãn Từ đơn / Ví dụ / Tự động lật thẻ / Học lại từ đầu / Đổi thứ tự ngẫu nhiên. Khác vì Android: không có khối "Phím tắt" (điện thoại không có bàn phím) |
| Lý thuyết: Kanji | components/Kanji* | KanjiScreen.kt | Đủ |
| Lý thuyết: Kính ngữ | components/keigo/* | KeigoScreen.kt, KeigoAssistant.kt | Đủ: "Hỏi AI thêm ví dụ" ở cặp dễ nhầm và "Hỏi AI" ở tình huống mở trợ lý kèm "Đang hỏi về:", nguồn 文化庁 + PDF gốc. Lý thuyết là các tab trên màn hình thay cho ngăn kéo bên phải của web (màn hình điện thoại hẹp) |
| Shadowing | components/shadowing | ShadowingScreen.kt, ShadowingLibrary.kt, ShadowingAnalysis.kt, ShadowingDictation.kt | Có: thư viện như web (banner, chủ đề, tìm, lọc cấp, Gợi ý hôm nay, Video của tôi + mở link YouTube), tiến độ xem (Xem tiếp / Đã xem, lưu trên máy), tốc độ, Mở trên YouTube; Bắt chước, Chính tả, Phân tích (từ vựng / kanji / ngữ pháp từ file phân tích chung, flashcard và kiểm tra riêng từng video), chạm câu đang phát để xem Nghĩa & phân tích. Thiếu: Soạn phụ đề (ghi vào database thật, cần người duyệt). Karaoke: câu có mốc đo từng từ (timings trong file phụ đề, kiểm như validShadowingTimings) tô theo mốc đo; câu không có thì ước lượng theo độ dài cách đọc như KaraokeCaption. Khác: tô cả ô chữ chứ không tô phần trăm trong một chữ. Đã có: nghĩa theo câu cho từ đồng âm (SenseMeaning) ở tab Từ vựng; "Soạn phụ đề video" như SubtitleEditor (sửa / thêm / bỏ từng câu, dán SRT/VTT, "Tạo Furigana, dịch và lưu", "Lưu vào database" vào bản của học viên, giữ bản nháp khi đóng app); Quản trị → Video Shadowing có "Sửa phụ đề" cho video thêm qua quản trị, lưu vào thư viện chung như web. Khác vì Android: dán nội dung SRT/VTT thay cho chọn file. Chưa thử lưu lên server thật |
| Nghe chép | components/dictation/DictationPage.tsx | DictationScreen.kt | Đủ: tốc độ, "Bấm vào câu là phát câu đó", "Tự phát câu tiếp theo", gợi ý mức ẩn, câu đệm, câu hỏi đề thi (+10 EXP như web). Khác: các câu xếp dọc (web hiện từng câu + dải sóng) |
| Luyện dịch | components/Translate* | TranslateScreen.kt | Đủ |
| Đề thi JLPT | components/DailyExamQuiz.tsx, components/exam/* | ExamScreen.kt, N4Paper.kt | Đủ: Kho đề luyện, "Luyện theo", tìm + lọc cấp/loại, công tắc SRS, ôn SRS, 13 đề N4 theo năm làm từng câu (giờ, phần, hình phóng to, file nghe, lời giải, bảng câu, nộp bài), Gợi ý loại 2 đáp án, "Hiện đáp án", Tiếp tục bài dở, Lịch sử (xem lại, xóa + hoàn tác), nguồn N4 bên ngoài, ✨ phân tích AI. Đã bỏ JLPT Builder Studio (web không còn đường vào). Màn làm đề theo JlptModernExamView: đồng hồ đổi màu (≤10 phút vàng, ≤5 phút đỏ), Hiện đáp án, Thẻ nhớ (thẻ lật từ câu từ vựng/ngữ pháp), số câu đã làm + thanh tiến độ, thẻ câu (cấp · phần · Câu i/n), ô đáp án đánh số, hộp "Đáp án đúng" + Dịch câu hỏi / Dịch lời nghe (examTranslations.json), khung Nghe hiểu tối có Phát/Dừng và tốc độ 0.8/1.0/1.2, thanh dưới ‹ · Bảng câu hỏi · › / Nộp bài thi, hộp "Xác nhận nộp bài thi JLPT", hộp "Thoát bài thi?". Kết quả theo JlptOfficialScoreReport (Luyện kỹ năng này, Làm lại đề, Chọn đề khác). Khác: Lịch sử không có "In PDF"; mở "Đề gốc"/đáp án gốc bằng trình duyệt; "In đề" in cùng trang như web (đề + Phiếu tô đáp án + Đáp án) qua hộp in của Android (lưu PDF hoặc máy in); Android bắt buộc: web gọi print() của trình duyệt, app dựng trang in bằng WebView ẩn chỉ để in, không hiện ra. Đọc hiểu: chạm từ xem nghĩa (tách từ qua /api/ja/tokens như web, JaWords.kt chép jaWords.ts), nút "Từ khóa", "Học từ vựng & dịch bài đọc" (examStudyData.json), "Từ trong câu", nghĩa theo câu cho từ đồng âm. Khác: kho tra từ của app là Tango N5–N3 + bảng từ đề thi, không có VOCABULARY_DATA (app không mang kho này); bài đọc không có trong examStudyData không dùng bản dịch cũ dokkaiTranslations; giờ làm bài như web: luyện một phần lấy số phút chuẩn JLPT của phần đó theo cấp, làm cả đề thì mỗi phần thi (vd N4: 25 + 55 + 35 phút) có đồng hồ riêng, đề rút gọn dùng một đồng hồ |
| Đọc hiểu | components/ReadingExam.tsx | ReadingScreen.kt | Đủ: Thư viện / Bài của bạn / N5–N1, nhóm hàng 4 bài có trang, Xem tất cả, thẻ ảnh bìa, trạng thái rỗng, nguồn N4 bên ngoài, "← Danh sách đề", kết quả + Làm lại |
| Chat AI | components/Chat* | ChatScreen.kt | Đủ: giao diện Messenger tối như web (đầu trang đổi đối tác & cấp độ, あ furigana, 🌐 dịch, cài đặt tốc độ giọng / độ dài câu trả lời / tự phát âm, Dịch / Ngữ pháp / Sao chép từng tin qua /api/japanese-chat/assist, Dừng). Khác: trả lời một tin bằng nút ↩ thay cho vuốt;  "Gọi thoại Live" dùng màn nhận giọng nói của Android mỗi lượt (không cần quyền micro cho app), AI đọc xong thì tự nghe tiếp |
| Kaiwa | components/Kaiwa* | KaiwaScreen.kt | Đủ: đầu trang nhân vật + cấp độ, nút "Thiết lập nhanh" mở ngăn Thiết lập hội thoại (Trình độ / Độ khó, Chủ đề, Nhân vật, Tùy chọn hiển thị), thanh "Chế độ Thử thách", bong bóng có 🔊 và "Sửa lỗi", gợi ý, ô nhập của web. Khác vì Android: thanh bên máy tính bảng (Hỗ trợ học tập: gợi ý, sửa lỗi; Từ vựng trọng tâm) nằm trong ngăn vì điện thoại không đủ chỗ |
| Sổ tay / Từ của tôi | MyNotebookPage.tsx, NotebookManager.tsx, MyVocabulary | NotebookScreen.kt | Đủ: dòng tóm tắt (từ · đã nhớ · cần ôn · thuộc %), + Thêm từ, Tạo sổ (tên, 7 màu, mô tả), chip sổ có chấm màu và số từ, Danh sách / Flashcard 3D / Trắc nghiệm, giữ để xóa sổ riêng, tìm kiếm, lọc cấp độ và trạng thái, thẻ từ có Hán Việt, cấp độ, ví dụ, ghi chú, nguồn; Flashcard (Trộn ngẫu nhiên, Ẩn/Hiện Furigana, Cần ôn lại / Đã thuộc +10 EXP mỗi ngày); Học từ của tôi. Sổ riêng lưu trên máy như web (localStorage). Không làm "Bộ từ mẫu": web chỉ tạo sổ rỗng rồi báo đã nhập thành công |
| Thành tích | components/achievements, home/StudyStats, home/DailyReview, ProgressDashboard | AchievementsScreen.kt, DailyReview.kt, Badge.kt | Đủ: phần Tiến độ như StudyStats (Ôn hôm nay: thẻ SRS + dịch câu AI chấm, Tuần này, vòng kỹ năng, Lịch sử, Từ vựng mỗi ngày có tim lưu, Nhịp học 28/91 ngày); huy hiệu vẽ như web (10 bậc màu, 5 khung, 20 tư thế Poko, sao, mốc), lọc Đã nhận / Chưa nhận, nhóm có số, lưới 3 cột, hộp chi tiết. Ký hiệu góc và hình mờ phía sau Poko vẽ lại đúng hình của web (bàn chân, lửa, sách あA, con dấu 字, ghép hình, bài thi, sao, núi cờ, sổ tay, vương miện) |
| Xếp hạng | components/leaderboard/LeaderboardPage.tsx | LeaderboardScreen.kt | Đủ (dòng thưởng, đếm ngược, băng rôn phần thưởng, "Đổi khung" mở Cửa hàng) |
| Từ điển | components/DictionaryLookup.tsx | DictionaryScreen.kt | Đủ: khung tiêu đề Todaii, nút Tra từ, từ khóa thịnh hành, lịch sử gần đây có nút xóa, thẻ kết quả theo bố cục web; "Lưu vào Sổ tay" mở hộp chọn sổ / tạo sổ mới (5 màu) / ghi chú như SaveToNotebookModal. Thêm của app: thẻ từ trong bộ N5–N3 của app hiện ngay và khi mất mạng |
| Luyện viết | components/HandwritingPractice.tsx | HandwritingScreen.kt | Đủ: khung tiêu đề với 3 tab (Luyện viết / Lịch sử / Tạo Đề Mới), thẻ đề "Đề bài cần viết", hộp chấm điểm như web; lịch sử 30 bài, bút lông/bút mực/tẩy, 4 màu, 4 cỡ nét, ô 田/十/trắng, chữ mẫu mờ, hoàn tác/làm lại, bài trước/sau. Chưa so bằng ảnh |
| Sách | — | BooksScreen.kt | Đủ |
| Cá nhân | components/mobile/MobileProfileView.tsx, upgrade/AccountSecurity.tsx | MoreScreen.kt (PersonalScreen) | Đủ: hồ sơ, Hành trình EXP, chuỗi ngày, huy hiệu xếp hạng, thành tích, Âm thanh học tập, các dòng AccountSecurity (VIP, Nạp Yên, Giới thiệu, Mail nhắc học, Hiện tên, Mật khẩu), huy hiệu thử thách, vùng nguy hiểm; đăng xuất / đặt lại qua hộp ConfirmModal với chữ của web |
| Tài khoản · Cài đặt | components/Account* | AccountScreen.kt, AvatarCropper.kt | Đủ: ảnh đại diện có "📷 Tải ảnh từ máy" + khung cắt vuông 192 px JPEG như AvatarCropper, "Dùng ảnh đại diện tài khoản" (ảnh Google; chỉ biết sau lần đăng nhập Google kế tiếp vì phiên cũ không lưu ảnh). Khác web: chọn ảnh/biểu tượng là lưu ngay, web chờ nút Lưu trong hộp hồ sơ (app giữ cách cũ, không đổi luồng). Có dòng tên đăng nhập "Dùng để đăng nhập" và 3 ô tổng kết như web |
| Nâng cấp VIP / Nạp tiền | components/upgrade/* (UpgradePage, VipPricing, TopupPage, payment) | VipScreen.kt | Đủ: ví + link Nạp tiền / Giới thiệu, mã giảm giá, "Đã có n học viên nâng cấp VIP", công tắc Ngắn hạn / Dài hạn (Tiết kiệm %), thẻ gói Phổ biến / Tốt nhất, quyền lợi, nút mua / chuyển khoản. Nạp tiền: tab "Nạp để nâng VIP / ¥ Nạp Yên", lưới gói, ô "Số tiền chuyển", khung QR có dòng Ngân hàng, Lịch sử nạp thu gọn |
| Giới thiệu bạn bè | components/Affiliate* | AffiliateScreen.kt | Đủ |
| Quản trị | components/AdminPanel.tsx, components/admin/* | Admin*.kt | Đăng thông báo từ mẫu Bảo trì / Sự kiện có tick "Bật chế độ bảo trì thật" / "Tạo thử thách thật" như hộp AutoBox của web (điền giờ, mục tiêu, phần thưởng vào bài). Mẫu mail có "Xem trước (dữ liệu mẫu)" như web (dựng mail giống hệt renderMail, có test so với web; hiện trong WebView tắt JavaScript, thay cho iframe của web). Khác: nhập Excel/đề/kanji, tạo giọng đọc để trên web (cần đọc file / máy tính) |
| Cửa hàng Yên | components/shop/YenShop.tsx, data/shop.ts | ShopScreen.kt | Đủ: đóng băng chuỗi, gói gợi ý, khung, màu, phụ kiện; mua/dùng/tháo qua /api/user/shop/buy; mở từ ví ở Cá nhân và "Đổi khung". Có nút ¥/₫ như money.ts; phụ kiện Poko hiện trên linh vật Poko (Chat AI, Kaiwa, Trắc nghiệm sổ tay) |
| Bảo trì | components/MaintenanceGate.tsx | Maintenance.kt | Đủ: màn "Poko đang nâng cấp app một chút" (giờ mở lại, thanh tiến độ, còn khoảng n phút, Thử vào lại), dải báo trước 24 giờ, admin vẫn vào được và thấy dải "Quản lý"; hỏi /api/maintenance mỗi 60 giây, dùng giờ máy chủ. Khác: khách chưa đăng nhập thấy màn này sau khi đăng nhập (màn đăng nhập của app nằm trước app chính) |
| Thông báo nổi cộng đồng | components/ActivityToasts.tsx | ActivityToasts.kt | Đủ: "… vừa nâng cấp VIP / lên cấp / lên top", "… vừa vượt mặt bạn … Học thêm để giành lại nhé!" (ưu tiên trước), giảm giá VIP đếm ngược (Xem giá), mã coupon còn suất (Dùng ngay); từng cái 5 giây (khuyến mãi 9 giây), cách 2,5 giây, hỏi lại mỗi 45 giây, lần đầu chỉ 1 tin trong 30 phút qua, khuyến mãi nhắc tối đa 15 phút một lần, VIP trọn đời không thấy khuyến mãi. "Dùng ngay" mở Nâng cấp VIP và điền sẵn mã (?ma=) như web. Khác: nhớ tin đã xem trong lúc app mở (web: theo tab trình duyệt) |
| Chat với admin | components/SupportChat.tsx | SupportChat.kt | Đủ: nút tròn cam góc dưới phải có số tin mới, khung tối "Chat với admin · Thường trả lời trong vài giờ", lời chào, ngày, giờ, "Đang gửi…", lỗi gửi giữ lại chữ; hỏi /api/support/messages mỗi 4 giây khi mở, mỗi phút khi đóng; ẩn ở Quản trị. Khác vì Android: nút ẩn khi bàn phím đang mở (khỏi đè nút gửi của màn hình). Chưa so bằng ảnh (chỉ hiện khi server bật Telegram) |
| Trò chơi | — (chỉ có trên app) | Games*.kt | Chỉ app có, giữ lại |
| Widget từ vựng, thông báo hằng ngày | — (thông báo web) | VocabWidgetProvider, DailyWord | Chỉ app có, giữ lại |

## 3. Trạng thái rỗng / tải / lỗi
Các màn hình lấy dữ liệu qua `Api.kt` (cache trên máy, có bản dự phòng đóng gói), nên mất mạng vẫn mở được nội dung đã có. Chi tiết kiểm ở vòng 3 (AUDIT_REPORT.md).

## 4. Khác web có lý do (Android bắt buộc)
- EXP theo đúng web (handleEarnXp): nhân chuỗi ngày (≥3 ngày ×1.1, ≥7 ×1.25, ≥14 ×1.4, ≥30 ×1.5), câu trắc nghiệm đúng = answerXp theo cấp (10 → 20) + 5 mỗi 5 câu liên tiếp, mỗi ngày tối đa 400 hoạt động có thưởng. "+EXP / Combo ×5 🔥 / Câu này đã tính EXP hôm nay" bay lên ở giữa màn hình (web: tại chỗ vừa bấm). Màn chúc mừng chuỗi ngày, lên cấp (chỉ khi vượt cấp cao nhất từng đạt), pháo hoa khi đủ 50 EXP/ngày, chuông mốc. Hộp "Bạn vừa nhận quà! 🎁" khi admin tặng quà. Hiệu ứng chưa so bằng ảnh (Paparazzi không chạy được hoạt ảnh theo sự kiện).
- Thanh dưới: icon Lucide vẽ lại bằng ImageVector (không thêm thư viện), màu chọn = --ui-primary trên nền --ui-tint.
- Âm đúng/sai: Web Audio → AudioTrack phát PCM tổng hợp cùng tần số, độ dài, âm lượng (Sfx.kt).
- Phân tích AI (✨): có ở Ngữ pháp, Từ vựng (từ + câu ví dụ), Đề thi (bài đọc, câu hỏi), cùng thứ tự lấy như web (file tĩnh → lookup → tạo mới). Hộp phân tích tô màu cụm / từ vựng / ngữ pháp trên câu như analysisHighlights (AnalysisHighlights.kt), có chú thích màu và thẻ mục đang chọn.
- Giọng đọc: cùng thứ tự web (utils/audio.ts). Khác: hội thoại chưa tách 2 giọng; không gửi /api/voice/miss; máy thiếu giọng Nhật thì báo bằng Toast một lần.
- Lưu trữ: localStorage → SharedPreferences / file trong máy (theme, âm thanh, lịch sử luyện viết).
- Đăng nhập: modal trên web → màn hình riêng, giữ thẻ, thứ tự và chữ của web; mắt hiện mật khẩu dùng chữ "Hiện/Ẩn".
- Gợi ý (💡): cùng cách web (lượt trong gói, hết thì trừ 50 EXP qua /api/user/shop/buy hint_auto, hỏi lại một lần). Chưa thử trên máy chủ thật (không ghi dữ liệu thử lên server).
- Lịch sử đề thi lưu gọn (điểm, đáp án đã chọn, đề nào) thay vì cả bản sao đề như web; xem lại mở đúng đề N4 trên máy.

- Nâng cấp VIP, "Hoặc thanh toán bằng chuyển khoản": web chuyển sang tab Nạp tiền rồi tạo mã; app tạo mã và hiện QR ngay dưới bảng gói (màn hình app không nhận tham số ?goi=). Mã VIP cũ đang chờ thì app hiện dòng "⏳ … Mở tab Nạp tiền để xem QR →" như web.
- Mua VIP bằng ví: app hỏi bấm lần nữa ("Bấm lần nữa để mua bằng ví") vì chạm nhầm trên điện thoại trừ tiền ngay; web mua ngay một lần bấm.
- Khung QR: dòng Ngân hàng chỉ hiện tên (web có logo từ cdn.vietqr.io; app không tải ảnh từ host lạ). Không có nút "Lưu ảnh QR" (web tải file qua /api/billing/qr); người dùng giữ ảnh QR hoặc chép từng dòng.
- Thông báo trình duyệt (NotificationSettingsModal, Windows/Chrome): Android dùng nhắc học và widget riêng trong Cài đặt app (SettingsActivity).

- Vòng kỹ năng (Tiến độ): đếm theo danh mục server (?view=progress) như web; khi mất mạng, từ vựng dùng bộ Tango trong app (web dùng bộ Tango trong bundle), kanji chưa có bản dự phòng.
- Ôn hôm nay: số từ/câu đã ôn trong ngày lưu trên máy (web localStorage daily_review_<ngày>); chiều dịch dùng chung với Luyện dịch.
- Thanh đầu trang web (Header) chỉ hiện ở màn ≥1280px; điện thoại không có, nên app không có thanh đầu trang tương ứng.

- Màn làm đề: điện thoại nhỏ hoặc chữ hệ thống lớn thì hàng nút đầu trang (Hiện đáp án, Từ khóa, Thẻ nhớ, In đề, số câu) vuốt ngang được, giữ thứ tự, thay vì bị cắt mất như trước.
- Máy tính bảng: app giữ bố cục điện thoại của web, nên nội dung các trang nằm giữa, rộng tối đa 840dp (Quản trị vẫn dùng hết chiều rộng cho bảng). Hộp đăng nhập rộng tối đa 400dp như web.

## 5. Lỗi web không chép sang app
- Chi tiết Kanji: thẻ "Mẹo nhớ AI" (KanjiAiMnemonicCard) nằm trong nhánh từ nhiều chữ nhưng chỉ hiện khi từ có đúng 1 chữ, nên không bao giờ hiện; app không làm. Bảng Chi tiết Kanji web hiện "Nét: 8" khi không rõ số nét (khoảng 1.230 trên 1.470 chữ), app bỏ ô số nét khi không rõ.
- Đề thi làm cả đề: web chỉ hiện giờ còn lại của phần 1 dù đang ở phần nghe; app hiện giờ của phần đang làm.
- App (không phải web): phép tính ngày dùng java.time làm app dừng trên Android 7 (minSdk 24); đã thay bằng phép tính ngày riêng (lint NewApi). Thư mục cache API của test bị đưa vào git; đã bỏ theo dõi.
- Phiếu luyện viết Kanji (KanjiWorksheetModal) không được trang nào dùng; khung vẽ nét KanjiStrokeCanvas chỉ nằm trong JlptWordDetailModal (không mở được). App không làm các phần này.
- Lời nhắn của Poko khi nhận EXP ("Lên cấp …", "Đủ 50 EXP hôm nay!…", "Có thêm n EXP thưởng chuỗi ngày") chỉ có ShibaAssistantFloating nghe, mà thành phần này không được vẽ, nên app không hiện.
- Bảng chia động từ (ConjugationCheatSheet) chỉ được GrammarMindmapOverview dùng, mà màn này được import nhưng không bao giờ vẽ, nên app không làm.
- SRS đề thi: web không tính câu bỏ trống là sai; app trước đây tính sai → đã sửa theo web.
- Màn làm đề web: bảng câu hỏi có chú thích "Ghim xem lại" và hộp nộp bài có ô "Đang ghim", nhưng màn này không có nút ghim nào (onToggleFlag không được gọi) nên số ghim luôn 0. App bỏ hai chỗ đó.
- Màn làm đề web: EXAM_PRAISES / EXAM_ROASTS khai báo nhưng không dùng; app không thêm.
- Lộ trình JLPT (JlptRoadmapView, RoadmapClassroom) và JLPT Builder Studio trên web không có đường vào (route chuyển về trang chủ, tab ẩn) nên app không làm.
- Luyện viết: chỗ trống của Lịch sử web bảo bấm "Chấm Điểm Bằng AI" nhưng nút thật tên "Chấm Điểm Nét Chữ"; app ghi đúng tên nút.
- Shadowing: khung "Phân tích bằng file Claude" (AnalysisFilePanel) không được trang nào dùng nên app không làm.
- Chat AI: hộp "Chủ Đề Hội Thoại Gợi Ý" và bảng tra từ JlptWordDetailModal có code nhưng web không có chỗ nào mở ra, nên app không làm.
- Từ vựng: form "Góp ý" trên web không gửi đi đâu (chỉ báo đã gửi) nên app không làm.
- Từ điển: nút "Lưu vào Sổ tay" của web đổi thành "Đã lưu!" ngay khi mở hộp chọn sổ, trước khi người dùng lưu (kể cả khi bấm Hủy). App không đổi chữ nút; hộp báo kết quả lưu như web.
- Thẻ đề thi web tính phút sai (chia 60 hai lần) nhưng không hiện ra; app không chép.
- Ngữ pháp, trang mẫu: web hiện câu mặc định ("Sử dụng trong giao tiếp hàng ngày…", "Tránh nhầm lẫn…") dù nội dung AI đã có usageGuide/notes/formationRules. App dùng nội dung AI trước, câu mặc định chỉ khi thiếu.
- Ngữ pháp, Sắp xếp ★: web luôn vẽ 4 ô và chỉ cho "Kiểm tra" khi đủ 4, nên 150 câu chỉ có 3 từ không bao giờ chấm được (câu 5–6 từ bỏ sót từ). App vẽ đúng số ô bằng số từ.
- Ngữ pháp, luyện dịch: web cộng EXP và ghi lượt làm mỗi lần bấm "Kiểm tra" (bấm lại nhiều lần được EXP nhiều lần); app chỉ tính lần đầu. Khi mất mạng, "AI đánh giá" của web cho đúng mọi câu dài hơn 2 ký tự; app báo chưa chấm được. Lời dẫn web ghi "AI đánh giá" nhưng nút tên "Chấm điểm nhận xét"; app ghi đúng tên nút.
- Từ vựng: lời khen/chê ngẫu nhiên của Trắc nghiệm (QUIZ_PRAISES / QUIZ_ROASTS) và "Cố vấn Cú Già" (getCorrectXpText, getMascotHint) được web tính nhưng không bao giờ hiện, nên app không làm.
