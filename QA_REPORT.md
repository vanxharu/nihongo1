# QA_REPORT — nihongo1

Ngày: 05/12/2026 · Nhánh: `qa/round-1`

## Tổng quan

- **3 vòng kiểm thử:**
  - Chức năng và giao diện.
  - Luồng học và dữ liệu.
  - API, bảo mật và hiệu năng.
- **Môi trường:**
  - Bản build production chạy cục bộ, tạm bỏ cổng đăng nhập để vào được mọi trang.
  - Trình duyệt Chrome headless (puppeteer) chạy kịch bản tự động.
  - Gọi thử API trên bản cục bộ và bản thật nihongojlpt.vercel.app (chỉ gọi GET).
- **Test tự động:**
  - Trước khi sửa: 135/135 pass.
  - Sau khi sửa: 137/137 pass, gồm 2 file test mới.
- **Typecheck `tsc --noEmit`:** sạch.
- **Build:** thành công.

| Hạng mục kiểm tra | Cách làm | Kết quả |
|---|---|---|
| 38 route × 3 khung (1280 / 820 / 390 px) | crawl: lỗi JS, console, màn hình lỗi, tràn ngang | Không lỗi |
| Bấm thử mọi nút trên 25 trang | monkey test: click từng nút, bắt lỗi JS/console | 1 lỗi (#5) |
| Chữ "NaN / undefined / null" lọt ra giao diện (34 trang) | quét nội dung chữ | Không có |
| Độ tương phản chữ, chế độ sáng và tối | quét tỉ lệ tương phản rồi xem ảnh chụp | 2 lỗi thật (#4), còn lại là báo nhầm do nền gradient |
| Trắc nghiệm từ vựng 13 câu | chạy phím 1–4 và Space | Chấm đúng, đáp án đúng luôn có trong 4 lựa chọn |
| Luyện gõ romaji | gõ watashi, desu, san | Đổi sang kana và chấm đúng |
| Đề N4 07/2026, 57 câu | chọn hết đáp án 1 rồi nộp bài | Máy chấm 15/57, khớp với đáp án trong dữ liệu (15 câu có đáp án 1) |
| Ngưỡng đỗ JLPT | đọc code | Đúng mốc chính thức: N1 100, N2 90, N3 95, N4 90, N5 80, có điểm liệt từng phần |
| 10 câu sắp xếp ★ (mẫu んです) | kiểm thủ công | Đáp án ★ khớp với thứ tự đúng |
| Dữ liệu từ vựng N5 / N4 / N3 (3.722 từ) | script kiểm tra | Không trùng id, không thiếu trường. Cặp はやい trùng là 2 nghĩa khác nhau (早い / 速い), hợp lệ |
| API: 120 route với dữ liệu xấu, không token | gọi thử | Không có lỗi 500 do đầu vào |
| Quyền admin | đọc code + gọi thử | Mọi route ghi admin đều có `requireAuth` + `requireAdmin`; bản thật trả 401 khi không đăng nhập |
| Route AI tốn tiền | đọc code | Khách bị chặn; người dùng giới hạn 40 lượt/phút |
| XSS | đọc code | 2 chỗ `dangerouslySetInnerHTML` đều đi qua `sanitizeRubyHtml` |
| Rò rỉ bộ nhớ | quét `setInterval` và event listener | Đều được dọn khi component tháo ra |
| Tốc độ tải (bản thật) | đo bằng Chrome | First Contentful Paint 0,5–1,1 giây; trang đăng nhập 718 KB |

## Lỗi đã phát hiện và đã sửa

| # | Mức độ | Lỗi | Nguyên nhân | Cách sửa | File |
|---|---|---|---|---|---|
| 1 | **Cao** | Thi đề PDF luôn báo "Đã chấm: 85% (ĐẠT)" và lưu điểm 85% vào lịch sử, dù chưa có câu nào được chấm | Điểm 85 bị gán cứng sau bước AI nhận xét ghi chú; đề PDF không có đáp án | Bỏ điểm giả. Không lưu vào lịch sử, không báo "đạt". Nhãn đổi thành "Đã nhận xét ghi chú" | `src/components/PdfExamBookletViewer.tsx` |
| 2 | Trung bình | Lịch sử thi: bài làm từ nhiều ngày trước vẫn nằm dưới nhóm "Hôm nay" | Nhãn nhóm được lưu cố định lúc nộp bài, và điều kiện luôn đúng nên nhãn luôn là "Hôm nay" | Tính nhóm từ ngày làm bài mỗi lần hiển thị: Hôm nay / Hôm qua / Ngày dd/mm. Dữ liệu hỏng (không phải mảng) không còn làm vỡ trang | `src/utils/examHistoryStorage.ts`, test `tests/examHistory.test.ts` |
| 3 | Trung bình | Nhãn từ loại sai: はい ghi "イ形" (tính từ đuôi i), です và さん ghi "名" (danh từ) | Từ vựng N5 và N3 không có dữ liệu từ loại, code tự đoán: từ nào kết thúc bằng い thì cho là tính từ đuôi i. Đã thử gán bằng kuromoji nhưng sai nhiều với từ viết bằng hiragana (かれ → động từ, ぎんこう → phó từ) nên bỏ cách này | Chỉ hiện nhãn khi dữ liệu có sẵn (N4 có đủ 894 từ); không đoán | `src/components/VocabListItemCard.tsx` |
| 4 | Thấp | Chế độ tối, trang Shadowing: nút "Mọi cấp độ" chữ trắng trên nền vàng (tương phản 1,8); nhãn "LUYỆN NGHE / DICTATION" khó đọc | Màu cố định, không theo bảng màu của theme | Dùng `--ui-on-primary` và màu chính làm đậm | `src/components/shadowing/shadowingLibrary.css` |
| 5 | Thấp | Từ điển: khi chưa đăng nhập hoặc bấm quá nhanh, báo "lỗi kết nối hoặc máy chủ bận" | Mọi mã lỗi đều hiện cùng một câu | Lỗi 401 / 429 hiện đúng lý do máy chủ trả về | `src/components/DictionaryLookup.tsx` |
| 6 | Thấp | Gõ romaji: "ti" ra てぃ, "di" ra でぃ; gõ "kan'i" không ra かんい | Bảng chuyển khác quy tắc của bộ gõ tiếng Nhật (IME) | ti → ち, di → ぢ (thi / dhi vẫn ra てぃ / でぃ); n' → ん | `src/utils/romajiInput.ts`, test `tests/romajiInput.test.ts` |
| 7 | Thấp | Đề N4 07/2026: 市前田町 có furigana "しまえたまち" | Lỗi khi nhận dạng chữ (OCR) từ đề gốc | Tách thành 市 (し) + 前田町 (まえだまち) | `src/data/n4QuestionContent.json` |
| 8 | Thấp | 7 nút chỉ có biểu tượng và ô chọn không có tên cho trình đọc màn hình (sổ tay, luyện viết, hội thoại) | Thiếu `aria-label` | Thêm tên | `NotebookManager.tsx`, `HandwritingPractice.tsx`, `Kaiwa.tsx` |

## Chưa sửa, ghi lại để quyết định sau

- **Từ vựng N5 và N3 chưa có từ loại.** Cần nguồn dữ liệu đáng tin, ví dụ sách gốc; đoán tự động sai quá nhiều.
- **Trang đăng nhập tải cả phần app (khoảng 718 KB).** Nếu tách App thành phần tải sau, trang đăng nhập nhẹ hơn nhưng người đã đăng nhập phải chờ thêm một lượt tải. Chưa đổi.
- **`/api/vocabularies` trả 3,4 MB** (477 KB sau nén, có cache CDN). Có thể lọc theo cấp độ ở máy chủ để nhẹ hơn.
- **Popup "Cài lên máy tính Windows" hiện cả trên Linux / ChromeOS.** Máy không nhận ra hệ điều hành thì mặc định là Windows. Trên điện thoại thật vẫn hiện đúng hướng dẫn Android / iOS.
- **Gõ "konnichiwa" ra こんいちわ.** Cách này giống bộ gõ của Microsoft (phải gõ "konnnichiwa"). Có thể nới cho người học nếu muốn.

## Chưa kiểm thử được

- **Mọi luồng cần đăng nhập thật** (lưu tiến độ lên Firestore, đồng bộ, bảng xếp hạng của chính mình, trang admin với dữ liệu thật): không có tài khoản thử nên chỉ kiểm qua code và giao diện với dữ liệu giả lập.
- **Các tính năng AI** (chấm viết tay, hội thoại, giải thích): bản cục bộ không có key, còn bản thật yêu cầu đăng nhập.
- **Nghe hiểu có file âm thanh, ghi âm giọng nói, ứng dụng Android:** cần thiết bị thật.
