// "Sống ở Nhật" — nhập vai thực tập sinh (技能実習生) làm ở nhà máy. Kịch bản viết sẵn, rẽ nhánh theo câu trả lời.
// Ruby: {漢字|かな}. Choice.k = cách đọc chấp nhận khi gõ (kana hoặc romaji).

import { JOB_SCENES } from './lifeJobScenes';

export type LifeStat = { yen?: number; hp?: number; trust?: number; ja?: number };
export type LifePlace = 'airport' | 'dorm' | 'factory' | 'konbini' | 'station' | 'cityhall' | 'clinic' | 'super' | 'post' | 'izakaya' | 'shrine' | 'school' | 'renkon' | 'ichigo' | 'suisan' | 'genba' | 'fukuya' | 'biyoin';
/** Diện nghề, chọn khi bắt đầu: quyết định nơi làm, đồ bảo hộ, ca làm và vài màn riêng. */
export type LifeJob = 'kojo' | 'renkon' | 'ichigo' | 'suisan' | 'tobi';
export interface LifeLine { who: string; ja: string; vi: string }
export interface LifeChoice { ja: string; vi: string; ok: boolean; k?: string[]; note: string; reply?: LifeLine }
export interface LifeBeat { lines: LifeLine[]; ask?: { q: string; choices: LifeChoice[] } }
/** npc: who the player talks to inside the place to start the scene (default: first speaker). */
export interface LifeScene { id: string; chapter: number; place: LifePlace; npc?: string; title: string; goal: string; time: string; beats: LifeBeat[]; reward: LifeStat }

export const LIFE_PLACES: Record<LifePlace, { name: string; ja: string; color: string; sky: [string, string] }> = {
  airport: { name: 'Sân bay', ja: '{空港|くうこう}', color: '#7dd3fc', sky: ['#bfe3ff', '#eaf6ff'] },
  dorm: { name: 'Ký túc xá', ja: '{寮|りょう}', color: '#fca5a5', sky: ['#ffd8b5', '#fff1e0'] },
  factory: { name: 'Nhà máy', ja: '{工場|こうじょう}', color: '#94a3b8', sky: ['#cfd8e3', '#eef2f7'] },
  konbini: { name: 'Konbini', ja: 'コンビニ', color: '#86efac', sky: ['#1e293b', '#334155'] },
  station: { name: 'Nhà ga', ja: '{駅|えき}', color: '#c4b5fd', sky: ['#c7d2fe', '#eef2ff'] },
  cityhall: { name: 'Ủy ban', ja: '{市役所|しやくしょ}', color: '#fde68a', sky: ['#fef3c7', '#fffbeb'] },
  clinic: { name: 'Phòng khám', ja: '{病院|びょういん}', color: '#a5f3fc', sky: ['#e0f7fa', '#f5feff'] },
  super: { name: 'Siêu thị', ja: 'スーパー', color: '#fdba74', sky: ['#ffedd5', '#fff7ed'] },
  post: { name: 'Bưu điện', ja: '{郵便局|ゆうびんきょく}', color: '#f87171', sky: ['#fee2e2', '#fff5f5'] },
  izakaya: { name: 'Quán nhậu', ja: '{居酒屋|いざかや}', color: '#b45309', sky: ['#422006', '#78350f'] },
  shrine: { name: 'Đền thần', ja: '{神社|じんじゃ}', color: '#ef4444', sky: ['#fde7d9', '#fff7ed'] },
  school: { name: 'Lớp tiếng Nhật', ja: '{日本語教室|にほんごきょうしつ}', color: '#a7f3d0', sky: ['#dcfce7', '#f0fdf4'] },
  renkon: { name: 'Ruộng sen', ja: '{蓮田|はすだ}', color: '#a16207', sky: ['#e7e0cf', '#f6f2e8'] },
  ichigo: { name: 'Nhà kính dâu', ja: 'いちごハウス', color: '#f43f5e', sky: ['#ffe4e6', '#fff1f2'] },
  suisan: { name: 'Xưởng thủy sản', ja: '{水産|すいさん}{工場|こうじょう}', color: '#0ea5e9', sky: ['#dbeafe', '#f0f9ff'] },
  genba: { name: 'Công trường', ja: '{工事|こうじ}{現場|げんば}', color: '#eab308', sky: ['#fef9c3', '#fefce8'] },
  fukuya: { name: 'Cửa hàng quần áo', ja: '{服屋|ふくや}', color: '#f9a8d4', sky: ['#fce7f3', '#fdf2f8'] },
  biyoin: { name: 'Tiệm cắt tóc', ja: '{美容院|びよういん}', color: '#c4b5fd', sky: ['#ede9fe', '#f5f3ff'] },
};

export const LIFE_JOBS: Record<LifeJob, { name: string; ja: string; place: LifePlace; icon: string; desc: string }> = {
  kojo: { name: 'Nhà máy cơ khí', ja: '{機械|きかい}{部品|ぶひん}{工場|こうじょう}', place: 'factory', icon: '🏭', desc: 'Phân loại linh kiện trên dây chuyền, ca làm đều đặn.' },
  renkon: { name: 'Đào củ sen', ja: 'レンコン{農家|のうか}', place: 'renkon', icon: '🪷', desc: 'Lội bùn ruộng sen, xịt vòi nước rút củ. Mùa đông rất lạnh.' },
  ichigo: { name: 'Nhà kính dâu tây', ja: 'いちご{農家|のうか}', place: 'ichigo', icon: '🍓', desc: 'Hái dâu chín, xếp hộp trong nhà kính nóng ẩm.' },
  suisan: { name: 'Chế biến thủy sản', ja: '{水産加工|すいさんかこう}', place: 'suisan', icon: '🐟', desc: 'Lọc xương cá hồi, cân và đóng thùng trong xưởng lạnh.' },
  tobi: { name: 'Xây dựng giàn giáo', ja: 'とび{職|しょく}', place: 'genba', icon: '🏗️', desc: 'Lắp giàn giáo trên cao, họp KY an toàn mỗi sáng.' },
};
/** Every job's workplace (the factory included). */
export const WORKPLACES = Object.values(LIFE_JOBS).map(j => j.place);

