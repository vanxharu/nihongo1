// Mẫu mail mặc định (Việt / Anh / Nhật). Admin sửa trong trang Quản trị → Mail; bản sửa lưu Firestore và đè lên mặc định.
// Cú pháp nội dung: dòng trống = đoạn mới, **chữ đậm**, dòng bắt đầu "- " = gạch đầu dòng, {bien} = tự điền.
export type Lang = 'vi' | 'en' | 'ja';
export const LANGS: { id: Lang; label: string }[] = [{ id: 'vi', label: 'Tiếng Việt' }, { id: 'ja', label: '日本語' }, { id: 'en', label: 'English' }];
export type MailText = { subject: string; title: string; body: string; cta?: string };
export const VARIANTS = 7;
type N = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type MailKey = 'welcome' | `remind_${N}` | `nag_${N}` | 'streak' | 'streak_up' | 'daily_hello' | 'skipped' | 'streak_lost' | 'absent' | 'weekly' | 'winback' | 'login' | 'password' | 'account_changed' | 'promo' | 'vip_sale'
  | 'sale_start' | 'sale_ending' | 'coupon_low'
  | 'vip_soon' | 'vip_today' | 'vip_expired' | 'vip_activated' | 'topup' | 'topup_rejected' | 'gift' | 'announcement';
export type MailTemplate = {
  langs: Lang[];               // ngôn ngữ gửi, theo thứ tự; nhiều ngôn ngữ = một mail nhiều khối
  mode: 'text' | 'html';       // text = khung cố định; html = admin tự viết toàn bộ HTML
  text: Record<Lang, MailText>;
  html?: { subject: string; html: string };
  enabled?: boolean;           // false = không gửi loại mail này
};
type Def = { label: string; group: 'Nhắc học 20h' | 'Nhắc học 22h' | 'Học tập' | 'Tài khoản' | 'Ví & VIP' | 'Khuyến mãi' | 'Thông báo'; path?: string; vars: string[]; text: Record<Lang, MailText>; pose?: string };

const COMMON = ['user', 'email', 'app_url'];
export const MAIL_VARS: Record<string, string> = {
  user: 'Tên học viên', email: 'Email học viên', app_url: 'Địa chỉ app', balance: 'Số dư ví (₫)', amount: 'Số tiền nạp',
  code: 'Mã chuyển khoản', due: 'Số thẻ cần ôn', words: 'Vài từ cần ôn', streak: 'Chuỗi ngày học', days: 'Số ngày',
  learned: 'Tổng từ đã học', due_tomorrow: 'Thẻ cần ôn ngày mai', plan: 'Tên gói VIP', until: 'Ngày hết hạn VIP',
  days_left: 'Số ngày VIP còn lại', time: 'Thời gian', device: 'Thiết bị', ip: 'Địa chỉ IP', subject: 'Tiêu đề (mail khuyến mãi)', content: 'Nội dung (mail khuyến mãi)',
  percent: 'Phần trăm giảm giá VIP', sale_until: 'Hạn giảm giá (giờ VN)', prices: 'Bảng giá VIP sau giảm', time_left: 'Thời gian còn lại của đợt giảm giá',
  coupon: 'Mã coupon', offer: 'Ưu đãi của mã coupon', left: 'Số suất coupon còn lại', coupon_until: 'Hạn dùng mã coupon',
  gifts: 'Danh sách quà (mỗi món một dòng)', message: 'Lời nhắn của admin khi tặng quà',
  button: 'Chữ trên nút (mail thông báo)',
};

