// Tự đăng bài lên bảng tin Trang chủ mỗi ngày (dùng chung client + server).
// Mỗi ngày xoay vòng các chủ đề: từ vựng, ngữ pháp, kanji (lấy từ dữ liệu app), mẹo học, mẹo thi JLPT, văn hoá Nhật,
// tin kỳ thi (đếm ngược tới ngày thi + mốc admin nhập). AI viết lại cho tự nhiên; AI lỗi thì đăng bản soạn sẵn.
// Bài tự đăng không ghim, không bật cửa sổ, không gửi mail, tự xoá sau `keepDays` ngày. Bài khuyến mãi đang chạy luôn đứng trên cùng.
import type { Pose, Tone } from './announcements';
import { DAY, dm, dmy, nextJlpt } from './announcementFill';

export type DailyTopicId = 'vocab' | 'grammar' | 'kanji' | 'study' | 'exam' | 'culture' | 'jlpt';
export type DailyTopic = { id: DailyTopicId; name: string; hint: string; kicker: string; tone: Tone; pose: Pose; emoji: string; linkUrl?: string; linkLabel?: string };

export const DAILY_TOPICS: DailyTopic[] = [
  { id: 'vocab', name: 'Từ vựng', hint: 'Một từ N5–N3 trong app, kèm câu ví dụ', kicker: 'TỪ VỰNG MỖI NGÀY', tone: 'ink', pose: 'reading', emoji: '📚', linkUrl: '/tango', linkLabel: 'Học thêm từ vựng' },
  { id: 'grammar', name: 'Ngữ pháp', hint: 'Một mẫu ngữ pháp N4 trong app', kicker: 'NGỮ PHÁP', tone: 'ink', pose: 'hero', emoji: '✍️', linkUrl: '/bunpo', linkLabel: 'Ôn ngữ pháp' },
  { id: 'kanji', name: 'Kanji', hint: 'Một chữ kanji: âm Hán Việt, âm On/Kun, mẹo nhớ', kicker: 'KANJI', tone: 'yellow', pose: 'flat', emoji: '🈶', linkUrl: '/kanji', linkLabel: 'Học kanji' },
  { id: 'study', name: 'Mẹo học', hint: 'Mẹo học tiếng Nhật hiệu quả', kicker: 'MẸO HỌC', tone: 'soft', pose: 'question', emoji: '💡' },
  { id: 'exam', name: 'Mẹo thi JLPT', hint: 'Mẹo làm bài, phân bổ thời gian, chiến thuật thi', kicker: 'MẸO THI JLPT', tone: 'red', pose: 'ganbaru', emoji: '🎯', linkUrl: '/jlpt', linkLabel: 'Luyện đề JLPT' },
  { id: 'culture', name: 'Văn hoá Nhật', hint: 'Ngày lễ Nhật hôm nay, hoặc một nét văn hoá theo mùa', kicker: 'VĂN HOÁ NHẬT', tone: 'soft', pose: 'yatta', emoji: '🎌' },
  { id: 'jlpt', name: 'Tin kỳ thi', hint: 'Chỉ đăng vào ngày có mốc: còn 90/60/30/14/7/3/1 ngày, ngày thi, mốc bạn nhập', kicker: 'TIN KỲ THI JLPT', tone: 'red', pose: 'ikuzo', emoji: '📅', linkUrl: '/jlpt', linkLabel: 'Luyện đề ngay' },
];
export const dailyTopic = (id: string) => DAILY_TOPICS.find(t => t.id === id);

/** Mốc kỳ thi admin tự nhập (mở / hết hạn đăng ký, ngày có kết quả…): đăng đúng ngày đó. */
export type JlptMilestone = { date: string; text: string };
export type DailySettings = {
  on: boolean;
  /** Giờ đăng (giờ Việt Nam), số bài mỗi ngày = số giờ. */
  hours: number[];
  topics: Record<DailyTopicId, boolean>;
  /** Xoá bài tự đăng sau bấy nhiêu ngày (0 = giữ mãi). */
  keepDays: number;
  /** Cho AI viết lại bài cho tự nhiên (tắt thì đăng bản soạn sẵn). */
  ai: boolean;
  milestones: JlptMilestone[];
};
export const MAX_PER_DAY = 5, MAX_KEEP_DAYS = 14, MAX_MILESTONES = 20;
export const DEFAULT_DAILY_SETTINGS: DailySettings = {
  on: false, hours: [8, 19], keepDays: 3, ai: true, milestones: [],
  topics: { vocab: true, grammar: true, kanji: true, study: true, exam: true, culture: true, jlpt: true },
};

