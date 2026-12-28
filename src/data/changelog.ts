// Nhật ký cập nhật app hiện ở trang chủ. Thêm mục mới lên ĐẦU danh sách khi ra tính năng / sửa lỗi học viên thấy được.
export type ChangeKind = 'new' | 'better' | 'fix';
export type ChangeEntry = { date: string; kind: ChangeKind; text: string; path?: string };

export const CHANGE_KIND: Record<ChangeKind, { label: string; color: string }> = {
  new: { label: 'Mới', color: '#e5383b' },
  better: { label: 'Cải tiến', color: '#262a4f' },
  fix: { label: 'Sửa lỗi', color: '#2a9d8f' },
};

export const CHANGELOG: ChangeEntry[] = [
  { date: '2026-12-28', kind: 'better', text: 'Web mượt hơn: trang Từ vựng mở lại nhanh, bấm Đã thuộc / Chưa thuộc phản hồi nhanh hơn, bớt hiệu ứng chạy ngầm', path: '/tango' },
  { date: '2026-12-25', kind: 'better', text: 'Màn lên cấp hoành tráng hơn: mỗi danh hiệu một màu và hiệu ứng riêng, mỗi level lời chúc khác nhau, cấp càng cao càng nhiều pháo hoa, sao, cực quang' },
  { date: '2026-12-25', kind: 'better', text: 'Màn streak: chuỗi càng dài hiệu ứng càng lớn, lửa đổi màu cam (7+ ngày), xanh (30+), tím (100+)' },
  { date: '2026-12-25', kind: 'better', text: 'Màn kết quả bài từ vựng: càng đúng nhiều càng rực rỡ, có sao, số % chạy lên lâu hơn', path: '/tango' },
  { date: '2026-12-25', kind: 'new', text: 'Màn chào mừng cho tài khoản mới, và màn "Mừng bạn trở lại" khi quay lại học sau khi đứt chuỗi' },
  { date: '2026-12-25', kind: 'new', text: 'Chat với admin có ảnh admin, hiện admin đang online hay online mấy phút trước' },
  { date: '2026-12-25', kind: 'fix', text: 'Bấm Enter gửi được tin cho admin khi đang ở chế độ Luyện gõ của trang Từ vựng', path: '/tango' },
  { date: '2026-12-25', kind: 'new', text: 'Từ vựng: học hết các thẻ của bài thì có màn chúc mừng kèm thống kê số thẻ đúng, chuỗi đúng và thời gian', path: '/tango' },
  { date: '2026-12-25', kind: 'better', text: 'Từ vựng: gõ sai hoặc chọn sai thì ở lại câu đó để làm lại hoặc bấm Gợi ý, chỉ tự chuyển khi đúng', path: '/tango' },
  { date: '2026-12-24', kind: 'new', text: 'Poko học cùng bạn: mừng khi đúng, động viên khi sai, chạm vào để nghe Poko nói tiếng Nhật (tắt được trong Cài đặt)', path: '/tango' },
  { date: '2026-12-23', kind: 'new', text: 'Màn mừng streak mới: Poko thắp lửa có âm thanh, mốc 7, 14, 30, 50, 100, 200, 365 ngày mừng lớn hơn; ngọn lửa ở trang chủ xám khi hôm nay chưa học' },
  { date: '2026-12-14', kind: 'new', text: 'Trả lời bình luận ở bảng tin, có chuông thông báo khi ai đó trả lời bạn', path: '/' },
  { date: '2026-12-14', kind: 'new', text: 'Trang chủ có lời chào, câu đố Poko mỗi ngày (trả lời đúng +10 EXP) và câu nói hay tiếng Nhật', path: '/' },
  { date: '2026-12-14', kind: 'new', text: 'Thử thách: xem tiến độ ở trang chủ, hoàn thành nhận khung avatar riêng và huy hiệu', path: '/' },
  { date: '2026-12-14', kind: 'better', text: 'Thưởng top bảng xếp hạng tuần/tháng đổi thành khung avatar riêng và huy hiệu (không còn cộng EXP hay ngày VIP)', path: '/xep-hang' },
  { date: '2026-12-14', kind: 'new', text: 'Màn chúc mừng toàn màn hình mỗi khi bạn lên level mới' },
  { date: '2026-12-14', kind: 'new', text: 'Bảng tin tự đăng vinh danh top học viên tuần/tháng và khuyến mãi định kỳ' },
  { date: '2026-12-13', kind: 'new', text: 'Trang chủ mới: bảng tin, nhật ký học của bạn và nhật ký cập nhật app' },
  { date: '2026-12-13', kind: 'better', text: 'Sổ tay từ vựng gộp phần "Của tôi" thành một trang hai tab', path: '/so-tay' },
  { date: '2026-12-13', kind: 'new', text: 'Đếm ngược đợt giảm giá VIP và số suất coupon còn lại', path: '/nang-cap' },
  { date: '2026-12-13', kind: 'better', text: 'Thanh bên có thanh tiến trình lên cấp' },
  { date: '2026-12-13', kind: 'new', text: 'Báo khi bạn lên top 1–3 hoặc bị người khác vượt trên bảng xếp hạng', path: '/xep-hang' },
  { date: '2026-12-13', kind: 'better', text: 'Furigana trong câu ví dụ hiện màu xanh dịu, dễ đọc hơn' },
  { date: '2026-12-13', kind: 'new', text: 'Thông báo có cảm xúc và bình luận, giao diện Poko mới' },
  { date: '2026-12-13', kind: 'new', text: 'Nút Gợi ý khi làm bài: loại 2 đáp án sai' },
  { date: '2026-12-13', kind: 'better', text: 'Gộp XP và EXP thành một số EXP duy nhất' },
  { date: '2026-12-13', kind: 'fix', text: 'Sửa lỗi "Trang học chưa tải được" sau mỗi lần cập nhật' },
  { date: '2026-12-13', kind: 'new', text: 'Tab Từ vựng liên kết sang Kanji, Ngữ pháp, Đọc hiểu, Nghe chép', path: '/tango' },
  { date: '2026-12-13', kind: 'new', text: 'Giới thiệu bạn bè: nhận hoa hồng 10%, bạn được giảm 10% VIP đầu', path: '/gioi-thieu' },
  { date: '2026-12-13', kind: 'new', text: 'Bảng xếp hạng tuần, tháng, tổng và chuỗi ngày, có thưởng top', path: '/xep-hang' },
  { date: '2026-12-13', kind: 'new', text: 'Mã giảm giá VIP và mã quà tặng', path: '/nang-cap' },
  { date: '2026-12-13', kind: 'new', text: 'Chat trực tiếp với admin ngay trên web (nút góc màn hình)' },
  { date: '2026-12-13', kind: 'new', text: 'Cửa hàng EXP và Yên, +EXP cho từng câu đúng' },
  { date: '2026-12-10', kind: 'better', text: 'Hồ sơ học tập thiết kế lại: thẻ tiến độ, tự lưu', path: '/tai-khoan' },
];