/** Nhân vật: tên hiển thị, màu tóc / áo cho chân dung vẽ bằng SVG, giọng đọc. */
/** bond: two lines unlocked as you get closer (2 and 3 hearts); gift: given once at 3 hearts. */
export interface LifeCast { name: string; role: string; rj: string; hair: string; shirt: string; voice: 'nanami' | 'keita'; hi: LifeLine[]; bond?: [LifeLine, LifeLine]; gift?: { vi: string; stat: LifeStat } }
const L = (who: string, ja: string, vi: string): LifeLine => ({ who, ja, vi });
/** Nhân vật: tên, vai (tiếng Việt / tiếng Nhật cho AI), màu tóc / áo, giọng đọc, câu chào khi bắt chuyện. */
export const LIFE_CAST: Record<string, LifeCast> = {
  tanaka: { name: '{田中|たなか}さん', role: 'Cán bộ nghiệp đoàn', rj: '技能実習生を世話する監理団体の職員', hair: '#2b2b2b', shirt: '#2563eb', voice: 'keita', hi: [L('tanaka', '{困|こま}ったことがあったら、いつでも{相談|そうだん}してくださいね。', 'Có gì khó khăn cứ trao đổi với tôi bất cứ lúc nào nhé.')], bond: [L('tanaka', 'グエンさん、{最近|さいきん}{日本語|にほんご}が{上手|じょうず}になりましたね。', 'Dạo này tiếng Nhật của bạn giỏi lên nhiều đấy.'), L('tanaka', 'これ、{私|わたし}の{地元|じもと}のお{菓子|かし}です。どうぞ。', 'Đây là bánh đặc sản quê tôi. Bạn ăn đi.')], gift: { vi: 'Bánh đặc sản (お菓子): thể lực +20', stat: {hp: 20} } },
  kanri: { name: '{鈴木|すずき}さん', role: 'Quản lý ký túc xá', rj: '寮の管理人', hair: '#6b7280', shirt: '#16a34a', voice: 'nanami', hi: [L('kanri', 'お{帰|かえ}りなさい。{今日|きょう}も{一日|いちにち}お{疲|つか}れさま。', 'Về rồi à. Hôm nay cũng vất vả rồi.')], bond: [L('kanri', '{寒|さむ}くなったから、{毛布|もうふ}をもう{一枚|いちまい}あげるね。', 'Trời lạnh rồi, cô cho thêm một cái chăn nhé.'), L('kanri', 'あなたはいつもゴミ{出|だ}しが{丁寧|ていねい}で{助|たす}かるわ。', 'Cháu lúc nào cũng đổ rác cẩn thận, cô đỡ lo lắm.')], gift: { vi: 'Chăn ấm (毛布): thể lực +25', stat: {hp: 25} } },
  yamamoto: { name: '{山本|やまもと}{班長|はんちょう}', role: 'Tổ trưởng', rj: '工場の班長（実習生の上司）', hair: '#1f2937', shirt: '#f59e0b', voice: 'keita', hi: [L('yamamoto', 'お、{元気|げんき}そうだな。{安全第一|あんぜんだいいち}で{頼|たの}むよ。', 'Ồ, trông khỏe đấy. An toàn là trên hết nhé.')], bond: [L('yamamoto', 'お{前|まえ}、{最近|さいきん}{作業|さぎょう}が{速|はや}くなったな。', 'Dạo này cậu làm nhanh lên đấy.'), L('yamamoto', '{今度|こんど}、{技能検定|ぎのうけんてい}の{練習|れんしゅう}を{見|み}てやるよ。', 'Lần tới tôi sẽ kèm cậu luyện thi tay nghề.')], gift: { vi: 'Lời khen của tổ trưởng: uy tín +8', stat: {trust: 8} } },
  sato: { name: '{佐藤|さとう}さん', role: 'Đồng nghiệp', rj: '工場の同僚（同年代で親切）', hair: '#7c3aed', shirt: '#0ea5e9', voice: 'nanami', hi: [L('sato', 'あ、{休|やす}みの{日|ひ}は{何|なに}してるの？', 'À, ngày nghỉ bạn hay làm gì?')], bond: [L('sato', 'ねえ、{今度|こんど}の{休|やす}み、カラオケ{行|い}かない？', 'Này, ngày nghỉ tới đi karaoke không?'), L('sato', 'ベトナム{料理|りょうり}、{今度|こんど}{教|おし}えてよ！', 'Lần tới dạy tôi nấu món Việt nhé!')], gift: { vi: 'Hộp cơm tự làm (手作り弁当): thể lực +30', stat: {hp: 30} } },
  tenin: { name: '{店員|てんいん}', role: 'Nhân viên cửa hàng', rj: 'コンビニやスーパーの店員', hair: '#92400e', shirt: '#22c55e', voice: 'nanami', hi: [L('tenin', 'いらっしゃいませ。{何|なに}かお{探|さが}しですか。', 'Xin chào quý khách. Quý khách tìm gì ạ?')], bond: [L('tenin', 'いつもありがとうございます。{今日|きょう}もお{仕事|しごと}ですか。', 'Cảm ơn anh lúc nào cũng ghé. Hôm nay cũng đi làm ạ?'), L('tenin', 'これ、{新商品|しんしょうひん}のサンプルです。よかったらどうぞ。', 'Đây là hàng mẫu sản phẩm mới, anh dùng thử nhé.')], gift: { vi: 'Hàng mẫu (サンプル): thể lực +15', stat: {hp: 15} } },
  tonari: { name: '{隣|となり}の{人|ひと}', role: 'Hàng xóm', rj: '寮の隣に住む年配の日本人', hair: '#d1d5db', shirt: '#b45309', voice: 'nanami', hi: [L('tonari', 'こんにちは。{日本|にほん}の{生活|せいかつ}にはもう{慣|な}れた？', 'Chào cháu. Đã quen cuộc sống ở Nhật chưa?')], bond: [L('tonari', '{田舎|いなか}から{野菜|やさい}が{届|とど}いたの。{少|すこ}し{持|も}っていって。', 'Rau ở quê gửi lên, cháu cầm ít về nhé.'), L('tonari', 'ベトナムのお{正月|しょうがつ}はどんな{感|かん}じ？', 'Tết ở Việt Nam thế nào hả cháu?')], gift: { vi: 'Rau quê (野菜): thể lực +20, tiết kiệm ¥400', stat: {hp: 20, yen: 400} } },
  shokuin: { name: '{職員|しょくいん}', role: 'Nhân viên ủy ban', rj: '市役所の窓口職員', hair: '#374151', shirt: '#64748b', voice: 'keita', hi: [L('shokuin', '{番号札|ばんごうふだ}を{取|と}って、お{待|ま}ちください。', 'Xin lấy phiếu số thứ tự và chờ một chút.')], bond: [L('shokuin', '{手続|てつづ}きのことなら、いつでも{聞|き}いてくださいね。', 'Có việc gì về thủ tục cứ hỏi tôi nhé.'), L('shokuin', '{市|し}の{国際交流|こくさいこうりゅう}イベントがあるんですよ。', 'Thành phố có sự kiện giao lưu quốc tế đấy.')], gift: { vi: 'Vé sự kiện giao lưu: tiếng Nhật +10', stat: {ja: 10} } },
  isha: { name: '{医者|いしゃ}', role: 'Bác sĩ', rj: '町のクリニックの医者', hair: '#111827', shirt: '#f8fafc', voice: 'keita', hi: [L('isha', '{今日|きょう}はどうされましたか。', 'Hôm nay anh/chị bị làm sao?')], bond: [L('isha', '{最近|さいきん}、ちゃんと{寝|ね}ていますか。', 'Dạo này anh có ngủ đủ giấc không?'), L('isha', '{健康|けんこう}が{一番|いちばん}{大事|だいじ}ですよ。{無理|むり}しないでね。', 'Sức khỏe là quan trọng nhất. Đừng cố quá sức nhé.')], gift: { vi: 'Vitamin: thể lực +25', stat: {hp: 25} } },
  ekiin: { name: '{駅員|えきいん}', role: 'Nhân viên nhà ga', rj: '駅員', hair: '#1e3a8a', shirt: '#1d4ed8', voice: 'keita', hi: [L('ekiin', '{何|なに}かお{困|こま}りですか。', 'Quý khách có cần giúp gì không?')], bond: [L('ekiin', '{今日|きょう}は{電車|でんしゃ}、{時間通|じかんどお}りですよ。', 'Hôm nay tàu chạy đúng giờ đấy.'), L('ekiin', '{週末|しゅうまつ}は{名古屋|なごや}まで{行|い}くといいですよ。', 'Cuối tuần thử đi Nagoya xem.')], gift: { vi: 'Vé ưu đãi cuối tuần: tiết kiệm ¥600', stat: {yen: 600} } },
  kyokuin: { name: '{局員|きょくいん}', role: 'Nhân viên bưu điện', rj: '郵便局の窓口の局員', hair: '#4b5563', shirt: '#dc2626', voice: 'nanami', hi: [L('kyokuin', 'ご{用件|ようけん}をお{伺|うかが}いします。', 'Xin cho biết quý khách cần làm gì ạ.')], bond: [L('kyokuin', '{仕送|しおく}り、いつも{偉|えら}いですね。', 'Anh gửi tiền về nhà đều đặn, giỏi thật.'), L('kyokuin', '{年賀状|ねんがじょう}、ベトナムにも{送|おく}れますよ。', 'Thiệp năm mới cũng gửi sang Việt Nam được đấy.')], gift: { vi: 'Thiệp năm mới (年賀状): uy tín +5', stat: {trust: 5} } },
  tencho: { name: '{店長|てんちょう}', role: 'Chủ quán nhậu', rj: '居酒屋の気さくな店長', hair: '#111827', shirt: '#1f2937', voice: 'keita', hi: [L('tencho', 'へい、いらっしゃい！{何|なに}にしますか。', 'Vâng, mời vào! Quý khách dùng gì ạ?')], bond: [L('tencho', 'お、{常連|じょうれん}さんだね！いつもの？', 'Ồ, khách quen đây! Như mọi khi nhé?'), L('tencho', 'これはサービス。{店|みせ}のおごりだよ！', 'Món này quán mời, không tính tiền!')], gift: { vi: 'Món quán mời (サービス): thể lực +20', stat: {hp: 20} } },
  miko: { name: '{巫女|みこ}さん', role: 'Thiếu nữ phục vụ đền', rj: '神社の巫女', hair: '#0f172a', shirt: '#f8fafc', voice: 'nanami', hi: [L('miko', 'ようこそお{参|まい}りくださいました。', 'Cảm ơn quý khách đã đến viếng đền.')], bond: [L('miko', '{今年|ことし}もいい{年|とし}になりますように。', 'Chúc năm nay của anh thật tốt lành.'), L('miko', '{日本|にほん}の{神社|じんじゃ}、{好|す}きになりましたか。', 'Anh đã thích đền thần Nhật Bản chưa?')], gift: { vi: 'Bùa may mắn (お守り): uy tín +5, thể lực +10', stat: {trust: 5, hp: 10} } },
  sensei: { name: '{森|もり}{先生|せんせい}', role: 'Cô giáo tiếng Nhật', rj: '地域の日本語教室のボランティア先生', hair: '#78350f', shirt: '#db2777', voice: 'nanami', hi: [L('sensei', '{今日|きょう}も{勉強|べんきょう}、がんばりましょう！', 'Hôm nay cũng cố gắng học nhé!')], bond: [L('sensei', '{最近|さいきん}、{敬語|けいご}がとても{自然|しぜん}ですね。', 'Dạo này kính ngữ của em rất tự nhiên đấy.'), L('sensei', 'この{問題集|もんだいしゅう}、{使|つか}ってください。N3に{役|やく}{立|だ}ちますよ。', 'Em dùng cuốn bài tập này nhé, có ích cho N3 đấy.')], gift: { vi: 'Sách bài tập N3: tiếng Nhật +15', stat: {ja: 15} } },
  senpai: { name: 'ホアン{先輩|せんぱい}', role: 'Đàn anh TTS người Việt', rj: '同じベトナム出身で日本に三年いる先輩の技能実習生', hair: '#1f2937', shirt: '#0f766e', voice: 'keita', hi: [L('senpai', 'お、{新人|しんじん}？{困|こま}ったら{何|なん}でも{聞|き}いてね。', 'Ồ, lính mới à? Có gì khó cứ hỏi anh nhé.')], bond: [L('senpai', '{日本語|にほんご}、{上手|じょうず}になったね！', 'Tiếng Nhật giỏi lên rồi đấy!'), L('senpai', '{三年|さんねん}なんて、あっという{間|ま}だよ。{一緒|いっしょ}に{頑張|がんば}ろう。', 'Ba năm trôi nhanh lắm. Cùng cố gắng nhé.')], gift: { vi: 'Gói mì Hảo Hảo mang từ quê', stat: { hp: 15 } } },
  shacho: { name: '{社長|しゃちょう}', role: 'Giám đốc công ty', rj: '工場の社長', hair: '#9ca3af', shirt: '#334155', voice: 'keita', hi: [L('shacho', 'いつもまじめに{働|はたら}いてくれて、ありがとう。', 'Cảm ơn cậu lúc nào cũng làm việc chăm chỉ.')], bond: [L('shacho', '{君|きみ}のような{人|ひと}がいて、{会社|かいしゃ}も{助|たす}かっているよ。', 'Có người như cậu, công ty đỡ được nhiều lắm.'), L('shacho', '{今度|こんど}の{社員旅行|しゃいんりょこう}、{君|きみ}も{来|き}なさい。', 'Chuyến du lịch công ty lần tới, cậu cũng đi nhé.')], gift: { vi: 'Thưởng nóng (寸志): +¥5.000', stat: {yen: 5000} } },
  fukuten: { name: '{服屋|ふくや}の{店員|てんいん}', role: 'Nhân viên cửa hàng quần áo', rj: '洋服店の店員（丁寧な接客）', hair: '#5a3a2a', shirt: '#e8e2d6', voice: 'nanami', hi: [L('fukuten', 'いらっしゃいませ。どうぞごゆっくりご{覧|らん}ください。', 'Xin chào quý khách. Mời quý khách cứ thong thả xem ạ.')], bond: [L('fukuten', 'いつもありがとうございます。{今日|きょう}は{何|なに}をお{探|さが}しですか。', 'Cảm ơn quý khách luôn ghé. Hôm nay quý khách tìm gì ạ?'), L('fukuten', 'いつもご{来店|らいてん}ありがとうございます。これ、{千円|せんえん}の{割引券|わりびきけん}です。どうぞ。', 'Cảm ơn quý khách luôn ghé cửa hàng. Đây là phiếu giảm giá 1.000 yên, mời quý khách.')], gift: { vi: 'Phiếu giảm giá (割引券): +¥1.000', stat: { yen: 1000 } } },
  biyoshi: { name: '{美容師|びようし}さん', role: 'Thợ cắt tóc', rj: '美容院の美容師（話し好き）', hair: '#a9793f', shirt: '#2b2b2b', voice: 'keita', hi: [L('biyoshi', 'いらっしゃいませ。{今日|きょう}はカットですか、カラーですか。', 'Xin chào. Hôm nay anh/chị cắt hay nhuộm ạ?')], bond: [L('biyoshi', '{日本|にほん}の{生活|せいかつ}には{慣|な}れましたか。{髪|かみ}、{伸|の}びましたね。', 'Bạn quen cuộc sống ở Nhật chưa? Tóc dài ra rồi nhỉ.'), L('biyoshi', 'これ、シャンプーの{試供品|しきょうひん}です。よかったら{使|つか}ってみてください。', 'Đây là dầu gội dùng thử. Nếu được thì bạn dùng thử nhé.')], gift: { vi: 'Dầu gội dùng thử (試供品): thể lực +10', stat: { hp: 10 } } },
  me: { name: 'Bạn', role: '', rj: '', hair: '', shirt: '', voice: 'keita', hi: [] },
};

export const LIFE_CHAPTERS = ['Đến Nhật', 'Ngày đầu đi làm', 'Cuộc sống ở Nhật', 'Công việc nâng cao', 'Đời sống & thủ tục', 'Quan hệ & văn hoá', 'Tương lai'];

/** Người đứng sẵn trong mỗi địa điểm (ngoài nhân vật của các màn ở đó). */
export const LIFE_RESIDENTS: Record<LifePlace, string[]> = {
  airport: ['tanaka'], dorm: ['kanri', 'tonari'], factory: ['yamamoto', 'sato'], konbini: ['tenin'], station: ['ekiin'],
  cityhall: ['shokuin'], clinic: ['isha'], super: ['tenin'], post: ['kyokuin'], izakaya: ['tencho', 'sato'], shrine: ['miko', 'tenin'], school: ['sensei'],
  renkon: ['senpai'], ichigo: ['senpai'], suisan: ['senpai'], genba: ['senpai'],
  fukuya: ['fukuten'], biyoin: ['biyoshi'],
};

const ok = (ja: string, vi: string, note: string, k?: string[], reply?: LifeLine): LifeChoice => ({ ja, vi, ok: true, k, note, reply });
const no = (ja: string, vi: string, note: string, reply?: LifeLine): LifeChoice => ({ ja, vi, ok: false, note, reply });

