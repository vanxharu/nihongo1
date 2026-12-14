import type { Pose, Tone } from './announcements';

// 10 mẫu thông báo soạn sẵn. Admin chọn một mẫu, sửa chữ rồi đăng.
// {{khoá|dự phòng}} được tự điền bằng số liệu thật (xem announcementFill.ts); còn [ngoặc vuông] thì admin sửa tay.
// Cú pháp nội dung giống mail: dòng trống = đoạn mới, **chữ đậm**, dòng bắt đầu "- " = gạch đầu dòng.
export type AnnouncementTemplate = {
  id: string; name: string; pose: Pose; kicker: string; tone: Tone; emoji: string;
  title: string; body: string; linkUrl?: string; linkLabel?: string; pinned?: boolean;
  /** Chọn bảng xếp hạng tuần / tháng để điền top 3. */
  board?: boolean;
  /** Đăng mẫu này thì bật giảm giá VIP thật (một lần: theo % và hạn nhập; lịch định kỳ: theo lịch). */
  sale?: boolean;
  /** Mặc định tick "Gửi mail cho học viên" khi đăng. */
  mail?: boolean;
  /** Mặc định tick "Tự kết thúc lúc…" (bỏ ghim, tắt cửa sổ khi qua giờ). */
  ends?: boolean;
  /** Đăng mẫu này thì bật chế độ bảo trì thật (học viên thấy màn hình bảo trì trong khung giờ đã chọn). */
  maintenance?: boolean;
  /** Đăng mẫu này thì tạo thử thách thật (học viên thấy tiến độ, hoàn thành nhận khung + huy hiệu). */
  challenge?: boolean;
};

