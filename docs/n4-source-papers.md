# Bộ đề N4 theo tài liệu gốc

Nguồn do người dùng cung cấp: [thư mục tài liệu N4](https://drive.google.com/drive/folders/1hDn9tgaRBKcg6vm5It6_9xdbOQKYKXS8), mục `4. CÁC ĐỀ JLPT N4` → `N4_ĐỀ CÁC NĂM`.

Đề, bảng đáp án và lời thoại được giữ nguyên trong `public/exams/n4-papers/`. Audio được chuyển thành M4A/AAC mono để phát và tua trực tiếp trên web; các file nghe trong RAR đã được giải nén. Bộ N4-01 có thêm bản nghe bổ sung Mondai 4, câu 2.

| Tài liệu | Số câu trong nguồn | Audio |
| --- | ---: | --- |
| 2010–2011 | 97 | Có |
| 12/2012 | 97 | Có |
| 07/2013 | 98 | Có |
| 12/2013 | 98 | Có |
| 07/2014 | 98 | Có |
| 2018 | 98 | Có |
| 07/2021 | 85 | Có |
| 12/2021 | 85 | Có |
| 07/2024 | 85 | Có |
| 07/2025 | 85 | Có |
| 12/2025 | 85 | Có |
| 07/2026 | 85 | Chưa có trong nguồn |
| Luyện đề N4-01 | 98 | Có, kèm đoạn bổ sung |

Tổng cộng 1.194 câu có đáp án. Bộ 07/2026 hiện luyện và chấm 57 câu từ vựng, ngữ pháp, đọc hiểu; 28 câu nghe vẫn nằm trong đề gốc nhưng không đưa vào lượt chấm khi chưa có audio. Không tạo audio hoặc đáp án suy đoán để lấp phần còn thiếu.

## Hiển thị và chấm bài

- `src/data/n4PaperExams.json`: số câu, nhóm Mondai, đáp án theo bảng nguồn và trang đầu mỗi phần. Số câu đọc hiểu tiếp nối số câu ngữ pháp; phần nghe giữ riêng Mondai và số câu trong nhóm.
- `src/data/n4PaperExams.ts`: lọc danh sách, chấm số câu đúng, khôi phục tiến độ và nối với lịch sử. Đáp án trong chế độ đề gốc dùng số 1–4; lịch sử chung lưu chỉ số từ 0 và được chuyển đổi khi mở lại.
- `src/data/n4QuestionContent.json`: nội dung riêng của đủ 1.194 câu, các lựa chọn đúng thứ tự nguồn và trang nguồn. `promptBlocks`, `contextBlocks`, `optionRuns` chứa văn bản, furigana, chữ gạch chân và ô trống có dấu ★. Chỉ hình minh họa, sơ đồ và lưới bảng cần giữ bố cục mới dùng ảnh trong `public/exams/n4-questions/`.
- `src/components/exam/N4PaperPractice.tsx`: hiển thị một câu mỗi lần, lựa chọn bằng nút radio có nội dung, chuyển câu trước/sau hoặc qua bảng số câu, phát audio toàn đề, tính giờ tùy chọn và xem lại từng câu đúng/sai. Câu nghe chỉ có lựa chọn trong audio vẫn dùng số 1–3 như nguồn; audio chưa được cắt thành các track riêng. Văn bản tự xuống dòng theo màn hình. Có thể phóng to hình còn giữ lại hoặc mở trang PDF để đối chiếu.
- Đề 2018 được nối với mục tương tác hiện có. Mặc định chỉ hiện một thẻ, có hai lựa chọn làm bài trắc nghiệm từ tài liệu người dùng hoặc đề mẫu có giải thích hiện có.
- Một số lựa chọn của bản tài liệu 2018 đã được sắp khác bản mẫu tương tác. Mỗi chế độ có bộ đáp án và tiến độ riêng; không áp dụng chỉ số đáp án của bản này cho bản khác.
- Tiến độ và câu đang mở được lưu riêng theo bộ đề và phần đang luyện. Dữ liệu đã lưu ở giao diện PDF cũ được giữ lại, chuyển tới câu đầu của phần đã chọn. Nộp bài lưu lịch sử một lần; mở lại lịch sử dùng nội dung từng câu và không ghi đè lượt làm hiện tại.
- Kết quả là số câu đúng theo bảng đáp án nguồn. Lịch sử của chế độ này ghi `ĐÃ CHẤM`.

Thời gian luyện toàn bộ: tài liệu trước 2020 dùng 125 phút, từ 2021 dùng 115 phút; đề chưa có audio dùng thời lượng phần chữ/đọc. Tham khảo [thay đổi thời gian N4 của JLPT](https://www.jlpt.jp/sp/e/topics/202009091599642827.html). Luyện riêng ngữ pháp hoặc đọc hiểu là thời lượng luyện tập riêng, không phải khối thi kết hợp.

Kiểm tra: `npx tsx --test tests/n4PaperExams.test.ts tests/n4QuestionContent.test.ts` xác nhận đủ bộ đề/nội dung từng câu, đáp án hợp lệ, vùng ảnh và đoạn văn không thiếu, các trường hợp lựa chọn nhiều cột/số trong câu, tài liệu và audio có trên máy, chấm điểm, lưu câu đang làm, giới hạn phần thiếu audio và khôi phục lịch sử. Các khác biệt chữ ở lựa chọn gây nhiễu được giữ theo nguồn, bao gồm câu từ vựng 15 bản 2018 (誡 thay vì 誠 trong bản mẫu cũ).

`tests/n4QuestionView.test.ts` kiểm tra component hiển thị đúng một câu với lựa chọn thật, tiếp tục đúng câu đọc hiểu đã lưu, xem lại kết quả và giới hạn phần thiếu audio. Đây là kiểm tra render component, không thay thế kiểm tra thao tác trực tiếp trong trình duyệt.

Tạo lại nội dung từ PDF đã lưu trong repo: cài `PyMuPDF` và `Pillow` trong môi trường Python rồi chạy `python scripts/build-n4-question-content.py`. Báo cáo trung gian được ghi vào `.n4-question-work/` (không đưa lên Git). Công cụ dừng nếu thiếu câu hoặc không tách đủ lựa chọn; sau khi tạo cần chạy các kiểm tra trên và đối chiếu trực quan vùng ảnh, đặc biệt khi đổi PDF nguồn.

## Văn bản Nhật có định dạng

`src/components/exam/N4NativeText.tsx` dựng văn bản bằng JSX an toàn: `<ruby>/<rt>` cho furigana, `<u>` cho chữ gạch chân, bốn ô liên tiếp có vị trí ★ đúng theo nguồn. Các ô cùng nhóm giữ cùng dòng khi đủ chỗ trên điện thoại. Nội dung không dùng HTML nhập trực tiếp.

`scripts/n4_rich_text.py` đọc vị trí từng ký tự, đường gạch chân/ô trống, đường cơ sở chữ và chú âm từ PDF. Công cụ giữ riêng hình raster, hình vector và lưới bảng thực; không biến khung số câu hay các ô sắp xếp thành ảnh. Các trang chỉ có hình tham chiếu A/B/C vẫn được gắn với câu đọc hiểu. Báo cáo ruby trong `.n4-question-work/` phải không có chú âm chưa gắn, mỗi câu sắp xếp phải có đúng bốn ô và một ★, văn bản lựa chọn có ruby phải trùng với lựa chọn nguồn khi bỏ chú âm.

Kiểm tra thêm: `tests/n4QuestionView.test.ts` xác nhận câu thường không còn ảnh chữ, `<ruby>`/`<u>` thực, vị trí ★ và việc xem lại/lưu câu đang làm. Một lựa chọn thời gian ở câu nghe 6 bản 12/2025 được tách lại đúng: số ４ trong ６時４５分 là nội dung lựa chọn 3, không phải nhãn lựa chọn 4.