export const LIFE_SCENES: LifeScene[] = [
  // ── Chương 1: Đến Nhật ─────────────────────────────────────────────
  {
    id: 'c1-airport', chapter: 1, place: 'airport', time: 'Ngày 1 · 07:30', title: 'Gặp cán bộ nghiệp đoàn', goal: 'Chào hỏi và giới thiệu bản thân với người đón bạn.', reward: { ja: 10, trust: 5 },
    beats: [
      { lines: [{ who: 'tanaka', ja: 'ベトナムから{来|き}た{方|かた}ですね。{組合|くみあい}の{田中|たなか}です。', vi: 'Bạn là người từ Việt Nam sang phải không. Tôi là Tanaka của nghiệp đoàn.' }],
        ask: { q: 'Lần đầu gặp, bạn chào thế nào?', choices: [
          ok('はじめまして。グエンです。よろしくお{願|ねが}いします。', 'Rất hân hạnh. Tôi là Nguyễn. Mong được giúp đỡ.', 'Câu chào chuẩn khi gặp lần đầu: はじめまして + tên + よろしくお願いします.', ['はじめまして', 'hajimemashite'], { who: 'tanaka', ja: 'こちらこそ、よろしくお{願|ねが}いします。', vi: 'Tôi cũng vậy, mong được giúp đỡ.' }),
          no('おはよう！', 'Chào buổi sáng! (thân mật)', 'おはよう không có ございます là kiểu nói với bạn bè, không dùng với người mới gặp.'),
          no('さようなら。', 'Tạm biệt.', 'さようなら dùng khi chia tay, không phải khi gặp.'),
        ] } },
      { lines: [{ who: 'tanaka', ja: '{長|なが}い{旅|たび}でしたね。{疲|つか}れましたか。', vi: 'Chuyến đi dài nhỉ. Bạn có mệt không?' }],
        ask: { q: 'Bạn hơi mệt nhưng vẫn ổn.', choices: [
          ok('{少|すこ}し{疲|つか}れましたが、{大丈夫|だいじょうぶ}です。', 'Hơi mệt một chút nhưng tôi ổn.', '〜が = nhưng; 大丈夫です = ổn, không sao.', ['すこしつかれましたが、だいじょうぶです', 'だいじょうぶです', 'daijoubudesu'], { who: 'tanaka', ja: 'じゃあ、{車|くるま}で{寮|りょう}へ{行|い}きましょう。', vi: 'Vậy chúng ta đi xe về ký túc xá nhé.' }),
          no('{疲|つか}れません。', 'Tôi không mệt (thể phủ định hiện tại).', 'Hỏi về chuyến đi đã qua thì trả lời bằng quá khứ: 疲れました / 疲れていません.'),
          no('はい、{元気|げんき}じゃないです。', 'Vâng, tôi không khỏe.', 'Nói "không khỏe" sẽ làm người đón lo lắng; nếu chỉ hơi mệt hãy nói 少し疲れました.'),
        ] } },
    ],
  },
  {
    id: 'c1-dorm', chapter: 1, place: 'dorm', time: 'Ngày 1 · 11:00', title: 'Nhận phòng ký túc xá', goal: 'Nghe quy định của ký túc xá và hỏi lại khi chưa hiểu.', reward: { ja: 10, trust: 5 },
    beats: [
      { lines: [{ who: 'kanri', ja: 'ここがあなたの{部屋|へや}です。これが{鍵|かぎ}です。', vi: 'Đây là phòng của bạn. Đây là chìa khóa.' },
        { who: 'kanri', ja: '{夜|よる}{十時|じゅうじ}{以降|いこう}は{静|しず}かにしてください。', vi: 'Sau 10 giờ tối xin hãy giữ yên lặng.' }],
        ask: { q: 'Bạn không nghe rõ "以降". Hỏi lại thế nào cho lịch sự?', choices: [
          ok('すみません、もう{一度|いちど}お{願|ねが}いします。', 'Xin lỗi, xin hãy nói lại lần nữa.', 'Câu cứu cánh quan trọng nhất ở Nhật: もう一度お願いします.', ['すみません、もういちどおねがいします', 'もういちどおねがいします', 'mouichidoonegaishimasu'], { who: 'kanri', ja: '{夜|よる}の{十時|じゅうじ}から、{静|しず}かにしてください。', vi: 'Từ 10 giờ tối, hãy giữ yên lặng nhé.' }),
          no('はい、{分|わ}かりました。', 'Vâng, tôi hiểu rồi.', 'Nói "hiểu rồi" khi chưa hiểu là lỗi hay gặp, dễ vi phạm quy định sau này.'),
          no('え？なに？', 'Hả? Gì cơ?', 'Quá suồng sã với người lớn tuổi, nên dùng すみません、もう一度….'),
        ] } },
      { lines: [{ who: 'kanri', ja: 'ゴミは{月曜日|げつようび}と{木曜日|もくようび}の{朝|あさ}に{出|だ}してください。', vi: 'Rác hãy bỏ vào sáng thứ Hai và thứ Năm.' }],
        ask: { q: 'Xác nhận lại ngày đổ rác.', choices: [
          ok('{月曜日|げつようび}と{木曜日|もくようび}ですね。{分|わ}かりました。', 'Thứ Hai và thứ Năm nhỉ. Tôi hiểu rồi.', 'Nhắc lại thông tin + ですね để xác nhận là thói quen tốt ở Nhật.', ['げつようびともくようびですね', 'getsuyoubitomokuyoubidesune'], { who: 'kanri', ja: 'はい、そうです。{何|なに}かあったら、{言|い}ってくださいね。', vi: 'Đúng vậy. Có chuyện gì cứ nói với tôi nhé.' }),
          no('{毎日|まいにち}ですね。', 'Mỗi ngày nhỉ.', 'Sai thông tin: chỉ thứ Hai và thứ Năm.'),
          no('ゴミはいりません。', 'Tôi không cần rác.', 'Câu này lạc đề; ở Nhật đổ rác sai ngày bị hàng xóm phàn nàn.'),
        ] } },
    ],
  },
  {
    id: 'c1-konbini', chapter: 1, place: 'konbini', time: 'Ngày 1 · 19:00', title: 'Mua bữa tối ở konbini', goal: 'Trả lời nhân viên thu ngân.', reward: { ja: 10, yen: -600 },
    beats: [
      { lines: [{ who: 'tenin', ja: 'いらっしゃいませ。お{弁当|べんとう}、{温|あたた}めますか。', vi: 'Xin mời quý khách. Cơm hộp có cần hâm nóng không ạ?' }],
        ask: { q: 'Bạn muốn hâm nóng cơm hộp.', choices: [
          ok('はい、お{願|ねが}いします。', 'Vâng, nhờ bạn.', 'はい、お願いします = đồng ý một cách lịch sự. Muốn từ chối: いいえ、大丈夫です.', ['はい、おねがいします', 'hai,onegaishimasu', 'haionegaishimasu'], { who: 'tenin', ja: 'かしこまりました。{少々|しょうしょう}お{待|ま}ちください。', vi: 'Vâng ạ. Xin chờ một chút.' }),
          no('{温|あたた}かいです。', 'Nó ấm.', 'Câu hỏi 温めますか cần trả lời có/không, không phải mô tả.'),
          no('いいえ、お{願|ねが}いします。', 'Không, nhờ bạn.', 'Mâu thuẫn: いいえ (không) + お願いします (nhờ).'),
        ] } },
      { lines: [{ who: 'tenin', ja: 'レジ{袋|ぶくろ}はご{利用|りよう}ですか。', vi: 'Quý khách có dùng túi nilon không ạ?' }],
        ask: { q: 'Bạn mang túi riêng rồi, không cần túi.', choices: [
          ok('いいえ、{大丈夫|だいじょうぶ}です。', 'Không, không cần đâu.', 'いいえ、大丈夫です = cách từ chối nhẹ nhàng (túi ở Nhật mất phí 3–5 yên).', ['いいえ、だいじょうぶです', 'daijoubudesu', 'iie,daijoubudesu'], { who: 'tenin', ja: '{六百円|ろっぴゃくえん}になります。ありがとうございました。', vi: 'Của quý khách 600 yên. Cảm ơn quý khách.' }),
          no('{袋|ふくろ}はだめです。', 'Túi thì không được.', 'だめ nghe như cấm đoán, thô với nhân viên.'),
          no('はい、{大丈夫|だいじょうぶ}です。', 'Vâng, không sao.', 'Mơ hồ: nhân viên sẽ không biết bạn có lấy túi hay không. Nên nói いいえ、大丈夫です.'),
        ] } },
    ],
  },
  {
    id: 'c1-tonari', chapter: 1, place: 'dorm', time: 'Ngày 2 · 07:50', title: 'Chào hàng xóm', goal: 'Chào và xin lỗi vì đổ rác nhầm chỗ.', reward: { ja: 10, trust: 5 },
    beats: [
      { lines: [{ who: 'tonari', ja: 'あの、すみません。このゴミ、ここじゃないですよ。', vi: 'À, xin lỗi. Túi rác này không phải để ở đây đâu.' }],
        ask: { q: 'Bạn đã để nhầm chỗ. Bạn nói gì?', choices: [
          ok('すみません。{知|し}りませんでした。どこに{出|だ}しますか。', 'Xin lỗi, tôi không biết. Bỏ ở đâu ạ?', 'Xin lỗi + hỏi cách làm đúng: hàng xóm Nhật đánh giá cao thái độ này.', ['すみません、しりませんでした', 'shirimasendeshita'], { who: 'tonari', ja: 'あそこの{青|あお}いネットの{下|した}ですよ。', vi: 'Dưới tấm lưới màu xanh đằng kia đấy.' }),
          no('ベトナムでは{大丈夫|だいじょうぶ}です。', 'Ở Việt Nam thì không sao.', 'Viện cớ làm mất thiện cảm; ở Nhật hãy theo quy định địa phương.'),
          no('…（{黙|だま}って{行|い}く）', '… (lặng lẽ bỏ đi)', 'Im lặng bỏ đi bị xem là bất lịch sự.'),
        ] } },
      { lines: [{ who: 'tonari', ja: '{最近|さいきん}{引|ひ}っ{越|こ}してきたんですか。', vi: 'Bạn mới chuyển đến à?' }],
        ask: { q: 'Giới thiệu bạn là người mới chuyển đến tầng 2.', choices: [
          ok('はい、{二階|にかい}に{引|ひ}っ{越|こ}してきました。よろしくお{願|ねが}いします。', 'Vâng, tôi mới chuyển đến tầng 2. Mong được giúp đỡ.', '引っ越してきました = đã chuyển đến (Vてくる chỉ hướng về đây).', ['にかいにひっこしてきました', 'hikkoshitekimashita'], { who: 'tonari', ja: 'そうですか。こちらこそ、よろしくね。', vi: 'Vậy à. Tôi cũng vậy, mong được giúp đỡ nhé.' }),
          no('いいえ、{引|ひ}っ{越|こ}しません。', 'Không, tôi không chuyển.', 'Sai ý: bạn đúng là mới chuyển đến.'),
          no('{二階|にかい}です。さようなら。', 'Tầng 2. Tạm biệt.', 'Cụt lủn; thêm よろしくお願いします để tạo quan hệ tốt.'),
        ] } },
    ],
  },
  // ── Chương 2: Ngày đầu ở nhà máy ─────────────────────────────────────
  {
    id: 'c2-chorei', chapter: 2, place: 'factory', time: 'Ngày 3 · 08:00', title: 'Họp sáng (朝礼)', goal: 'Tự giới thiệu trước cả tổ.', reward: { ja: 15, trust: 10 },
    beats: [
      { lines: [{ who: 'yamamoto', ja: 'おはようございます。{今日|きょう}から{新|あたら}しい{実習生|じっしゅうせい}が{来|き}ました。じゃあ、{自己紹介|じこしょうかい}をお{願|ねが}いします。', vi: 'Chào buổi sáng. Từ hôm nay có thực tập sinh mới. Nào, mời bạn tự giới thiệu.' }],
        ask: { q: 'Tự giới thiệu ngắn gọn trước mọi người.', choices: [
          ok('おはようございます。ベトナムから{来|き}ましたグエンです。{一生懸命|いっしょうけんめい}{頑張|がんば}ります。よろしくお{願|ねが}いします。', 'Chào buổi sáng. Tôi là Nguyễn đến từ Việt Nam. Tôi sẽ cố gắng hết sức. Mong mọi người giúp đỡ.', '一生懸命頑張ります = sẽ cố gắng hết sức: câu "phải có" khi ra mắt ở công ty Nhật.', ['いっしょうけんめいがんばります', 'isshoukenmeiganbarimasu'], { who: 'yamamoto', ja: 'はい、みんな、よろしく{頼|たの}むよ。', vi: 'Được rồi, mọi người giúp đỡ cậu ấy nhé.' }),
          no('グエンです。{以上|いじょう}。', 'Tôi là Nguyễn. Hết.', 'Quá cụt; nên chào, nói quê, quyết tâm và よろしくお願いします.'),
          no('{私|わたし}は{日本語|にほんご}が{分|わ}かりません。', 'Tôi không hiểu tiếng Nhật.', 'Tự hạ thấp ngay buổi đầu; nếu chưa giỏi, hãy nói まだ日本語が下手ですが、頑張ります.'),
        ] } },
    ],
  },
  {
    id: 'c2-anzen', chapter: 2, place: 'factory', time: 'Ngày 3 · 09:00', title: 'An toàn lao động', goal: 'Hiểu quy định an toàn, hỏi khi không biết từ.', reward: { ja: 15, trust: 10 },
    beats: [
      { lines: [{ who: 'yamamoto', ja: 'ここでは{必|かなら}ずヘルメットと{手袋|てぶくろ}をつけてください。', vi: 'Ở đây nhất định phải đội mũ bảo hộ và đeo găng tay.' },
        { who: 'yamamoto', ja: '{機械|きかい}が{動|うご}いている{時|とき}は、{絶対|ぜったい}に{手|て}を{入|い}れないでください。', vi: 'Khi máy đang chạy, tuyệt đối không được cho tay vào.' }],
        ask: { q: 'Bạn không biết từ 「手袋」. Hỏi nghĩa thế nào?', choices: [
          ok('すみません、「てぶくろ」は{何|なん}ですか。', 'Xin lỗi, "tebukuro" là gì ạ?', 'Mẫu 「〜」は何ですか để hỏi nghĩa từ. Ở nhà máy, hiểu sai quy định an toàn rất nguy hiểm.', ['てぶくろはなんですか', 'tebukurohanandesuka'], { who: 'yamamoto', ja: 'これだよ。{手|て}につけるものだ。', vi: 'Cái này này. Là đồ đeo vào tay.' }),
          no('はい。', 'Vâng.', 'Gật đầu khi chưa hiểu quy định an toàn là nguy hiểm nhất.'),
          no('{手袋|てぶくろ}はいりません。', 'Tôi không cần găng tay.', 'Không được từ chối đồ bảo hộ.'),
        ] } },
      { lines: [{ who: 'yamamoto', ja: '{機械|きかい}が{止|と}まったら、どうしますか。', vi: 'Nếu máy dừng thì cậu làm gì?' }],
        ask: { q: 'Quy tắc ở xưởng: báo ngay cho tổ trưởng.', choices: [
          ok('すぐに{班長|はんちょう}に{報告|ほうこく}します。', 'Tôi sẽ báo cáo ngay cho tổ trưởng.', 'Văn hóa 報連相 (báo cáo – liên lạc – bàn bạc): có sự cố là báo ngay.', ['すぐにはんちょうにほうこくします', 'houkokushimasu'], { who: 'yamamoto', ja: 'そうだ。{自分|じぶん}で{直|なお}さないでね。', vi: 'Đúng. Đừng tự mình sửa nhé.' }),
          no('{自分|じぶん}で{直|なお}します。', 'Tôi sẽ tự sửa.', 'Tự sửa máy khi chưa được phép là vi phạm an toàn.'),
          no('{休憩|きゅうけい}します。', 'Tôi sẽ nghỉ giải lao.', 'Bỏ mặc sự cố là không được.'),
        ] } },
    ],
  },
  {
    id: 'c2-hiru', chapter: 2, place: 'factory', time: 'Ngày 3 · 12:00', title: 'Ăn trưa với đồng nghiệp', goal: 'Trò chuyện thân thiện, nhận lời mời.', reward: { ja: 15, trust: 5, hp: 10 },
    beats: [
      { lines: [{ who: 'sato', ja: 'グエンさん、{一緒|いっしょ}に{昼|ひる}ご{飯|はん}{食|た}べませんか。', vi: 'Nguyễn ơi, cùng ăn trưa không?' }],
        ask: { q: 'Nhận lời mời.', choices: [
          ok('はい、ぜひ。', 'Vâng, nhất định rồi.', 'Vませんか là lời mời; はい、ぜひ / いいですね là cách nhận lời tự nhiên.', ['はい、ぜひ', 'haizehi', 'いいですね', 'iidesune'], { who: 'sato', ja: 'ベトナム{料理|りょうり}とくらべて、{日本|にほん}の{料理|りょうり}はどう？', vi: 'So với món Việt thì món Nhật thế nào?' }),
          no('いいえ、{食|た}べません。', 'Không, tôi không ăn.', 'Từ chối thẳng nghe lạnh lùng; nếu bận, nói すみません、今日はちょっと….'),
          no('{何|なに}を{食|た}べますか。お{金|かね}を{払|はら}いますか。', 'Ăn gì? Ai trả tiền?', 'Hỏi ngay chuyện tiền khi được mời là kém tế nhị.'),
        ] } },
      { lines: [],
        ask: { q: 'Nói cảm nhận: món Nhật hơi nhạt nhưng ngon.', choices: [
          ok('{少|すこ}し{味|あじ}が{薄|うす}いですが、おいしいです。', 'Vị hơi nhạt nhưng ngon.', '味が薄い = vị nhạt; khen kèm nhận xét nhẹ nhàng bằng 〜が.', ['あじがうすいですが、おいしいです', 'oishiidesu'], { who: 'sato', ja: 'そうなんだ。じゃあ、{今度|こんど}ベトナム{料理|りょうり}を{教|おし}えてね。', vi: 'Vậy à. Lần sau dạy mình nấu món Việt nhé.' }),
          no('{日本|にほん}の{料理|りょうり}はまずいです。', 'Món Nhật dở.', 'まずい (dở) nói thẳng là rất thất lễ.'),
          no('{分|わ}かりません。', 'Tôi không biết.', 'Trả lời cụt khiến câu chuyện dừng lại.'),
        ] } },
    ],
  },
  {
    id: 'c2-houkoku', chapter: 2, place: 'factory', time: 'Ngày 3 · 14:00', title: 'Báo cáo và xin lỗi', goal: 'Báo xong việc, nhận lỗi khi làm sai.', reward: { ja: 15, trust: 10 },
    beats: [
      { lines: [{ who: 'yamamoto', ja: 'グエンさん、この{部品|ぶひん}、{全部|ぜんぶ}{終|お}わった？', vi: 'Nguyễn này, chỗ linh kiện này xong hết chưa?' }],
        ask: { q: 'Bạn đã làm xong. Báo cáo lịch sự.', choices: [
          ok('はい、{全部|ぜんぶ}{終|お}わりました。{確認|かくにん}をお{願|ねが}いします。', 'Vâng, đã xong hết. Nhờ anh kiểm tra giúp.', 'Báo xong + 確認をお願いします: tổ trưởng sẽ rất hài lòng.', ['ぜんぶおわりました', 'zenbuowarimashita'], { who: 'yamamoto', ja: 'どれどれ…あ、ここ、{向|む}きが{逆|ぎゃく}だね。', vi: 'Để xem… À, chỗ này lắp ngược chiều rồi.' }),
          no('うん、{終|お}わった。', 'Ừ, xong rồi.', 'Văn nói với cấp trên nên dùng thể ます: 終わりました.'),
          no('たぶん{終|お}わりました。', 'Chắc là xong rồi.', 'Báo cáo phải chắc chắn; たぶん làm cấp trên lo.'),
        ] } },
      { lines: [{ who: 'yamamoto', ja: '{次|つぎ}から{気|き}をつけてね。', vi: 'Lần sau chú ý nhé.' }],
        ask: { q: 'Nhận lỗi và hứa lần sau cẩn thận.', choices: [
          ok('{申|もう}し{訳|わけ}ありません。{次|つぎ}から{気|き}をつけます。', 'Tôi rất xin lỗi. Lần sau tôi sẽ chú ý.', '申し訳ありません là xin lỗi trang trọng hơn すみません, dùng trong công việc.', ['もうしわけありません', 'moushiwakearimasen'], { who: 'yamamoto', ja: 'うん、{大丈夫|だいじょうぶ}。{最初|さいしょ}はみんな{間違|まちが}えるから。', vi: 'Ừ, không sao. Ban đầu ai cũng sai mà.' }),
          no('{私|わたし}のせいじゃないです。', 'Không phải lỗi của tôi.', 'Đổ lỗi làm mất uy tín ngay lập tức.'),
          no('ごめんね。', 'Xin lỗi nha.', 'ごめんね chỉ dùng với bạn bè.'),
        ] } },
    ],
  },
  // ── Chương 3: Cuộc sống ở Nhật ───────────────────────────────────────
  {
    id: 'c3-shiyakusho', chapter: 3, place: 'cityhall', time: 'Ngày 6 · 10:00', title: 'Đăng ký địa chỉ ở ủy ban', goal: 'Nộp giấy chuyển đến (転入届) trong 14 ngày.', reward: { ja: 20, trust: 5 },
    beats: [
      { lines: [{ who: 'shokuin', ja: '{次|つぎ}の{方|かた}、どうぞ。{今日|きょう}はどうされましたか。', vi: 'Mời người tiếp theo. Hôm nay anh cần gì ạ?' }],
        ask: { q: 'Bạn muốn đăng ký địa chỉ (住所の登録).', choices: [
          ok('{住所|じゅうしょ}の{登録|とうろく}をしたいんですが。', 'Tôi muốn đăng ký địa chỉ ạ.', 'Vたいんですが = cách mở lời nhờ vả mềm mại, phù hợp ở quầy.', ['じゅうしょのとうろくをしたいんですが', 'juushonotourokuwoshitaindesuga'], { who: 'shokuin', ja: 'では、この{用紙|ようし}に{記入|きにゅう}してください。{在留|ざいりゅう}カードはありますか。', vi: 'Vậy anh điền vào tờ khai này. Anh có thẻ cư trú không?' }),
          no('{住所|じゅうしょ}をください。', 'Hãy cho tôi địa chỉ.', 'Sai ý: bạn đi đăng ký địa chỉ, không phải xin địa chỉ.'),
          no('{在留|ざいりゅう}カードです。', 'Thẻ cư trú đây.', 'Chưa nói mục đích, nhân viên không biết bạn cần gì.'),
        ] } },
      { lines: [],
        ask: { q: 'Đưa thẻ cư trú cho nhân viên.', choices: [
          ok('はい、これです。お{願|ねが}いします。', 'Vâng, đây ạ. Nhờ anh.', 'Đưa giấy tờ kèm これです、お願いします; dùng hai tay khi đưa.', ['はい、これです', 'haikoredesu'], { who: 'shokuin', ja: 'ありがとうございます。{少々|しょうしょう}お{待|ま}ちください。', vi: 'Cảm ơn anh. Xin chờ một chút.' }),
          no('ありません。', 'Tôi không có.', 'Bạn có thẻ; trả lời sai làm thủ tục bị dừng.'),
          no('どうぞ、{見|み}て。', 'Đây, xem đi.', 'Thể mệnh lệnh ngắn (見て) với nhân viên công là kém lịch sự.'),
        ] } },
    ],
  },
  {
    id: 'c3-super', chapter: 3, place: 'super', time: 'Ngày 6 · 17:30', title: 'Tìm đồ ở siêu thị', goal: 'Hỏi vị trí món hàng.', reward: { ja: 20, yen: -1500 },
    beats: [
      { lines: [{ who: 'tenin', ja: 'いらっしゃいませ。', vi: 'Xin mời quý khách.' }],
        ask: { q: 'Bạn muốn hỏi nước mắm (ナンプラー) ở đâu.', choices: [
          ok('すみません、ナンプラーはどこにありますか。', 'Xin lỗi, nước mắm ở đâu ạ?', 'Nはどこにありますか = N ở đâu (đồ vật dùng ある).', ['ナンプラーはどこにありますか', 'doko ni arimasuka', 'dokoniarimasuka'], { who: 'tenin', ja: '{調味料|ちょうみりょう}のコーナー、{三番|さんばん}の{棚|たな}にございます。', vi: 'Ở khu gia vị, kệ số 3 ạ.' }),
          no('ナンプラーはどこにいますか。', 'Nước mắm đang ở đâu (dùng いる)?', 'いる chỉ dùng cho người/động vật; đồ vật dùng ある.'),
          no('ナンプラー！', 'Nước mắm!', 'Chỉ nói một từ thì cộc lốc; thêm すみません và câu hỏi.'),
        ] } },
      { lines: [{ who: 'tenin', ja: 'ポイントカードはお{持|も}ちですか。', vi: 'Quý khách có thẻ tích điểm không ạ?' }],
        ask: { q: 'Bạn không có thẻ.', choices: [
          ok('いいえ、{持|も}っていません。', 'Không, tôi không có.', 'お持ちですか (kính ngữ) → trả lời bằng 持っていません.', ['もっていません', 'motteimasen'], { who: 'tenin', ja: 'かしこまりました。{千五百円|せんごひゃくえん}です。', vi: 'Vâng ạ. Của quý khách 1.500 yên.' }),
          no('いいえ、お{持|も}ちです。', 'Không, (tôi) đang cầm (kính ngữ).', 'Không dùng kính ngữ お持ち cho chính mình.'),
          no('カードはいくらですか。', 'Thẻ giá bao nhiêu?', 'Lạc đề; nếu muốn làm thẻ hãy hỏi 作れますか.'),
        ] } },
    ],
  },
  {
    id: 'c3-byoki', chapter: 3, place: 'clinic', npc: 'isha', time: 'Ngày 8 · 07:00', title: 'Bị ốm, xin nghỉ làm', goal: 'Gọi báo tổ trưởng rồi đi khám.', reward: { ja: 20, hp: 20, yen: -2000 },
    beats: [
      { lines: [{ who: 'yamamoto', ja: 'もしもし、{山本|やまもと}です。', vi: 'A lô, Yamamoto đây.' }],
        ask: { q: 'Bạn bị sốt. Gọi xin nghỉ hôm nay.', choices: [
          ok('グエンです。{熱|ねつ}があるので、{今日|きょう}は{休|やす}ませていただけませんか。', 'Tôi là Nguyễn. Vì bị sốt nên cho tôi xin nghỉ hôm nay được không ạ?', 'Vさせていただけませんか = xin phép rất lịch sự; ので nêu lý do.', ['やすませていただけませんか', 'yasumaseteitadakemasenka', 'ねつがあるので'], { who: 'yamamoto', ja: 'そうか。{病院|びょういん}に{行|い}って、ゆっくり{休|やす}んでね。', vi: 'Vậy à. Đi bệnh viện rồi nghỉ ngơi cho khỏe nhé.' }),
          no('{今日|きょう}、{休|やす}みます。', 'Hôm nay tôi nghỉ.', 'Thông báo cụt, không nêu lý do và không xin phép.'),
          no('…（{連絡|れんらく}しない）', '… (không báo)', 'Nghỉ không báo (無断欠勤) là lỗi rất nặng ở Nhật.'),
        ] } },
      { lines: [{ who: 'isha', ja: 'どうしましたか。', vi: 'Anh bị làm sao?' }],
        ask: { q: 'Mô tả: sốt từ tối qua và đau họng.', choices: [
          ok('{昨日|きのう}の{夜|よる}から{熱|ねつ}があって、のどが{痛|いた}いです。', 'Từ tối qua tôi bị sốt và đau họng.', 'からN = từ khi; Vて nối triệu chứng; のどが痛い = đau họng.', ['のどがいたいです', 'nodogaitaidesu', 'ねつがあって'], { who: 'isha', ja: '{風邪|かぜ}ですね。{薬|くすり}を{出|だ}しますから、{三日|みっか}ぐらい{休|やす}んでください。', vi: 'Cảm rồi. Tôi kê thuốc, anh nghỉ khoảng 3 ngày nhé.' }),
          no('{元気|げんき}です。', 'Tôi khỏe.', 'Đi khám mà nói khỏe thì bác sĩ không biết bệnh.'),
          no('{熱|ねつ}をください。', 'Cho tôi sốt.', 'Sai câu: "có sốt" là 熱がある.'),
        ] } },
    ],
  },
  {
    id: 'c3-eki', chapter: 3, place: 'station', time: 'Ngày 12 · 09:00', title: 'Đi tàu ngày nghỉ', goal: 'Hỏi đường và giờ tàu.', reward: { ja: 20, yen: -480, hp: 10 },
    beats: [
      { lines: [{ who: 'ekiin', ja: 'はい、どうしましたか。', vi: 'Vâng, anh cần gì?' }],
        ask: { q: 'Hỏi đi Nagoya thì đi tuyến nào.', choices: [
          ok('{名古屋|なごや}へ{行|い}きたいんですが、{何番線|なんばんせん}ですか。', 'Tôi muốn đi Nagoya, đi đường ray số mấy ạ?', '〜へ行きたいんですが + 何番線 (sân ga số mấy) là mẫu hỏi đường ở ga.', ['なごやへいきたいんですが', 'nagoyaheikitaindesuga', 'なんばんせんですか'], { who: 'ekiin', ja: '{三番線|さんばんせん}です。{次|つぎ}の{電車|でんしゃ}は{九時|くじ}{十五分|じゅうごふん}{発|はつ}ですよ。', vi: 'Đường ray số 3. Chuyến tiếp theo khởi hành lúc 9 giờ 15.' }),
          no('{名古屋|なごや}はどこですか。', 'Nagoya ở đâu?', 'Hỏi vị trí thành phố, nhân viên ga sẽ khó trả lời; hãy hỏi đường ray / chuyến tàu.'),
          no('{電車|でんしゃ}、ください。', 'Cho tôi tàu.', 'Câu sai nghĩa; mua vé là 切符をください.'),
        ] } },
      { lines: [],
        ask: { q: 'Cảm ơn nhân viên trước khi đi.', choices: [
          ok('ありがとうございました。', 'Cảm ơn anh (đã giúp).', 'ありがとうございました (quá khứ) khi cảm ơn việc vừa được giúp xong.', ['ありがとうございました', 'arigatougozaimashita'], { who: 'ekiin', ja: 'お{気|き}をつけて。', vi: 'Đi cẩn thận nhé.' }),
          no('どういたしまして。', 'Không có gì.', 'Đây là câu đáp lại lời cảm ơn, không phải lời cảm ơn.'),
          no('すみませんでした。', 'Tôi xin lỗi (vì việc đã làm).', 'Xin lỗi không hợp ngữ cảnh ở đây.'),
        ] } },
    ],
  },
  // ── Chương 4: Công việc nâng cao ────────────────────────────────────
  {
    id: 'c4-zangyo', chapter: 4, place: 'factory', time: 'Tháng 2 · 16:30', title: 'Được nhờ làm thêm giờ', goal: 'Nhận lời làm thêm giờ và hỏi rõ đến mấy giờ.', reward: { ja: 15, trust: 6, yen: 3000 },
    beats: [
      { lines: [{ who: 'yamamoto', ja: '{今日|きょう}、{注文|ちゅうもん}が{多|おお}くてね。{少|すこ}し{残業|ざんぎょう}できる？', vi: 'Hôm nay đơn hàng nhiều. Cậu làm thêm giờ một chút được không?' }],
        ask: { q: 'Bạn đồng ý làm thêm.', choices: [
          ok('はい、{大丈夫|だいじょうぶ}です。{何時|なんじ}までですか。', 'Vâng, được ạ. Đến mấy giờ ạ?', 'Nhận lời + hỏi ngay thời gian kết thúc để chủ động sắp xếp.', ['なんじまでですか', 'nanjimadedesuka'], { who: 'yamamoto', ja: '{七時|しちじ}までだ。{助|たす}かるよ。', vi: 'Đến 7 giờ. Cậu giúp được nhiều đấy.' }),
          no('{残業|ざんぎょう}は{嫌|いや}です。', 'Tôi ghét làm thêm giờ.', 'Từ chối thẳng bằng 嫌 rất thất lễ với cấp trên.'),
          no('はい、{残業|ざんぎょう}しました。', 'Vâng, tôi đã làm thêm rồi.', 'Thì quá khứ ました sai: việc chưa xảy ra.'),
        ] } },
      { lines: [{ who: 'yamamoto', ja: '{七時|しちじ}だ。{今日|きょう}はここまで。', vi: '7 giờ rồi. Hôm nay đến đây thôi.' }],
        ask: { q: 'Bạn về trước tổ trưởng. Chào thế nào?', choices: [
          ok('お{先|さき}に{失礼|しつれい}します。', 'Tôi xin phép về trước.', 'Câu chào bắt buộc khi rời chỗ làm trước người khác.', ['おさきにしつれいします', 'osakinishitsureishimasu'], { who: 'yamamoto', ja: 'お{疲|つか}れさま。{気|き}をつけて{帰|かえ}ってね。', vi: 'Vất vả rồi. Về cẩn thận nhé.' }),
          no('ご{苦労|くろう}さまでした。', 'Anh đã vất vả rồi (cấp trên nói với cấp dưới).', 'ご苦労さま là cách người trên nói với người dưới, không dùng với tổ trưởng.'),
          no('バイバイ！', 'Bye bye!', 'Quá suồng sã ở nơi làm việc.'),
        ] } },
    ],
  },
  {
    id: 'c4-furyo', chapter: 4, place: 'factory', time: 'Tháng 2 · 10:00', title: 'Lỡ làm ra hàng lỗi', goal: 'Xin lỗi đúng cách và nói cách khắc phục.', reward: { ja: 15, trust: 4 },
    beats: [
      { lines: [{ who: 'yamamoto', ja: 'この{部品|ぶひん}、{傷|きず}があるぞ。{誰|だれ}が{作|つく}った？', vi: 'Linh kiện này bị xước đấy. Ai làm thế?' }],
        ask: { q: 'Là bạn làm. Nhận lỗi thế nào?', choices: [
          ok('{私|わたし}です。{申|もう}し{訳|わけ}ありません。', 'Là tôi ạ. Tôi thành thật xin lỗi.', '申し訳ありません là lời xin lỗi trang trọng nhất ở công sở. Nhận lỗi ngay giúp giữ uy tín.', ['もうしわけありません', 'moushiwakearimasen'], { who: 'yamamoto', ja: '{正直|しょうじき}でいい。{次|つぎ}はどうする？', vi: 'Thành thật là tốt. Lần sau thì làm sao?' }),
          no('{知|し}りません。', 'Tôi không biết.', 'Giấu lỗi (隠す) bị coi là tệ hơn cả mắc lỗi.'),
          no('{機械|きかい}が{悪|わる}いです。', 'Tại cái máy.', 'Đổ lỗi cho máy khi chưa kiểm tra sẽ mất lòng tin.'),
        ] } },
      { lines: [],
        ask: { q: 'Nói cách khắc phục.', choices: [
          ok('これから、{一個|いっこ}ずつ{確認|かくにん}してから{次|つぎ}に{送|おく}ります。', 'Từ giờ tôi sẽ kiểm tra từng cái rồi mới chuyển sang khâu sau.', 'Đưa ra biện pháp cụ thể (対策) là điều người Nhật muốn nghe sau lời xin lỗi.', ['かくにんしてから', 'kakuninshitekara', 'いっこずつかくにん'], { who: 'yamamoto', ja: 'よし。{同|おな}じミスをしなければ{大丈夫|だいじょうぶ}だ。', vi: 'Được. Không lặp lại lỗi là ổn.' }),
          no('{次|つぎ}も{頑張|がんば}ります。', 'Lần sau tôi cũng sẽ cố gắng.', 'Quá chung chung, không nói sẽ làm gì khác.'),
          no('{大丈夫|だいじょうぶ}です、{小|ちい}さい{傷|きず}ですから。', 'Không sao, vết xước nhỏ mà.', 'Xem nhẹ chất lượng là điều cấm kỵ trong nhà máy Nhật.'),
        ] } },
    ],
  },
  {
    id: 'c4-yukyu', chapter: 4, place: 'factory', time: 'Tháng 3 · 12:10', title: 'Xin nghỉ phép có lương', goal: 'Xin nghỉ phép (有給) sớm và nói lý do.', reward: { ja: 15, trust: 3 },
    beats: [
      { lines: [{ who: 'yamamoto', ja: 'どうした？{何|なに}か{用|よう}？', vi: 'Sao thế? Có việc gì à?' }],
        ask: { q: 'Bạn muốn nghỉ phép ngày 20 tháng sau.', choices: [
          ok('{来月|らいげつ}の{二十日|はつか}に{有給|ゆうきゅう}を{取|と}りたいんですが…。', 'Tôi muốn nghỉ phép có lương vào ngày 20 tháng sau ạ…', '〜たいんですが… bỏ lửng là cách xin phép mềm mỏng. 二十日 đọc là はつか.', ['ゆうきゅうをとりたいんですが', 'yuukyuuwotoritaindesuga', 'はつか'], { who: 'yamamoto', ja: '{二十日|はつか}か。{理由|りゆう}は？', vi: 'Ngày 20 à. Lý do là gì?' }),
          no('{来月|らいげつ}、{休|やす}みます。', 'Tháng sau tôi nghỉ.', 'Không nói ngày cụ thể và nghe như thông báo, không phải xin phép.'),
          no('{二十日|にじゅうにち}に{休|やす}みたい。', 'Ngày 20 muốn nghỉ.', '20 ngày trong tháng đọc là はつか; thể thường たい quá suồng sã với cấp trên.'),
        ] } },
      { lines: [],
        ask: { q: 'Lý do: gia đình từ Việt Nam sang thăm.', choices: [
          ok('{家族|かぞく}がベトナムから{遊|あそ}びに{来|く}るので、{一緒|いっしょ}に{過|す}ごしたいんです。', 'Vì gia đình từ Việt Nam sang chơi nên tôi muốn ở cùng họ.', 'ので nêu lý do khách quan, んです giải thích hoàn cảnh.', ['かぞくが', 'kazokuga', 'あそびにくるので'], { who: 'yamamoto', ja: 'それはいいね。{一か月前|いっかげつまえ}に{言|い}ってくれて{助|たす}かるよ。', vi: 'Hay đấy. Báo trước một tháng thế này tốt lắm.' }),
          no('{秘密|ひみつ}です。', 'Bí mật.', 'Không bắt buộc nói chi tiết, nhưng trả lời "bí mật" nghe cộc lốc.'),
          no('{疲|つか}れたからです。', 'Vì tôi mệt.', 'Lý do mơ hồ, dễ bị hiểu là chán việc.'),
        ] } },
    ],
  },
  {
    id: 'c4-kentei', chapter: 4, place: 'school', npc: 'sensei', time: 'Tháng 3 · 09:00', title: 'Thi tay nghề (技能検定)', goal: 'Hiểu hướng dẫn trong phòng thi và hỏi khi chưa rõ.', reward: { ja: 20, trust: 5 },
    beats: [
      { lines: [{ who: 'sensei', ja: '{試験|しけん}の{前|まえ}に{練習|れんしゅう}しましょう。{私|わたし}が{試験官|しけんかん}の{役|やく}をしますね。', vi: 'Trước kỳ thi, mình luyện tập nhé. Cô sẽ đóng vai giám khảo.' },
        { who: 'sensei', ja: '{作業|さぎょう}{時間|じかん}は{三十分|さんじゅっぷん}です。{始|はじ}めてください。', vi: 'Thời gian làm bài là 30 phút. Xin bắt đầu.' }],
        ask: { q: 'Bạn muốn hỏi có được dùng thước của mình không.', choices: [
          ok('すみません、{自分|じぶん}の{定規|じょうぎ}を{使|つか}ってもいいですか。', 'Xin lỗi, tôi dùng thước của mình được không ạ?', 'Vてもいいですか = xin phép làm gì. Luôn hỏi trước khi dùng đồ riêng trong phòng thi.', ['つかってもいいですか', 'tsukattemoiidesuka'], { who: 'sensei', ja: 'はい、いいですよ。いい{質問|しつもん}です。', vi: 'Được chứ. Câu hỏi hay đấy.' }),
          no('{定規|じょうぎ}、{使|つか}います。', 'Tôi dùng thước.', 'Không xin phép, có thể bị coi là vi phạm quy chế.'),
          no('{定規|じょうぎ}はどこですか。', 'Thước ở đâu?', 'Câu hỏi khác ý: bạn đã có thước, chỉ cần xin phép dùng.'),
        ] } },
      { lines: [{ who: 'sensei', ja: '{終了|しゅうりょう}です。{手|て}を{止|と}めてください。', vi: 'Hết giờ. Xin dừng tay.' }],
        ask: { q: '"手を止めてください" nghĩa là gì?', choices: [
          ok('（すぐに{作業|さぎょう}をやめる）', '(Dừng làm ngay)', '手を止める = dừng tay. Làm tiếp sau hiệu lệnh có thể bị hủy bài.', ['やめる'], { who: 'sensei', ja: 'よくできました！{本番|ほんばん}も{大丈夫|だいじょうぶ}ですよ。', vi: 'Làm tốt lắm! Thi thật cũng sẽ ổn thôi.' }),
          no('（{手|て}を{上|あ}げる）', '(Giơ tay)', '手を上げる mới là giơ tay; 止める là dừng.'),
          no('（{手|て}を{洗|あら}いに{行|い}く）', '(Đi rửa tay)', 'Không liên quan.'),
        ] } },
    ],
  },
  // ── Chương 5: Đời sống & thủ tục ─────────────────────────────────────
  {
    id: 'c5-koza', chapter: 5, place: 'post', time: 'Tháng 4 · 10:00', title: 'Mở tài khoản ngân hàng bưu điện', goal: 'Nói mục đích và đưa giấy tờ cần thiết.', reward: { ja: 15 },
    beats: [
      { lines: [{ who: 'kyokuin', ja: 'いらっしゃいませ。ご{用件|ようけん}は？', vi: 'Xin chào. Quý khách cần gì ạ?' }],
        ask: { q: 'Bạn muốn mở tài khoản.', choices: [
          ok('{口座|こうざ}を{作|つく}りたいんですが。', 'Tôi muốn mở tài khoản ạ.', '口座を作る / 開く = mở tài khoản. 〜たいんですが là cách mở lời lịch sự.', ['こうざをつくりたい', 'kouzawotsukuritai', 'こうざをひらきたい'], { who: 'kyokuin', ja: '{在留|ざいりゅう}カードと{印鑑|いんかん}はお{持|も}ちですか。', vi: 'Quý khách có mang thẻ cư trú và con dấu không ạ?' }),
          no('お{金|かね}をください。', 'Cho tôi tiền.', 'Nghe như đòi tiền; cần nói rõ là mở tài khoản.'),
          no('{切手|きって}を{買|か}いたいです。', 'Tôi muốn mua tem.', 'Sai mục đích.'),
        ] } },
      { lines: [],
        ask: { q: 'Bạn có thẻ cư trú, nhưng không có con dấu.', choices: [
          ok('{在留|ざいりゅう}カードはありますが、{印鑑|いんかん}はありません。サインでもいいですか。', 'Tôi có thẻ cư trú nhưng không có con dấu. Ký tên có được không ạ?', 'Nhiều nơi chấp nhận chữ ký (サイン) thay con dấu cho người nước ngoài: cứ hỏi.', ['サインでもいいですか', 'saindemoiidesuka'], { who: 'kyokuin', ja: 'はい、サインで{大丈夫|だいじょうぶ}です。こちらにご{記入|きにゅう}ください。', vi: 'Vâng, ký tên cũng được. Xin điền vào đây ạ.' }),
          no('はい、{全部|ぜんぶ}あります。', 'Vâng, có đủ cả.', 'Nói dối là có con dấu sẽ rắc rối ngay sau đó.'),
          no('{印鑑|いんかん}って{何|なん}ですか。{帰|かえ}ります。', 'Con dấu là gì? Tôi về đây.', 'Bỏ cuộc quá sớm; hãy hỏi phương án thay thế.'),
        ] } },
    ],
  },
  {
    id: 'c5-soukin', chapter: 5, place: 'post', time: 'Tháng 4 · 18:00', title: 'Gửi tiền về Việt Nam', goal: 'Nói số tiền, nơi nhận và hỏi phí.', reward: { ja: 15, yen: -50000, trust: 3 },
    beats: [
      { lines: [{ who: 'kyokuin', ja: '{次|つぎ}の{方|かた}、どうぞ。', vi: 'Người tiếp theo, mời.' }],
        ask: { q: 'Gửi 5 vạn yên về Việt Nam.', choices: [
          ok('ベトナムに{五万円|ごまんえん}{送金|そうきん}したいです。', 'Tôi muốn chuyển 50.000 yên về Việt Nam.', '送金 = chuyển tiền. 五万円 = 50.000 yên (万 = 10.000).', ['ごまんえんそうきん', 'gomanensoukin', 'ごまんえん'], { who: 'kyokuin', ja: 'かしこまりました。{受取人|うけとりにん}のお{名前|なまえ}は？', vi: 'Vâng ạ. Tên người nhận là gì ạ?' }),
          no('ベトナムに{五千円|ごせんえん}{送金|そうきん}したいです。', 'Tôi muốn chuyển 5.000 yên.', '五千 = 5.000, không phải 50.000. Nhầm 千/万 là lỗi rất hay gặp.'),
          no('ベトナムに{行|い}きたいです。', 'Tôi muốn đi Việt Nam.', 'Sai ý: bạn gửi tiền, không mua vé.'),
        ] } },
      { lines: [{ who: 'kyokuin', ja: 'お{母様|かあさま}ですね。ほかにご{質問|しつもん}は？', vi: 'Là mẹ của quý khách nhỉ. Còn câu hỏi nào khác không ạ?' }],
        ask: { q: 'Hỏi phí chuyển tiền.', choices: [
          ok('{手数料|てすうりょう}はいくらですか。', 'Phí là bao nhiêu ạ?', '手数料 = phí dịch vụ. Luôn hỏi trước khi gửi.', ['てすうりょうはいくら', 'tesuuryouhaikura'], { who: 'kyokuin', ja: '{二千円|にせんえん}でございます。', vi: 'Là 2.000 yên ạ.' }),
          no('{安|やす}くしてください。', 'Giảm giá đi.', 'Bưu điện không mặc cả phí.'),
          no('いつ{届|とど}きましたか。', 'Đã đến lúc nào?', 'Thì quá khứ sai: tiền chưa gửi.'),
        ] } },
    ],
  },
  {
    id: 'c5-gomi', chapter: 5, place: 'dorm', npc: 'tonari', time: 'Tháng 5 · 07:20', title: 'Bị nhắc phân loại rác', goal: 'Xin lỗi hàng xóm và hỏi cách phân loại.', reward: { ja: 15, trust: 4 },
    beats: [
      { lines: [{ who: 'tonari', ja: 'ちょっと、このゴミ、{分別|ぶんべつ}されてないわよ。', vi: 'Này cháu, rác này chưa được phân loại đâu.' }],
        ask: { q: 'Bạn bỏ lẫn chai nhựa vào rác cháy được.', choices: [
          ok('すみません、{気|き}がつきませんでした。', 'Cháu xin lỗi, cháu đã không để ý.', '気がつきませんでした = đã không nhận ra; xin lỗi mà không biện hộ.', ['きがつきませんでした', 'kigatsukimasendeshita'], { who: 'tonari', ja: 'ペットボトルは{燃|も}えるゴミじゃないのよ。', vi: 'Chai nhựa không phải rác cháy được đâu.' }),
          no('{私|わたし}じゃありません。', 'Không phải cháu.', 'Chối khi chính mình làm sẽ làm mất lòng hàng xóm lâu dài.'),
          no('ベトナムでは{大丈夫|だいじょうぶ}です。', 'Ở Việt Nam thì không sao.', 'Đang ở Nhật thì theo quy tắc của khu phố.'),
        ] } },
      { lines: [],
        ask: { q: 'Hỏi chai nhựa bỏ ngày nào.', choices: [
          ok('ペットボトルは{何曜日|なんようび}に{出|だ}せばいいですか。', 'Chai nhựa thì bỏ vào thứ mấy ạ?', 'Vばいいですか = nên làm thế nào; 何曜日 = thứ mấy.', ['なんようびにだせばいい', 'nanyoubinidasebaii'], { who: 'tonari', ja: '{水曜日|すいようび}よ。ラベルとキャップは{外|はず}してね。', vi: 'Thứ Tư đó. Nhớ bóc nhãn và nắp ra nhé.' }),
          no('ペットボトルを{捨|す}ててもいいですか。', 'Cháu vứt chai nhựa được không?', 'Chưa hỏi được điều cần biết: ngày và cách bỏ.'),
          no('ゴミ{箱|ばこ}はどこですか。', 'Thùng rác ở đâu?', 'Ở Nhật, rác bỏ ở điểm tập kết theo ngày, không có thùng chung.'),
        ] } },
    ],
  },
  {
    id: 'c5-jishin', chapter: 5, place: 'dorm', npc: 'kanri', time: 'Tháng 5 · 21:00', title: 'Động đất ban đêm', goal: 'Hỏi nơi sơ tán và việc cần làm.', reward: { ja: 20, trust: 3 },
    beats: [
      { lines: [{ who: 'kanri', ja: '{大丈夫|だいじょうぶ}？{今|いま}の{地震|じしん}、{結構|けっこう}{揺|ゆ}れたね。', vi: 'Cháu ổn chứ? Trận động đất vừa rồi rung khá mạnh nhỉ.' }],
        ask: { q: 'Hỏi nơi sơ tán.', choices: [
          ok('{避難場所|ひなんばしょ}はどこですか。', 'Nơi sơ tán ở đâu ạ?', '避難場所 = nơi sơ tán. Nên hỏi ngay từ khi mới đến ở.', ['ひなんばしょはどこ', 'hinanbashohadoko'], { who: 'kanri', ja: '{近|ちか}くの{小学校|しょうがっこう}よ。{地図|ちず}をあげるね。', vi: 'Là trường tiểu học gần đây. Cô đưa cháu bản đồ nhé.' }),
          no('{地震|じしん}は{何|なん}ですか。', 'Động đất là gì?', 'Lạc đề trong tình huống khẩn cấp.'),
          no('{明日|あした}、{仕事|しごと}は{休|やす}みですか。', 'Mai có được nghỉ làm không?', 'Chưa phải lúc; hãy lo an toàn trước.'),
        ] } },
      { lines: [{ who: 'kanri', ja: 'もしまた{大|おお}きく{揺|ゆ}れたら、どうする？', vi: 'Nếu lại rung mạnh thì cháu làm gì?' }],
        ask: { q: 'Việc đầu tiên khi rung mạnh?', choices: [
          ok('まず{机|つくえ}の{下|した}に{入|はい}って、{頭|あたま}を{守|まも}ります。', 'Trước hết chui xuống gầm bàn và bảo vệ đầu.', 'Nguyên tắc đầu tiên: bảo vệ đầu, không chạy ra ngoài khi đang rung.', ['つくえのしたにはいって', 'tsukuenoshitanihaitte', 'あたまをまもります'], { who: 'kanri', ja: 'そう、{正解|せいかい}。{揺|ゆ}れが{止|と}まってから{逃|に}げてね。', vi: 'Đúng rồi. Hết rung rồi mới chạy nhé.' }),
          no('すぐエレベーターで{下|お}ります。', 'Đi thang máy xuống ngay.', 'Tuyệt đối không dùng thang máy khi động đất.'),
          no('すぐ{外|そと}に{走|はし}ります。', 'Chạy ngay ra ngoài.', 'Chạy khi đang rung dễ bị kính, ngói rơi trúng.'),
        ] } },
    ],
  },
  // ── Chương 6: Quan hệ & văn hoá ─────────────────────────────────────
  {
    id: 'c6-nomikai', chapter: 6, place: 'izakaya', npc: 'yamamoto', time: 'Tháng 6 · 19:00', title: 'Tiệc nhậu với tổ', goal: 'Cụng ly và từ chối rượu khéo léo.', reward: { ja: 15, trust: 8, yen: -4000 },
    beats: [
      { lines: [{ who: 'yamamoto', ja: 'みんな、グラス{持|も}った？じゃあ、グエンさん、{一言|ひとこと}！', vi: 'Mọi người cầm ly chưa? Nào, Nguyễn nói một câu đi!' }],
        ask: { q: 'Nói một câu ngắn rồi hô cụng ly.', choices: [
          ok('いつもありがとうございます。{乾杯|かんぱい}！', 'Cảm ơn mọi người lúc nào cũng giúp đỡ. Cạn ly!', '乾杯 là câu hô; cảm ơn ngắn gọn trước đó là đủ.', ['かんぱい', 'kanpai'], { who: 'yamamoto', ja: '{乾杯|かんぱい}！', vi: 'Cạn ly!' }),
          no('いただきます！', 'Mời mọi người ăn!', 'いただきます dùng trước khi ăn, không phải hô cụng ly.'),
          no('ごちそうさまでした！', 'Cảm ơn vì bữa ăn!', 'Câu này nói khi ăn xong.'),
        ] } },
      { lines: [{ who: 'sato', ja: 'もう{一杯|いっぱい}どう？', vi: 'Thêm một ly nữa nhé?' }],
        ask: { q: 'Bạn mai phải dậy sớm, muốn từ chối khéo.', choices: [
          ok('ありがとうございます。でも、{明日|あした}{早|はや}いので、ウーロン{茶|ちゃ}にします。', 'Cảm ơn. Nhưng mai tôi phải dậy sớm nên tôi uống trà ô long thôi.', 'Cảm ơn + lý do + đề xuất đồ uống khác: từ chối mà không làm mất vui.', ['ウーロンちゃにします', 'uuronchanishimasu', 'あしたはやいので'], { who: 'sato', ja: 'そっか、えらいね。じゃあ、ウーロン{茶|ちゃ}で{乾杯|かんぱい}！', vi: 'Vậy à, giỏi ghê. Thế cụng ly bằng trà ô long!' }),
          no('いいえ、{飲|の}みません！', 'Không, tôi không uống!', 'Từ chối quá cứng, làm không khí ngượng.'),
          no('…（{無理|むり}して{飲|の}む）', '… (cố uống)', 'Không ai bắt buộc phải uống; ép bản thân có hại cho sức khỏe.'),
        ] } },
    ],
  },
  {
    id: 'c6-matsuri', chapter: 6, place: 'shrine', npc: 'sato', time: 'Tháng 8 · 18:30', title: 'Lễ hội mùa hè', goal: 'Khen yukata và gọi món ở quầy hàng.', reward: { ja: 15, trust: 5, yen: -1000 },
    beats: [
      { lines: [{ who: 'sato', ja: 'お{待|ま}たせ！{今日|きょう}は{浴衣|ゆかた}を{着|き}てきたよ。', vi: 'Đợi lâu chưa! Hôm nay tôi mặc yukata đấy.' }],
        ask: { q: 'Khen bạn ấy.', choices: [
          ok('{浴衣|ゆかた}、よく{似合|にあ}っていますね。', 'Yukata hợp với bạn lắm.', '似合っています = hợp với. Khen trang phục, không khen ngoại hình.', ['にあっていますね', 'niatteimasune', 'にあってる'], { who: 'sato', ja: 'ありがとう！じゃあ、{屋台|やたい}を{見|み}に{行|い}こう。', vi: 'Cảm ơn! Đi xem các quầy hàng thôi.' }),
          no('{浴衣|ゆかた}、{高|たか}かったですか。', 'Yukata có đắt không?', 'Hỏi giá đồ người khác đang mặc khá bất lịch sự.'),
          no('{遅|おそ}いですね。', 'Bạn đến muộn nhỉ.', 'Câu đầu tiên mà trách móc thì mất vui.'),
        ] } },
      { lines: [{ who: 'tenin', ja: 'たこ{焼|や}き、いかがですか！', vi: 'Takoyaki đây, mua không!' }],
        ask: { q: 'Mua hai phần.', choices: [
          ok('たこ{焼|や}きを{二|ふた}つください。', 'Cho tôi hai phần takoyaki.', 'Đếm đồ vật: 一つ・二つ (ひとつ・ふたつ).', ['ふたつください', 'futatsukudasai'], { who: 'tenin', ja: 'はい、{千円|せんえん}です。{熱|あつ}いから{気|き}をつけてね！', vi: 'Vâng, 1.000 yên. Nóng đấy, cẩn thận nhé!' }),
          no('たこ{焼|や}きを{二人|ふたり}ください。', 'Cho tôi takoyaki hai người.', '二人 dùng đếm người, đồ vật thì dùng 二つ.'),
          no('たこ{焼|や}きを{二回|にかい}ください。', 'Cho tôi takoyaki hai lần.', '回 đếm số lần.'),
        ] } },
    ],
  },
  {
    id: 'c6-hatsumode', chapter: 6, place: 'shrine', npc: 'miko', time: 'Tháng 1 · 10:00', title: 'Đi lễ đầu năm (初詣)', goal: 'Mua bùa may mắn và hỏi cách cầu nguyện.', reward: { ja: 15, trust: 3, yen: -800 },
    beats: [
      { lines: [{ who: 'miko', ja: 'あけましておめでとうございます。お{守|まも}りはいかがですか。', vi: 'Chúc mừng năm mới. Quý khách có muốn mua bùa không ạ?' }],
        ask: { q: 'Bạn muốn bùa cầu sức khỏe.', choices: [
          ok('{健康|けんこう}のお{守|まも}りをください。', 'Cho tôi bùa cầu sức khỏe.', '健康 = sức khỏe. Bùa có nhiều loại: học hành, an toàn giao thông, sức khỏe…', ['けんこうのおまもり', 'kenkounoomamori'], { who: 'miko', ja: 'はい、{八百円|はっぴゃくえん}です。', vi: 'Vâng, 800 yên ạ.' }),
          no('お{守|まも}りを{食|た}べたいです。', 'Tôi muốn ăn bùa.', 'お守り là bùa, không phải đồ ăn.'),
          no('{一番|いちばん}{安|やす}い{神様|かみさま}をください。', 'Cho tôi vị thần rẻ nhất.', 'Rất thất lễ ở nơi thờ tự.'),
        ] } },
      { lines: [],
        ask: { q: 'Hỏi cách cầu nguyện.', choices: [
          ok('お{参|まい}りの{仕方|しかた}を{教|おし}えていただけませんか。', 'Chị có thể chỉ cho tôi cách viếng đền được không ạ?', 'Vていただけませんか = nhờ rất lịch sự.', ['しかたをおしえて', 'shikatawooshiete', 'おしえていただけませんか'], { who: 'miko', ja: '{二礼|にれい}、{二拍手|にはくしゅ}、{一礼|いちれい}です。{二回|にかい}おじぎをして、{二回|にかい}{手|て}をたたいて、{最後|さいご}にもう{一回|いっかい}おじぎをします。', vi: 'Hai cúi, hai vỗ tay, một cúi: cúi hai lần, vỗ tay hai lần, cuối cùng cúi thêm một lần.' }),
          no('{神様|かみさま}はどこに{住|す}んでいますか。', 'Thần sống ở đâu?', 'Lạc đề.'),
          no('{教|おし}えろ。', 'Chỉ đi.', 'Thể mệnh lệnh rất thô lỗ.'),
        ] } },
    ],
  },
  {
    id: 'c6-shinnen', chapter: 6, place: 'factory', npc: 'shacho', time: 'Tháng 1 · 08:30', title: 'Chào năm mới ở công ty', goal: 'Chúc năm mới giám đốc đúng cách.', reward: { ja: 15, trust: 6 },
    beats: [
      { lines: [{ who: 'shacho', ja: 'おお、グエンさん。{休|やす}みはどうだった？', vi: 'Ồ, Nguyễn. Kỳ nghỉ thế nào?' }],
        ask: { q: 'Ngày làm việc đầu năm, chào giám đốc.', choices: [
          ok('あけましておめでとうございます。{今年|ことし}もよろしくお{願|ねが}いいたします。', 'Chúc mừng năm mới. Năm nay cũng mong được giúp đỡ ạ.', 'Câu chào đầu năm chuẩn; いたします khiêm nhường hơn します.', ['あけましておめでとうございます', 'akemashiteomedetougozaimasu', 'ことしもよろしく'], { who: 'shacho', ja: 'こちらこそ。{今年|ことし}も{期待|きたい}しているよ。', vi: 'Tôi cũng vậy. Năm nay tôi cũng kỳ vọng ở cậu đấy.' }),
          no('よいお{年|とし}を！', 'Chúc năm mới tốt lành! (nói trước Tết)', 'よいお年を chỉ nói vào cuối năm, trước khi năm mới đến.'),
          no('メリークリスマス！', 'Giáng sinh vui vẻ!', 'Đã qua Giáng sinh rồi.'),
        ] } },
      { lines: [{ who: 'shacho', ja: '{今年|ことし}の{目標|もくひょう}は？', vi: 'Mục tiêu năm nay của cậu là gì?' }],
        ask: { q: 'Nói mục tiêu.', choices: [
          ok('{今年|ことし}はJLPTのN3に{合格|ごうかく}したいです。', 'Năm nay tôi muốn đỗ JLPT N3.', 'Mục tiêu cụ thể + 〜たいです.', ['ごうかくしたいです', 'goukakushitaidesu'], { who: 'shacho', ja: 'いいね！{応援|おうえん}してるよ。', vi: 'Hay lắm! Tôi ủng hộ cậu.' }),
          no('{目標|もくひょう}はありません。', 'Tôi không có mục tiêu.', 'Nghe thiếu nhiệt huyết trước giám đốc.'),
          no('{社長|しゃちょう}になりたいです。', 'Tôi muốn làm giám đốc.', 'Có thể bị hiểu là đùa quá trớn với giám đốc.'),
        ] } },
    ],
  },
  // ── Chương 7: Tương lai ─────────────────────────────────────────────
  {
    id: 'c7-jlpt', chapter: 7, place: 'school', npc: 'sensei', time: 'Tháng 6 · 19:00', title: 'Đăng ký thi JLPT N3', goal: 'Hỏi hạn đăng ký và cách luyện thi.', reward: { ja: 20, trust: 3 },
    beats: [
      { lines: [{ who: 'sensei', ja: '{七月|しちがつ}の{試験|しけん}、{申|もう}し{込|こ}みましたか。', vi: 'Em đã đăng ký kỳ thi tháng 7 chưa?' }],
        ask: { q: 'Bạn chưa đăng ký, muốn hỏi hạn chót.', choices: [
          ok('まだです。{締|し}め{切|き}りはいつですか。', 'Em chưa ạ. Hạn chót là khi nào ạ?', '締め切り = hạn chót.', ['しめきりはいつ', 'shimekirihaitsu'], { who: 'sensei', ja: '{今週|こんしゅう}の{金曜日|きんようび}ですよ。{急|いそ}いでね。', vi: 'Thứ Sáu tuần này đấy. Nhanh lên nhé.' }),
          no('もう{合格|ごうかく}しました。', 'Em đỗ rồi.', 'Sai sự thật: chưa thi.'),
          no('{試験|しけん}は{好|す}きじゃないです。', 'Em không thích thi.', 'Không trả lời câu hỏi.'),
        ] } },
      { lines: [],
        ask: { q: 'Nhờ cô gợi ý cách học phần nghe (聴解).', choices: [
          ok('{聴解|ちょうかい}が{苦手|にがて}なんですが、どうやって{勉強|べんきょう}したらいいですか。', 'Em yếu phần nghe, em nên học thế nào ạ?', '苦手 = kém, không giỏi; Vたらいいですか = xin lời khuyên.', ['どうやってべんきょうしたらいい', 'douyattebenkyoushitaraii', 'にがて'], { who: 'sensei', ja: '{毎日|まいにち}シャドーイングを{十五分|じゅうごふん}やってみてください。', vi: 'Mỗi ngày em thử shadowing 15 phút nhé.' }),
          no('{聴解|ちょうかい}は{簡単|かんたん}です。', 'Nghe thì dễ.', 'Không phải câu hỏi xin lời khuyên.'),
          no('{答|こた}えを{教|おし}えてください。', 'Cô cho em đáp án.', 'Không có đáp án trước kỳ thi.'),
        ] } },
    ],
  },
  {
    id: 'c7-soudan', chapter: 7, place: 'cityhall', npc: 'tanaka', time: 'Tháng 9 · 14:00', title: 'Hỏi về visa kỹ năng đặc định', goal: 'Hỏi điều kiện chuyển sang 特定技能.', reward: { ja: 20 },
    beats: [
      { lines: [{ who: 'tanaka', ja: '{実習|じっしゅう}が{終|お}わったら、どうしたいですか。', vi: 'Khi kết thúc thực tập, bạn muốn làm gì?' }],
        ask: { q: 'Bạn muốn tiếp tục làm ở Nhật.', choices: [
          ok('{日本|にほん}で{働|はたら}き{続|つづ}けたいので、{特定技能|とくていぎのう}について{教|おし}えてください。', 'Vì muốn tiếp tục làm việc ở Nhật, xin hãy cho tôi biết về kỹ năng đặc định.', 'V続ける = tiếp tục V; について = về.', ['とくていぎのうについて', 'tokuteiginounitsuite', 'はたらきつづけたい'], { who: 'tanaka', ja: '{技能実習|ぎのうじっしゅう}を{良好|りょうこう}に{修了|しゅうりょう}すれば、{同|おな}じ{分野|ぶんや}なら{試験|しけん}なしで{移|うつ}れる{場合|ばあい}があります。', vi: 'Nếu hoàn thành thực tập tốt thì có trường hợp chuyển sang cùng ngành mà không cần thi.' }),
          no('{国|くに}に{帰|かえ}りたくないです。', 'Tôi không muốn về nước.', 'Chỉ nói cảm xúc, chưa hỏi được thông tin.'),
          no('ビザをください。', 'Cho tôi visa.', 'Nghiệp đoàn không cấp visa; cần hỏi điều kiện.'),
        ] } },
      { lines: [],
        ask: { q: 'Xác nhận lại để chắc mình hiểu.', choices: [
          ok('つまり、{同|おな}じ{仕事|しごと}なら{試験|しけん}を{受|う}けなくてもいいということですか。', 'Tức là nếu cùng công việc thì không cần thi phải không ạ?', 'つまり〜ということですか = tóm lại có phải là…: cách xác nhận rất hữu ích.', ['ということですか', 'toiukotodesuka', 'つまり'], { who: 'tanaka', ja: 'そのとおりです。ただ、{詳|くわ}しい{条件|じょうけん}は{入管|にゅうかん}のホームページで{確認|かくにん}してくださいね。', vi: 'Đúng vậy. Nhưng điều kiện chi tiết hãy xem trên trang web của Cục xuất nhập cảnh nhé.' }),
          no('{分|わ}かりません。さようなら。', 'Tôi không hiểu. Tạm biệt.', 'Đừng bỏ đi khi chưa hiểu; hãy xác nhận lại.'),
          no('{試験|しけん}は{嫌|きら}いです。', 'Tôi ghét thi.', 'Không phải câu xác nhận.'),
        ] } },
    ],
  },
  {
    id: 'c7-mensetsu', chapter: 7, place: 'factory', npc: 'shacho', time: 'Tháng 10 · 15:00', title: 'Phỏng vấn ký hợp đồng mới', goal: 'Trả lời phỏng vấn: động lực và điểm mạnh.', reward: { ja: 20, trust: 8 },
    beats: [
      { lines: [{ who: 'shacho', ja: 'では、{面接|めんせつ}を{始|はじ}めます。どうしてこの{会社|かいしゃ}で{働|はたら}き{続|つづ}けたいんですか。', vi: 'Bây giờ bắt đầu phỏng vấn. Vì sao cậu muốn tiếp tục làm ở công ty này?' }],
        ask: { q: 'Nói động lực (志望動機).', choices: [
          ok('この{三年間|さんねんかん}で{技術|ぎじゅつ}を{学|まな}びました。もっと{上手|じょうず}になって、{会社|かいしゃ}の{役|やく}に{立|た}ちたいです。', 'Trong 3 năm tôi đã học được kỹ thuật. Tôi muốn giỏi hơn nữa và giúp ích cho công ty.', 'Kinh nghiệm + mong muốn đóng góp (役に立ちたい) là cấu trúc chuẩn.', ['やくにたちたい', 'yakunitachitai'], { who: 'shacho', ja: 'なるほど。あなたの{強|つよ}みは{何|なん}ですか。', vi: 'Ra vậy. Điểm mạnh của cậu là gì?' }),
          no('{給料|きゅうりょう}が{高|たか}いからです。', 'Vì lương cao.', 'Có thể là thật, nhưng chỉ nói tiền thì gây ấn tượng xấu khi phỏng vấn.'),
          no('{特|とく}にありません。', 'Không có gì đặc biệt.', 'Câu trả lời tệ nhất khi phỏng vấn.'),
        ] } },
      { lines: [],
        ask: { q: 'Nói điểm mạnh của bạn.', choices: [
          ok('{一度|いちど}も{遅刻|ちこく}をしたことがありません。まじめさが{強|つよ}みです。', 'Tôi chưa từng đi muộn lần nào. Sự nghiêm túc là điểm mạnh của tôi.', 'Vたことがありません = chưa từng; kèm ví dụ cụ thể cho điểm mạnh.', ['ちこくをしたことがありません', 'chikokuwoshitakotogaarimasen', 'まじめさがつよみです'], { who: 'shacho', ja: '{素晴|すば}らしい。これからもよろしくお{願|ねが}いします。{合格|ごうかく}です！', vi: 'Tuyệt vời. Từ nay cũng mong cậu giúp đỡ. Cậu đỗ rồi!' }),
          no('{何|なん}でもできます。', 'Tôi làm được mọi thứ.', 'Khoe chung chung, không có ví dụ, nghe thiếu khiêm tốn.'),
          no('{弱|よわ}みしかありません。', 'Tôi chỉ có điểm yếu.', 'Khiêm tốn quá mức trong phỏng vấn sẽ phản tác dụng.'),
        ] } },
    ],
  },
  {
    id: 'c7-owari', chapter: 7, place: 'station', npc: 'sato', time: 'Tháng 10 · 18:00', title: 'Một chương mới', goal: 'Cảm ơn bạn bè vì 3 năm đồng hành.', reward: { ja: 20, trust: 5 },
    beats: [
      { lines: [{ who: 'sato', ja: '{特定技能|とくていぎのう}、{合格|ごうかく}おめでとう！これからも{一緒|いっしょ}に{働|はたら}けるね。', vi: 'Chúc mừng bạn đã đậu kỹ năng đặc định! Từ giờ vẫn được làm cùng nhau nhỉ.' }],
        ask: { q: 'Cảm ơn bạn ấy.', choices: [
          ok('{佐藤|さとう}さんのおかげです。{本当|ほんとう}にありがとう。', 'Nhờ có Sato đấy. Thật sự cảm ơn bạn.', '〜のおかげです = nhờ có…: cách cảm ơn chân thành nhất.', ['おかげです', 'okagedesu'], { who: 'sato', ja: 'こちらこそ。{最初|さいしょ}はあいさつだけだったのに、{今|いま}は{日本語|にほんご}ペラペラだね。', vi: 'Tôi mới phải cảm ơn. Lúc đầu bạn chỉ biết chào hỏi, giờ thì nói tiếng Nhật trôi chảy rồi.' }),
          no('{佐藤|さとう}さんのせいです。', 'Là lỗi của Sato.', '〜のせい dùng cho kết quả xấu; kết quả tốt dùng おかげ.'),
          no('{当然|とうぜん}です。', 'Đương nhiên rồi.', 'Nghe kiêu ngạo, bỏ qua sự giúp đỡ của người khác.'),
        ] } },
      { lines: [{ who: 'sato', ja: '{今度|こんど}の{休|やす}み、どこか{行|い}かない？', vi: 'Kỳ nghỉ tới, đi đâu đó không?' }],
        ask: { q: 'Rủ bạn ấy đi Kyoto.', choices: [
          ok('いいね。{一緒|いっしょ}に{京都|きょうと}に{行|い}こうよ。', 'Hay đấy. Cùng đi Kyoto đi.', 'Với bạn thân, thể ý chí 行こう tự nhiên hơn 行きましょう.', ['きょうとにいこう', 'kyoutoniikou'], { who: 'sato', ja: 'うん、{行|い}こう！これからもよろしくね。', vi: 'Ừ, đi thôi! Từ giờ cũng mong được đồng hành nhé.' }),
          no('{京都|きょうと}に{行|い}きませんでした。', 'Tôi đã không đi Kyoto.', 'Thì quá khứ phủ định, không phải lời rủ.'),
          no('{一人|ひとり}で{行|い}きます。', 'Tôi đi một mình.', 'Bạn ấy vừa rủ bạn mà.'),
        ] } },
    ],
  },
];