type T = Record<Lang, MailText>;
// 7 bản nhắc 20h (châm chọc, hài) và 7 bản 22h (gắt) — cron xoay vòng, mỗi người không lặp bản trong một tuần.
const REMIND: T[] = [
  {
    vi: { subject: '{due} thẻ từ vựng đang chờ bạn như người yêu cũ chờ tin nhắn', title: '{user} ơi, thẻ từ đang ngóng!', cta: 'Mở app ôn ngay', body: 'Có **{due} thẻ** đến hạn ôn hôm nay, đứng đầu hàng là: {words}.\n\nChúng không đòi gì nhiều, chỉ 5 phút của bạn thôi. Rẻ hơn một ly trà sữa nhiều.' },
    en: { subject: '{due} flashcards are waiting for you like an ex waiting for a text', title: '{user}, your cards are pining!', cta: 'Open the app', body: '**{due} cards** are due today, led by: {words}.\n\nThey don\'t ask for much, just 5 minutes of your time. Way cheaper than a bubble tea.' },
    ja: { subject: '{due}枚の単語カードが、元恋人の返信みたいにあなたを待っています', title: '{user}さん、カードが待ちわびています！', cta: 'アプリを開く', body: '今日復習するカードが**{due}枚**。先頭は：{words}\n\n求めているのはたった5分。タピオカ1杯よりずっと安上がりです。' },
  },
  {
    vi: { subject: 'Poko vừa hỏi: chủ của em đâu rồi? 🐧', title: 'Poko đang ngồi trước cửa chờ {user}', cta: 'Vào với Poko', body: 'Poko đếm được **{due} thẻ** cần ôn hôm nay ({words}). Em nó không biết đọc tiếng Nhật nên phải nhờ bạn.\n\nVào ôn 5 phút để Poko được vỗ cánh nhé.' },
    en: { subject: 'Poko just asked: where\'s my human? 🐧', title: 'Poko is sitting by the door waiting for {user}', cta: 'Go see Poko', body: 'Poko counted **{due} cards** due today ({words}). Poko can\'t read Japanese, so it\'s up to you.\n\nFive minutes of review and Poko gets to flap its wings.' },
    ja: { subject: 'ポコ「ご主人はどこ？」🐧', title: 'ポコが玄関で{user}さんを待っています', cta: 'ポコに会いに行く', body: 'ポコが数えたところ、今日の復習カードは**{due}枚**（{words}）。ポコは日本語が読めないので、あなたの出番です。\n\n5分だけ復習して、羽をパタパタさせてあげましょう。' },
  },
  {
    vi: { subject: 'Lướt TikTok được 2 tiếng, ôn {due} thẻ chỉ mất 5 phút', title: 'Một phép tính đơn giản, {user}', cta: 'Đổi 5 phút lấy vô giá', body: '- TikTok hôm nay: chắc cũng vài tiếng.\n- {due} thẻ từ vựng: khoảng 5 phút.\n- Cảm giác tự hào sau khi ôn xong: vô giá.\n\nTừ đang chờ: {words}.' },
    en: { subject: '2 hours on TikTok, 5 minutes for {due} cards', title: 'Simple math, {user}', cta: 'Trade 5 minutes for priceless', body: '- TikTok today: probably a few hours.\n- {due} flashcards: about 5 minutes.\n- Feeling proud after reviewing: priceless.\n\nWaiting for you: {words}.' },
    ja: { subject: 'TikTokは2時間、{due}枚の復習は5分', title: '{user}さん、簡単な計算です', cta: '5分でプライスレスを', body: '- 今日のTikTok：たぶん数時間\n- 単語カード{due}枚：約5分\n- 復習を終えた達成感：プライスレス\n\n待っている単語：{words}' },
  },
  {
    vi: { subject: 'Não bạn đang lặng lẽ xoá {due} từ vựng 🧠', title: 'Cảnh báo: bộ nhớ sắp dọn rác', cta: 'Cứu từ vựng', body: 'Theo đường cong quên lãng, mấy từ như {words} đang bị não bạn cho dần vào thùng rác.\n\n**{due} thẻ** cần cứu hộ trước khi quá muộn. Và bạn là đội cứu hộ duy nhất.' },
    en: { subject: 'Your brain is quietly deleting {due} words 🧠', title: 'Warning: memory cleanup in progress', cta: 'Rescue my words', body: 'According to the forgetting curve, words like {words} are slowly heading to your brain\'s trash bin.\n\n**{due} cards** need rescuing before it\'s too late. You are the only rescue team.' },
    ja: { subject: 'あなたの脳が{due}語をこっそり削除中 🧠', title: '警告：記憶のゴミ箱が満杯に', cta: '単語を救出する', body: '忘却曲線によると、{words}などの単語が少しずつ脳のゴミ箱へ向かっています。\n\n手遅れになる前に**{due}枚**を救出しましょう。救助隊はあなただけです。' },
  },
  {
    vi: { subject: 'Kỳ thi JLPT không hoãn vì bạn bận đâu nha', title: '{user}, lịch thi vẫn chạy đều', cta: 'Ôn cho kịp', body: 'Người ra đề không biết hôm nay bạn mệt. Họ chỉ biết bạn có nhớ từ hay không.\n\nHôm nay có **{due} thẻ** cần ôn, ví dụ {words}. Làm xong rồi nằm dài cũng chưa muộn.' },
    en: { subject: 'The JLPT won\'t be postponed because you\'re busy', title: '{user}, the exam clock keeps ticking', cta: 'Catch up now', body: 'The examiners don\'t know you\'re tired today. They only know whether you remember the words.\n\n**{due} cards** are due today, like {words}. Finish them, then flop on the couch.' },
    ja: { subject: 'JLPTはあなたが忙しくても延期されません', title: '{user}さん、試験日は待ってくれません', cta: '今すぐ復習', body: '出題者はあなたが今日疲れていることを知りません。知っているのは単語を覚えているかどうかだけ。\n\n今日の復習は**{due}枚**（例：{words}）。終わったらゴロゴロしても大丈夫です。' },
  },
  {
    vi: { subject: 'Tối nay ăn gì chưa nghĩ ra? Ôn {due} thẻ trước đã 🍜', title: 'Món khai vị cho buổi tối của {user}', cta: 'Dùng món', body: 'Món khai vị hôm nay: **{due} thẻ từ vựng**, gồm {words}.\n\nĂn nhanh, không béo, tốt cho trí nhớ. Poko đã dọn sẵn bàn.' },
    en: { subject: 'Not sure what\'s for dinner? Start with {due} cards 🍜', title: 'An appetizer for {user}\'s evening', cta: 'Dig in', body: 'Today\'s appetizer: **{due} flashcards**, featuring {words}.\n\nQuick, zero calories, great for your memory. Poko has set the table.' },
    ja: { subject: '今夜のごはん、決まってない？まずは{due}枚の復習から 🍜', title: '{user}さんの夜の前菜', cta: 'いただきます', body: '本日の前菜：**単語カード{due}枚**（{words}）\n\nすぐ食べられて、カロリーゼロ、記憶力にも効きます。ポコがテーブルを用意しました。' },
  },
  {
    vi: { subject: 'Ai đó từng hứa học tiếng Nhật mỗi ngày… là bạn đó 👀', title: '{user} còn nhớ lời hứa không?', cta: 'Giữ lời hứa', body: 'Hôm bạn cài app, bạn quyết tâm lắm. Poko vẫn nhớ rõ.\n\n**{due} thẻ** hôm nay ({words}) đang chờ bạn giữ lời. Chỉ 5 phút thôi.' },
    en: { subject: 'Someone promised to study Japanese every day… that was you 👀', title: '{user}, remember that promise?', cta: 'Keep my promise', body: 'The day you installed the app, you were so determined. Poko remembers.\n\n**{due} cards** today ({words}) are waiting for you to keep your word. Just 5 minutes.' },
    ja: { subject: '毎日日本語を勉強すると約束したのは…あなたです 👀', title: '{user}さん、あの約束を覚えていますか？', cta: '約束を守る', body: 'アプリを入れた日、あなたはやる気に満ちていました。ポコはちゃんと覚えています。\n\n今日の**{due}枚**（{words}）が約束を守るのを待っています。たった5分です。' },
  },
];
const NAG: T[] = [
  {
    vi: { subject: '2 tiếng trôi qua. Vẫn chưa thấy bạn đâu.', title: '{user}, mail lúc 8 giờ bạn đọc rồi đúng không?', cta: 'Mở app ngay', body: 'Poko đã nhắc lúc 20h. Giờ là 22h. App vẫn chưa được mở.\n\nCòn 2 tiếng trước nửa đêm. Mở app, ôn 5 phút, rồi đi ngủ với lương tâm trong sạch.' },
    en: { subject: '2 hours later. Still no sign of you.', title: '{user}, you did read the 8 PM email, right?', cta: 'Open the app now', body: 'Poko reminded you at 8 PM. It\'s 10 PM now. The app is still closed.\n\nTwo hours until midnight. Open the app, review for 5 minutes, then sleep with a clear conscience.' },
    ja: { subject: 'あれから2時間。まだ姿が見えません。', title: '{user}さん、20時のメール、読みましたよね？', cta: '今すぐアプリを開く', body: 'ポコは20時にお知らせしました。今は22時。アプリはまだ開かれていません。\n\n深夜0時まであと2時間。アプリを開いて5分復習し、すっきりした気持ちで寝ましょう。' },
  },
  {
    vi: { subject: 'Mục tiêu JLPT của bạn đang khóc thầm', title: 'Nói thật nhé, {user}', cta: 'Học 5 phút', body: 'Muốn đỗ JLPT mà ngày nào cũng hẹn "mai học" thì cái "mai" đó không bao giờ tới.\n\nHôm nay bạn chưa học chữ nào. Vẫn còn kịp. **5 phút**, không hơn.' },
    en: { subject: 'Your JLPT goal is quietly crying', title: 'Let\'s be honest, {user}', cta: 'Study 5 minutes', body: 'Want to pass the JLPT but keep saying "tomorrow"? That tomorrow never comes.\n\nYou haven\'t studied a single word today. There\'s still time. **5 minutes**, nothing more.' },
    ja: { subject: 'あなたのJLPT目標がこっそり泣いています', title: '{user}さん、正直に言いますね', cta: '5分だけ勉強', body: 'JLPTに合格したいのに毎日「明日やる」。その「明日」は永遠に来ません。\n\n今日はまだ1語も勉強していません。まだ間に合います。**5分**だけ。' },
  },
  {
    vi: { subject: 'Hôm nay bạn bỏ học thật à?', title: 'Hôm nay = 0 phút tiếng Nhật', cta: 'Sửa con số 0', body: 'Bảng thành tích hôm nay của {user}: **0 thẻ, 0 phút, 0 từ mới**.\n\nSố 0 tròn trịa thật, nhưng chưa ai đỗ JLPT nhờ nó cả. Sửa lại trước 0 giờ đi.' },
    en: { subject: 'Are you really skipping today?', title: 'Today = 0 minutes of Japanese', cta: 'Fix the zero', body: '{user}\'s scoreboard today: **0 cards, 0 minutes, 0 new words**.\n\nA lovely round zero, but nobody ever passed the JLPT with it. Fix it before midnight.' },
    ja: { subject: '今日、本当にサボりますか？', title: '今日の日本語＝0分', cta: '0を書き換える', body: '{user}さんの今日の成績：**カード0枚、0分、新しい単語0語**\n\nきれいな0ですが、0でJLPTに合格した人はいません。0時までに書き換えましょう。' },
  },
  {
    vi: { subject: 'Lời nhắc cuối cùng của hôm nay ⏰', title: 'Đây là lần nhắc cuối, {user}', cta: 'Chọn học', body: 'Tối nay Poko không gửi thêm mail nào nữa. Quyết định là ở bạn.\n\nMột là mở app ôn 5 phút. Hai là để từ vựng rơi rụng thêm một ngày. Chọn đi.' },
    en: { subject: 'Today\'s final reminder ⏰', title: 'This is the last reminder, {user}', cta: 'Choose to study', body: 'Poko won\'t send any more emails tonight. It\'s your call.\n\nOption one: open the app for 5 minutes. Option two: let your vocabulary fade for another day. Choose.' },
    ja: { subject: '本日最後のリマインダー ⏰', title: '{user}さん、これが最後のお知らせです', cta: '勉強を選ぶ', body: '今夜はもうメールを送りません。決めるのはあなたです。\n\nアプリを開いて5分復習するか、単語をもう1日忘れていくか。さあ、選んでください。' },
  },
  {
    vi: { subject: 'Người khác đang học. Còn bạn?', title: 'Trong lúc bạn lướt điện thoại…', cta: 'Mở app, bằng họ', body: '…hàng nghìn người thi JLPT cùng đợt với bạn vừa ôn xong bài hôm nay.\n\nHọ không giỏi hơn bạn. Họ chỉ **chịu mở app**. Bạn cũng làm được, ngay bây giờ.' },
    en: { subject: 'Others are studying. And you?', title: 'While you were scrolling…', cta: 'Catch up with them', body: '…thousands of people taking the same JLPT as you just finished today\'s review.\n\nThey\'re not smarter than you. They just **opened the app**. You can too, right now.' },
    ja: { subject: 'みんな勉強しています。あなたは？', title: 'あなたがスマホを眺めている間に…', cta: 'アプリを開いて追いつく', body: '…同じJLPTを受ける何千人もの人が今日の復習を終えました。\n\n彼らがあなたより優秀なわけではありません。**アプリを開いただけ**です。あなたにもできます、今すぐ。' },
  },
  {
    vi: { subject: 'Thôi đừng "để mai", mai cũng y chang', title: '{user}, "để mai" là cái bẫy', cta: 'Phá vòng lặp', body: 'Hôm qua để mai. Hôm nay lại để mai. Mai chắc cũng để mai nốt.\n\nPhá vòng lặp này đi: mở app, ôn **đúng 5 phút**, xong tắt máy đi ngủ.' },
    en: { subject: 'Stop saying "tomorrow", it\'ll be the same', title: '{user}, "tomorrow" is a trap', cta: 'Break the loop', body: 'Yesterday: tomorrow. Today: tomorrow again. Tomorrow: probably tomorrow too.\n\nBreak the loop: open the app, review for **exactly 5 minutes**, then go to bed.' },
    ja: { subject: '「明日やる」はもうやめよう、明日も同じだから', title: '{user}さん、「明日やる」は罠です', cta: 'ループを断ち切る', body: '昨日も明日やる。今日も明日やる。明日もきっと明日やる。\n\nこのループを断ち切りましょう。アプリを開いて**ぴったり5分**復習したら、寝てOKです。' },
  },
  {
    vi: { subject: 'Poko giận rồi đó 😤', title: 'Poko quay mặt vào tường rồi', cta: 'Dỗ Poko', body: 'Nhắc lần một, bạn lơ. Giờ là lần hai.\n\nPoko chỉ hết giận khi thấy bạn ôn bài trước nửa đêm. 5 phút thôi mà, đừng để em nó buồn.' },
    en: { subject: 'Poko is mad now 😤', title: 'Poko is facing the wall', cta: 'Cheer Poko up', body: 'First reminder: ignored. This is the second.\n\nPoko will only forgive you after a review before midnight. It\'s just 5 minutes, don\'t leave Poko sulking.' },
    ja: { subject: 'ポコが怒っています 😤', title: 'ポコが壁のほうを向いてしまいました', cta: 'ポコをなだめる', body: '1回目のお知らせはスルーされました。これが2回目です。\n\n深夜0時までに復習すれば、ポコは機嫌を直します。たった5分、悲しませないであげてください。' },
  },
];