/** Đọc cài đặt admin gửi lên (hoặc đọc từ Firestore): giá trị sai thì lấy mặc định. */
export function cleanDailySettings(raw: any): DailySettings {
  const d = DEFAULT_DAILY_SETTINGS;
  const hours = Array.isArray(raw?.hours)
    ? [...new Set(raw.hours.map((h: unknown) => Math.round(Number(h))).filter((h: number) => Number.isInteger(h) && h >= 0 && h <= 23))].sort((a, b) => (a as number) - (b as number)).slice(0, MAX_PER_DAY) as number[]
    : d.hours;
  const topics = { ...d.topics };
  for (const t of DAILY_TOPICS) if (typeof raw?.topics?.[t.id] === 'boolean') topics[t.id] = raw.topics[t.id];
  const keep = Math.round(Number(raw?.keepDays));
  const milestones = (Array.isArray(raw?.milestones) ? raw.milestones : [])
    .map((m: any) => ({ date: String(m?.date || '').slice(0, 10), text: String(m?.text || '').replace(/\s+/g, ' ').trim().slice(0, 160) }))
    .filter((m: JlptMilestone) => /^\d{4}-\d{2}-\d{2}$/.test(m.date) && Number.isFinite(Date.parse(m.date)) && m.text)
    .sort((a: JlptMilestone, b: JlptMilestone) => a.date.localeCompare(b.date)).slice(0, MAX_MILESTONES);
  return {
    on: raw?.on === true, hours: hours.length ? hours : d.hours, topics,
    keepDays: Number.isFinite(keep) ? Math.max(0, Math.min(MAX_KEEP_DAYS, keep)) : d.keepDays,
    ai: raw?.ai !== false, milestones,
  };
}

/** Số ngày kể từ 1970-01-01 (để xoay vòng chủ đề / chọn từ ổn định theo ngày). */
export const dayNumber = (day: string) => Math.floor(Date.parse(`${day}T00:00:00Z`) / DAY);
const plus = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

// ---- Tin kỳ thi ----
const COUNTDOWN = [90, 60, 30, 14, 7, 3, 1, 0];
export type JlptNews = { kind: 'countdown' | 'after' | 'milestone'; exam: string; days: number; text?: string };
/** Hôm nay có mốc kỳ thi không (đếm ngược tới kỳ gần nhất, hôm sau ngày thi, hoặc mốc admin nhập). */
export function jlptNewsOn(today: string, milestones: JlptMilestone[] = []): JlptNews | null {
  const exam = nextJlpt(today), days = Math.round((Date.parse(exam) - Date.parse(today)) / DAY);
  const own = milestones.find(m => m.date === today);
  if (own) return { kind: 'milestone', exam, days, text: own.text };
  if (COUNTDOWN.includes(days)) return { kind: 'countdown', exam, days };
  const yesterday = plus(today, -1);
  if (nextJlpt(yesterday) === yesterday) return { kind: 'after', exam: yesterday, days: -1 };
  return null;
}