/** Gõ trả lời: bỏ dấu câu/khoảng trắng, katakana → hiragana, chữ thường. */
export const normAnswer = (s: string) =>
  s.replace(/\{([^|}]+)\|([^}]+)\}/g, '$2').replace(/[\s、。，,.!！?？「」…~〜・]/g, '').replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60)).toLowerCase();

/** Câu gõ đạt khi chứa một cách đọc chấp nhận (kana hoặc romaji) của một lựa chọn đúng. */
export function typedChoice(beat: LifeBeat, typed: string, toKana: (s: string) => string) {
  const t = normAnswer(typed), tk = normAnswer(toKana(typed));
  return beat.ask?.choices.find(c => c.ok && [c.ja, ...(c.k || [])].some(a => { const n = normAnswer(a); return n.length > 1 && (t.includes(n) || tk.includes(n) || n === t); }));
}

/** Who to talk to inside the place to start a scene. */
export const sceneNpc = (s: LifeScene) => s.npc || s.beats.flatMap(b => b.lines).find(l => l.who !== 'me')?.who || LIFE_RESIDENTS[s.place][0];

/** Everyone standing in a place: residents plus the cast of its scenes. */
/** The story for a job: workplace scenes move to the job's workplace, factory-only scenes are swapped for the job's own. */
export function scenesFor(job: LifeJob = 'kojo'): LifeScene[] {
  if (job === 'kojo') return LIFE_SCENES;
  const own = JOB_SCENES.filter(s => s.job === job), at = LIFE_JOBS[job].place;
  const list: LifeScene[] = LIFE_SCENES.map(s => own.find(o => o.replaces === s.id) ?? (s.place === 'factory' ? { ...s, place: at } : s));
  for (const o of own.filter(o => o.after)) list.splice(list.findIndex(s => s.id === o.after) + 1, 0, o);
  return list;
}
/** Your boss and coworker are at your own workplace; a Vietnamese senpai works at the others. */
export const residentsFor = (p: LifePlace, job: LifeJob = 'kojo') =>
  p === LIFE_JOBS[job].place ? LIFE_RESIDENTS.factory : WORKPLACES.includes(p) ? ['senpai'] : LIFE_RESIDENTS[p];
export const placeNpcs = (p: LifePlace, job: LifeJob = 'kojo') => [...new Set([...residentsFor(p, job), ...scenesFor(job).filter(s => s.place === p).map(sceneNpc)])];
