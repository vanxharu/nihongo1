package app.nihongo.study.nativeapp

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonPrimitive

/** Port of the web's renderMail (src/data/mailTemplates.ts), used only for the admin "Xem trước (dữ liệu mẫu)" pane. */
object MailPreview {
    private const val INK = "#262a4f"; private const val RED = "#e5383b"; private const val YELLOW = "#ffc83d"; private const val CREAM = "#fff8ec"; private const val SOFT = "#eef0fa"
    private val KICK_BG = mapOf("Nhắc học 20h" to RED, "Nhắc học 22h" to RED, "Học tập" to INK, "Tài khoản" to SOFT, "Ví & VIP" to YELLOW, "Khuyến mãi" to RED, "Thông báo" to INK)
    private val KICK_FG = mapOf("Tài khoản" to INK, "Ví & VIP" to INK)
    private fun l(vi: String, en: String, ja: String) = mapOf("vi" to vi, "en" to en, "ja" to ja)
    private val KICKER = mapOf("Nhắc học 20h" to l("NHẮC HỌC", "STUDY REMINDER", "学習リマインダー"), "Nhắc học 22h" to l("NHẮC LẦN 2", "SECOND REMINDER", "2回目のお知らせ"),
        "Học tập" to l("HỌC TẬP", "YOUR PROGRESS", "学習状況"), "Tài khoản" to l("TÀI KHOẢN", "ACCOUNT", "アカウント"),
        "Ví & VIP" to l("VÍ & VIP", "WALLET & VIP", "ウォレット・VIP"), "Khuyến mãi" to l("ƯU ĐÃI", "SPECIAL OFFER", "キャンペーン"), "Thông báo" to l("THÔNG BÁO", "ANNOUNCEMENT", "お知らせ"))
    private val STAT = mapOf(
        "streak" to ("🔥" to l("Chuỗi hiện tại", "Current streak", "連続学習")), "due" to ("🃏" to l("Thẻ cần ôn", "Cards due", "復習カード")),
        "learned" to ("📚" to l("Từ đã học", "Words learned", "学習済み単語")), "days" to ("📅" to l("Số ngày", "Days", "日数")),
        "due_tomorrow" to ("⏭️" to l("Cần ôn ngày mai", "Due tomorrow", "明日の復習")), "amount" to ("💸" to l("Số tiền", "Amount", "金額")),
        "code" to ("🔖" to l("Mã giao dịch", "Reference", "取引コード")), "balance" to ("👛" to l("Số dư ví", "Wallet balance", "ウォレット残高")),
        "plan" to ("⭐" to l("Gói", "Plan", "プラン")), "until" to ("⏳" to l("VIP đến ngày", "VIP until", "VIP期限")), "days_left" to ("⌛" to l("Còn lại (ngày)", "Days left", "残り日数")),
        "percent" to ("🏷️" to l("Giảm (%)", "Off (%)", "割引(%)")), "time_left" to ("⏳" to l("Còn lại", "Time left", "残り時間")), "sale_until" to ("⏰" to l("Kết thúc lúc", "Ends at", "終了")),
        "coupon" to ("🔑" to l("Mã coupon", "Coupon code", "クーポンコード")), "left" to ("🎟️" to l("Suất còn lại", "Uses left", "残り回数")), "coupon_until" to ("📅" to l("Hạn dùng mã", "Valid until", "有効期限")),
        "time" to ("🕒" to l("Thời gian", "Time", "日時")), "device" to ("💻" to l("Thiết bị", "Device", "デバイス")), "ip" to ("🌐" to l("Địa chỉ IP", "IP address", "IPアドレス")))
    private val TAGLINE = l("Học tiếng Nhật mỗi ngày", "Japanese, every day", "毎日の日本語学習")
    private val STATS = l("Thông tin của bạn", "Your details", "あなたの情報"); private val TODO = l("Việc hôm nay", "Today's plan", "今日のやること")
    private val WORD = l("TỪ CỦA NGÀY", "WORD OF THE DAY", "今日の言葉"); private val QUICK = l("Chỉ mất khoảng 5 phút", "Takes about 5 minutes", "約5分で終わります")
    private val TASKS = mapOf("vi" to listOf("Ôn {due} thẻ đến hạn", "Học 5 từ mới", "Luyện 1 câu dịch với AI"), "en" to listOf("Review {due} due cards", "Learn 5 new words", "Translate 1 sentence with AI"),
        "ja" to listOf("期限の{due}枚を復習", "新しい単語を5つ", "AI翻訳練習を1問"))
    private val LANG_LABEL = mapOf("vi" to "Tiếng Việt", "en" to "English", "ja" to "日本語")
    private val POSE = mapOf("welcome" to "hero", "streak_up" to "yatta", "daily_hello" to "music", "remind" to "ganbaru", "nag" to "ikuzo", "streak" to "eh", "streak_lost" to "muri",
        "skipped" to "flat", "absent" to "question", "winback" to "back", "weekly" to "reading", "login" to "eh", "password" to "question", "account_changed" to "question", "promo" to "fish",
        "vip_sale" to "yatta", "sale_start" to "yatta", "sale_ending" to "ikuzo", "coupon_low" to "eh", "vip_soon" to "eh", "vip_today" to "muri", "vip_expired" to "flat",
        "vip_activated" to "yatta", "topup" to "fish", "topup_rejected" to "muri", "gift" to "yatta", "announcement" to "hero")
    /** OPT_OUT_KEYS: these mails carry the unsubscribe footer. */
    private fun optOut(key: String) = Regex("^(remind|nag)_").containsMatchIn(key) || key in setOf("streak", "streak_up", "daily_hello", "skipped", "streak_lost", "absent", "weekly",
        "winback", "promo", "vip_sale", "sale_start", "sale_ending", "coupon_low", "announcement")
    private val SAMPLE_WORD = listOf("約束", "やくそく", "lời hứa", "「毎日勉強する」という約束、三日目でもう破りましたね。", "Lời hứa \"học mỗi ngày\" ấy, mới ngày thứ ba bạn đã phá rồi nhỉ.")