const variants = (prefix: 'remind' | 'nag', list: T[], label: string, group: Def['group'], vars: string[]) =>
  Object.fromEntries(list.map((text, i) => [`${prefix}_${i + 1}`, { label: `${label} · bản ${i + 1}`, group, path: '/', vars, text }])) as Record<`${typeof prefix}_${N}`, Def>;

export const MAIL_DEFS: Record<MailKey, Def> = {
  welcome: { label: 'Chào mừng', group: 'Tài khoản', path: '/', vars: COMMON, text: {
    vi: { subject: 'Chào {user}, Poko đã chờ bạn lâu lắm rồi 🎌', title: 'Chào mừng {user} đến với PokoNihongo!', cta: 'Bắt đầu buổi học đầu tiên', body: 'Từ hôm nay, Poko sẽ là bạn học (và là người nhắc bài hơi lắm mồm) của bạn.\n\n- Chọn trình độ mục tiêu: N5–N1 hoặc Công sở.\n- Mỗi ngày ôn vài thẻ từ vựng ở trang chủ, chỉ 5 phút.\n- Thử **luyện dịch câu** để AI chấm điểm.\n\nHọc đều mỗi ngày thắng học dồn cả tuần. Bắt đầu thôi!' },
    en: { subject: 'Hi {user}, Poko has been waiting for you 🎌', title: 'Welcome to PokoNihongo, {user}!', cta: 'Start your first lesson', body: 'From today, Poko is your study buddy (and slightly nagging reminder).\n\n- Pick your target level: N5–N1 or Business.\n- Review a few flashcards on the home page every day, just 5 minutes.\n- Try **sentence translation** and let AI grade you.\n\nA little every day beats cramming once a week. Let\'s go!' },
    ja: { subject: '{user}さん、ポコがずっと待っていました 🎌', title: '{user}さん、PokoNihongoへようこそ！', cta: '最初のレッスンを始める', body: '今日からポコがあなたの勉強仲間（そして少し口うるさいリマインダー）です。\n\n- 目標レベルを選ぶ：N5〜N1またはビジネス\n- 毎日ホームで単語カードを少し復習（5分でOK）\n- **翻訳練習**でAIの採点を受けてみる\n\n毎日少しずつが、週1回の詰め込みに勝ちます。さあ、始めましょう！' } } },
  ...variants('remind', REMIND, 'Nhắc học 20h', 'Nhắc học 20h', [...COMMON, 'due', 'words']),
  ...variants('nag', NAG, 'Nhắc lần 2 lúc 22h', 'Nhắc học 22h', COMMON),
  streak: { label: 'Chuỗi sắp mất (20h)', group: 'Học tập', path: '/', vars: [...COMMON, 'streak', 'due'], text: {
    vi: { subject: '🔥 Chuỗi {streak} ngày đang thở oxy', title: '{user}, chuỗi {streak} ngày sắp tắt thở!', cta: 'Cứu chuỗi ngay', body: 'Bạn mất **{streak} ngày** để xây chuỗi này, và chỉ cần một tối lười là nó bay màu.\n\nHôm nay bạn chưa học. Ôn vài thẻ trước nửa đêm là chuỗi sống tiếp. Đang có {due} thẻ chờ bạn.' },
    en: { subject: '🔥 Your {streak}-day streak is on life support', title: '{user}, your {streak}-day streak is gasping!', cta: 'Save my streak', body: 'It took you **{streak} days** to build this streak, and one lazy evening to lose it.\n\nYou haven\'t studied today. Review a few cards before midnight and it lives on. {due} cards are waiting.' },
    ja: { subject: '🔥 {streak}日連続記録が虫の息です', title: '{user}さん、{streak}日連続が消えそうです！', cta: '記録を救う', body: 'この記録を作るのに**{streak}日**かかりましたが、失うのはサボった一晩だけで十分です。\n\n今日はまだ学習していません。0時までに数枚復習すれば記録は続きます。{due}枚が待っています。' } } },
  streak_up: { label: 'Chuỗi +1 (học xong hôm nay)', group: 'Học tập', path: '/', vars: [...COMMON, 'streak', 'due_tomorrow'], text: {
    vi: { subject: '🔥 Chuỗi {streak} ngày! Hôm nay xong bài rồi', title: '{user}, chuỗi lên {streak} ngày!', cta: 'Học thêm chút nữa', body: 'Hôm nay bạn đã học, chuỗi vừa lên **{streak} ngày**. Poko vỗ cánh rần rần đây!\n\n- Chuỗi hiện tại: **{streak} ngày**\n- Thẻ cần ôn ngày mai: **{due_tomorrow}**\n\nMai quay lại giữ lửa tiếp nhé.' },
    en: { subject: '🔥 {streak}-day streak! Today is done', title: '{user}, your streak is now {streak} days!', cta: 'Study a bit more', body: 'You studied today and your streak just hit **{streak} days**. Poko is flapping with joy!\n\n- Current streak: **{streak} days**\n- Cards due tomorrow: **{due_tomorrow}**\n\nCome back tomorrow to keep the fire going.' },
    ja: { subject: '🔥 {streak}日連続！今日の学習完了', title: '{user}さん、連続記録が{streak}日になりました！', cta: 'もう少し学習する', body: '今日も学習して、連続記録が**{streak}日**になりました。ポコは大喜びです！\n\n- 連続記録：**{streak}日**\n- 明日の復習カード：**{due_tomorrow}枚**\n\n明日も火を絶やさずに。' } } },
  daily_hello: { label: 'Lần vào app đầu tiên trong ngày', group: 'Học tập', path: '/', vars: [...COMMON, 'streak', 'due', 'words'], text: {
    vi: { subject: '👋 Chào {user}, hôm nay có {due} thẻ chờ bạn', title: 'Chào buổi học mới, {user}!', cta: 'Ôn ngay', body: 'Poko thấy bạn vừa mở app, chào ngày mới nha!\n\n- Thẻ cần ôn hôm nay: **{due}** ({words})\n- Chuỗi hiện tại: **{streak} ngày**\n\nHọc vài phút là chuỗi được cộng thêm một ngày.' },
    en: { subject: '👋 Hi {user}, {due} cards are waiting today', title: 'A new study day, {user}!', cta: 'Review now', body: 'Poko saw you open the app. Good morning!\n\n- Cards due today: **{due}** ({words})\n- Current streak: **{streak} days**\n\nA few minutes of study adds one more day to your streak.' },
    ja: { subject: '👋 {user}さん、今日は{due}枚のカードが待っています', title: '{user}さん、今日も始めましょう！', cta: '今すぐ復習', body: 'アプリを開いてくれましたね。ポコからおはようございます！\n\n- 今日の復習カード：**{due}枚**（{words}）\n- 連続記録：**{streak}日**\n\n数分学習すれば連続記録が1日伸びます。' } } },
  skipped: { label: 'Bỏ học hôm qua (6h sáng)', group: 'Học tập', path: '/', vars: [...COMMON, 'streak', 'due'], text: {
    vi: { subject: '☕ Hôm qua bạn trốn học. Poko biết hết đấy.', title: '{user}, hôm qua bạn đã ở đâu?', cta: 'Chuộc lỗi ngay sáng nay', body: 'Cả ngày hôm qua không học lấy một bài. Không một thẻ, không một chữ.\n\nPoko đã ngồi chờ tới nửa đêm, nhìn **{due} thẻ** chồng lên như núi bát chưa rửa. Bạn nói muốn đậu JLPT, nhưng hôm qua thì ai cũng thấy bạn chọn cái gì.\n\n- Hôm nay học lại là bắt đầu chuỗi mới. Lặn tiếp thì thành hai ngày, rồi ba.\n- Ôn trước giờ đi làm, đi học: 5 phút, không hơn.\n\nĐừng để Poko phải viết mail này lần thứ hai.' },
    en: { subject: '☕ You skipped class yesterday. Poko saw everything.', title: '{user}, where were you yesterday?', cta: 'Make up for it this morning', body: 'Not a single lesson yesterday. Not one card, not one word.\n\nPoko waited until midnight, watching **{due} cards** pile up like dirty dishes. You say you want to pass the JLPT, but yesterday we all saw what you chose instead.\n\n- Study today and a new streak starts. Skip again and it becomes two days, then three.\n- Review before work or class: 5 minutes, no more.\n\nDon\'t make Poko write this email twice.' },
    ja: { subject: '☕ 昨日サボりましたね。ポコは全部見ていました。', title: '{user}さん、昨日はどこにいたんですか？', cta: '今朝のうちに取り返す', body: '昨日は一度もアプリを開きませんでした。カード1枚、単語1つもなし。\n\nポコは深夜0時まで待ちながら、**{due}枚**のカードが洗っていない皿のように積み上がるのを見ていました。JLPTに合格したいと言っていましたが、昨日あなたが何を選んだかは明らかです。\n\n- 残りの連続記録：**{streak}日**。今日もサボれば消えます。\n- 仕事や学校の前に5分だけ復習しましょう。\n\nポコにこのメールを2回書かせないでください。' } } },
  streak_lost: { label: 'Đã mất chuỗi', group: 'Học tập', path: '/', vars: [...COMMON, 'streak'], text: {
    vi: { subject: 'Chuỗi {streak} ngày của bạn vừa ra đi. Thành kính phân ưu. 🕯️', title: 'Vĩnh biệt chuỗi {streak} ngày', cta: 'Xây lại từ ngày 1', body: '{user} thân mến, chuỗi **{streak} ngày** đã ra đi đêm qua, hưởng dương {streak} ngày. Nguyên nhân: chủ nhân bận… lướt điện thoại.\n\nPoko đã khóc. Nhưng tin tốt là chuỗi mới có thể bắt đầu ngay hôm nay. Đừng để nó chết yểu lần nữa nhé.' },
    en: { subject: 'Your {streak}-day streak passed away. Our condolences. 🕯️', title: 'RIP, {streak}-day streak', cta: 'Start again from day 1', body: 'Dear {user}, your **{streak}-day** streak passed away last night, aged {streak} days. Cause of death: its owner was busy… scrolling.\n\nPoko cried. The good news: a new streak can start today. Try not to let this one die young too.' },
    ja: { subject: '{streak}日連続記録が永眠しました。ご冥福をお祈りします 🕯️', title: 'さようなら、{streak}日連続記録', cta: '1日目からやり直す', body: '{user}さん、**{streak}日**続いた記録が昨夜、享年{streak}日で永眠しました。死因：持ち主がスマホに夢中だったこと。\n\nポコは泣きました。でも新しい記録は今日から始められます。今度は早死にさせないでくださいね。' } } },
  absent: { label: 'Vắng 3 ngày', group: 'Học tập', path: '/', vars: [...COMMON, 'days'], text: {
    vi: { subject: '{days} ngày rồi đó. Bạn đi đâu mất tiêu vậy? 🔍', title: 'Poko đang dán thông báo tìm người', cta: 'Báo là mình vẫn ổn', body: '**TÌM NGƯỜI THẤT LẠC:** {user}, mất tích **{days} ngày** khỏi app học tiếng Nhật. Đặc điểm nhận dạng: từng rất quyết tâm thi JLPT.\n\nAi thấy xin nhắn bạn ấy mở app ôn 5 phút. Từ vựng đang rơi rụng từng ngày.' },
    en: { subject: '{days} days already. Where did you go? 🔍', title: 'Poko is putting up "missing" posters', cta: 'Tell Poko I\'m fine', body: '**MISSING PERSON:** {user}, absent from their Japanese app for **{days} days**. Distinguishing feature: was once very determined to pass the JLPT.\n\nIf found, please tell them to open the app for 5 minutes. Their vocabulary is fading by the day.' },
    ja: { subject: 'もう{days}日です。どこへ行ってしまったの？🔍', title: 'ポコが尋ね人のポスターを貼っています', cta: '元気だと知らせる', body: '**尋ね人：**{user}さん。日本語アプリから**{days}日間**行方不明。特徴：かつてJLPT合格に燃えていた。\n\n見かけた方は、5分だけアプリを開くよう伝えてください。単語が日に日に忘れられています。' } } },
  winback: { label: 'Gọi quay lại (7 ngày)', group: 'Học tập', path: '/', vars: [...COMMON, 'days'], text: {
    vi: { subject: '{days} ngày không gặp. Từ vựng của bạn đang tự giải tán 👋', title: '{user} ơi, Poko vẫn để đèn chờ bạn', cta: 'Quay lại học', body: 'Đã **{days} ngày** bạn chưa quay lại. Không trách đâu, ai cũng có lúc bận.\n\nNhưng từ vựng thì không chờ ai cả. Quay lại hôm nay, ôn 5 phút những thẻ quan trọng nhất, rồi mình làm lại từ đầu nhé.' },
    en: { subject: '{days} days apart. Your vocabulary is dissolving 👋', title: '{user}, Poko kept the light on for you', cta: 'Come back', body: 'It\'s been **{days} days**. No judgment, everyone gets busy.\n\nBut vocabulary waits for no one. Come back today, spend 5 minutes on your most important cards, and let\'s start fresh.' },
    ja: { subject: '{days}日ぶり。単語たちが解散しかけています 👋', title: '{user}さん、ポコは明かりをつけて待っています', cta: '学習に戻る', body: '最後の学習から**{days}日**。責めません、誰にでも忙しい時期はあります。\n\nでも単語は待ってくれません。今日戻ってきて、大事なカードを5分だけ復習し、また一から始めましょう。' } } },
  weekly: { label: 'Tổng kết tuần', group: 'Học tập', path: '/', vars: [...COMMON, 'days', 'streak', 'learned', 'due_tomorrow', 'balance'], text: {
    vi: { subject: 'Tuần này bạn học {days}/7 ngày. Poko chấm điểm đây 📋', title: 'Bảng điểm tuần của {user}', cta: 'Học tiếp tuần mới', body: '- Số ngày học: **{days}/7**\n- Chuỗi hiện tại: **{streak} ngày**\n- Tổng từ đã học: **{learned}**\n- Thẻ cần ôn ngày mai: **{due_tomorrow}**\n- Số dư ví: **{balance}**\n\n7/7 thì Poko tự hào. Dưới 4/7 thì Poko im lặng nhìn bạn. Tuần sau mình phấn đấu nhé!' },
    en: { subject: 'You studied {days}/7 days this week. Poko\'s report card 📋', title: '{user}\'s weekly report card', cta: 'Start the new week', body: '- Study days: **{days}/7**\n- Current streak: **{streak} days**\n- Words learned: **{learned}**\n- Cards due tomorrow: **{due_tomorrow}**\n- Wallet balance: **{balance}**\n\n7/7 makes Poko proud. Under 4/7 and Poko just stares at you silently. Let\'s aim higher next week!' },
    ja: { subject: '今週の学習は{days}/7日。ポコの通知表です 📋', title: '{user}さんの今週の通知表', cta: '新しい週も学習する', body: '- 学習日数：**{days}/7日**\n- 連続記録：**{streak}日**\n- 学習した単語：**{learned}語**\n- 明日の復習カード：**{due_tomorrow}枚**\n- ウォレット残高：**{balance}**\n\n7/7ならポコは大喜び。4/7未満ならポコは黙ってあなたを見つめます。来週も頑張りましょう！' } } },
  login: { label: 'Cảnh báo đăng nhập', group: 'Tài khoản', path: '/cai-dat', vars: [...COMMON, 'time', 'device', 'ip'], text: {
    vi: { subject: 'Có người vừa đăng nhập tài khoản PokoNihongo của bạn', title: 'Đăng nhập từ thiết bị mới', cta: 'Kiểm tra tài khoản', body: 'Chào {user}, tài khoản của bạn vừa được đăng nhập từ một thiết bị mới:\n\n- Thời gian: **{time}**\n- Thiết bị: **{device}**\n- IP: **{ip}**\n\nNếu là bạn, cứ bỏ qua mail này. Nếu không phải, hãy **đổi mật khẩu ngay** trong phần Cài đặt.' },
    en: { subject: 'Someone just signed in to your PokoNihongo account', title: 'New device sign-in', cta: 'Check my account', body: 'Hi {user}, your account was just signed in from a new device:\n\n- Time: **{time}**\n- Device: **{device}**\n- IP: **{ip}**\n\nIf this was you, ignore this email. If not, **change your password now** in Settings.' },
    ja: { subject: 'PokoNihongoアカウントに新しいログインがありました', title: '新しい端末からのログイン', cta: 'アカウントを確認', body: '{user}さん、新しい端末からアカウントにログインがありました。\n\n- 日時：**{time}**\n- 端末：**{device}**\n- IP：**{ip}**\n\nご本人の場合はこのメールを無視してください。心当たりがない場合は、設定から**すぐにパスワードを変更**してください。' } } },
  password: { label: 'Đã đổi mật khẩu', group: 'Tài khoản', path: '/cai-dat', vars: [...COMMON, 'time'], text: {
    vi: { subject: 'Mật khẩu PokoNihongo của bạn vừa được đổi', title: 'Mật khẩu đã thay đổi', cta: 'Mở Cài đặt', body: 'Chào {user}, mật khẩu tài khoản PokoNihongo đã được đổi lúc **{time}**.\n\nNếu là bạn, mọi thứ đã ổn. Nếu không phải, hãy dùng "Quên mật khẩu" để lấy lại tài khoản và trả lời mail này để báo cho chúng tôi.' },
    en: { subject: 'Your PokoNihongo password was just changed', title: 'Password changed', cta: 'Open Settings', body: 'Hi {user}, your PokoNihongo password was changed at **{time}**.\n\nIf this was you, you\'re all set. If not, use "Forgot password" to recover your account and reply to this email to let us know.' },
    ja: { subject: 'PokoNihongoのパスワードが変更されました', title: 'パスワードが変更されました', cta: '設定を開く', body: '{user}さん、PokoNihongoのパスワードが**{time}**に変更されました。\n\nご本人の操作であれば問題ありません。心当たりがない場合は「パスワードを忘れた」からアカウントを復旧し、このメールに返信してお知らせください。' } } },
  account_changed: { label: 'Admin đổi thông tin tài khoản', group: 'Tài khoản', path: '/', vars: [...COMMON, 'change', 'details', 'time'], text: {
    vi: { subject: 'Yêu cầu đổi {change} PokoNihongo của bạn đã thành công', title: 'Đổi {change} thành công', cta: 'Mở PokoNihongo', body: 'Chào {user}, yêu cầu đổi **{change}** cho tài khoản PokoNihongo của bạn đã được thực hiện thành công:\n\n{details}\n\nNếu bạn đã yêu cầu thay đổi này, bạn không cần làm gì thêm.\n\n**Nếu không phải bạn, hãy liên hệ admin ngay** bằng cách trả lời mail này để được hỗ trợ lấy lại tài khoản.' },
    en: { subject: 'Your PokoNihongo {change} change was successful', title: 'Your {change} was changed', cta: 'Open PokoNihongo', body: 'Hi {user}, the request to change the **{change}** of your PokoNihongo account was completed:\n\n{details}\n\nIf you asked for this, there is nothing else to do.\n\n**If this wasn\'t you, contact the admin right away** by replying to this email and we\'ll help you recover your account.' },
    ja: { subject: 'PokoNihongoの{change}変更が完了しました', title: '{change}の変更が完了しました', cta: 'PokoNihongoを開く', body: '{user}さん、PokoNihongoアカウントの**{change}**の変更リクエストが完了しました。\n\n{details}\n\nご本人のリクエストであれば、何もする必要はありません。\n\n**心当たりがない場合は、すぐに管理者へご連絡ください。**このメールに返信していただければ、アカウントの復旧をお手伝いします。' } } },
  promo: { label: 'Khuyến mãi (admin gửi)', group: 'Khuyến mãi', path: '/nang-cap', vars: [...COMMON, 'subject', 'content', 'balance'], text: {
    vi: { subject: '{subject}', title: '{subject}', cta: 'Xem ưu đãi', body: 'Chào {user},\n\n{content}' },
    en: { subject: '{subject}', title: '{subject}', cta: 'See the offer', body: 'Hi {user},\n\n{content}' },
    ja: { subject: '{subject}', title: '{subject}', cta: '特典を見る', body: '{user}さん\n\n{content}' } } },
  vip_sale: { label: 'Giảm giá VIP (theo đợt đang bật)', group: 'Khuyến mãi', path: '/nang-cap', vars: [...COMMON, 'percent', 'sale_until', 'prices', 'balance'], text: {
    vi: { subject: '⏰ Chỉ hôm nay: giảm {percent}% mọi gói VIP', title: 'Giảm {percent}% VIP, hết hạn lúc {sale_until}', cta: 'Nâng cấp VIP ngay', body: 'Chào {user},\n\nPoko vừa lén mở kho ưu đãi: **mọi gói VIP giảm {percent}%**, chỉ đến **{sale_until}** hôm nay. Qua giờ đó giá về như cũ, Poko không giữ hộ đâu nha.\n\n{prices}\n\nVIP mở khoá đề thi JLPT, Kaiwa AI, Shadowing và AI không giới hạn. Số dư ví của bạn: **{balance}**. Ví chưa đủ thì nạp thêm rồi mua trong hôm nay là được giá giảm.' },
    en: { subject: '⏰ Today only: {percent}% off every VIP plan', title: '{percent}% off VIP, ends at {sale_until}', cta: 'Upgrade to VIP', body: 'Hi {user},\n\nPoko just unlocked a secret deal: **{percent}% off every VIP plan**, until **{sale_until}** today (Vietnam time). After that, prices go back to normal.\n\n{prices}\n\nVIP unlocks JLPT exams, Kaiwa AI, Shadowing and unlimited AI. Your wallet balance: **{balance}**. Top up and buy today to get the discount.' },
    ja: { subject: '⏰ 本日限定：VIP全プラン{percent}%オフ', title: 'VIP {percent}%オフは{sale_until}まで', cta: '今すぐVIPに', body: '{user}さん\n\nポコがこっそり特典を用意しました：**VIP全プランが{percent}%オフ**、本日**{sale_until}**（ベトナム時間）まで。それを過ぎると通常価格に戻ります。\n\n{prices}\n\nVIPならJLPT模試・会話AI・シャドーイング・AI使い放題。残高：**{balance}**。足りない場合はチャージして本日中にご購入ください。' } } },
  sale_start: { label: 'Mở đợt giảm giá VIP (tự động)', group: 'Khuyến mãi', path: '/nang-cap', vars: [...COMMON, 'percent', 'sale_until', 'prices', 'balance'], text: {
    vi: { subject: '🎉 Mở bán: giảm {percent}% mọi gói VIP, hết lúc {sale_until}', title: 'Poko vừa mở đợt giảm {percent}% VIP!', cta: 'Xem giá giảm', body: 'Chào {user},\n\nĐợt giảm giá thật vừa bắt đầu: **mọi gói VIP giảm {percent}%**, kết thúc đúng **{sale_until}** (giờ Việt Nam). Hết giờ là giá về như cũ, không gia hạn, không năn nỉ.\n\n{prices}\n\nBạn vẫn đang định "để tháng sau mua"? Tháng sau không có giá này đâu. Số dư ví: **{balance}**.' },
    en: { subject: '🎉 Sale is live: {percent}% off every VIP plan until {sale_until}', title: 'Poko just started a {percent}% VIP sale!', cta: 'See sale prices', body: 'Hi {user},\n\nA real sale just started: **{percent}% off every VIP plan**, ending exactly at **{sale_until}** (Vietnam time). After that, prices go back to normal. No extensions.\n\n{prices}\n\nStill planning to "buy next month"? Next month won\'t have this price. Wallet balance: **{balance}**.' },
    ja: { subject: '🎉 セール開始：VIP全プラン{percent}%オフ（{sale_until}まで）', title: 'ポコがVIP {percent}%オフを開始！', cta: 'セール価格を見る', body: '{user}さん\n\n本物のセールが始まりました：**VIP全プランが{percent}%オフ**、**{sale_until}**（ベトナム時間）ちょうどで終了します。延長はありません。\n\n{prices}\n\n「来月買おう」と思っていませんか？来月にこの価格はありません。残高：**{balance}**' } } },
  sale_ending: { label: 'Đếm ngược hết giảm giá VIP (tự động)', group: 'Khuyến mãi', path: '/nang-cap', vars: [...COMMON, 'percent', 'time_left', 'sale_until', 'prices', 'balance'], text: {
    vi: { subject: '⏳ Còn {time_left}: giảm {percent}% VIP sắp đóng', title: 'Còn {time_left} là hết giảm {percent}%', cta: 'Mua kịp giờ', body: 'Chào {user},\n\nĐồng hồ đang chạy thật: đợt **giảm {percent}%** mọi gói VIP kết thúc lúc **{sale_until}**, tức là còn **{time_left}**.\n\n{prices}\n\nPoko đã thấy bạn mở trang Nâng cấp rồi đóng lại vài lần. Lần này bấm nốt đi. Số dư ví: **{balance}**.' },
    en: { subject: '⏳ {time_left} left: {percent}% off VIP is closing', title: '{time_left} left on the {percent}% sale', cta: 'Buy before it ends', body: 'Hi {user},\n\nThe clock is real: the **{percent}% off** VIP sale ends at **{sale_until}**, which is **{time_left}** from now.\n\n{prices}\n\nPoko saw you open the Upgrade page and close it a few times. This time, finish the click. Wallet balance: **{balance}**.' },
    ja: { subject: '⏳ 残り{time_left}：VIP {percent}%オフがまもなく終了', title: '{percent}%オフ終了まで残り{time_left}', cta: '時間内に購入', body: '{user}さん\n\nカウントダウンは本物です：VIP全プラン**{percent}%オフ**は**{sale_until}**に終了、残り**{time_left}**です。\n\n{prices}\n\nアップグレードページを開いては閉じていましたね。今回は最後までクリックしましょう。残高：**{balance}**' } } },
  coupon_low: { label: 'Mã coupon sắp hết suất (tự động)', group: 'Khuyến mãi', path: '/nang-cap', vars: [...COMMON, 'coupon', 'offer', 'left', 'coupon_until'], text: {
    vi: { subject: '🎟️ Mã {coupon} chỉ còn {left} suất', title: 'Mã {coupon} sắp hết suất!', cta: 'Dùng mã ngay', body: 'Chào {user},\n\nMã **{coupon}** ({offer}) đang được dùng nhanh hơn bạn ôn từ vựng: giờ chỉ còn **{left} suất**. Hết suất là mã tắt, không bổ sung.\n\nNhập mã ở trang Nâng cấp khi thanh toán. Hạn dùng: **{coupon_until}**.' },
    en: { subject: '🎟️ Code {coupon}: only {left} uses left', title: 'Code {coupon} is almost gone!', cta: 'Use the code', body: 'Hi {user},\n\nCode **{coupon}** ({offer}) is being used faster than you review vocabulary: only **{left} uses** left. When they run out, the code stops working. No refills.\n\nEnter it on the Upgrade page at checkout. Valid until: **{coupon_until}**.' },
    ja: { subject: '🎟️ コード{coupon}は残り{left}回', title: 'コード{coupon}がまもなく終了！', cta: 'コードを使う', body: '{user}さん\n\nコード**{coupon}**（{offer}）はあなたの単語復習より速く使われています：残り**{left}回**だけ。なくなり次第終了、追加はありません。\n\nアップグレードページの支払い時に入力してください。有効期限：**{coupon_until}**' } } },
  vip_soon: { label: 'VIP sắp hết hạn (3 ngày)', group: 'Ví & VIP', path: '/nang-cap', vars: [...COMMON, 'until', 'days_left', 'balance'], text: {
    vi: { subject: 'VIP còn {days_left} ngày. Poko hơi lo 👑', title: 'VIP của {user} sắp hết hạn', cta: 'Gia hạn VIP', body: 'Gói VIP của bạn hết hạn ngày **{until}**, tức là còn **{days_left} ngày**.\n\nSau đó AI về lại 10 lượt/ngày, còn đề JLPT, Kaiwa AI và Shadowing sẽ khoá. Gia hạn sớm để học không bị đứt mạch. Số dư ví: **{balance}**.' },
    en: { subject: 'VIP ends in {days_left} days. Poko is a bit worried 👑', title: '{user}, your VIP ends soon', cta: 'Renew VIP', body: 'Your VIP plan ends on **{until}**, that\'s **{days_left} days** away.\n\nAfter that, AI drops back to 10 uses a day and JLPT exams, Kaiwa AI and Shadowing lock. Renew early to keep your momentum. Wallet balance: **{balance}**.' },
    ja: { subject: 'VIPの残りは{days_left}日。ポコがちょっと心配しています 👑', title: '{user}さん、VIPの期限が近づいています', cta: 'VIPを更新', body: 'VIPプランは**{until}**に終了します（残り**{days_left}日**）。\n\n終了後はAIが1日10回に戻り、JLPT模試・会話AI・シャドーイングはロックされます。勉強の流れを止めないよう早めに更新しましょう。残高：**{balance}**' } } },
  vip_today: { label: 'VIP hết hạn hôm nay', group: 'Ví & VIP', path: '/nang-cap', vars: [...COMMON, 'until', 'balance'], text: {
    vi: { subject: 'Hôm nay là ngày cuối của VIP ⏳', title: 'VIP hết hạn hôm nay', cta: 'Gia hạn ngay', body: 'Chào {user}, gói VIP hết hạn vào **{until}**.\n\nGia hạn ngay hôm nay để sáng mai mở app vẫn còn đủ đề JLPT, Kaiwa AI và Shadowing. Số dư ví: **{balance}**.' },
    en: { subject: 'Today is your last VIP day ⏳', title: 'VIP ends today', cta: 'Renew now', body: 'Hi {user}, your VIP plan ends on **{until}**.\n\nRenew today so tomorrow morning you still have JLPT exams, Kaiwa AI and Shadowing. Wallet balance: **{balance}**.' },
    ja: { subject: '今日がVIP最終日です ⏳', title: 'VIPは本日終了', cta: '今すぐ更新', body: '{user}さん、VIPプランは**{until}**で終了します。\n\n明日の朝もJLPT模試・会話AI・シャドーイングを使えるよう、今日中に更新しましょう。残高：**{balance}**' } } },
  vip_expired: { label: 'VIP đã hết hạn', group: 'Ví & VIP', path: '/nang-cap', vars: [...COMMON, 'until', 'balance'], text: {
    vi: { subject: 'VIP đã hết hạn. Poko cất vương miện rồi 👑', title: 'VIP của {user} đã hết hạn', cta: 'Mở lại VIP', body: 'Gói VIP đã hết hạn ngày **{until}**.\n\nAI về lại 10 lượt/ngày, đề JLPT, Kaiwa AI và Shadowing tạm khoá. Vương miện vẫn được Poko giữ cẩn thận, gia hạn bất cứ lúc nào để đội lại. Số dư ví: **{balance}**.' },
    en: { subject: 'VIP expired. Poko put the crown away 👑', title: '{user}, your VIP has expired', cta: 'Get VIP back', body: 'Your VIP plan expired on **{until}**.\n\nAI is back to 10 uses a day; JLPT exams, Kaiwa AI and Shadowing are locked. Poko is keeping your crown safe, renew anytime to wear it again. Wallet balance: **{balance}**.' },
    ja: { subject: 'VIPの期限が切れました。ポコが王冠をしまいました 👑', title: '{user}さん、VIPの期限が切れました', cta: 'VIPを再開', body: 'VIPプランは**{until}**に終了しました。\n\nAIは1日10回に戻り、JLPT模試・会話AI・シャドーイングはロック中です。王冠はポコが大切に保管しています。いつでも更新して取り戻せます。残高：**{balance}**' } } },
  vip_activated: { label: 'Kích hoạt VIP', group: 'Ví & VIP', path: '/', vars: [...COMMON, 'plan', 'until', 'balance'], text: {
    vi: { subject: 'Chúc mừng {user} lên VIP {plan} 👑', title: 'Vương miện đã đội lên đầu {user}!', cta: 'Vào học với VIP', body: 'Gói **VIP {plan}** đã kích hoạt, hiệu lực đến **{until}**. Từ giờ bạn có:\n\n- AI không giới hạn\n- Đề thi JLPT\n- Kaiwa AI\n- Shadowing\n\nVIP rồi thì hết lý do để không học nhé. Số dư ví còn: **{balance}**.' },
    en: { subject: 'Congrats {user}, you\'re VIP {plan} now 👑', title: 'The crown is yours, {user}!', cta: 'Study as VIP', body: 'Your **VIP {plan}** plan is active until **{until}**. You now have:\n\n- Unlimited AI\n- JLPT exams\n- Kaiwa AI\n- Shadowing\n\nNow that you\'re VIP, there\'s no excuse not to study. Remaining wallet balance: **{balance}**.' },
    ja: { subject: '{user}さん、VIP {plan}おめでとうございます 👑', title: '{user}さん、王冠はあなたのものです！', cta: 'VIPで学習する', body: '**VIP {plan}**が有効になりました（有効期限：**{until}**）。これで使えるのは：\n\n- AI使い放題\n- JLPT模試\n- 会話AI\n- シャドーイング\n\nVIPになったからには、もう勉強しない言い訳はありませんね。残高：**{balance}**' } } },
  topup: { label: 'Nạp tiền thành công', group: 'Ví & VIP', path: '/nap-tien', vars: [...COMMON, 'amount', 'code', 'balance'], text: {
    vi: { subject: 'Đã cộng {amount} vào ví của bạn 💰', title: 'Nạp tiền thành công', cta: 'Nâng cấp VIP', body: 'Chào {user}, chúng tôi đã nhận khoản chuyển **{amount}** (mã **{code}**).\n\nSố dư ví hiện tại: **{balance}**. Dùng để mở VIP hoặc mua vật phẩm trong app.\n\nCảm ơn bạn đã ủng hộ PokoNihongo!' },
    en: { subject: '{amount} added to your wallet 💰', title: 'Top-up successful', cta: 'Upgrade to VIP', body: 'Hi {user}, we received your transfer of **{amount}** (code **{code}**).\n\nCurrent wallet balance: **{balance}**. Use it for VIP or in-app items.\n\nThank you for supporting PokoNihongo!' },
    ja: { subject: 'ウォレットに{amount}を追加しました 💰', title: 'チャージ完了', cta: 'VIPにアップグレード', body: '{user}さん、**{amount}**（コード **{code}**）のお振込みを確認しました。\n\n現在の残高：**{balance}**。VIPやアプリ内アイテムにご利用いただけます。\n\nNihongoをご支援いただきありがとうございます！' } } },
  topup_rejected: { label: 'Nạp tiền bị từ chối', group: 'Ví & VIP', path: '/nap-tien', vars: [...COMMON, 'amount', 'code'], text: {
    vi: { subject: 'Chưa tìm thấy khoản chuyển {amount} của bạn', title: 'Yêu cầu nạp tiền chưa được duyệt', cta: 'Xem lại hướng dẫn nạp', body: 'Chào {user}, yêu cầu nạp **{amount}** (mã **{code}**) chưa được duyệt vì chúng tôi chưa thấy khoản chuyển tương ứng.\n\nHãy kiểm tra nội dung chuyển khoản có đúng mã **{code}** không. Nếu bạn đã chuyển, trả lời mail này kèm ảnh biên lai, chúng tôi sẽ xử lý ngay.' },
    en: { subject: 'We couldn\'t find your {amount} transfer', title: 'Top-up not approved', cta: 'Review top-up steps', body: 'Hi {user}, your top-up of **{amount}** (code **{code}**) wasn\'t approved because we couldn\'t find the matching transfer.\n\nPlease check that the transfer note contains the code **{code}**. If you did transfer, reply to this email with a photo of the receipt and we\'ll sort it out.' },
    ja: { subject: '{amount}のお振込みが確認できませんでした', title: 'チャージ申請が承認されませんでした', cta: 'チャージ方法を確認', body: '{user}さん、**{amount}**（コード **{code}**）のチャージ申請は、該当するお振込みを確認できなかったため承認されませんでした。\n\n振込メモにコード**{code}**が入っているかご確認ください。お振込み済みの場合は、明細の画像を添えてこのメールにご返信ください。すぐに対応します。' } } },
  gift: { label: 'Nhận quà từ admin', group: 'Ví & VIP', path: '/', vars: [...COMMON, 'gifts', 'message', 'balance'], text: {
    vi: { subject: '🎁 {user} ơi, Poko gửi quà cho bạn nè', title: 'Bạn vừa nhận quà từ Poko!', cta: 'Mở app xem quà', body: 'Chào {user}, Poko vừa bỏ vào tài khoản của bạn:\n\n{gifts}\n\n{message}\n\nQuà đã được cộng sẵn, không cần làm gì thêm. Số dư ví hiện tại: **{balance}**. Học vui nha!' },
    en: { subject: '🎁 {user}, Poko sent you a gift', title: 'You just got a gift from Poko!', cta: 'Open the app', body: 'Hi {user}, Poko just added to your account:\n\n{gifts}\n\n{message}\n\nEverything is already credited, nothing else to do. Wallet balance: **{balance}**. Enjoy!' },
    ja: { subject: '🎁 {user}さん、ポコからプレゼントです', title: 'ポコからプレゼントが届きました！', cta: 'アプリで確認', body: '{user}さん、ポコがアカウントに追加しました：\n\n{gifts}\n\n{message}\n\nすでに反映済みなので、何もする必要はありません。残高：**{balance}**。楽しく学びましょう！' } } },
  announcement: { label: 'Thông báo mới (khi admin đăng thông báo)', group: 'Thông báo', path: '/', vars: [...COMMON, 'subject', 'content', 'button'], text: {
    vi: { subject: '{subject}', title: '{subject}', cta: '{button}', body: 'Chào {user},\n\n{content}' },
    en: { subject: '{subject}', title: '{subject}', cta: 'Open PokoNihongo', body: 'Hi {user},\n\n{content}' },
    ja: { subject: '{subject}', title: '{subject}', cta: 'アプリを開く', body: '{user}さん\n\n{content}' } } },
};
export const MAIL_KEYS = Object.keys(MAIL_DEFS) as MailKey[];
// Sticker Poko (PNG cắt từ bộ sticker, public/mail/poko) hợp với tâm trạng từng mail.
const POSE: Record<string, string> = {
  welcome: 'hero', streak_up: 'yatta', daily_hello: 'music', remind: 'ganbaru', nag: 'ikuzo', streak: 'eh', streak_lost: 'muri', skipped: 'flat', absent: 'question', winback: 'back', weekly: 'reading',
  login: 'eh', password: 'question', account_changed: 'question', promo: 'fish', vip_sale: 'yatta', sale_start: 'yatta', sale_ending: 'ikuzo', coupon_low: 'eh', vip_soon: 'eh', vip_today: 'muri', vip_expired: 'flat', vip_activated: 'yatta', topup: 'fish', topup_rejected: 'muri', gift: 'yatta', announcement: 'hero',
};
for (const k of MAIL_KEYS) MAIL_DEFS[k].pose = POSE[k] ?? POSE[k.split('_')[0]];
/** Mẫu admin gửi ngay được: số liệu lấy từ hồ sơ học viên. Mail giao dịch / bảo mật cần sự kiện thật; khuyến mãi có trang riêng. */
export const SEND_NOW_KEYS = MAIL_KEYS.filter(k => !['login', 'password', 'account_changed', 'topup', 'topup_rejected', 'vip_activated', 'promo', 'gift', 'announcement'].includes(k));
export const defaultTemplate = (key: MailKey): MailTemplate => ({ langs: ['vi'], mode: 'text', text: MAIL_DEFS[key].text, enabled: true });
/** Mail học tập / khuyến mãi tôn trọng "huỷ nhận mail"; mail tài khoản, ví, VIP luôn gửi. */
export const OPT_OUT_KEYS: MailKey[] = [...(Object.keys(MAIL_DEFS) as MailKey[]).filter(k => /^(remind|nag)_/.test(k)), 'streak', 'streak_up', 'daily_hello', 'skipped', 'streak_lost', 'absent', 'weekly', 'winback', 'promo', 'vip_sale', 'sale_start', 'sale_ending', 'coupon_low', 'announcement'];

