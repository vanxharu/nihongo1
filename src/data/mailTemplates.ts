// Mẫu mail mặc định (Việt / Anh / Nhật). Admin sửa trong trang Quản trị → Mail; bản sửa lưu Firestore và đè lên mặc định.
// Cú pháp nội dung: dòng trống = đoạn mới, **chữ đậm**, dòng bắt đầu "- " = gạch đầu dòng, {bien} = tự điền.
export type Lang = 'vi' | 'en' | 'ja';
export const LANGS: { id: Lang; label: string }[] = [{ id: 'vi', label: 'Tiếng Việt' }, { id: 'ja', label: '日本語' }, { id: 'en', label: 'English' }];
export type MailText = { subject: string; title: string; body: string; cta?: string };
export type MailKey = 'welcome' | 'review' | 'streak' | 'weekly' | 'winback' | 'login' | 'password' | 'promo'
  | 'vip_soon' | 'vip_today' | 'vip_expired' | 'vip_activated' | 'topup' | 'topup_rejected';
export type MailTemplate = {
  langs: Lang[];               // ngôn ngữ gửi, theo thứ tự; nhiều ngôn ngữ = một mail nhiều khối
  mode: 'text' | 'html';       // text = khung cố định; html = admin tự viết toàn bộ HTML
  text: Record<Lang, MailText>;
  html?: { subject: string; html: string };
  enabled?: boolean;           // false = không gửi loại mail này
};
type Def = { label: string; group: 'Học tập' | 'Tài khoản' | 'Ví & VIP' | 'Khuyến mãi'; path?: string; vars: string[]; text: Record<Lang, MailText> };

const COMMON = ['user', 'email', 'app_url'];
export const MAIL_VARS: Record<string, string> = {
  user: 'Tên học viên', email: 'Email học viên', app_url: 'Địa chỉ app', balance: 'Số dư ví (₫)', amount: 'Số tiền nạp',
  code: 'Mã chuyển khoản', due: 'Số thẻ cần ôn', words: 'Vài từ cần ôn', streak: 'Chuỗi ngày học', days: 'Số ngày',
  learned: 'Tổng từ đã học', due_tomorrow: 'Thẻ cần ôn ngày mai', plan: 'Tên gói VIP', until: 'Ngày hết hạn VIP',
  days_left: 'Số ngày VIP còn lại', time: 'Thời gian', device: 'Thiết bị', ip: 'Địa chỉ IP', subject: 'Tiêu đề (mail khuyến mãi)', content: 'Nội dung (mail khuyến mãi)',
};