export const ANNOUNCEMENT_TEMPLATES: AnnouncementTemplate[] = [
  {
    id: 'feature', name: 'Tính năng mới', pose: 'hero', kicker: 'TÍNH NĂNG MỚI', tone: 'ink', emoji: '✨',
    title: 'Poko vừa mở khoá một tính năng mới!',
    body: 'Mới nhất trong app: **{{feature|[tên tính năng]}}**.\n\n- [Điểm hay thứ nhất]\n- [Điểm hay thứ hai]\n- [Điểm hay thứ ba]\n\nVào thử rồi kể Poko nghe cảm nhận ở phần bình luận nhé!',
    linkUrl: '/', linkLabel: 'Thử ngay', mail: true,
  },
  {
    id: 'sale', name: 'Khuyến mãi VIP', pose: 'fish', kicker: 'ƯU ĐÃI', tone: 'red', emoji: '🏷️',
    title: 'Giảm {{percent|[30]}}% tất cả gói VIP, chỉ đến {{sale_end_day|[ngày]}}!',
    body: 'Poko vừa câu được một con cá to: **giảm {{percent|[30]}}%** cho mọi gói VIP.\n\n{{sale_prices|- Mở khoá đề thi JLPT, Shadowing, Kaiwa AI}}\n- Ưu đãi kết thúc lúc **{{sale_until|[giờ, ngày]}}**\n- Nhập thêm mã **{{coupon|}}**: {{coupon_offer|}}\n\nHết giờ là giá về như cũ, đừng để Poko ăn mất con cá này.',
    linkUrl: '/nang-cap', linkLabel: 'Nâng cấp VIP', pinned: true, sale: true, mail: true,
  },
  {
    id: 'maintenance', name: 'Bảo trì hệ thống', pose: 'flat', kicker: 'BẢO TRÌ', tone: 'yellow', emoji: '🛠️',
    title: 'App bảo trì lúc {{maint_start|[giờ]}} ngày {{maint_day|[ngày]}}',
    body: 'Poko cần nằm nghỉ một chút để nâng cấp máy chủ.\n\n- Thời gian: **{{maint_start|[giờ bắt đầu]}} – {{maint_end|[giờ kết thúc]}}**, ngày {{maint_day|[ngày]}}\n- Trong lúc này app tạm đóng, Poko sẽ mở lại ngay khi xong\n\nBạn ôn bài trước giờ bảo trì nhé. Xin lỗi vì sự bất tiện!',
    pinned: true, mail: true, ends: true, maintenance: true,
  },
  {
    id: 'event', name: 'Sự kiện / thử thách', pose: 'ikuzo', kicker: 'SỰ KIỆN', tone: 'red', emoji: '🏆',
    title: 'Thử thách mới: {{challenge_goal|[học 7 ngày liên tiếp]}}!',
    body: 'Từ **{{event_start|[ngày bắt đầu]}}** đến **{{event_end|[ngày kết thúc]}}**, {{challenge_goal|[học 7 ngày liên tiếp]}} để hoàn thành thử thách.\n\n- Phần thưởng: **{{challenge_reward|[phần thưởng]}}**\n- Tiến độ của bạn hiện ở trang chủ, mục Thử thách\n\nBình luận "Ikuzo!" để Poko biết bạn tham gia nhé.',
    linkUrl: '/', linkLabel: 'Xem tiến độ', pinned: true, mail: true, ends: true, challenge: true,
  },
  {
    id: 'tip', name: 'Mẹo học', pose: 'reading', kicker: 'MẸO HỌC', tone: 'ink', emoji: '💡',
    title: 'Mẹo nhớ từ vựng lâu hơn gấp đôi',
    body: 'Poko vừa đọc được một mẹo hay:\n\n- **Ôn đúng lúc sắp quên**: làm thẻ đến hạn mỗi ngày thay vì học dồn\n- **Đặt câu với từ mới**: nhớ theo ngữ cảnh lâu hơn nhớ nghĩa trơn\n- **Đọc to lên**: vừa nhớ mặt chữ vừa nhớ cách đọc\n\nBạn có mẹo nào hay hơn? Chia sẻ ở bình luận nhé!',
    linkUrl: '/tango', linkLabel: 'Ôn từ vựng',
  },
  {
    id: 'holiday', name: 'Chúc mừng ngày lễ', pose: 'yatta', kicker: 'CHÚC MỪNG', tone: 'red', emoji: '🎉',
    title: 'Chúc mừng {{holiday|[ngày lễ]}}! 🎊',
    ends: true,
    body: 'Cả nhà PokoNihongo chúc bạn một dịp {{holiday|[ngày lễ]}} thật vui và nhiều sức khoẻ.\n\nNghỉ lễ vẫn nhớ ôn vài thẻ cho chuỗi không đứt nhé. Poko vẫn ở đây chờ bạn!\n\n**{{holiday_greet|明けましておめでとうございます！}}**',
  },
  {
    id: 'jlpt', name: 'Nhắc lịch thi JLPT', pose: 'ganbaru', kicker: 'JLPT', tone: 'ink', emoji: '📝',
    title: 'Còn {{jlpt_days|[30]}} ngày nữa là thi JLPT!',
    body: 'Kỳ thi JLPT ngày **{{jlpt_date|[ngày thi]}}** đang đến gần.\n\n- Mỗi ngày làm 1 đề luyện thi để quen áp lực thời gian\n- Ôn lại ngữ pháp và kanji hay sai\n- Ngủ đủ giấc trước ngày thi\n\nがんばって！Poko tin bạn làm được.',
    linkUrl: '/jlpt', linkLabel: 'Luyện đề ngay', mail: true, ends: true,
  },
  {
    id: 'fixed', name: 'Đã sửa lỗi', pose: 'back', kicker: 'ĐÃ SỬA LỖI', tone: 'soft', emoji: '🔧',
    title: 'Lỗi [tên lỗi] đã được sửa',
    body: 'Cảm ơn các bạn đã báo lỗi cho Poko!\n\n- **Lỗi:** [mô tả ngắn]\n- **Đã sửa lúc:** {{now|[giờ, ngày]}}\n\nNếu bạn vẫn gặp lỗi, tải lại trang hoặc nhắn admin qua nút chat góc màn hình nhé.',
  },
  {
    id: 'honor', name: 'Vinh danh học viên', pose: 'music', kicker: 'VINH DANH', tone: 'yellow', emoji: '🌟',
    title: 'Chúc mừng top học viên {{ky|tuần này}}!',
    body: 'Poko xin vỗ cánh chúc mừng những bạn chăm nhất {{ky|tuần này}}:\n\n{{top_list|- 🥇 **[Tên]** – [điểm] EXP\n- 🥈 **[Tên]** – [điểm] EXP\n- 🥉 **[Tên]** – [điểm] EXP}}\n\n{{ky_next|Tuần sau}} có tên bạn không? Bắt đầu từ hôm nay nhé!',
    linkUrl: '/xep-hang', linkLabel: 'Xem bảng xếp hạng', board: true,
  },
  {
    id: 'feedback', name: 'Xin góp ý', pose: 'question', kicker: 'GÓP Ý', tone: 'soft', emoji: '💬',
    title: 'Bạn muốn Poko làm thêm gì?',
    body: 'Poko đang lên kế hoạch cho tháng tới và muốn nghe ý bạn.\n\n- Bạn thích nhất phần nào của app?\n- Phần nào còn khó dùng?\n- Bạn mong có thêm tính năng gì?\n\nTrả lời ngay ở phần bình luận, Poko đọc hết từng cái!',
  },
];
