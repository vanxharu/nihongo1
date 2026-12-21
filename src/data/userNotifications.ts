// Thông báo trong app (chuông ở đầu trang), kiểu Facebook. Hiện chỉ có loại "trả lời bình luận".
export type UserNotification = {
  id: string;
  type: 'comment_reply';
  annId: string;
  annTitle: string;
  commentId: string;
  fromName: string;
  fromAvatar?: string;
  fromAdmin?: boolean;
  text: string;
  at: number;
  read: boolean;
};

/** Đường dẫn mở đúng bài + bình luận khi bấm thông báo. */
export const notificationPath = (n: Pick<UserNotification, 'annId' | 'commentId'>) =>
  `/?thongbao=${encodeURIComponent(n.annId)}&binhluan=${encodeURIComponent(n.commentId)}`;