// ---- Văn hoá Nhật: ngày lễ, sự kiện theo ngày ----
type JpEvent = { name: string; jp: string; note: string };
const FIXED: Record<string, JpEvent> = {
  '01-01': { name: 'Tết Nhật (お正月)', jp: 'お正月', note: 'Người Nhật đi lễ đền đầu năm (初詣), ăn おせち料理 và trẻ em được nhận tiền lì xì お年玉.' },
  '02-03': { name: 'Lễ Setsubun', jp: '節分', note: 'Ngày giao mùa, mọi người rải đậu và hô「鬼は外！福は内！」(Quỷ ra ngoài! Phúc vào nhà!).' },
  '02-11': { name: 'Ngày Quốc khánh Nhật', jp: '建国記念の日', note: 'Ngày lễ kỷ niệm lập quốc, là ngày nghỉ toàn quốc ở Nhật.' },
  '02-14': { name: 'Valentine kiểu Nhật', jp: 'バレンタインデー', note: 'Ở Nhật, con gái tặng sô-cô-la cho con trai: 本命チョコ cho người thương, 義理チョコ cho đồng nghiệp, bạn bè.' },
  '02-23': { name: 'Sinh nhật Thiên hoàng', jp: '天皇誕生日', note: 'Ngày nghỉ lễ toàn quốc mừng sinh nhật Thiên hoàng.' },
  '03-03': { name: 'Lễ hội búp bê Hinamatsuri', jp: 'ひな祭り', note: 'Ngày của bé gái: gia đình bày búp bê ひな人形 và cầu chúc con gái khoẻ mạnh, hạnh phúc.' },
  '03-14': { name: 'White Day', jp: 'ホワイトデー', note: 'Một tháng sau Valentine, con trai đáp lễ quà cho người đã tặng sô-cô-la mình.' },
  '04-01': { name: 'Mùa hoa anh đào', jp: 'お花見', note: 'Đầu tháng 4 là mùa お花見: mọi người trải bạt ngồi ăn uống dưới tán hoa anh đào. Đây cũng là ngày bắt đầu năm tài chính và năm học mới.' },
  '04-29': { name: 'Ngày Showa, mở đầu Tuần lễ vàng', jp: '昭和の日', note: 'Mở đầu ゴールデンウィーク, chuỗi ngày nghỉ dài nhất năm ở Nhật.' },
  '05-03': { name: 'Ngày Hiến pháp', jp: '憲法記念日', note: 'Một trong các ngày nghỉ của Tuần lễ vàng.' },
  '05-04': { name: 'Ngày Xanh', jp: 'みどりの日', note: 'Ngày dành cho thiên nhiên, cây xanh, nằm giữa Tuần lễ vàng.' },
  '05-05': { name: 'Ngày Thiếu nhi Nhật', jp: 'こどもの日', note: 'Nhà có con trai treo cờ cá chép こいのぼり, mong con mạnh mẽ như cá chép vượt thác.' },
  '07-07': { name: 'Lễ Thất tịch Tanabata', jp: '七夕', note: 'Mọi người viết điều ước lên giấy màu 短冊 rồi treo lên cành tre.' },
  '08-11': { name: 'Ngày của Núi', jp: '山の日', note: 'Ngày nghỉ lễ để cảm ơn núi rừng, mở đầu kỳ nghỉ hè Obon của nhiều công ty.' },
  '08-13': { name: 'Lễ Obon', jp: 'お盆', note: 'Người Nhật về quê thăm mộ, đón linh hồn tổ tiên về nhà, cả nước có lễ hội múa 盆踊り.' },
  '10-31': { name: 'Halloween ở Nhật', jp: 'ハロウィン', note: 'Giới trẻ hoá trang và tụ tập đông nhất ở khu Shibuya, Tokyo.' },
  '11-03': { name: 'Ngày Văn hoá', jp: '文化の日', note: 'Ngày nghỉ lễ tôn vinh văn hoá, nhiều bảo tàng mở cửa miễn phí.' },
  '11-15': { name: 'Lễ Shichi-Go-San', jp: '七五三', note: 'Bé trai 3, 5 tuổi và bé gái 3, 7 tuổi mặc kimono đi lễ đền, được tặng kẹo 千歳飴 cầu sống lâu.' },
  '11-23': { name: 'Ngày Cảm tạ Lao động', jp: '勤労感謝の日', note: 'Ngày nghỉ để cảm ơn những người lao động.' },
  '12-25': { name: 'Giáng sinh kiểu Nhật', jp: 'クリスマス', note: 'Ở Nhật, Giáng sinh là dịp hẹn hò của các cặp đôi, và nhiều nhà ăn gà rán cùng bánh kem dâu.' },
  '12-31': { name: 'Đêm giao thừa Omisoka', jp: '大晦日', note: 'Người Nhật ăn mì 年越しそば và nghe chuông chùa đánh 108 tiếng (除夜の鐘) để xua đi phiền não.' },
};
/** Thứ Hai thứ n của tháng (ngày lễ "Happy Monday"). */
const nthMonday = (y: number, m: number, n: number) => {
  const d = new Date(Date.UTC(y, m - 1, 1));
  d.setUTCDate(1 + ((8 - d.getUTCDay()) % 7) + (n - 1) * 7);
  return d.toISOString().slice(0, 10);
};
const MONDAYS: [month: number, nth: number, ev: JpEvent][] = [
  [1, 2, { name: 'Lễ Thành nhân', jp: '成人の日', note: 'Các bạn tròn tuổi trưởng thành mặc kimono, vest dự lễ ở địa phương.' }],
  [7, 3, { name: 'Ngày của Biển', jp: '海の日', note: 'Ngày nghỉ lễ cảm ơn biển cả, nhiều bãi biển chính thức mở mùa tắm.' }],
  [9, 3, { name: 'Ngày Kính lão', jp: '敬老の日', note: 'Ngày bày tỏ lòng kính trọng với người cao tuổi; Nhật là nước có tuổi thọ cao nhất thế giới.' }],
  [10, 2, { name: 'Ngày Thể thao', jp: 'スポーツの日', note: 'Nhiều trường tổ chức đại hội thể thao 運動会 quanh dịp này.' }],
];
/** Ngày lễ / sự kiện Nhật đúng hôm nay (nếu có). */
export function jpEventOn(today: string): JpEvent | null {
  const y = Number(today.slice(0, 4));
  const monday = MONDAYS.find(([m, n]) => nthMonday(y, m, n) === today);
  return monday ? monday[2] : FIXED[today.slice(5)] || null;
}

