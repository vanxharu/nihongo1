# Báo cáo vòng cải tiến 3 (23/12, 13:32 → 16:40 giờ VN, có quãng ngắt 14:07–16:02)

- Nhánh `android/improve-3`, PR #210 (bản nháp). Phiên bản v26.12.23.04. Chưa gộp: gộp vào main là mọi máy được mời cập nhật, nên chờ Văn duyệt.
- Kiểm tra cuối (16:35): testReleaseUnitTest 241 test, 0 lỗi; lintRelease 0 lỗi (55 cảnh báo); assembleRelease đạt. Nhật ký từng commit: AUDIT_STATE.md.

## Góp ý của Văn từ điện thoại
- Chữ furigana "nhảy lên xuống": chữ không có cách đọc đứng cao hơn chữ Hán có furigana, ở mọi màn. Sửa ở RubyText 3222d065.
- "Đặt lại quá nguy hiểm": thành dòng chữ nhỏ, hộp xác nhận bắt gõ DAT LAI; trang Cá nhân chừa chỗ cho nút chat e6ebcdf0.
- Đổi mật khẩu, Thành tựu mở trang tổng lẫn mục khác: nay Đổi mật khẩu, Tiến độ học, Thành tựu là ba màn riêng e6ebcdf0.
- Nhãn "Shadowing" ở thanh dưới bị cắt khi cỡ chữ hệ thống lớn 971cc6df.

## Đã làm
- Shadowing: xác nhận video chạy trên máy ảo CI (có DOM storage thì "ready", tắt thì lỗi -1). Chép chính tả, tab chế độ, chip tốc độ, thư viện theo web.
- Theo web: Thẻ từ (mặt ví dụ dạng điền chỗ trống, thanh điều khiển), Cram, Điền từ, Ghép câu, Viết Hán, Dịch câu, Sổ tay, Đọc hiểu, Chia từ, danh sách Đề thi, hồ sơ Tài khoản, VIP, Kính ngữ, Trợ lý kính ngữ.
- Bỏ nút/ô/chip kiểu Material ở: Thành tựu, Lý thuyết, Luyện viết, Bảng tin, Đề thi (thanh câu, lịch sử, kết quả, nộp bài, thẻ nhớ), Sổ tay, Tango, Giới thiệu bạn bè, Xếp hạng, Phân tích Shadowing, Luyện dịch ngữ pháp, Cắt ảnh, Giấy đề N4, Kaiwa, Từ vựng, Quản trị (42 chip, 9 ô).
- Bộ thành phần dùng chung WebUi.kt (WebButton/WebChip/WebField/WebCard/WebSearch/WebTabs/WebEmpty). Nút web xuống tối đa 2 dòng thay vì bị cắt.

## Còn khác web, có lý do
- Nhãn thanh dưới giới hạn phóng chữ 1.15× (web không có cỡ chữ hệ thống).
- Ba màn riêng ở Cá nhân và hộp gõ DAT LAI: Văn yêu cầu trực tiếp.

## Còn để lại
- Ô có nhãn nổi ở Quản trị, Trò chơi (riêng app), AlertDialog, ô bình luận Bảng tin, ô gõ kana (cần nút Done) vẫn kiểu Material.
- Video Shadowing và các sửa trên chưa thử trên máy thật.

---

# Báo cáo đối chiếu app Android native với web — đợt 2

- Thời gian: 23/12 08:37 → 11:37 (giờ Việt Nam), 3 giờ, 8 vòng.
- Nhánh: `android/web-parity`, tách lại từ main @ 30ad1bf4 (đợt 1 đã gộp). Không push, không phát hành. Mã lưu bằng git bundle: `/mnt/project-files/nihongo1/android-native/web-parity-2/web-parity-2.bundle` (các commit sau origin/main).
- Chi tiết từng màn hình: WEB_PARITY.md. Nhật ký từng vòng: AUDIT_STATE.md.
- Kiểm tra cuối đợt (11:09, sau clean): assembleDebug, assembleRelease đạt; lintRelease 0 lỗi (52 cảnh báo); testReleaseUnitTest 229 test, 0 lỗi.

## Màn hình khớp web: 27 / 28
- Khớp: Đăng nhập, Trang chủ, Ngữ pháp, Từ vựng, Kanji, Kính ngữ, Shadowing, Nghe chép, Luyện dịch, Đề thi JLPT, Đọc hiểu, Chat AI, Kaiwa, Sổ tay, Thành tích, Xếp hạng, Từ điển, Luyện viết, Sách, Cá nhân, Tài khoản, VIP / Nạp tiền, Giới thiệu, Cửa hàng, Bảo trì, Thông báo nổi cộng đồng, Chat với admin.
- Chưa khớp hết: Quản trị. Nhập Excel, nhập đề, nhập kanji và tạo giọng đọc vẫn làm trên web, vì cần file trên máy tính.
- Chỉ app có, giữ lại: Trò chơi (4 game), widget từ vựng, thông báo hằng ngày.