// ---- Dựng mail (dùng chung server gửi thật và trang admin xem trước) ----
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
/** Biến có thể là chuỗi chung hoặc { vi, en, ja } theo ngôn ngữ của khối đang dựng. */
export type MailVars = Record<string, string | number | Partial<Record<Lang, string>> | undefined>;
const pick = (v: unknown, lang: Lang) => v && typeof v === 'object' ? (v as any)[lang] ?? (v as any).vi ?? '' : v ?? '';
export const fill = (s: string, vars: MailVars, html: boolean, lang: Lang = 'vi') => s.replace(/\{(\w+)\}/g, (m, k) => k in vars ? (html ? esc(pick(vars[k], lang)) : String(pick(vars[k], lang))) : m);
const inline = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

/** Nội dung chữ → HTML an toàn: biến được escape trước, rồi mới áp **đậm**, gạch đầu dòng, đoạn. */
export function bodyHtml(body: string, vars: MailVars, lang: Lang = 'vi') {
  return fill(esc(body), vars, true, lang).split(/\n{2,}/).filter(block => block.trim()).map(block => {
    const lines = block.split('\n');
    if (lines.every(l => /^- /.test(l))) return `<ul style="margin:0 0 14px;padding-left:20px;line-height:1.7">${lines.map(l => `<li>${inline(l.slice(2))}</li>`).join('')}</ul>`;
    return `<p style="margin:0 0 14px;line-height:1.65">${inline(lines.join('<br>'))}</p>`;
  }).join('');
}