export const MAIL_DEFS: Record<MailKey, Def> = {
  welcome: { label: 'Chào mừng', group: 'Tài khoản', path: '/', vars: COMMON, text: {
    vi: { subject: 'Chào mừng {user} đến với Nihongo 🎌', title: 'Chào mừng {user}!', cta: 'Bắt đầu học', body: 'Cảm ơn bạn đã tham gia Nihongo. Hãy bắt đầu với 3 bước đơn giản:\n\n- Chọn trình độ mục tiêu (N5–N1 hoặc Công sở).\n- Ôn thẻ từ vựng hôm nay ở trang chủ, chỉ vài phút mỗi ngày.\n- Thử **luyện dịch câu** để AI chấm điểm cho bạn.\n\nChúc bạn học vui và đều đặn!' },
    en: { subject: 'Welcome to Nihongo, {user} 🎌', title: 'Welcome, {user}!', cta: 'Start learning', body: 'Thanks for joining Nihongo. Get started in 3 easy steps:\n\n- Pick your target level (N5–N1 or Business).\n- Review today\'s vocabulary cards on the home page, just a few minutes a day.\n- Try **sentence translation** and let AI grade it.\n\nHappy learning!' },
    ja: { subject: '{user}さん、Nihongoへようこそ 🎌', title: '{user}さん、ようこそ！', cta: '学習を始める', body: 'Nihongoにご登録いただきありがとうございます。まずは3つのステップから始めましょう。\n\n- 目標レベル（N5〜N1またはビジネス）を選ぶ\n- ホーム画面で今日の単語カードを復習する（1日数分でOK）\n- **翻訳練習**でAIの採点を受けてみる\n\n楽しく続けていきましょう！' } } },
  review: { label: 'Nhắc ôn hằng ngày', group: 'Học tập', path: '/', vars: [...COMMON, 'due', 'words'], text: {
    vi: { subject: 'Hôm nay bạn còn {due} thẻ cần ôn', title: '{user} ơi, đến giờ ôn bài rồi!', cta: 'Ôn ngay', body: 'Bạn có **{due} thẻ** đến hạn ôn hôm nay.\n\nVí dụ: {words}\n\nÔn đúng hạn giúp nhớ lâu hơn nhiều so với học dồn.' },
    en: { subject: 'You have {due} cards to review today', title: 'Time to review, {user}!', cta: 'Review now', body: 'You have **{due} cards** due for review today.\n\nFor example: {words}\n\nReviewing on time helps you remember far longer than cramming.' },
    ja: { subject: '今日の復習カードが{due}枚あります', title: '{user}さん、復習の時間です！', cta: '今すぐ復習', body: '今日復習するカードが**{due}枚**あります。\n\n例：{words}\n\n期限どおりに復習すると、まとめて勉強するよりずっと長く覚えられます。' } } },
  streak: { label: 'Cảnh báo mất chuỗi', group: 'Học tập', path: '/', vars: [...COMMON, 'streak', 'due'], text: {
    vi: { subject: '🔥 Chuỗi {streak} ngày sắp mất!', title: 'Đừng để mất chuỗi {streak} ngày, {user}!', cta: 'Giữ chuỗi ngay', body: 'Hôm nay bạn chưa học. Chỉ cần ôn vài thẻ trước nửa đêm là giữ được chuỗi **{streak} ngày**.\n\nBạn đang có {due} thẻ đến hạn.' },
    en: { subject: '🔥 Your {streak}-day streak is at risk!', title: 'Keep your {streak}-day streak, {user}!', cta: 'Save my streak', body: 'You haven\'t studied today. Review a few cards before midnight to keep your **{streak}-day** streak.\n\nYou have {due} cards due.' },
    ja: { subject: '🔥 {streak}日連続記録が途切れそうです！', title: '{user}さん、{streak}日連続を守りましょう！', cta: '記録を守る', body: '今日はまだ学習していません。深夜0時までに数枚復習すれば**{streak}日連続**を守れます。\n\n期限のカードが{due}枚あります。' } } },
  weekly: { label: 'Tổng kết tuần', group: 'Học tập', path: '/', vars: [...COMMON, 'days', 'streak', 'learned', 'due_tomorrow', 'balance'], text: {
    vi: { subject: 'Tổng kết tuần: {days}/7 ngày học', title: 'Tuần này của {user}', cta: 'Học tiếp', body: '- Số ngày học: **{days}/7**\n- Chuỗi hiện tại: **{streak} ngày**\n- Tổng từ đã học: **{learned}**\n- Thẻ cần ôn ngày mai: **{due_tomorrow}**\n- Số dư ví: **{balance}**\n\nGiữ nhịp này cho tuần sau nhé!' },
    en: { subject: 'Your week: {days}/7 study days', title: '{user}\'s week in review', cta: 'Keep learning', body: '- Study days: **{days}/7**\n- Current streak: **{streak} days**\n- Words learned: **{learned}**\n- Cards due tomorrow: **{due_tomorrow}**\n- Wallet balance: **{balance}**\n\nKeep the momentum going next week!' },
    ja: { subject: '今週のまとめ：学習{days}/7日', title: '{user}さんの今週の学習', cta: '学習を続ける', body: '- 学習日数：**{days}/7日**\n- 連続記録：**{streak}日**\n- 学習した単語：**{learned}語**\n- 明日の復習カード：**{due_tomorrow}枚**\n- ウォレット残高：**{balance}**\n\n来週もこの調子で頑張りましょう！' } } },
  winback: { label: 'Gọi quay lại (7 ngày)', group: 'Học tập', path: '/', vars: [...COMMON, 'days'], text: {
    vi: { subject: 'Lâu rồi không gặp bạn 👋', title: '{user} ơi, Shiba nhớ bạn!', cta: 'Quay lại học', body: 'Đã **{days} ngày** bạn chưa quay lại. Từ vựng đã học sẽ phai dần nếu không ôn.\n\nDành 5 phút hôm nay để ôn những thẻ quan trọng nhất nhé.' },
    en: { subject: 'We miss you 👋', title: 'Shiba misses you, {user}!', cta: 'Come back', body: 'It\'s been **{days} days** since your last visit. Words you learned will fade without review.\n\nSpend just 5 minutes today on your most important cards.' },
    ja: { subject: 'お久しぶりです 👋', title: '{user}さん、柴犬が待っています！', cta: '学習に戻る', body: '最後の学習から**{days}日**経ちました。復習しないと覚えた単語は少しずつ忘れてしまいます。\n\n今日5分だけ、大事なカードを復習しましょう。' } } },
  login: { label: 'Cảnh báo đăng nhập', group: 'Tài khoản', path: '/cai-dat', vars: [...COMMON, 'time', 'device', 'ip'], text: {
    vi: { subject: 'Cảnh báo: đăng nhập từ thiết bị mới', title: 'Tài khoản vừa được đăng nhập', cta: 'Đổi mật khẩu', body: 'Chào {user}, tài khoản của bạn vừa đăng nhập từ một thiết bị mới.\n\n- Thời gian: **{time}**\n- Thiết bị: **{device}**\n- IP: **{ip}**\n\nNếu là bạn, có thể bỏ qua mail này. Nếu không phải bạn, hãy **đổi mật khẩu ngay**.' },
    en: { subject: 'Security alert: new sign-in', title: 'New sign-in to your account', cta: 'Change password', body: 'Hi {user}, your account was just signed in from a new device.\n\n- Time: **{time}**\n- Device: **{device}**\n- IP: **{ip}**\n\nIf this was you, you can ignore this email. If not, **change your password now**.' },
    ja: { subject: 'セキュリティ通知：新しい端末からのログイン', title: '新しい端末からログインがありました', cta: 'パスワードを変更', body: '{user}さん、新しい端末からアカウントへのログインがありました。\n\n- 日時：**{time}**\n- 端末：**{device}**\n- IP：**{ip}**\n\nご本人の場合はこのメールを無視してください。心当たりがない場合は**すぐにパスワードを変更**してください。' } } },
  password: { label: 'Đã đổi mật khẩu', group: 'Tài khoản', vars: [...COMMON, 'time'], text: {
    vi: { subject: 'Mật khẩu của bạn đã được đổi', title: 'Mật khẩu vừa thay đổi', body: 'Chào {user}, mật khẩu tài khoản Nihongo đã được đổi lúc **{time}**.\n\nNếu không phải bạn làm, hãy dùng "Quên mật khẩu" để lấy lại tài khoản và trả lời mail này để báo cho chúng tôi.' },
    en: { subject: 'Your password was changed', title: 'Password changed', body: 'Hi {user}, your Nihongo password was changed at **{time}**.\n\nIf this wasn\'t you, use "Forgot password" to recover your account and reply to this email to let us know.' },
    ja: { subject: 'パスワードが変更されました', title: 'パスワード変更のお知らせ', body: '{user}さん、Nihongoのパスワードが**{time}**に変更されました。\n\n心当たりがない場合は「パスワードを忘れた」からアカウントを復旧し、このメールに返信してお知らせください。' } } },
  promo: { label: 'Khuyến mãi (admin gửi)', group: 'Khuyến mãi', path: '/nang-cap', vars: [...COMMON, 'subject', 'content', 'balance'], text: {
    vi: { subject: '{subject}', title: '{subject}', cta: 'Xem ngay', body: 'Chào {user},\n\n{content}' },
    en: { subject: '{subject}', title: '{subject}', cta: 'View now', body: 'Hi {user},\n\n{content}' },
    ja: { subject: '{subject}', title: '{subject}', cta: '今すぐ見る', body: '{user}さん\n\n{content}' } } },
  vip_soon: { label: 'VIP sắp hết hạn (3 ngày)', group: 'Ví & VIP', path: '/nang-cap', vars: [...COMMON, 'until', 'days_left', 'balance'], text: {
    vi: { subject: 'Gói VIP còn {days_left} ngày', title: 'VIP của bạn sắp hết hạn', cta: 'Gia hạn VIP', body: 'Chào {user}, gói VIP của bạn hết hạn ngày **{until}**.\n\nGia hạn để tiếp tục dùng AI không giới hạn, đề thi JLPT, Kaiwa AI và Shadowing. Số dư ví hiện tại: **{balance}**.' },
    en: { subject: 'Your VIP ends in {days_left} days', title: 'Your VIP is ending soon', cta: 'Renew VIP', body: 'Hi {user}, your VIP plan ends on **{until}**.\n\nRenew to keep unlimited AI, JLPT exams, Kaiwa AI and Shadowing. Current wallet balance: **{balance}**.' },
    ja: { subject: 'VIPの残り期間は{days_left}日です', title: 'VIPの期限が近づいています', cta: 'VIPを更新', body: '{user}さん、VIPプランは**{until}**に終了します。\n\n更新すると、AI使い放題・JLPT模試・会話AI・シャドーイングを引き続きご利用いただけます。現在の残高：**{balance}**' } } },
  vip_today: { label: 'VIP hết hạn hôm nay', group: 'Ví & VIP', path: '/nang-cap', vars: [...COMMON, 'until', 'balance'], text: {
    vi: { subject: 'Gói VIP hết hạn hôm nay', title: 'VIP hết hạn hôm nay', cta: 'Gia hạn VIP', body: 'Chào {user}, gói VIP của bạn hết hạn vào **{until}**.\n\nGia hạn ngay để không bị gián đoạn. Số dư ví: **{balance}**.' },
    en: { subject: 'Your VIP ends today', title: 'VIP ends today', cta: 'Renew VIP', body: 'Hi {user}, your VIP plan ends on **{until}**.\n\nRenew now to avoid any interruption. Wallet balance: **{balance}**.' },
    ja: { subject: 'VIPは本日で終了します', title: 'VIPは本日終了', cta: 'VIPを更新', body: '{user}さん、VIPプランは**{until}**で終了します。\n\n中断なくご利用いただくため、今すぐ更新してください。残高：**{balance}**' } } },
  vip_expired: { label: 'VIP đã hết hạn', group: 'Ví & VIP', path: '/nang-cap', vars: [...COMMON, 'until', 'balance'], text: {
    vi: { subject: 'Gói VIP của bạn đã hết hạn', title: 'VIP đã hết hạn', cta: 'Gia hạn VIP', body: 'Chào {user}, gói VIP đã hết hạn ngày **{until}**.\n\nLượt AI giới hạn lại 15 lượt/ngày và đề JLPT, Kaiwa AI, Shadowing tạm khoá. Gia hạn bất cứ lúc nào để mở lại.' },
    en: { subject: 'Your VIP has expired', title: 'VIP expired', cta: 'Renew VIP', body: 'Hi {user}, your VIP plan expired on **{until}**.\n\nAI is back to 15 uses a day and JLPT exams, Kaiwa AI and Shadowing are locked. Renew anytime to unlock them again.' },
    ja: { subject: 'VIPの有効期限が切れました', title: 'VIP期限切れ', cta: 'VIPを更新', body: '{user}さん、VIPプランは**{until}**に終了しました。\n\nAIは1日15回までとなり、JLPT模試・会話AI・シャドーイングはロックされました。いつでも更新して再開できます。' } } },
  vip_activated: { label: 'Kích hoạt VIP', group: 'Ví & VIP', path: '/', vars: [...COMMON, 'plan', 'until', 'balance'], text: {
    vi: { subject: 'Đã kích hoạt VIP {plan} 👑', title: 'Chào mừng {user} lên VIP!', cta: 'Vào học', body: 'Gói **VIP {plan}** đã kích hoạt, hiệu lực đến **{until}**.\n\n- AI không giới hạn\n- Đề thi JLPT\n- Kaiwa AI\n- Shadowing\n\nSố dư ví còn lại: **{balance}**.' },
    en: { subject: 'VIP {plan} activated 👑', title: 'Welcome to VIP, {user}!', cta: 'Start learning', body: 'Your **VIP {plan}** plan is active until **{until}**.\n\n- Unlimited AI\n- JLPT exams\n- Kaiwa AI\n- Shadowing\n\nRemaining wallet balance: **{balance}**.' },
    ja: { subject: 'VIP {plan}を有効化しました 👑', title: '{user}さん、VIPへようこそ！', cta: '学習を始める', body: '**VIP {plan}**が有効になりました（有効期限：**{until}**）。\n\n- AI使い放題\n- JLPT模試\n- 会話AI\n- シャドーイング\n\nウォレット残高：**{balance}**' } } },
  topup: { label: 'Nạp tiền thành công', group: 'Ví & VIP', path: '/nang-cap', vars: [...COMMON, 'amount', 'code', 'balance'], text: {
    vi: { subject: 'Nạp tiền thành công {amount}', title: 'Ví đã được cộng tiền', cta: 'Nâng cấp VIP', body: 'Chào {user}, chúng tôi đã nhận khoản chuyển **{amount}** (mã **{code}**).\n\nSố dư ví hiện tại: **{balance}**.\n\nCảm ơn bạn đã ủng hộ Nihongo!' },
    en: { subject: 'Top-up successful: {amount}', title: 'Your wallet has been credited', cta: 'Upgrade to VIP', body: 'Hi {user}, we received your transfer of **{amount}** (code **{code}**).\n\nCurrent wallet balance: **{balance}**.\n\nThank you for supporting Nihongo!' },
    ja: { subject: 'チャージ完了：{amount}', title: 'ウォレットに入金されました', cta: 'VIPにアップグレード', body: '{user}さん、**{amount}**（コード **{code}**）のお振込みを確認しました。\n\n現在の残高：**{balance}**\n\nNihongoをご支援いただきありがとうございます！' } } },
  topup_rejected: { label: 'Nạp tiền bị từ chối', group: 'Ví & VIP', path: '/nang-cap', vars: [...COMMON, 'amount', 'code'], text: {
    vi: { subject: 'Yêu cầu nạp tiền chưa được duyệt', title: 'Chưa nhận được khoản chuyển', body: 'Chào {user}, yêu cầu nạp **{amount}** (mã **{code}**) chưa được duyệt vì chúng tôi chưa thấy khoản chuyển tương ứng.\n\nNếu bạn đã chuyển, hãy trả lời mail này kèm ảnh biên lai.' },
    en: { subject: 'Top-up request not approved', title: 'Transfer not found', body: 'Hi {user}, your top-up of **{amount}** (code **{code}**) was not approved because we couldn\'t find the matching transfer.\n\nIf you did transfer, reply to this email with a photo of the receipt.' },
    ja: { subject: 'チャージ申請が承認されませんでした', title: 'お振込みを確認できませんでした', body: '{user}さん、**{amount}**（コード **{code}**）のチャージ申請は、該当するお振込みを確認できなかったため承認されませんでした。\n\nお振込み済みの場合は、明細の画像を添えてこのメールにご返信ください。' } } },
};
export const MAIL_KEYS = Object.keys(MAIL_DEFS) as MailKey[];
export const defaultTemplate = (key: MailKey): MailTemplate => ({ langs: ['vi'], mode: 'text', text: MAIL_DEFS[key].text, enabled: true });
/** Mail học tập / khuyến mãi tôn trọng "huỷ nhận mail"; mail tài khoản, ví, VIP luôn gửi. */
export const OPT_OUT_KEYS: MailKey[] = ['review', 'streak', 'weekly', 'winback', 'promo'];