/** Chủ đề văn hoá thường ngày (không có ngày lễ): nhóm theo mùa, xoay vòng. */
export const CULTURE_TOPICS: { months: number[]; title: string; jp: string; note: string }[] = [
  { months: [12, 1, 2], title: 'Ngồi kotatsu mùa đông', jp: 'こたつ', note: 'Bàn sưởi こたつ là "đặc sản" mùa đông Nhật: chui vào rồi là không muốn ra. Câu cửa miệng: こたつから出られない！' },
  { months: [12, 1, 2], title: 'Tắm onsen ngày lạnh', jp: '温泉', note: 'Tắm suối nước nóng 温泉 phải tắm sạch trước khi vào bồn, không cho khăn vào nước và giữ yên lặng.' },
  { months: [12, 1, 2], title: 'Lời chào cuối năm', jp: 'よいお年を', note: 'Trước Tết người Nhật chào nhau「よいお年を」(Chúc năm mới tốt lành); sang năm mới mới nói「あけましておめでとう」.' },
  { months: [3, 4, 5], title: 'Hanami ngắm hoa', jp: 'お花見', note: 'Dự báo hoa nở 桜前線 được đưa tin hằng ngày; dân văn phòng thường cử người đi giữ chỗ ngắm hoa từ sáng.' },
  { months: [3, 4, 5], title: 'Lễ nhập học, nhập công ty', jp: '入学式・入社式', note: 'Năm học và năm làm việc ở Nhật bắt đầu từ tháng 4, nên tháng 4 là mùa "người mới" 新人.' },
  { months: [3, 4, 5], title: 'Mùa mưa tsuyu sắp tới', jp: '梅雨', note: 'Từ tháng 6, Nhật vào mùa mưa 梅雨 kéo dài cả tháng; người Nhật treo búp bê てるてる坊主 cầu trời nắng.' },
  { months: [6, 7, 8], title: 'Lễ hội mùa hè', jp: '夏祭り', note: 'Mùa hè có lễ hội 夏祭り: mặc yukata, ăn takoyaki, chơi vớt cá vàng và xem pháo hoa 花火大会.' },
  { months: [6, 7, 8], title: 'Chuông gió furin', jp: '風鈴', note: 'Tiếng chuông gió 風鈴 leng keng giúp người Nhật thấy mát hơn trong những ngày oi bức.' },
  { months: [6, 7, 8], title: 'Mì lạnh somen', jp: 'そうめん', note: 'Mùa hè người Nhật ăn mì lạnh そうめん, có nơi còn thả mì chảy theo ống tre 流しそうめん.' },
  { months: [9, 10, 11], title: 'Ngắm lá đỏ', jp: '紅葉狩り', note: 'Mùa thu người Nhật đi "săn lá đỏ" 紅葉狩り, đẹp nhất ở Kyoto và Nikko.' },
  { months: [9, 10, 11], title: 'Ngắm trăng thu', jp: 'お月見', note: 'Đêm trăng rằm mùa thu, người Nhật bày bánh dango và cỏ lau để ngắm trăng お月見.' },
  { months: [9, 10, 11], title: 'Mùa thu ăn ngon', jp: '食欲の秋', note: 'Người Nhật nói 食欲の秋 (mùa thu ăn ngon): khoai lang nướng, hạt dẻ, cá thu đao さんま.' },
  { months: [], title: 'Cúi chào', jp: 'お辞儀', note: 'Người Nhật cúi chào お辞儀 với nhiều mức: 15° khi gặp, 30° khi chào khách, 45° khi xin lỗi hoặc cảm ơn sâu sắc.' },
  { months: [], title: 'Phân loại rác', jp: 'ゴミの分別', note: 'Rác ở Nhật chia thành rác cháy được 燃えるゴミ, không cháy được 燃えないゴミ, chai lọ, nhựa… và đổ đúng ngày quy định.' },
  { months: [], title: 'Văn hoá konbini', jp: 'コンビニ', note: 'Cửa hàng tiện lợi コンビニ mở 24/7: có thể đóng tiền điện, gửi đồ, in tài liệu và mua cơm hộp nóng.' },
  { months: [], title: 'Phép lịch sự trên tàu', jp: '電車のマナー', note: 'Trên tàu ở Nhật không nói chuyện điện thoại, để điện thoại chế độ im lặng マナーモード và nhường ghế ưu tiên.' },
  { months: [], title: 'Cơm hộp bento', jp: 'お弁当', note: 'Bento お弁当 được sắp xếp rất đẹp mắt; có cả bento nhà ga 駅弁 đặc trưng cho từng vùng.' },
  { months: [], title: 'Quà đặc sản omiyage', jp: 'お土産', note: 'Đi du lịch về, người Nhật thường mua quà お土産 (thường là bánh kẹo đặc sản) chia cho đồng nghiệp.' },
  { months: [], title: 'Trao danh thiếp', jp: '名刺交換', note: 'Trao danh thiếp 名刺 bằng hai tay, chữ quay về phía người nhận, nhận xong đặt trên bàn chứ không cất ngay.' },
  { months: [], title: '"Itadakimasu" trước bữa ăn', jp: 'いただきます', note: 'Trước khi ăn nói「いただきます」, ăn xong nói「ごちそうさまでした」để cảm ơn người nấu và thức ăn.' },
];
export function cultureOf(today: string) {
  const ev = jpEventOn(today);
  if (ev) return { title: ev.name, jp: ev.jp, note: ev.note, event: true };
  const m = Number(today.slice(5, 7));
  const pool = CULTURE_TOPICS.filter(t => !t.months.length || t.months.includes(m));
  const t = pool[dayNumber(today) % pool.length];
  return { title: t.title, jp: t.jp, note: t.note, event: false };
}