## Đã làm trong đợt 2
- Việc còn lại từ đợt 1: In đề (đề, phiếu tô, đáp án) 041c75c4; giữ nút Thích để thả cảm xúc d53a3268; karaoke theo mốc đo từng từ 0ca7077e; huy hiệu vẽ ảnh thay emoji 80fdbef2; Soạn phụ đề Shadowing 3f994e3e và "Sửa phụ đề" của Quản trị 3e680d51; xem trước mail mẫu 7664b192; thông báo Bảo trì / Sự kiện bật được bảo trì hoặc tạo thử thách 8d98b01c.
- Giờ làm đề theo chuẩn JLPT từng phần 425ab80b. Máy tính bảng, nút hiện mật khẩu 4195b2a9. Tên đọc cho TalkBack 6af72546, 374717d3.
- Giao diện như web: Chi tiết Kanji 89601f17; thẻ danh sách từ b18bf130 và Kanji 9023bc96; chữ báo lỗi đăng nhập 25667742; Chat AI hiện chữ dần + nút Dừng a087e471; sân khấu karaoke 1f86134c; karaoke tô dần trong một chữ 7753f786; Nghe chép 807f4ac8; bộ lọc Đề thi e07ac853; thanh chế độ Từ vựng 71e8a7ec.
- Từ vựng: Trắc nghiệm hiện đáp án ngay trong thẻ câu hỏi, lưới 2×2, 50/50 gạch mờ thay vì ẩn d4d8983a; Đọc hiểu theo khối dokkai của web ad4d5e4c.
- Shadowing lấy phụ đề theo đúng thứ tự của web, mở được khi mất mạng 92988552. Trình phát báo lỗi như web b3e34cd7.
- Màu thật của web (vòng 7–8): web luôn bật giao diện và tô lại các lớp màu Tailwind gốc bằng màu giao diện. App trước đây chép màu gốc nên lệch. Đã sửa ở Từ vựng, Chi tiết Kanji, Liên kết từ, Soạn phụ đề, Chat AI, Chat với admin, Luyện viết, Đề thi, Trang chủ, Ngữ pháp, Chia từ, Lưu vào Sổ tay, Từ điển, thông báo cộng đồng (6227e883 … d1528269).

## Lỗi đã sửa
- Video Shadowing đứng màn hình đen, không tải (Văn báo 23/12): bật DOM storage cho trình phát YouTube, thêm origin như web, báo "Video tải quá lâu" kèm nút ↻ sau 20 giây 8f888662. Chưa thử trên máy thật.
- Thanh nút đề thi bị cắt khi chữ lớn trên máy nhỏ e1e05f31.
- Bảng xếp hạng báo "chưa có ai" khi đang tải 34affcb9.
- In đề và xem trước mail giữ bộ nhớ sau khi đóng f3b07499, 88461afa.
- Soạn phụ đề sửa nhầm dòng khi phụ đề gốc chưa xếp theo giờ d2db3358.
- Trợ giúp bài đọc: câu tô vàng bị chữ sáng trên nền vàng ở giao diện tối e39fcc9d.
- Lỗi web không chép sang app (chi tiết ở WEB_PARITY.md mục 5): tab "Chia từ" của Kanji luôn trống; mực đen trên khung vẽ ở giao diện tối; chữ màn chúc mừng chuỗi ngày mất ở giao diện sáng; Chi tiết Kanji ghi 8 nét khi không biết số nét.

## Còn khác web, có lý do
Xem WEB_PARITY.md mục 4. Chính: không có phím tắt bàn phím; Soạn phụ đề dán SRT/VTT thay cho chọn file; In đề qua hộp in của Android; Chi tiết Kanji mở thẻ trong app; trình phát Shadowing báo khi tải quá lâu (web để "Đang tải video…").

## Còn lại
- P1: chưa xác nhận lỗi video Shadowing đã hết trên máy thật.
- P2: còn nút và ô nhập kiểu Material ở một số màn (Quản trị, Sổ tay, Luyện dịch, Đọc hiểu bài dài, nút "Nghe từ / Nghe câu" ở Lật thẻ). Đọc hiểu Từ vựng chưa có furigana trong câu. Một số màn có thể còn màu gốc chưa theo giao diện (Quản trị, giấy đề N4).
- P3: nút dấu nhấn âm và chấm tuỳ chọn Từ vựng dùng màu gần đúng (sky-400 thay sky-500).

## Chờ duyệt
- Push nhánh và build APK 26.12.23.02 qua CI, nhất là để Văn thử bản sửa video Shadowing.
- Soạn phụ đề và "Sửa phụ đề" ghi vào database thật: chưa thử lưu lên server.

## Chưa kiểm được
- Chưa chạy trên máy thật. Đã kiểm bằng ảnh Paparazzi, unit test và lint.
- Chưa so bằng ảnh với web: các trang web cần đăng nhập.
- Không vào được YouTube từ sandbox, nên chưa thử trình phát Shadowing.
- Bảng tuỳ chọn chế độ Từ vựng, hộp quy tắc Chia từ chưa có ảnh chụp.