    fun esc(s: String) = buildString { s.forEach { append(when (it) { '&' -> "&amp;"; '<' -> "&lt;"; '>' -> "&gt;"; '"' -> "&quot;"; '\'' -> "&#39;"; else -> it }) } }
    private fun pick(v: JsonElement?, lang: String): String = when (v) {
        is JsonObject -> (v[lang] ?: v["vi"])?.let { (it as? JsonPrimitive)?.contentOrNull } ?: ""
        is JsonPrimitive -> v.contentOrNull ?: ""
        else -> ""
    }
    fun fill(s: String, vars: Map<String, JsonElement>, html: Boolean, lang: String = "vi") =
        Regex("\\{(\\w+)\\}").replace(s) { m -> val k = m.groupValues[1]; if (k in vars) pick(vars[k], lang).let { if (html) esc(it) else it } else m.value }
    private fun inline(s: String) = Regex("\\*\\*(.+?)\\*\\*").replace(s, "<b>$1</b>")
    fun bodyHtml(body: String, vars: Map<String, JsonElement>, lang: String = "vi") =
        fill(esc(body), vars, true, lang).split(Regex("\\n{2,}")).filter { it.isNotBlank() }.joinToString("") { block ->
            val lines = block.split('\n')
            if (lines.all { it.startsWith("- ") }) "<ul style=\"margin:0 0 14px;padding-left:20px;line-height:1.7\">${lines.joinToString("") { "<li>${inline(it.drop(2))}</li>" }}</ul>"
            else "<p style=\"margin:0 0 14px;line-height:1.65\">${inline(lines.joinToString("<br>"))}</p>"
        }