// ---- Mẹo học, mẹo thi (bản soạn sẵn; AI viết lại cho mới mỗi lần) ----
export const STUDY_TIPS: { title: string; points: string[] }[] = [
  { title: 'Học 15 phút mỗi ngày hơn 3 tiếng cuối tuần', points: ['Não nhớ lâu hơn khi gặp lại kiến thức nhiều lần, cách nhau vài ngày', 'Đặt giờ học cố định, ví dụ ngay sau bữa tối', 'Giữ chuỗi ngày học để có thêm động lực'] },
  { title: 'Học từ vựng theo câu, đừng học từ đơn lẻ', points: ['Mỗi từ mới, chép lại một câu ví dụ', 'Đọc to câu đó 3 lần', 'Tự đặt một câu của chính mình với từ đó'] },
  { title: 'Ôn lại theo nhịp 1–3–7 ngày', points: ['Ôn lại từ mới sau 1 ngày, 3 ngày, rồi 7 ngày', 'Từ nào sai thì đưa về lại vòng đầu', 'Lưu từ khó vào Sổ tay để ôn nhanh'] },
  { title: 'Shadowing để nói trôi chảy', points: ['Nghe một câu ngắn, dừng lại rồi nói đuổi theo', 'Bắt chước cả ngữ điệu, không chỉ phát âm', 'Mỗi ngày 5 phút là đủ thấy khác biệt sau 1 tháng'] },
  { title: 'Học kanji qua bộ thủ', points: ['Nhớ các bộ thủ hay gặp trước: 亻, 氵, 口, 木…', 'Ghép nghĩa các bộ để đoán nghĩa chữ', 'Tự bịa một câu chuyện nhỏ để nhớ chữ'] },
  { title: 'Ghi chú lỗi sai của chính mình', points: ['Sau mỗi bài luyện, chép lại câu sai và lý do', 'Cuối tuần đọc lại cả danh sách', 'Lỗi lặp lại là chỗ cần ôn kỹ nhất'] },
  { title: 'Đổi điện thoại sang tiếng Nhật', points: ['Bạn sẽ gặp các từ như 設定, 通知, 削除 mỗi ngày', 'Học tiếng Nhật trong lúc dùng máy như bình thường', 'Không nhớ thì đổi lại tạm thời, không sao cả'] },
  { title: 'Nghe thụ động khi làm việc khác', points: ['Bật podcast, video tiếng Nhật khi rửa bát, đi xe', 'Không cần hiểu hết, tai sẽ quen dần với tốc độ nói', 'Kết hợp với nghe chủ động vài phút mỗi ngày'] },
  { title: 'Viết nhật ký 3 câu bằng tiếng Nhật', points: ['Viết 3 câu ngắn về ngày hôm nay', 'Dùng ngữ pháp vừa học được', 'Nhờ AI sửa lỗi rồi đọc lại bản đúng'] },
  { title: 'Học trước khi ngủ', points: ['Ôn từ vựng 10 phút trước khi ngủ giúp nhớ tốt hơn', 'Sáng hôm sau ôn nhanh lại một lượt', 'Không cần học từ mới, chỉ cần ôn'] },
  { title: 'Đặt mục tiêu nhỏ, cụ thể', points: ['"Học 10 từ mỗi ngày" dễ làm hơn "giỏi tiếng Nhật"', 'Chia mục tiêu lớn thành việc nhỏ từng tuần', 'Tự thưởng khi hoàn thành'] },
  { title: 'Đọc to khi học', points: ['Đọc to giúp nhớ cả âm lẫn chữ', 'Bạn sẽ phát hiện chỗ mình đọc sai', 'Ghi âm lại để so với bản gốc'] },
];
export const EXAM_TIPS: { title: string; points: string[] }[] = [
  { title: 'Làm phần Chữ – Từ vựng thật nhanh', points: ['Phần này không cần suy nghĩ lâu: biết thì chọn, không biết thì đoán', 'Dành thời gian còn dư cho Ngữ pháp và Đọc hiểu', 'Đừng bỏ trống câu nào, JLPT không trừ điểm câu sai'] },
  { title: 'Đọc câu hỏi trước khi đọc đoạn văn', points: ['Biết cần tìm gì thì đọc nhanh hơn', 'Gạch chân từ khoá trong câu hỏi', 'Đáp án thường nằm gần từ khoá đó trong bài'] },
  { title: 'Bài nghe: đọc trước các đáp án', points: ['Tranh thủ lúc nghe ví dụ để đọc lướt các lựa chọn', 'Chú ý từ đảo ý như でも, しかし, ところが', 'Nghe xong chọn ngay, đừng tiếc câu trước'] },
  { title: 'Chú ý điểm liệt từng phần', points: ['JLPT có điểm tối thiểu cho từng phần, không chỉ tổng điểm', 'Đừng bỏ hẳn phần nào dù đó là phần yếu', 'Luyện đều cả 3 phần trong tháng cuối'] },
  { title: 'Luyện đề bấm giờ như thi thật', points: ['Làm đề trọn vẹn trong đúng thời gian quy định', 'Tập tô phiếu trả lời ngay khi làm', 'Chấm điểm và xem kỹ giải thích câu sai'] },
  { title: 'Câu sắp xếp (★): tìm cặp ghép trước', points: ['Ghép những mảnh chắc chắn đi liền với nhau trước', 'Xác định động từ cuối câu', 'Điền xong đọc lại cả câu xem có tự nhiên không'] },
  { title: 'Đọc hiểu dài: đọc đoạn đầu và đoạn cuối', points: ['Ý chính thường nằm ở đầu hoặc cuối bài', 'Câu hỏi về ý tác giả: tìm câu có のだ, と思う, べきだ', 'Đừng dịch từng chữ, đọc để nắm ý'] },
  { title: 'Chuẩn bị đồ trước ngày thi', points: ['Phiếu dự thi, giấy tờ tuỳ thân, bút chì 2B, tẩy, đồng hồ đeo tay', 'Xem trước đường đến điểm thi', 'Ngủ đủ giấc, không thức khuya học dồn'] },
  { title: 'Tháng cuối: ôn chứ đừng học mới', points: ['Tập trung ôn lại ngữ pháp và từ hay sai', 'Mỗi ngày một đề hoặc một phần đề', 'Giữ nhịp sinh hoạt giống giờ thi'] },
  { title: 'Bài nghe khó: đừng hoảng', points: ['Bỏ lỡ một câu thì bỏ qua, tập trung câu tiếp theo', 'Ghi chú nhanh bằng ký hiệu khi nghe', 'Phần 即時応答 nghe một lần, chọn theo cảm giác tự nhiên'] },
];

