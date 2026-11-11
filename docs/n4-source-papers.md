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
- `src/components/exam/N4PaperPractice.tsx`: hiển thị trang đề bằng PDF.js, phát audio, tính giờ tùy chọn, phiếu đáp án và xem lại kết quả. Worker PDF được đóng gói cùng ứng dụng.
- Đề 2018 được nối với mục tương tác hiện có. Mặc định chỉ hiện một thẻ, có hai lựa chọn mở bản gốc hoặc làm dạng tương tác.
- Một số lựa chọn của bản tài liệu 2018 đã được sắp khác bản mẫu tương tác. Mỗi chế độ có bộ đáp án và tiến độ riêng; không áp dụng chỉ số đáp án của bản này cho bản khác.
- Tiến độ được lưu riêng theo bộ đề và phần đang luyện. Nộp bài lưu lịch sử một lần; mở lại lịch sử dùng chính bản đề gốc và không ghi đè lượt làm hiện tại.
- Kết quả là số câu đúng theo bảng đáp án nguồn. Lịch sử của chế độ này ghi `ĐÃ CHẤM`.

Thời gian luyện toàn bộ: tài liệu trước 2020 dùng 125 phút, từ 2021 dùng 115 phút; đề chưa có audio dùng thời lượng phần chữ/đọc. Tham khảo [thay đổi thời gian N4 của JLPT](https://www.jlpt.jp/sp/e/topics/202009091599642827.html). Luyện riêng ngữ pháp hoặc đọc hiểu là thời lượng luyện tập riêng, không phải khối thi kết hợp.

Kiểm tra: `npx tsx --test tests/n4PaperExams.test.ts` xác nhận đủ bộ đề, đáp án hợp lệ, tài liệu và audio có trên máy, chấm điểm, lưu tiến độ, giới hạn phần thiếu audio và khôi phục lịch sử.
