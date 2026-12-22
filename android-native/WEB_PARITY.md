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
| Đăng nhập / Đăng ký | components/AuthModal.tsx | LoginScreen.kt | Đủ |
| Trang chủ (Hôm nay) | routes Home, components/announcements | HomeScreen.kt, HomeFeed.kt | Đủ |
| Lý thuyết: Ngữ pháp | components/grammar/* | GrammarScreen.kt, GrammarPractice.kt | Đủ |
| Lý thuyết: Từ vựng (Tango, 11 chế độ) | components/Tango* | TangoScreen.kt | Đủ |
| Lý thuyết: Kanji | components/Kanji* | KanjiScreen.kt | Đủ |
| Lý thuyết: Kính ngữ | components/keigo/* | KeigoScreen.kt, KeigoAssistant.kt | Đủ |
| Shadowing | components/shadowing | ShadowingScreen.kt, ShadowingDictation.kt | Có: Bắt chước, Chính tả (gõ + ghép câu, gợi ý từng từ, +20 EXP). Thiếu: Phân tích AI, video riêng, sửa phụ đề |
| Nghe chép | components/dictation/DictationPage.tsx | DictationScreen.kt | Đủ |
| Luyện dịch | components/Translate* | TranslateScreen.kt | Đủ |
| Đề thi JLPT | components/exam/* | ExamScreen.kt | Có: thư viện đề, luyện/thi thử, SRS câu sai, ✨ phân tích AI, JLPT Builder Studio (AI soạn đề, lưu 20 đề mới nhất trên máy). Thiếu: luyện trên đề PDF (PdfExamBookletViewer: xem PDF + ghi chú tay) |
| Đọc hiểu & Tin tức | components/Reading* | ReadingScreen.kt | Đủ |
| Chat AI | components/Chat* | ChatScreen.kt | Đủ. Khác: "Gọi thoại Live" dùng màn nhận giọng nói của Android mỗi lượt (không cần quyền micro cho app), AI đọc xong thì tự nghe tiếp |
| Kaiwa | components/Kaiwa* | KaiwaScreen.kt | Đủ |
| Sổ tay / Từ của tôi | MyNotebookPage.tsx, NotebookManager.tsx, MyVocabulary | NotebookScreen.kt | Khác: có Danh sách, Trắc nghiệm, Thêm từ thủ công, Học từ của tôi (thay Flashcard 3D). Chưa có: tạo/xóa sổ tay riêng (web chỉ lưu trong trình duyệt, không đồng bộ), Bộ từ mẫu (web lỗi: chỉ tạo sổ rỗng) |
| Thành tích | components/achievements | AchievementsScreen.kt | Đủ |
| Xếp hạng | components/leaderboard/LeaderboardPage.tsx | LeaderboardScreen.kt | Đủ (dòng thưởng, đếm ngược, băng rôn phần thưởng, "Đổi khung" mở Cửa hàng) |
| Từ điển | components/DictionaryLookup.tsx | DictionaryScreen.kt | Đủ |
| Luyện viết | components/HandwritingPractice.tsx | HandwritingScreen.kt | Đủ: lịch sử 30 bài, bút lông/bút mực/tẩy, 4 màu, 4 cỡ nét, ô 田/十/trắng, chữ mẫu mờ, hoàn tác/làm lại, bài trước/sau. Chưa so bằng ảnh |
| Sách | — | BooksScreen.kt | Đủ |
| Cá nhân | components/mobile/MobileProfileView.tsx | MoreScreen.kt (PersonalScreen) | Đủ: hồ sơ, Hành trình EXP, chuỗi ngày, huy hiệu xếp hạng, thành tích, Âm thanh học tập, vùng nguy hiểm |
| Tài khoản · Cài đặt | components/Account* | AccountScreen.kt | Đủ |
| Nâng cấp VIP / Nạp tiền | components/Vip*, Wallet* | VipScreen.kt | Đủ (có ô "Số tiền chuyển" cho mã VIP, phần dư vào ví Yên) |
| Giới thiệu bạn bè | components/Affiliate* | AffiliateScreen.kt | Đủ |
| Quản trị | components/AdminPanel.tsx, components/admin/* | Admin*.kt | Khác: nhập Excel/đề/kanji, xem trước mail HTML, tạo giọng đọc để trên web (cần đọc file / máy tính) |
| Cửa hàng Yên | components/shop/YenShop.tsx, data/shop.ts | ShopScreen.kt | Đủ: đóng băng chuỗi, gói gợi ý, khung, màu, phụ kiện; mua/dùng/tháo qua /api/user/shop/buy; mở từ ví ở Cá nhân và "Đổi khung". Có nút ¥/₫ như money.ts; phụ kiện Poko hiện trên linh vật Poko (Chat AI, Kaiwa, Trắc nghiệm sổ tay) |
| Trò chơi | — (chỉ có trên app) | Games*.kt | Chỉ app có, giữ lại |
| Widget từ vựng, thông báo hằng ngày | — (thông báo web) | VocabWidgetProvider, DailyWord | Chỉ app có, giữ lại |

## 3. Trạng thái rỗng / tải / lỗi
Các màn hình lấy dữ liệu qua `Api.kt` (cache trên máy, có bản dự phòng đóng gói), nên mất mạng vẫn mở được nội dung đã có. Chi tiết kiểm ở vòng 3 (AUDIT_REPORT.md).

## 4. Khác web có lý do (Android bắt buộc)
- Thanh dưới: icon Lucide vẽ lại bằng ImageVector (không thêm thư viện), màu chọn = --ui-primary trên nền --ui-tint.
- Âm đúng/sai: Web Audio → AudioTrack phát PCM tổng hợp cùng tần số, độ dài, âm lượng (Sfx.kt).
- Phân tích AI (✨): có ở Ngữ pháp, Từ vựng (từ + câu ví dụ), Đề thi (bài đọc, câu hỏi), cùng thứ tự lấy như web (file tĩnh → lookup → tạo mới). Khác: chưa tô màu từ/cụm trên câu (analysisHighlights cần tách từ tiếng Nhật), hiện các mục dạng danh sách.
- Giọng đọc: cùng thứ tự web (utils/audio.ts). Khác: hội thoại chưa tách 2 giọng; không gửi /api/voice/miss; máy thiếu giọng Nhật thì báo bằng Toast một lần.
- Lưu trữ: localStorage → SharedPreferences / file trong máy (theme, âm thanh, lịch sử luyện viết).
- Đăng nhập: modal trên web → màn hình riêng, giữ thẻ, thứ tự và chữ của web; mắt hiện mật khẩu dùng chữ "Hiện/Ẩn".