export type Rendered = { subject: string; html: string; text: string };
export type WordOfDay = { jp: string; kana?: string; meaning: string; ex?: string; exMeaning?: string };
export type RenderCtx = { appUrl: string; path?: string; unsubscribeUrl?: string; logoUrl?: string; word?: WordOfDay };

// Khung "Thư của Poko": sticker Poko (cắt từ bộ sticker, public/mail/poko), thẻ số liệu, việc hôm nay, từ của ngày.
const INK = '#262a4f', RED = '#e5383b', YELLOW = '#ffc83d', CREAM = '#fff8ec', SOFT = '#eef0fa';
const KICK_BG: Record<Def['group'], string> = { 'Nhắc học 20h': RED, 'Nhắc học 22h': RED, 'Học tập': INK, 'Tài khoản': SOFT, 'Ví & VIP': YELLOW, 'Khuyến mãi': RED, 'Thông báo': INK };
const KICK_FG: Record<Def['group'], string> = { 'Nhắc học 20h': '#ffffff', 'Nhắc học 22h': '#ffffff', 'Học tập': '#ffffff', 'Tài khoản': INK, 'Ví & VIP': INK, 'Khuyến mãi': '#ffffff', 'Thông báo': '#ffffff' };
const L = <V,>(vi: V, en: V, ja: V): Record<Lang, V> => ({ vi, en, ja });
const KICKER: Record<Def['group'], Record<Lang, string>> = {
  'Nhắc học 20h': L('NHẮC HỌC', 'STUDY REMINDER', '学習リマインダー'), 'Nhắc học 22h': L('NHẮC LẦN 2', 'SECOND REMINDER', '2回目のお知らせ'),
  'Học tập': L('HỌC TẬP', 'YOUR PROGRESS', '学習状況'), 'Tài khoản': L('TÀI KHOẢN', 'ACCOUNT', 'アカウント'),
  'Ví & VIP': L('VÍ & VIP', 'WALLET & VIP', 'ウォレット・VIP'), 'Khuyến mãi': L('ƯU ĐÃI', 'SPECIAL OFFER', 'キャンペーン'),
  'Thông báo': L('THÔNG BÁO', 'ANNOUNCEMENT', 'お知らせ'),
};
const STAT: Record<string, [string, Record<Lang, string>]> = {
  streak: ['🔥', L('Chuỗi hiện tại', 'Current streak', '連続学習')], due: ['🃏', L('Thẻ cần ôn', 'Cards due', '復習カード')],
  learned: ['📚', L('Từ đã học', 'Words learned', '学習済み単語')], days: ['📅', L('Số ngày', 'Days', '日数')],
  due_tomorrow: ['⏭️', L('Cần ôn ngày mai', 'Due tomorrow', '明日の復習')], amount: ['💸', L('Số tiền', 'Amount', '金額')],
  code: ['🔖', L('Mã giao dịch', 'Reference', '取引コード')], balance: ['👛', L('Số dư ví', 'Wallet balance', 'ウォレット残高')],
  plan: ['⭐', L('Gói', 'Plan', 'プラン')], until: ['⏳', L('VIP đến ngày', 'VIP until', 'VIP期限')], days_left: ['⌛', L('Còn lại (ngày)', 'Days left', '残り日数')],
  percent: ['🏷️', L('Giảm (%)', 'Off (%)', '割引(%)')], time_left: ['⏳', L('Còn lại', 'Time left', '残り時間')], sale_until: ['⏰', L('Kết thúc lúc', 'Ends at', '終了')],
  coupon: ['🔑', L('Mã coupon', 'Coupon code', 'クーポンコード')], left: ['🎟️', L('Suất còn lại', 'Uses left', '残り回数')], coupon_until: ['📅', L('Hạn dùng mã', 'Valid until', '有効期限')],
  time: ['🕒', L('Thời gian', 'Time', '日時')], device: ['💻', L('Thiết bị', 'Device', 'デバイス')], ip: ['🌐', L('Địa chỉ IP', 'IP address', 'IPアドレス')],
};
const UI = {
  tagline: L('Học tiếng Nhật mỗi ngày', 'Japanese, every day', '毎日の日本語学習'),
  stats: L('Thông tin của bạn', 'Your details', 'あなたの情報'), todo: L('Việc hôm nay', 'Today\'s plan', '今日のやること'),
  word: L('TỪ CỦA NGÀY', 'WORD OF THE DAY', '今日の言葉'), quick: L('Chỉ mất khoảng 5 phút', 'Takes about 5 minutes', '約5分で終わります'),
  tasks: L(['Ôn {due} thẻ đến hạn', 'Học 5 từ mới', 'Luyện 1 câu dịch với AI'], ['Review {due} due cards', 'Learn 5 new words', 'Translate 1 sentence with AI'], ['期限の{due}枚を復習', '新しい単語を5つ', 'AI翻訳練習を1問']),
};
export const SAMPLE_WORD: WordOfDay = { jp: '約束', kana: 'やくそく', meaning: 'lời hứa', ex: '「毎日勉強する」という約束、三日目でもう破りましたね。', exMeaning: 'Lời hứa "học mỗi ngày" ấy, mới ngày thứ ba bạn đã phá rồi nhỉ.' };
const isStudy = (g?: Def['group']) => g === 'Nhắc học 20h' || g === 'Nhắc học 22h' || g === 'Học tập';