    /** Returns subject to HTML for [tpl] (a MailTemplate) of mail [def] (admin-config mails[]), filled with [sample] like the web panel. */
    fun render(tpl: JsonObject, def: JsonObject, sample: JsonObject?, appUrl: String): Pair<String, String> {
        val key = def.str("key")
        val all: Map<String, JsonElement> = buildMap {
            put("user", JsonPrimitive("Minh Anh")); put("email", JsonPrimitive("minhanh@example.com")); sample?.let { putAll(it) }
            put("app_url", JsonPrimitive(appUrl)); put("unsubscribe_url", JsonPrimitive(if (optOut(key)) "$appUrl/api/email/unsubscribe" else ""))
        }
        val unsub = if (optOut(key)) "$appUrl/api/email/unsubscribe" else null
        val htmlTpl = tpl["html"].obj()
        if (tpl.str("mode") == "html" && htmlTpl.str("html").isNotEmpty()) return fill(htmlTpl.str("subject"), all, false) to fill(htmlTpl.str("html"), all, true)
        val langs = tpl.strs("langs").ifEmpty { listOf("vi") }
        val l0 = langs[0]
        val text = tpl["text"].obj()
        fun t(l: String, f: String) = text?.get(l).obj().str(f)
        val path = def["path"]?.let { (it as? JsonPrimitive)?.contentOrNull }
        val href = appUrl + (path ?: "/")
        val group = def.str("group").ifEmpty { null }
        val study = group == "Nhắc học 20h" || group == "Nhắc học 22h" || group == "Học tập"
        fun v(k: String, l: String) = esc(fill("{$k}", all, false, l))
        val stats = def.strs("vars").filter { it in STAT && all[it] != null && pick(all[it], l0).isNotEmpty() }
        fun cta(l: String): String {
            val c = t(l, "cta")
            return if (c.isNotEmpty() && path != null) "<table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" align=\"center\" style=\"margin:26px auto 0\"><tr><td bgcolor=\"$INK\" style=\"border-radius:16px;background:$INK;border-bottom:4px solid $RED\"><a href=\"${esc(href)}\" style=\"display:inline-block;padding:15px 36px;color:#ffffff;font-weight:bold;text-decoration:none;font-size:16px\">${esc(fill(c, all, false, l))} &rarr;</a></td></tr></table>" +
                (if (study) "<div style=\"font-size:12px;color:#8a8fa8;margin-top:10px;text-align:center\">⏱️ ${QUICK[l]}</div>" else "") else ""
        }
        fun head(icon: String, s: String, color: String) = "<div style=\"font-size:12px;letter-spacing:1px;font-weight:bold;color:$color;margin:22px 0 10px\">$icon ${s.uppercase()}</div>"
        fun fit(k: String) = fill("{$k}", all, false, l0).length.let { if (it <= 6) 20 else if (it <= 10) 15 else 13 }
        val cols = minOf(3, stats.size)
        fun tile(k: String, i: Int) = "<td valign=\"top\" style=\"padding:0 ${if (i < cols - 1) 8 else 0}px 8px 0\"><div style=\"background:$SOFT;border-radius:14px;padding:12px 8px;text-align:center\"><div style=\"font-size:20px;line-height:1\">${STAT[k]!!.first}</div><div style=\"font-size:${fit(k)}px;line-height:1.25;font-weight:bold;color:$INK;margin-top:6px;${if (fit(k) > 13) "white-space:nowrap" else "word-break:break-word"}\">${v(k, l0)}</div><div style=\"font-size:11px;color:#6b7090;margin-top:2px\">${STAT[k]!!.second[l0]}</div></div></td>"
        val statBox = if (stats.isEmpty()) "" else head("📊", STATS[l0]!!, INK) + "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"table-layout:fixed\">" +
            stats.chunked(3).joinToString("") { r -> "<tr>${r.mapIndexed { i, k -> tile(k, i) }.joinToString("")}${"<td></td>".repeat(cols - r.size)}</tr>" } + "</table>"
        val todoBox = if (study && "due" in all) head("✅", TODO[l0]!!, RED) + "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"background:#fff6dc;border-radius:14px\">" +
            TASKS[l0]!!.mapIndexed { i, s -> "<tr><td width=\"34\" valign=\"top\" style=\"padding:${if (i > 0) 4 else 12}px 0 ${if (i == 2) 12 else 4}px 14px\"><div style=\"width:22px;height:22px;line-height:22px;border-radius:50%;background:$YELLOW;color:$INK;font-size:12px;font-weight:bold;text-align:center\">${i + 1}</div></td><td style=\"padding:${if (i > 0) 4 else 12}px 14px ${if (i == 2) 12 else 4}px 8px;font-size:14px;line-height:22px;color:$INK\">${esc(fill(s, all, false, l0))}</td></tr>" }.joinToString("") + "</table>" else ""
        val (jp, kana, meaning, ex, exMeaning) = SAMPLE_WORD
        val wordBox = if (!study) "" else head("🌸", WORD[l0]!!, RED) + "<div style=\"border:2px dashed #f3b4b5;border-radius:16px;padding:16px 18px;text-align:center\"><div style=\"font-size:30px;font-weight:bold;color:$INK;line-height:1.3\">${esc(jp)}</div><div style=\"font-size:14px;color:$RED;margin-top:2px\">${esc(kana)}</div><div style=\"font-size:15px;color:#3b3f5c;margin-top:6px\">${esc(meaning)}</div><div style=\"font-size:13px;color:#6b7090;line-height:1.6;margin-top:10px;border-top:1px solid #f1e3d0;padding-top:10px\">${esc(ex)}<br>${esc(exMeaning)}</div></div>"
        fun label(l: String) = if (langs.size > 1) "<div style=\"font-size:11px;letter-spacing:1px;color:$RED;font-weight:bold;margin-bottom:8px\">${(LANG_LABEL[l] ?: l).uppercase()}</div>" else ""
        val blocks = langs.mapIndexed { i, l -> if (i == 0) "${label(l)}${bodyHtml(t(l, "body"), all, l)}$statBox$todoBox$wordBox${cta(l)}"
            else "<hr style=\"border:none;border-top:2px dashed #f1e3d0;margin:30px 0\">${label(l)}<h2 style=\"margin:0 0 14px;font-size:19px;line-height:1.35;color:$INK\">${esc(fill(t(l, "title"), all, false, l))}</h2>${bodyHtml(t(l, "body"), all, l)}${cta(l)}" }.joinToString("")
        fun foot(l: String) = if (unsub != null) mapOf("vi" to "Bạn nhận mail này vì đã đăng ký học ở PokoNihongo. Không muốn nhận mail nhắc học và khuyến mãi?",
            "en" to "You get this email because you study with PokoNihongo. Don't want study reminders and offers?", "ja" to "PokoNihongoで学習中のため送信しています。学習リマインダーやお知らせが不要な場合は")[l] +
            " <a href=\"${esc(unsub)}\" style=\"color:#8a8fa8\">${mapOf("vi" to "Huỷ nhận", "en" to "Unsubscribe", "ja" to "配信停止")[l]}</a>"
            else mapOf("vi" to "Đây là mail tự động về tài khoản của bạn.", "en" to "This is an automated email about your account.", "ja" to "このメールはアカウントに関する自動送信メールです。")[l]
        val pose = POSE[key] ?: POSE[key.substringBefore('_')] ?: "hero"
        val kick = group?.let { "<table role=\"presentation\" cellpadding=\"0\" cellspacing=\"0\" align=\"center\" style=\"margin:0 auto 12px\"><tr><td style=\"background:${KICK_BG[it]};color:${KICK_FG[it] ?: "#ffffff"};border-radius:999px;padding:5px 14px;font-size:11px;letter-spacing:1.5px;font-weight:bold\">${KICKER[it]?.get(l0)}</td></tr></table>" } ?: ""
        val html = """<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:$CREAM;font-family:'Helvetica Neue',Arial,'Hiragino Sans','Noto Sans JP',sans-serif;color:#3b3f5c">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:$CREAM"><tr><td align="center" style="padding:24px 12px 8px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td bgcolor="#ffffff" style="background:#ffffff;border:2px solid $INK;border-radius:26px;padding:20px 26px 30px;font-size:15px;line-height:1.65">
<div style="text-align:center;padding-bottom:14px;margin-bottom:18px;border-bottom:2px dashed #f1e3d0"><a href="${esc(appUrl)}" style="text-decoration:none"><img src="${esc("$appUrl/mail/poko/logo.png")}" width="150" alt="PokoNihongo" style="display:block;border:0;width:150px;height:auto;margin:0 auto"></a></div>
<div style="text-align:center"><img src="${esc("$appUrl/mail/poko/$pose.png")}" width="180" height="180" alt="Poko" style="display:block;border:0;width:180px;height:180px;margin:0 auto 10px"></div>
$kick<h1 style="margin:0 0 20px;font-size:24px;line-height:1.3;color:$INK;text-align:center">${esc(fill(t(l0, "title"), all, false, l0))}</h1>
$blocks</td></tr>
<tr><td align="center" style="padding:20px 10px 26px;font-size:12px;line-height:1.7;color:#8a8fa8">${TAGLINE[l0]} 🐧<br>${langs.joinToString("<br>") { foot(it) ?: "" }}<br>© PokoNihongo · <a href="${esc(appUrl)}" style="color:#8a8fa8">${esc(appUrl.replace(Regex("^https?://"), ""))}</a></td></tr>
</table></td></tr></table></body></html>"""
        return langs.joinToString(" / ") { fill(t(it, "subject"), all, false, it) } to html
    }
}