// ---- Dựng mail (dùng chung server gửi thật và trang admin xem trước) ----
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
/** Biến có thể là chuỗi chung hoặc { vi, en, ja } theo ngôn ngữ của khối đang dựng. */
export type MailVars = Record<string, string | number | Partial<Record<Lang, string>> | undefined>;
const pick = (v: unknown, lang: Lang) => v && typeof v === 'object' ? (v as any)[lang] ?? (v as any).vi ?? '' : v ?? '';
export const fill = (s: string, vars: MailVars, html: boolean, lang: Lang = 'vi') => s.replace(/\{(\w+)\}/g, (m, k) => k in vars ? (html ? esc(pick(vars[k], lang)) : String(pick(vars[k], lang))) : m);
const inline = (s: string) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

/** Nội dung chữ → HTML an toàn: biến được escape trước, rồi mới áp **đậm**, gạch đầu dòng, đoạn. */
export function bodyHtml(body: string, vars: MailVars, lang: Lang = 'vi') {
  return fill(esc(body), vars, true, lang).split(/\n{2,}/).map(block => {
    const lines = block.split('\n');
    if (lines.every(l => /^- /.test(l))) return `<ul style="margin:0 0 14px;padding-left:20px;line-height:1.7">${lines.map(l => `<li>${inline(l.slice(2))}</li>`).join('')}</ul>`;
    return `<p style="margin:0 0 14px;line-height:1.65">${inline(lines.join('<br>'))}</p>`;
  }).join('');
}