// ---- Bản soạn sẵn (khi tắt AI hoặc AI lỗi) ----
export type DailyPost = { title: string; body: string };
export type VocabItem = { word: string; kana: string; meaning: string; level: string; ex?: string; exMeaning?: string };
export type GrammarPoint = { structure: string; meaning: string; explanation: string; ex?: string; exMeaning?: string; level: string };
export type KanjiPoint = { kanji: string; hanViet: string; on: string; kun: string; meaning: string; level?: string; mnemonic?: string };

export const vocabPost = (w: VocabItem): DailyPost => ({
  title: `Từ ${w.level} hôm nay: ${w.word}${w.kana && w.kana !== w.word ? `（${w.kana}）` : ''}`,
  body: [`**${w.word}**${w.kana && w.kana !== w.word ? ` – ${w.kana}` : ''}: ${w.meaning}`, w.ex && `Ví dụ: ${w.ex}\n→ ${w.exMeaning || ''}`.trim(), 'Thử đặt một câu với từ này trong phần bình luận nhé!'].filter(Boolean).join('\n\n'),
});
export const grammarPost = (g: GrammarPoint): DailyPost => ({
  title: `Ngữ pháp ${g.level}: ${g.structure.split(/[:：(（]/)[0].trim().slice(0, 60)}`,
  body: [`**${g.structure}** – ${g.meaning}`, g.explanation, g.ex && `Ví dụ: ${g.ex}\n→ ${g.exMeaning || ''}`.trim()].filter(Boolean).join('\n\n'),
});
export const kanjiPost = (k: KanjiPoint): DailyPost => ({
  title: `Kanji hôm nay: ${k.kanji} (${k.hanViet})`,
  body: [`**${k.kanji}** – ${k.hanViet}: ${k.meaning}`, `- Âm On: ${k.on || '—'}\n- Âm Kun: ${k.kun || '—'}`, k.mnemonic && `Mẹo nhớ: ${k.mnemonic}`].filter(Boolean).join('\n\n'),
});
const tipPost = (t: { title: string; points: string[] }): DailyPost => ({ title: t.title, body: t.points.map(p => `- ${p}`).join('\n') });
export const studyTipOf = (today: string) => STUDY_TIPS[dayNumber(today) % STUDY_TIPS.length];
export const examTipOf = (today: string) => EXAM_TIPS[dayNumber(today) % EXAM_TIPS.length];
export const studyPost = (today: string) => tipPost(studyTipOf(today));
export const examPost = (today: string) => tipPost(examTipOf(today));
export const culturePost = (today: string): DailyPost => {
  const c = cultureOf(today);
  return { title: c.event ? `Hôm nay ở Nhật: ${c.title}` : `Văn hoá Nhật: ${c.title}`, body: `**${c.jp}**\n\n${c.note}` };
};
export function jlptPost(n: JlptNews): DailyPost {
  if (n.kind === 'milestone') return { title: `Tin kỳ thi JLPT: ${n.text}`.slice(0, 120), body: `${n.text}\n\nKỳ thi gần nhất: **${dmy(n.exam)}** (còn ${n.days} ngày).` };
  if (n.kind === 'after') return { title: 'Hoàn thành kỳ thi JLPT rồi, お疲れさまでした！', body: `Kỳ thi JLPT ngày ${dm(n.exam)} đã xong. Dù làm bài thế nào, bạn đã rất cố gắng!\n\nKết quả thường có sau khoảng 2 tháng. Trong lúc chờ, hãy nghỉ ngơi một chút rồi tiếp tục giữ thói quen học mỗi ngày nhé.` };
  if (n.days === 0) return { title: 'Hôm nay thi JLPT, がんばって！', body: `Chúc các bạn thi JLPT hôm nay (${dm(n.exam)}) thật bình tĩnh và tự tin.\n\n- Nhớ mang phiếu dự thi, giấy tờ tuỳ thân, bút chì, tẩy\n- Đến sớm 30 phút\n- Đừng bỏ trống câu nào` };
  return { title: `Còn ${n.days} ngày nữa là thi JLPT`, body: `Kỳ thi JLPT ngày **${dmy(n.exam)}** đang đến gần.\n\n${n.days >= 30 ? '- Lên kế hoạch ôn từng phần mỗi tuần\n- Mỗi tuần làm ít nhất một đề thi thử' : n.days >= 7 ? '- Mỗi ngày một đề, bấm giờ như thi thật\n- Ôn lại ngữ pháp và kanji hay sai' : '- Ôn nhẹ, không học thêm kiến thức mới\n- Chuẩn bị giấy tờ, xem đường đến điểm thi\n- Ngủ đủ giấc'}` };
}

