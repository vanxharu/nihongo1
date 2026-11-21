# Lời giải đề N4 — vì sao đúng / vì sao từng phương án sai

Mỗi câu: `e` = giải thích chung (nghĩa câu, điểm ngữ pháp/từ vựng), `o` = lý do cho TỪNG phương án,
phương án đúng bắt đầu bằng "Đúng:", phương án sai bằng "Sai:". Câu ★ ghi vị trí từng mảnh.
Câu có tranh / chữ Hán dạng ảnh: mở ảnh xem rồi mới viết (không đoán).

- Đề tương tác → `src/data/examExplanations.json` (gắn vào đề qua withExplanations)
- 13 đề giấy → `public/exam-explanations/<examId>.json` (tải khi nộp bài)

Làm tiếp: `npx tsx scripts/exam-explanations-todo.ts 30 [examId]` → viết JSONL `{"id","e","o"}` →
`npx tsx scripts/exam-explanations-import.ts file.jsonl` (kiểm tra mã câu, số phương án, đúng/sai).

## Đã xong
- Trước đó: đề mẫu chính thức (30) + đề mẫu 2018 (98)
- 2026-11-21: đề mẫu chính thức 2012 (97/97). Tổng 225/1850.

## Tiếp theo (theo thứ tự todo)
jlptdaily ngữ pháp 67 → ozaq N4 (từ vựng 188, ngữ pháp 73, đọc 21, nghe 28) → JLPTSuccess (đọc 26, nghe 28)
→ 13 đề giấy (1.194 câu).
- Đề giấy phần nghe: nội dung câu chỉ là ảnh + "Lựa chọn 1"; lời thoại ở public/exams/n4-papers/<đề>/script.pdf → trích bằng pdftotext.
- n4-paper-2018 là bản giấy của đề mẫu 2018 (linkedInteractiveId) → có thể dùng lại lời giải đã có.
- JLPTSuccess nghe có ~20 câu tự sinh lỗi (n4.listen.021…: 「あさっては とても いいです」, phương án tiếng Anh) → nên xoá thay vì viết lời giải.


## Cập nhật 2026-11-21 (đợt 2)
- Đã xong toàn bộ đề tương tác: jlptdaily grammar, ozaq vocab1–4, grammar1–2, reading, listening, jlptsuccess reading/listening (646/1840).
- Đã xóa 10 câu nghe hỏng n4.listen.021–030 khỏi jlptSuccessN4.json.
- Còn lại: 13 đề giấy (public/exam-explanations/<examId>.json). Bắt đầu với n4-paper-2018 (dùng lại lời giải của jlpt_n4_official_sample_2018).

## Cập nhật 2026-11-21 (đợt 3)
- n4-paper-2018: 97/98 (dùng lại lời giải bản tương tác, đổi thứ tự phương án theo bản giấy). Thiếu choukai-4-1 vì đáp án bản giấy (3) khác bản ghi tự động (1) – cần nghe lại audio.
- n4-paper-2010: xong 70 câu chữ/ngữ pháp/đọc. Bảng ở dokkai-6 xem ảnh public/exams/n4-questions/<file>.webp (đường dẫn trong n4QuestionContent.json → contextImages).
- Phần nghe của đề giấy: script.pdf chỉ có câu hỏi, KHÔNG có lời thoại (2021-07, 2021-12, 2025-12, 2026-07 còn trống hẳn). Máy không có tesseract tiếng Nhật. Muốn giải thích phần nghe cần bản ghi lời thoại (chép từ audio).
- Tiếp theo: phần chữ/ngữ pháp/đọc của 2012-12, 2013-07, 2013-12, 2014-07, 2021-07, 2021-12, 2024-07, 2025-07, 2025-12, 2026-07, ld-01.

## Cập nhật 2026-11-21 (đợt 4)
- Xong phần chữ/ngữ pháp/đọc: 2012-12, 2013-07, 2013-12, 2014-07, 2021-07, 2021-12.
- Sửa đáp án sai trong nguồn: 2021-07 文法 問題1-12 (電車がおくれている（のかもしれません）) – answer-key.pdf ghi 4, đúng là 1.
- Còn: 2024-07, 2025-07, 2025-12, 2026-07, ld-01 (+ phần nghe của mọi đề giấy).

## Cập nhật 2026-11-21 (đợt 5)
- Xong phần chữ/ngữ pháp/đọc của TẤT CẢ đề giấy (2024-07, 2025-07, 2025-12, 2026-07, ld-01). Tổng 1504/1840.
- Còn lại 336 câu: toàn bộ phần NGHE của 12 đề giấy (trừ 2018) + 2018 choukai-4-1. Cần bản ghi lời thoại.
