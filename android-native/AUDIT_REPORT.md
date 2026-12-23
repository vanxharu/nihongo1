# Báo cáo đối chiếu app Android native với web

- Thời gian: 22/12 22:16 → 23/12 ~06:50 (giờ Việt Nam). Tạm dừng 04:09–06:07 vì hết hạn mức sử dụng.
- Số vòng: 7 vòng rà theo màn hình, rồi thêm một vòng rà các thành phần dùng chung của web (thông báo nổi, chat admin, bảo trì, liên kết từ).
- Nhánh: `android/web-parity`, 124 commit, đã push. Phiên bản: 26.12.23.01.
- Chi tiết từng màn hình: WEB_PARITY.md. Nhật ký từng vòng: AUDIT_STATE.md.

## Màn hình khớp web: 26 / 28
- Khớp: Đăng nhập, Trang chủ, Ngữ pháp, Từ vựng, Kanji, Kính ngữ, Nghe chép, Luyện dịch, Đề thi JLPT, Đọc hiểu, Chat AI, Kaiwa, Sổ tay, Thành tích, Xếp hạng, Từ điển, Luyện viết, Sách, Cá nhân, Tài khoản, VIP / Nạp tiền, Giới thiệu, Cửa hàng, Bảo trì, Thông báo nổi cộng đồng, Chat với admin.
- Chưa khớp hết:
  - Shadowing: chưa có "Soạn phụ đề". Phần này ghi vào database thật, cần người duyệt.
  - Quản trị: nhập Excel, đề, kanji, xem trước mail HTML, tạo giọng đọc vẫn làm trên web (cần file trên máy tính).
- Chỉ app có, giữ lại: Trò chơi (4 game), widget từ vựng, thông báo hằng ngày.

## Khác web vì Android (có lý do)
Xem WEB_PARITY.md mục 4. Các điểm chính:
- Không có phím tắt bàn phím.
- Nút chat admin ẩn khi bàn phím mở.
- Gọi thoại dùng màn nhận giọng của Android.
- Mua VIP bằng ví phải bấm hai lần.
- "Chi tiết Kanji" mở tab Kanji.
- Karaoke ước lượng thời gian theo ô chữ.
- Kho tra từ đề thi không có VOCABULARY_DATA.
- Khách chưa đăng nhập chỉ thấy màn bảo trì sau khi đăng nhập.

## Lỗi đã sửa (không chép lỗi web)
- App bị dừng trên Android 7 do phép tính ngày java.time (dd3549ce).
- SRS không bao giờ đến hạn vì đọc sai ngày ISO không có mili giây (88b548a9).
- SRS đề thi tính câu bỏ trống là sai (a4b9dc6b).
- Thứ tự thẻ Tango bị trộn lại khi xoay màn hình (a3bb7d96).
- Lỗi của web không chép sang app:
  - Sắp xếp ★ 3 từ không chấm được (84067dde).
  - Ô "Ghim" không có nút ghim.
  - Nút Từ điển báo "Đã lưu!" trước khi lưu.
  - EXP luyện dịch được cộng nhiều lần.
  - Danh sách đầy đủ ở WEB_PARITY.md mục 5.

## Còn lại
- P1:
  - Soạn phụ đề Shadowing (Chờ duyệt).
  - Đề thi chưa có "In đề".
- P2:
  - Một số nhãn Quản trị còn khác web.
  - Karaoke chưa dùng mốc đo từng từ.
  - Nút Thích trong cửa sổ Thông báo mới chỉ bật/tắt.
- P3: biểu tượng góc huy hiệu dùng emoji.

## Chờ duyệt
- Merge vào main: nhánh có đổi file ngoài android-native (android/overlay words.json, build-words.ts), nên chưa tự merge PR #200. Cần Văn duyệt.
- Soạn phụ đề Shadowing: ghi vào database thật.

## Chưa kiểm được
- Chưa chạy trên máy thật. Đã kiểm bằng ảnh chụp Paparazzi, unit test và lint.
- Chưa so bằng ảnh các màn tải dữ liệu từ server: Nạp tiền, Chat với admin (chỉ hiện khi server bật Telegram).
- Chưa ghi thử dữ liệu lên server thật: gợi ý, mua, gửi chat admin.
