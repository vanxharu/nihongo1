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
| Màu khung avatar, màu nhấn mua bằng Yên (data-accent, data-frame) | | | | Thiếu (P2) |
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
| Shadowing | components/shadowing | ShadowingScreen.kt | Thiếu một phần: chế độ chép chính tả, phân tích AI, video riêng, sửa phụ đề |
| Nghe chép | components/dictation/DictationPage.tsx | DictationScreen.kt | Đủ |
| Luyện dịch | components/Translate* | TranslateScreen.kt | Đủ |
| Đề thi JLPT | components/exam/* | ExamScreen.kt | Thiếu một phần: in PDF, AI tạo đề |
| Đọc hiểu & Tin tức | components/Reading* | ReadingScreen.kt | Đủ |
| Chat AI | components/Chat* | ChatScreen.kt | Thiếu: gọi thoại |
| Kaiwa | components/Kaiwa* | KaiwaScreen.kt | Đủ |
| Sổ tay / Từ của tôi | components/MyWords* | NotebookScreen.kt | Đủ |
| Thành tích | components/achievements | AchievementsScreen.kt | Đủ |
| Xếp hạng | components/leaderboard/LeaderboardPage.tsx | LeaderboardScreen.kt | Thiếu: băng rôn phần thưởng top |
| Từ điển | components/DictionaryLookup.tsx | DictionaryScreen.kt | Đủ |
| Luyện viết | components/HandwritingExercise.tsx | HandwritingScreen.kt | Thiếu: lịch sử bài viết |
| Sách | — | BooksScreen.kt | Đủ |
| Tài khoản · Cài đặt | components/Account* | AccountScreen.kt | Thiếu: công tắc âm thanh |
| Nâng cấp VIP / Nạp tiền | components/Vip*, Wallet* | VipScreen.kt | Thiếu: tự nhập số tiền chuyển khoản |
| Giới thiệu bạn bè | components/Affiliate* | AffiliateScreen.kt | Đủ |
| Quản trị | components/AdminPanel.tsx, components/admin/* | Admin*.kt | Khác: nhập Excel/đề/kanji, xem trước mail HTML, tạo giọng đọc để trên web (cần đọc file / máy tính) |
| Trò chơi | — (chỉ có trên app) | Games*.kt | Chỉ app có, giữ lại |
| Widget từ vựng, thông báo hằng ngày | — (thông báo web) | VocabWidgetProvider, DailyWord | Chỉ app có, giữ lại |

## 3. Trạng thái rỗng / tải / lỗi
Các màn hình lấy dữ liệu qua `Api.kt` (cache trên máy, có bản dự phòng đóng gói), nên mất mạng vẫn mở được nội dung đã có. Chi tiết kiểm ở vòng 3 (AUDIT_REPORT.md).