export function renderMail(tpl: MailTemplate, def: Pick<Def, 'path'> & Partial<Pick<Def, 'group' | 'vars' | 'pose'>>, vars: MailVars, ctx: RenderCtx): Rendered {
  const all: MailVars = { ...vars, app_url: ctx.appUrl, unsubscribe_url: ctx.unsubscribeUrl || '' };
  if (tpl.mode === 'html' && tpl.html?.html) {
    const html = fill(tpl.html.html, all, true);
    return { subject: fill(tpl.html.subject, all, false), html, text: html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<br\s*\/?>|<\/(p|li|div|h\d|tr)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\n{3,}/g, '\n\n').trim() };
  }
  const langs = tpl.langs.length ? tpl.langs : ['vi' as Lang];
  const l0 = langs[0];
  const href = ctx.appUrl + (ctx.path ?? def.path ?? '/');
  const hasButton = (ctx.path ?? def.path) !== undefined;
  const study = isStudy(def.group);
  const v = (k: string, l: Lang) => esc(fill(`{${k}}`, all, false, l));
  const stats = (def.vars || []).filter(k => STAT[k] && all[k] !== undefined && all[k] !== '');
  const cta = (l: Lang) => {
    const t = tpl.text[l];
    return t.cta && hasButton ? `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:26px auto 0"><tr><td bgcolor="${INK}" style="border-radius:16px;background:${INK};border-bottom:4px solid ${RED}"><a href="${esc(href)}" style="display:inline-block;padding:15px 36px;color:#ffffff;font-weight:bold;text-decoration:none;font-size:16px">${esc(fill(t.cta, all, false, l))} &rarr;</a></td></tr></table>${study ? `<div style="font-size:12px;color:#8a8fa8;margin-top:10px;text-align:center">⏱️ ${UI.quick[l]}</div>` : ''}` : '';
  };
  const head = (icon: string, text: string, color: string) => `<div style="font-size:12px;letter-spacing:1px;font-weight:bold;color:${color};margin:22px 0 10px">${icon} ${text.toUpperCase()}</div>`;
  // Ô số liệu dạng thẻ: tối đa 3 ô một hàng; giá trị dài (ngày giờ, thiết bị, IP) thì chữ nhỏ lại.
  const fit = (k: string) => { const n = fill(`{${k}}`, all, false, l0).length; return n <= 6 ? 20 : n <= 10 ? 15 : 13; };
  const tile = (k: string, i: number, r: string[]) => `<td valign="top" style="padding:0 ${i < Math.min(3, stats.length) - 1 ? 8 : 0}px 8px 0"><div style="background:${SOFT};border-radius:14px;padding:12px 8px;text-align:center"><div style="font-size:20px;line-height:1">${STAT[k][0]}</div><div style="font-size:${fit(k)}px;line-height:1.25;font-weight:bold;color:${INK};margin-top:6px;${fit(k) > 13 ? 'white-space:nowrap' : 'word-break:break-word'}">${v(k, l0)}</div><div style="font-size:11px;color:#6b7090;margin-top:2px">${STAT[k][1][l0]}</div></div></td>`;
  const rows: string[][] = [];
  stats.forEach((k, i) => (i % 3 ? rows[rows.length - 1] : rows[rows.push([]) - 1]).push(k));
  const statBox = stats.length ? `${head('📊', UI.stats[l0], INK)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed">${rows.map(r => `<tr>${r.map(tile).join('')}${'<td></td>'.repeat(Math.min(3, stats.length) - r.length)}</tr>`).join('')}</table>` : '';
  const todoBox = study && 'due' in all ? `${head('✅', UI.todo[l0], RED)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff6dc;border-radius:14px">${UI.tasks[l0].map((t, i) => `<tr><td width="34" valign="top" style="padding:${i ? 4 : 12}px 0 ${i === 2 ? 12 : 4}px 14px"><div style="width:22px;height:22px;line-height:22px;border-radius:50%;background:${YELLOW};color:${INK};font-size:12px;font-weight:bold;text-align:center">${i + 1}</div></td><td style="padding:${i ? 4 : 12}px 14px ${i === 2 ? 12 : 4}px 8px;font-size:14px;line-height:22px;color:${INK}">${esc(fill(t, all, false, l0))}</td></tr>`).join('')}</table>` : '';
  const grid = statBox + todoBox;
  const w = study && ctx.word;
  const wordBox = w ? `${head('🌸', UI.word[l0], RED)}<div style="border:2px dashed #f3b4b5;border-radius:16px;padding:16px 18px;text-align:center"><div style="font-size:30px;font-weight:bold;color:${INK};line-height:1.3">${esc(w.jp)}</div>${w.kana && w.kana !== w.jp ? `<div style="font-size:14px;color:${RED};margin-top:2px">${esc(w.kana)}</div>` : ''}<div style="font-size:15px;color:#3b3f5c;margin-top:6px">${esc(w.meaning)}</div>${w.ex ? `<div style="font-size:13px;color:#6b7090;line-height:1.6;margin-top:10px;border-top:1px solid #f1e3d0;padding-top:10px">${esc(w.ex)}${w.exMeaning ? `<br>${esc(w.exMeaning)}` : ''}</div>` : ''}</div>` : '';
  const label = (l: Lang) => langs.length > 1 ? `<div style="font-size:11px;letter-spacing:1px;color:${RED};font-weight:bold;margin-bottom:8px">${LANGS.find(x => x.id === l)!.label.toUpperCase()}</div>` : '';
  const blocks = langs.map((l, i) => i === 0
    ? `${label(l)}${bodyHtml(tpl.text[l].body, all, l)}${grid}${wordBox}${cta(l)}`
    : `<hr style="border:none;border-top:2px dashed #f1e3d0;margin:30px 0">${label(l)}<h2 style="margin:0 0 14px;font-size:19px;line-height:1.35;color:${INK}">${esc(fill(tpl.text[l].title, all, false, l))}</h2>${bodyHtml(tpl.text[l].body, all, l)}${cta(l)}`).join('');
  const foot = (l: Lang) => ctx.unsubscribeUrl
    ? ({ vi: 'Bạn nhận mail này vì đã đăng ký học ở PokoNihongo. Không muốn nhận mail nhắc học và khuyến mãi?', en: 'You get this email because you study with PokoNihongo. Don\'t want study reminders and offers?', ja: 'PokoNihongoで学習中のため送信しています。学習リマインダーやお知らせが不要な場合は' }[l] + ` <a href="${esc(ctx.unsubscribeUrl)}" style="color:#8a8fa8">${{ vi: 'Huỷ nhận', en: 'Unsubscribe', ja: '配信停止' }[l]}</a>`)
    : { vi: 'Đây là mail tự động về tài khoản của bạn.', en: 'This is an automated email about your account.', ja: 'このメールはアカウントに関する自動送信メールです。' }[l];
  const logo = esc(ctx.logoUrl ?? `${ctx.appUrl}/mail/poko/logo.png`);
  const poko = esc(`${ctx.appUrl}/mail/poko/${def.pose || 'hero'}.png`);
  const kick = def.group ? `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto 12px"><tr><td style="background:${KICK_BG[def.group]};color:${KICK_FG[def.group]};border-radius:999px;padding:5px 14px;font-size:11px;letter-spacing:1.5px;font-weight:bold">${KICKER[def.group][l0]}</td></tr></table>` : '';
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:${CREAM};font-family:'Helvetica Neue',Arial,'Hiragino Sans','Noto Sans JP',sans-serif;color:#3b3f5c">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${CREAM}"><tr><td align="center" style="padding:24px 12px 8px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td bgcolor="#ffffff" style="background:#ffffff;border:2px solid ${INK};border-radius:26px;padding:20px 26px 30px;font-size:15px;line-height:1.65">
<div style="text-align:center;padding-bottom:14px;margin-bottom:18px;border-bottom:2px dashed #f1e3d0"><a href="${esc(ctx.appUrl)}" style="text-decoration:none"><img src="${logo}" width="150" alt="PokoNihongo" style="display:block;border:0;width:150px;height:auto;margin:0 auto"></a></div>
<div style="text-align:center"><img src="${poko}" width="180" height="180" alt="Poko" style="display:block;border:0;width:180px;height:180px;margin:0 auto 10px"></div>
${kick}<h1 style="margin:0 0 20px;font-size:24px;line-height:1.3;color:${INK};text-align:center">${esc(fill(tpl.text[l0].title, all, false, l0))}</h1>
${blocks}</td></tr>
<tr><td align="center" style="padding:20px 10px 26px;font-size:12px;line-height:1.7;color:#8a8fa8">${UI.tagline[l0]} 🐧<br>${langs.map(foot).join('<br>')}<br>© PokoNihongo · <a href="${esc(ctx.appUrl)}" style="color:#8a8fa8">${esc(ctx.appUrl.replace(/^https?:\/\//, ''))}</a></td></tr>
</table></td></tr></table></body></html>`;
  const statText = stats.map(k => `${STAT[k][1][l0]}: ${fill(`{${k}}`, all, false, l0)}`).join('\n');
  const text = langs.map(l => { const t = tpl.text[l]; return `${fill(t.title, all, false, l)}\n\n${fill(t.body, all, false, l).replace(/\*\*/g, '')}${t.cta ? `\n\n${fill(t.cta, all, false, l)}: ${href}` : ''}`; }).join('\n\n— — —\n\n')
    + (statText ? `\n\n${statText}` : '') + (w ? `\n\n${UI.word[l0]}: ${w.jp}${w.kana ? ` (${w.kana})` : ''} — ${w.meaning}` : '')
    + (ctx.unsubscribeUrl ? `\n\nUnsubscribe: ${ctx.unsubscribeUrl}` : '');
  return { subject: langs.map(l => fill(tpl.text[l].subject, all, false, l)).join(' / '), html, text };
}