export type Rendered = { subject: string; html: string; text: string };
export type RenderCtx = { appUrl: string; path?: string; unsubscribeUrl?: string; logoUrl?: string };

export function renderMail(tpl: MailTemplate, def: Pick<Def, 'path'>, vars: MailVars, ctx: RenderCtx): Rendered {
  const all: MailVars = { ...vars, app_url: ctx.appUrl, unsubscribe_url: ctx.unsubscribeUrl || '' };
  if (tpl.mode === 'html' && tpl.html?.html) {
    const html = fill(tpl.html.html, all, true);
    return { subject: fill(tpl.html.subject, all, false), html, text: html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<br\s*\/?>|<\/(p|li|div|h\d|tr)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\n{3,}/g, '\n\n').trim() };
  }
  const langs = tpl.langs.length ? tpl.langs : ['vi' as Lang];
  const href = ctx.appUrl + (ctx.path ?? def.path ?? '/');
  const blocks = langs.map((l, i) => {
    const t = tpl.text[l];
    const cta = t.cta && (ctx.path ?? def.path) !== undefined ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 4px"><tr><td style="border-radius:10px;background:#E8772E"><a href="${esc(href)}" style="display:inline-block;padding:13px 26px;color:#ffffff;font-weight:bold;text-decoration:none;font-size:15px">${esc(fill(t.cta, all, false, l))}</a></td></tr></table>` : '';
    const label = langs.length > 1 ? `<div style="font-size:11px;letter-spacing:1px;color:#b08968;font-weight:bold;margin-bottom:8px">${LANGS.find(x => x.id === l)!.label.toUpperCase()}</div>` : '';
    return `${i ? '<hr style="border:none;border-top:1px dashed #ead7c3;margin:28px 0">' : ''}${label}<h1 style="margin:0 0 16px;font-size:21px;line-height:1.35;color:#2b2118">${esc(fill(t.title, all, false, l))}</h1>${bodyHtml(t.body, all, l)}${cta}`;
  }).join('');
  const foot = (l: Lang) => ctx.unsubscribeUrl
    ? ({ vi: 'Không muốn nhận mail nhắc học và khuyến mãi?', en: 'Don\'t want study reminders and offers?', ja: '学習リマインダーやお知らせが不要な場合は' }[l] + ` <a href="${esc(ctx.unsubscribeUrl)}" style="color:#b08968">${{ vi: 'Huỷ nhận', en: 'Unsubscribe', ja: '配信停止' }[l]}</a>`)
    : { vi: 'Đây là mail tự động về tài khoản của bạn.', en: 'This is an automated email about your account.', ja: 'このメールはアカウントに関する自動送信メールです。' }[l];
  const logo = ctx.logoUrl ?? `${ctx.appUrl}/brand/nihon-shiba-180.png`; // PNG: Gmail không hiện SVG
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f6efe6;font-family:'Helvetica Neue',Arial,'Hiragino Sans','Noto Sans JP',sans-serif;color:#3a2f26">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6efe6"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 4px 16px"><a href="${esc(ctx.appUrl)}" style="text-decoration:none;color:#E8772E;font-size:20px;font-weight:bold"><img src="${esc(logo)}" width="32" height="32" alt="" style="vertical-align:middle;border:0;margin-right:8px">Nihongo</a></td></tr>
<tr><td style="background:#ffffff;border-radius:16px;padding:32px 28px;border-top:4px solid #E8772E;font-size:15px">${blocks}</td></tr>
<tr><td style="padding:18px 8px;font-size:12px;line-height:1.6;color:#9c8b7a;text-align:center">${langs.map(foot).join('<br>')}<br>© Nihongo · <a href="${esc(ctx.appUrl)}" style="color:#9c8b7a">${esc(ctx.appUrl.replace(/^https?:\/\//, ''))}</a></td></tr>
</table></td></tr></table></body></html>`;
  const text = langs.map(l => { const t = tpl.text[l]; return `${fill(t.title, all, false, l)}\n\n${fill(t.body, all, false, l).replace(/\*\*/g, '')}${t.cta ? `\n\n${fill(t.cta, all, false, l)}: ${href}` : ''}`; }).join('\n\n— — —\n\n')
    + (ctx.unsubscribeUrl ? `\n\nUnsubscribe: ${ctx.unsubscribeUrl}` : '');
  return { subject: langs.map(l => fill(tpl.text[l].subject, all, false, l)).join(' / '), html, text };
}