// ---- Xoay vòng chủ đề trong ngày ----
const ROTATION: DailyTopicId[] = ['vocab', 'study', 'grammar', 'culture', 'kanji', 'exam'];
/** Chủ đề cho từng giờ đăng hôm nay. Có mốc kỳ thi thì tin kỳ thi lên đầu; có ngày lễ Nhật thì văn hoá vào hôm đó. */
export function topicsForDay(today: string, s: Pick<DailySettings, 'hours' | 'topics' | 'milestones'>): DailyTopicId[] {
  const n = s.hours.length;
  const out: DailyTopicId[] = [];
  if (s.topics.jlpt && jlptNewsOn(today, s.milestones)) out.push('jlpt');
  if (s.topics.culture && jpEventOn(today)) out.push('culture');
  const pool = ROTATION.filter(t => s.topics[t] && !out.includes(t));
  const start = pool.length ? (dayNumber(today) * Math.max(1, n)) % pool.length : 0;
  for (let i = 0; out.length < n && i < pool.length; i++) out.push(pool[(start + i) % pool.length]);
  return out.slice(0, n);
}

// ---- Tin từ trang chính thức JLPT ----
// JEES (info.jees-jlpt.jp): đơn vị tổ chức thi tại Nhật. jlpt.jp: trang chung của Quỹ Giao lưu Quốc tế Nhật Bản và JEES
// (đang bảo trì tới đầu tháng 2/2027; mở lại có mục tin là tự đọc được).
export const NEWS_SOURCES = [
  { id: 'jees', url: 'https://info.jees-jlpt.jp/', name: 'JEES', about: 'Trang chính thức JEES, đơn vị tổ chức JLPT tại Nhật Bản. Tin về thủ tục (đăng ký, phiếu dự thi, gửi kết quả) áp dụng cho thí sinh thi ở Nhật; thí sinh ở Việt Nam theo dõi thêm thông báo của đơn vị tổ chức tại Việt Nam.' },
  { id: 'jlpt', url: 'https://www.jlpt.jp/', name: 'JLPT', about: 'Trang chính thức của kỳ thi JLPT (Quỹ Giao lưu Quốc tế Nhật Bản và JEES).' },
] as const;
export type NewsSourceId = typeof NEWS_SOURCES[number]['id'];
export const newsSource = (id: string) => NEWS_SOURCES.find(s => s.id === id) || NEWS_SOURCES[0];
export const JEES_URL = NEWS_SOURCES[0].url;
export type JeesNews = { date: string; title: string; url: string; source?: NewsSourceId };
/** Tin đáng đăng: liên quan kỳ thi (lịch, đăng ký, kết quả…), bỏ tin nội bộ như chính sách, tuyển dụng. */
export const JEES_RELEVANT = /試験|受験|申込|申し込み|結果|合否|認定|日程|会場|JLPT|Test|test|exam|Exam|registration|Registration|result/;
const decode = (s: string) => s.replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
/** Đọc danh sách tin: mỗi tin bắt đầu bằng ngày ("2026.12.07", "2026/12/07" hoặc "2026年12月7日") đứng đầu một khối chữ, theo sau là tiêu đề.
 *  Không phụ thuộc class HTML (trang hay đổi giao diện); ngày nằm giữa câu (trong tiêu đề) không bị tính là tin. */
