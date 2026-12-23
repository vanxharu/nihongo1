# Native rewrite progress

Goal (Văn, 2026-12-21): every section of the web app native before the native app replaces the TWA.
Data comes from the site's `/api` (cached on disk, see `Api.kt`); bundled fallbacks are exported by
`scripts/export-data.ts`.

| Section | Web route | Native | Notes |
|---|---|---|---|
| Đăng nhập | — | ✅ | email/username + password, Google (Credential Manager + Firebase signInWithIdp), sign-up like the web (username, name, email, password) |
| Hôm nay | `/` | ✅ | like the web: greeting + bell (notifications), Từ của ngày, Câu đố hôm nay (`/api/daily-quiz`, +10 EXP), Kotowaza, Bảng tin (reactions, comments, replies), Thử thách, Nhật ký học, Cộng đồng (`/api/activity/feed`), Cập nhật; data from `home.json` |
| Từ vựng (Tango) | `/tango` | ✅ | like the web: level, lesson picker (Phần → Sec), Ôn tập SRS, modes Lật thẻ (Từ/Câu ví dụ, direction, auto flip, shuffle, ★ save to Sổ tay), Trắc nghiệm (nghĩa/đọc/chữ Hán), Đọc hiểu, Gõ cách đọc, Chia từ (`verbs.json`, port of verbConjugation.ts), Điền từ, Ghép câu, Danh sách; per-mode settings; +50 EXP per lesson. Viết Hán (Kanji only) types the lesson words in kanji |
| Ngữ pháp | `/bunpo` | ✅ | levels, lessons, points with AI content; Luyện tập per point (Việt→Nhật, Nhật→Việt, Sắp xếp ★, AI grading, SM-2 grammarStatus) from `grammar-practice.json` |
| Kanji | `/kanji` | ✅ | learned by lesson in the Tango deck (all modes); 📋 Bảng chữ Hán opens the chapter chart and detail |
| Từ của tôi | `/tu-cua-toi` | ✅ | same screen as Sổ tay (web redirects too) |
| Chợ | `/cho` | ✅ | the web redirects it to `/jlpt` (covered by JLPT) |
| Shadowing | `/shadowing` | 🟡 | VIP; 70 built-in videos, YouTube IFrame player in a WebView, sentence captions (site) with furigana/translation following the video, repeat one sentence; dictation mode, AI analysis, own videos, caption editor, automatic YouTube captions todo |
| Nghe chép | `/nghe-chep` | ✅ | 95 lessons, words/blanks precomputed by export-data.ts (server kuromoji + web chunkTokens), recordings or voice files, romaji typing, hint/reveal, EXP once a day, exam question; free 10/day |
| Luyện dịch | `/luyen-dich` | ✅ | N5–N3 example sentences + AI topic sentences, AI grading, sentence SRS (on device: the server drops sentenceSrs), free 10/day, session stats, history (last 30 on device), levels N5–N1 (N2/N1 use N3 sentences like the web) and Công sở (`business.json`) |
| Kính ngữ | `/kinh-ngu` | 🟡 | deck (SRS), theory, verb table, situations, furigana, Vi toggle; AI assistant (`/api/keigo/assist`, tab ✨ Hỏi AI) |
| JLPT | `/jlpt` | 🟡 | VIP only like the web; library (bundled + /api/custom-exams), practice / timed test, audio, images, results → dailyTestResults + EXP; SRS of wrong answers (on device, "Ôn SRS" bar); PDF booklet, AI exam builder todo |
| Đọc hiểu | `/doc-hieu` | ✅ | 32+ tests with covers, furigana switch, translation, answers + explanations, best score on device; N4 resource links todo |
| Chat AI | `/chat-ai` | 🟡 | VIP only like the web; 4 partners × 5 levels, thread per partner/level, hints, translation/correction, TTS, reply-to (quote sent like the web), Lịch sử trò chuyện (20 on device); voice call todo |
| Cộng đồng | `/cong-dong` | ✅ | Kaiwa (VIP): 5 situations × N5–N3 × characters, situation vocab, translation, corrections, hints, TTS, 🎤 voice input (phone speech recognizer, also in Chat AI) |
| Sổ tay | `/so-tay` | ✅ | profile `myWords`: folders, mastered, delete; tab Học từ của tôi turns notebooks into a Tango deck; custom folders stay web-only (they live in the browser) |
| Thành tích | `/thanh-tich` | ✅ | week strip, study summary (due words, links), 100 badges from the profile (same metrics), next goal, categories |
| Xếp hạng | `/xep-hang` | ✅ | week/month/total/streak, my rank, hide me; top reward banner todo |
| Từ điển | `/tu-dien` | ✅ | AI lookup (`/api/reading/lookup-word`), history, save to Sổ tay |
| Luyện viết | `/luyen-viet` | ✅ | preset exercises per level, finger writing grid, undo/clear, AI grading from the drawing (+EXP), AI-generated exercises; history list todo |
| Sách | `/sach` | ✅ | PDFs picked from the phone (kept on device), Android PdfRenderer viewer |
| Tài khoản | `/tai-khoan` | ✅ | with Cài đặt (one page on the web): name, avatar, goal, mail/notification switches, password change (Firebase REST), reset progress; Google photo avatar, sound switch todo |
| Cài đặt | `/cai-dat` | ✅ | same screen as Tài khoản |
| Nâng cấp / Nạp tiền | `/nang-cap`, `/nap-tien` | ✅ | one screen: wallet, coupon/gift code, plans (sale/coupon price), buy with wallet, VietQR transfer for VIP or Yên packs, live status, history; referral discount shown only at payment, custom transfer amount todo |
| Admin | `/admin` | ✅ | native (Văn, 2026-12-22): same menu as the web; Tổng quan, Học viên (search, edit name/EXP/streak/role, Yên wallet, VIP days/lifetime/off, avatar reset, delete), Tặng quà (one/all, continue runs, history), Nạp tiền (approve/reject), Coupon (create, toggle, redemptions), Số VIP & thông báo nổi, Bảng xếp hạng (bulk edit), Affiliate (settings, payouts with VietQR), Thông báo & bảng tin (templates with live numbers, holes, schedules, sale/mail/auto-end, daily posts, comments; maintenance/challenge auto lives in Bảo trì), Bảo trì & thử thách, Từ vựng/Ngữ pháp/Kanji (search, lesson filter, delete), Video Shadowing (add by link/playlist, SRT paste, furigana+dịch, reorder, hide, edit, delete), Mẫu mail (giờ gửi, text/HTML, languages, test, send now, reset), Gửi khuyến mãi (VIP sale, auto mails, promo mail), Cấu hình & API (checks, keys, SMTP presets, bank picker, Telegram test/webhook), Vi phạm CSP. Stay on the web: Excel/exam/kanji import (needs a file reader), mail HTML preview, Giọng đọc generation (needs VOICEVOX on a computer; the app shows the queue) |
| Trò chơi (app only) | — | ✅ | `Games.kt` (rules) + `GamesScreen.kt`, `GameMatch.kt`, `GameRain.kt`, `GameShiritori.kt`, `GameSentence.kt`; N5–N3 words, EXP per round (max 40), best score on device; `games.json` (nouns, sentence pieces) comes from `scripts/export-games.ts`, rerun it after build-words.ts |
| Hồ sơ học (XP, streak, status) | `/api/user/sync`, `/api/user/profile` | ✅ | `Profile.kt`, same fields as the web |
| Dữ liệu học khác (localStorage keys) | `/api/user/learning-state` | ⬜ | starred words, exam history, … |
| Widget + thông báo | `android/overlay` | ✅ | Java widget, daily-word alarms and settings screen copied from the overlay (package renamed); tapping opens the Từ vựng tab; scheduled from MainActivity on a background thread (no startup ContentProvider); settings reachable from Tài khoản. Still to do: take over the TWA package id |
| Cập nhật trong app (app only) | `/api/app/latest` | ✅ | `AppUpdate.kt`: checks on start and every 6 h, popup once per version, then in the Menu's last row; CI on main publishes the signed APK to the site (`scripts/publish-update.sh`, `src/server/appRelease.ts`). Merging to main with a higher `versionName` = offered to every installed app |