export function parseJeesNews(html: string, base: string = JEES_URL, source: NewsSourceId = 'jees'): JeesNews[] {
  const out: JeesNews[] = [];
  const re = /(\d{4})(?:[.\/](\d{1,2})[.\/](\d{1,2})|年(\d{1,2})月(\d{1,2})日)(?!\d)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) && out.length < 30) {
    const before = html.slice(Math.max(0, m.index - 200), m.index).replace(/(&nbsp;|\s)+$/g, '');
    if (before && !before.endsWith('>')) continue; // ngày nằm giữa câu
    const tail = html.slice(m.index + m[0].length, m.index + m[0].length + 1500);
    const text = decode(tail.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(p|li|dd|dt|div|h\d|tr|td|br)\s*>|<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' '))
      .split('\n').map(l => l.replace(/[\s▶►▸>＞]+/g, ' ').replace(/^[)）:：\-–]\s*/, '').trim()).filter(Boolean);
    const title = (text[0] || '').slice(0, 140);
    if (!title || /^\d{4}(?:[.\/]\d{1,2}[.\/]\d{1,2}|年\d{1,2}月\d{1,2}日)/.test(title) || title.length < 6) continue;
    const href = /href=["']([^"']+)["']/i.exec(tail.slice(0, 600))?.[1];
    let url = base;
    try { if (href && !href.startsWith('#') && !href.startsWith('mailto:')) url = new URL(decode(href), base).toString(); } catch { /* giữ trang chủ */ }
    const date = `${m[1]}-${(m[2] || m[4]).padStart(2, '0')}-${(m[3] || m[5]).padStart(2, '0')}`;
    if (!Number.isFinite(Date.parse(date)) || out.some(n => n.date === date && n.title === title)) continue;
    out.push({ date, title, url: url.startsWith('https://') ? url : base, source });
  }
  return out;
}
export const jeesKey = (n: Pick<JeesNews, 'date' | 'title' | 'source'>) => `${n.source && n.source !== 'jees' ? `${n.source}:` : ''}${n.date}|${n.title.slice(0, 60)}`;
export const jeesPost = (n: JeesNews): DailyPost => ({
  title: `Tin kỳ thi JLPT (${dm(n.date)}): ${n.title}`.slice(0, 120),
  body: `Trang chính thức ${newsSource(n.source || 'jees').name} vừa đăng:\n\n**${n.title}**\n\nBấm nút bên dưới để xem chi tiết.`,
});
