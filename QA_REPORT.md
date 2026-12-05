# QA_REPORT — nihongo1

Ngày: 05/12/2026 · Nhánh: `qa/round-1`

## Tổng quan

- **3 vòng kiểm thử:**
  - Chức năng và giao diện.
  - Luồng học và dữ liệu.
  - API, bảo mật và hiệu năng.
- **Môi trường:**
  - Bản build production chạy cục bộ, tạm bỏ cổng đăng nhập để vào được mọi trang.
  - Trình duyệt Chrome headless (puppeteer) chạy kịch bản tự động.
  - Gọi thử API trên bản cục bộ và bản thật nihongojlpt.vercel.app (chỉ gọi GET).
- **Test tự động:**
  - Trước khi sửa: 135/135 pass.
  - Sau khi sửa: 137/137 pass, gồm 2 file test mới.
- **Typecheck `tsc --noEmit`:** sạch.
- **Build:** thành công.

| Hạng mục kiểm tra | Cách làm | Kết quả |
|---|---|---|
| 38 route × 3 khung (1280 / 820 / 390 px) | crawl: lỗi JS, console, màn hình lỗi, tràn ngang | Không lỗi |
| Bấm thử mọi nút trên 25 trang | monkey test: click từng nút, bắt lỗi JS/console | 1 lỗi (#5) |
| Chữ "NaN / undefined / null" lọt ra giao diện (34 trang) | quét nội dung chữ | Không có |
| Độ tương phản chữ, chế độ sáng và tối | quét tỉ lệ tương phản rồi xem ảnh chụp | 2 lỗi thật (#4), còn lại là báo nhầm do nền gradient |
| Trắc nghiệm từ vựng 13 câu | chạy phím 1–4 và Space | Chấm đúng, đáp án đúng luôn có trong 4 lựa chọn |
| Luyện gõ romaji | gõ watashi, desu, san | Đổi sang kana và chấm đúng |
| Đề N4 07/2026, 57 câu | chọn hết đáp án 1 rồi nộp bài | Máy chấm 15/57, khớp với đáp án trong dữ liệu (15 câu có đáp án 1) |
| Ngưỡng đỗ JLPT | đọc code | Đúng mốc chính thức: N1 100, N2 90, N3 95, N4 90, N5 80, có điểm liệt từng phần |
| 10 câu sắp xếp ★ (mẫu んです) | kiểm thủ công | Đáp án ★ khớp với thứ tự đúng |
| Dữ liệu từ vựng N5 / N4 / N3 (3.722 từ) | script kiểm tra | Không trùng id, không thiếu trường. Cặp はやい trùng là 2 nghĩa khác nhau (早い / 速い), hợp lệ |
| API: 120 route với dữ liệu xấu, không token | gọi thử | Không có lỗi 500 do đầu vào |
| Quyền admin | đọc code + gọi thử | Mọi route ghi admin đều có `requireAuth` + `requireAdmin`; bản thật trả 401 khi không đăng nhập |
| Route AI tốn tiền | đọc code | Khách bị chặn; người dùng giới hạn 40 lượt/phút |
| XSS | đọc code | 2 chỗ `dangerouslySetInnerHTML` đều đi qua `sanitizeRubyHtml` |
| Rò rỉ bộ nhớ | quét `setInterval` và event listener | Đều được dọn khi component tháo ra |
| Tốc độ tải (bản thật) | đo bằng Chrome | First Contentful Paint 0,5–1,1 giây; trang đăng nhập 718 KB |

## Lỗi đã phát hiện và đã sửa

| # | Mức độ | Lỗi | Nguyên nhân | Cách sửa | File |
|---|---|---|---|---|---|
| 1 | **Cao** | Thi đề PDF luôn báo "Đã chấm: 85% (ĐẠT)" và lưu điểm 85% vào lịch sử, dù chưa có câu nào được chấm | Điểm 85 bị gán cứng sau bước AI nhận xét ghi chú; đề PDF không có đáp án | Bỏ điểm giả. Không lưu vào lịch sử, không báo "đạt". Nhãn đổi thành "Đã nhận xét ghi chú" | `src/components/PdfExamBookletViewer.tsx` |
| 2 | Trung bình | Lịch sử thi: bài làm từ nhiều ngày trước vẫn nằm dưới nhóm "Hôm nay" | Nhãn nhóm được lưu cố định lúc nộp bài, và điều kiện luôn đúng nên nhãn luôn là "Hôm nay" | Tính nhóm từ ngày làm bài mỗi lần hiển thị: Hôm nay / Hôm qua / Ngày dd/mm. Dữ liệu hỏng (không phải mảng) không còn làm vỡ trang | `src/utils/examHistoryStorage.ts`, test `tests/examHistory.test.ts` |
| 3 | Trung bình | Nhãn từ loại sai: はい ghi "イ形" (tính từ đuôi i), です và さん ghi "名" (danh từ) | Từ vựng N5 và N3 không có dữ liệu từ loại, code tự đoán: từ nào kết thúc bằng い thì cho là tính từ đuôi i. Đã thử gán bằng kuromoji nhưng sai nhiều với từ viết bằng hiragana (かれ → động từ, ぎんこう → phó từ) nên bỏ cách này | Chỉ hiện nhãn khi dữ liệu có sẵn (N4 có đủ 894 từ); không đoán | `src/components/VocabListItemCard.tsx` |
| 4 | Thấp | Chế độ tối, trang Shadowing: nút "Mọi cấp độ" chữ trắng trên nền vàng (tương phản 1,8); nhãn "LUYỆN NGHE / DICTATION" khó đọc | Màu cố định, không theo bảng màu của theme | Dùng `--ui-on-primary` và màu chính làm đậm | `src/components/shadowing/shadowingLibrary.css` |
| 5 | Thấp | Từ điển: khi chưa đăng nhập hoặc bấm quá nhanh, báo "lỗi kết nối hoặc máy chủ bận" | Mọi mã lỗi đều hiện cùng một câu | Lỗi 401 / 429 hiện đúng lý do máy chủ trả về | `src/components/DictionaryLookup.tsx` |
| 6 | Thấp | Gõ romaji: "ti" ra てぃ, "di" ra でぃ; gõ "kan'i" không ra かんい | Bảng chuyển khác quy tắc của bộ gõ tiếng Nhật (IME) | ti → ち, di → ぢ (thi / dhi vẫn ra てぃ / でぃ); n' → ん | `src/utils/romajiInput.ts`, test `tests/romajiInput.test.ts` |
| 7 | Thấp | Đề N4 07/2026: 市前田町 có furigana "しまえたまち" | Lỗi khi nhận dạng chữ (OCR) từ đề gốc | Tách thành 市 (し) + 前田町 (まえだまち) | `src/data/n4QuestionContent.json` |
| 8 | Thấp | 7 nút chỉ có biểu tượng và ô chọn không có tên cho trình đọc màn hình (sổ tay, luyện viết, hội thoại) | Thiếu `aria-label` | Thêm tên | `NotebookManager.tsx`, `HandwritingPractice.tsx`, `Kaiwa.tsx` |

## Chưa sửa, ghi lại để quyết định sau

- **Từ vựng N5 và N3 chưa có từ loại.** Cần nguồn dữ liệu đáng tin, ví dụ sách gốc; đoán tự động sai quá nhiều.
- **Trang đăng nhập tải cả phần app (khoảng 718 KB).** Nếu tách App thành phần tải sau, trang đăng nhập nhẹ hơn nhưng người đã đăng nhập phải chờ thêm một lượt tải. Chưa đổi.
- **`/api/vocabularies` trả 3,4 MB** (477 KB sau nén, có cache CDN). Có thể lọc theo cấp độ ở máy chủ để nhẹ hơn.
- **Popup "Cài lên máy tính Windows" hiện cả trên Linux / ChromeOS.** Máy không nhận ra hệ điều hành thì mặc định là Windows. Trên điện thoại thật vẫn hiện đúng hướng dẫn Android / iOS.
- **Gõ "konnichiwa" ra こんいちわ.** Cách này giống bộ gõ của Microsoft (phải gõ "konnnichiwa"). Có thể nới cho người học nếu muốn.

## Chưa kiểm thử được

- **Mọi luồng cần đăng nhập thật** (lưu tiến độ lên Firestore, đồng bộ, bảng xếp hạng của chính mình, trang admin với dữ liệu thật): không có tài khoản thử nên chỉ kiểm qua code và giao diện với dữ liệu giả lập.
- **Các tính năng AI** (chấm viết tay, hội thoại, giải thích): bản cục bộ không có key, còn bản thật yêu cầu đăng nhập.
- **Nghe hiểu có file âm thanh, ghi âm giọng nói, ứng dụng Android:** cần thiết bị thật.

---

# Vòng 2 — 05/12/2026 (nhánh `qa/round-2`)

Phạm vi: bảo mật thư viện, header, SEO, chất lượng tiếng Nhật trong dữ liệu, hiệu năng tải, khả năng tiếp cận. Thời gian làm thực tế khoảng 1 giờ, không phải 3 giờ: các mục kiểm được đã kiểm hết.

Bối cảnh: đây là app dạy tiếng Nhật cho người Việt (giao diện tiếng Việt, `lang="vi"`), và mọi trang đều nằm sau màn đăng nhập. Vì vậy "SEO tiếng Nhật" ở đây chỉ áp dụng cho trang đăng nhập; tiếng Nhật được kiểm ở phần dữ liệu học (câu ví dụ).

## Đã sửa

| # | Mức độ | Vấn đề | Cách sửa | Kiểm chứng |
|---|---|---|---|---|
| 1 | **Cao** | pdf.js 3.11 có lỗ hổng: file PDF độc hại có thể chạy mã JavaScript (CVE-2024-4367) | Tắt `isEvalSupported` khi mở PDF (cách vá chính thức cho bản 3.x) | Typecheck, build |
| 2 | Cao / Trung bình | Thư viện có lỗ hổng: react-router (DoS, prototype pollution), ws và websocket-driver (DoS), express/qs (DoS) | `npm audit fix` (chỉ nâng bản vá nhỏ): react-router-dom 7.18.7, express 4.22.3, ws 8.23.1, qs 6.16.2 | Còn 17 → 12 cảnh báo; test 137/137 pass; build OK |
| 3 | Thấp | API trả header `X-Powered-By: Express` (lộ công nghệ máy chủ) | `app.disable('x-powered-by')` | curl bản cục bộ: header đã mất |
| 4 | Thấp | `/api/vocab-prompts` (công cụ chỉ dùng khi phát triển) chạy trên bản thật và trả lỗi 500 | Trả 404 trên máy chủ thật, như route anh em `vocab-flow-done` | Gọi thử 75 route GET trên bản thật: đây là route duy nhất trả 5xx |
| 5 | SEO | `/robots.txt` trả về trang HTML của app | Thêm `public/robots.txt`: cho phép `/`, chặn `/api/` và `/admin` | curl: 200 `text/plain` |
| 6 | SEO | Thiếu `og:image`, `og:type`, `og:locale`, thẻ Twitter: chia sẻ link lên Facebook/Zalo không có ảnh | Thêm vào `index.html` | Đọc lại HTML |
| 7 | SEO / a11y | Trang đăng nhập (trang duy nhất máy tìm kiếm thấy) không có thẻ `h1` | Thêm `h1` ẩn khi ở màn đăng nhập bắt buộc | Typecheck |
| 8 | Tiếng Nhật | 9 câu ví dụ dùng dấu `?` `!` nửa độ rộng giữa câu tiếng Nhật (おなまえは?) | Đổi thành `？` `！` toàn độ rộng | Script quét 3.722 câu: còn 0 câu sai |
| 9 | Hiệu năng | Logo hiển thị tối đa 68 px nhưng tải ảnh 512 px (41 KB) | Thêm bản 192 px (12,6 KB) cho logo | Ảnh tải về rộng 192 px |

## Kiểm tra, không thấy lỗi

- **Header bảo mật:** HSTS, `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` đều có. File JS/CSS có hash được cache 1 năm (`immutable`).
- **Tiêu đề tab:** đổi theo từng trang (`document.title`).
- **Layout shift (CLS) trên điện thoại:** 0 ở 15/16 trang, 0,061 ở trang chủ (ngưỡng tốt là < 0,1).
- **Quét lại toàn bộ:** crawl 17 trang và bấm thử mọi nút sau khi sửa: không có lỗi mới.

## Còn tồn đọng

- **12 cảnh báo thư viện không vá an toàn được.**
  - `xlsx` chưa có bản sửa; chỉ dùng cho chức năng nhập file của admin.
  - Nhánh `tar`/`canvas` của pdfjs-dist: cần nâng lên 6.x (thay đổi lớn).
  - firebase/grpc: npm đề xuất *hạ* về firebase 9 — sai, không làm.
- **Chưa có Content-Security-Policy.** App gọi nhiều nguồn (Firebase, YouTube, Google Fonts, dịch vụ giọng nói), thêm CSP sai sẽ làm hỏng tính năng. Nên bật ở chế độ chỉ báo cáo (report-only) trước.
- **Nhiều trang trong app không có `h1`** (trang chủ, Kanji, Từ vựng, JLPT, Lộ trình…). Ảnh hưởng người dùng trình đọc màn hình. Cần thống nhất chỗ đặt tiêu đề trang.
- **Trang đăng nhập vẫn tải phần lõi app** (~112 KB JS chính + 83 KB `japaneseUtils`).
- **Không có sitemap:** nội dung nằm sau đăng nhập nên chưa có trang nào để đưa vào. Nếu muốn lên Google, cần mở công khai vài trang (ví dụ danh sách ngữ pháp N5).
- **Chưa kiểm được:** Safari, Firefox, iOS thật (chỉ có Chrome headless); Core Web Vitals đo trên mạng di động thật.

---

# Vòng 3 — 05/12/2026 (nhánh `qa/round-3`)

## Kết quả

| Hạng mục | Kết quả |
|---|---|
| Test | 138/138 PASS (thêm `tests/publicRoutes.test.ts`) |
| Type Check | PASS |
| Build | PASS |
| 17 trang × 3 khung (390 / 820 / 1280 px) | Không có lỗi JS, lỗi console hay tràn ngang |
| Bấm thử nút (7 trang) | Không có lỗi |
| CLS trên điện thoại | Trang chủ 0,061; các trang khác 0 (không đổi so với vòng 2) |
| Accessibility | Mỗi trang có đúng 1 `h1` ở cả khung điện thoại và máy tính (18 trang đã kiểm) |
| CSP | **Report-Only** đã cấu hình; 14 trang không vi phạm |
| XLSX | **Đã vá**: lên 0.20.3, bản chính thức của SheetJS (không còn phát hành trên npm) |
| PDF.js | **Giữ** 3.11.174 + `isEvalSupported: false` |
| Firebase | **Giữ** 12.19, không hạ cấp |
| SEO | Mở công khai 26 trang ngữ pháp N5 |
| Safari / Firefox | **Chưa kiểm tra** (môi trường chỉ có Chrome) |
| iPhone thật | **Chưa kiểm tra** |
| Hiệu năng di động | LCP 348–580 ms, CLS ≤ 0,061. Đo trên Chrome giả lập khung 390 px, mạng nội bộ, **không phải** mạng 4G thật |

## Cảnh báo thư viện: 17 → 12 (vòng 2) → 10

- **XLSX: đã xử lý, không chỉ giảm thiểu.**
  - Lỗi prototype pollution và ReDoS đã được sửa từ bản 0.19.3. SheetJS ngừng phát hành trên npm nên bản npm kẹt ở 0.18.5.
  - Cài bản 0.20.3 từ CDN chính thức `cdn.sheetjs.com`. API không đổi.
  - Đã chạy thử: ghi rồi đọc lại xlsx (tiếng Nhật + tiếng Việt), đọc CSV, đọc kiểu `binary` như `AdminDataPanel` đang dùng. Kết quả khớp.
  - Thư viện chỉ chạy trong trình duyệt của admin, ở 3 màn nhập/xuất (`AdminDataPanel`, `AdminExamImport`, `AdminKanjiImport`); các route này đã có `requireAdmin`.
  - Lưu ý bảo trì: `package.json` trỏ tới URL tarball; khi nâng cấp phải lấy bản mới từ cdn.sheetjs.com.
- **PDF.js: giữ 3.11, rủi ro được chấp nhận.**
  - Lỗ hổng thật (CVE-2024-4367, PDF chạy mã) đã chặn bằng `isEvalSupported: false` từ vòng 2.
  - Đã kiểm: mở đề N4 07/2014 với cấu hình này → 22 trang, render đúng chữ Nhật, đọc được 373 đoạn chữ.
  - Cảnh báo còn lại đến từ `canvas`/`tar`/`node-pre-gyp`: phần phụ chỉ dành cho Node, không được cài (`node_modules/canvas` không tồn tại) và không vào bản build trình duyệt.
  - Lên 6.x phải đổi worker sang `.mjs`, đổi cách import và kiểm lại toàn bộ màn đề PDF. Nên làm thành một đợt riêng.
- **Firebase: giữ 12.19, rủi ro được chấp nhận.**
  - Cảnh báo đến từ `@grpc/grpc-js` 1.9 trong `@firebase/firestore`. Đây là đường truyền dành cho Node.
  - Trên trình duyệt, Firestore dùng WebChannel: đã kiểm, bundle `vendor-firebase` không chứa grpc.
  - Phía máy chủ dùng `firebase-admin`, vốn đã có grpc-js 1.14.7 (bản đã vá).
  - npm đề xuất hạ về firebase 9.14: không làm.

## CSP (Report-Only)

- Header `Content-Security-Policy-Report-Only` trong `vercel.json`, liệt kê đúng nguồn app dùng:
  - Firebase (`*.googleapis.com`, `*.firebaseio.com`, `apis.google.com`, cửa sổ đăng nhập `nihongo-fd01e.firebaseapp.com`, `accounts.google.com`);
  - YouTube (iframe, ảnh `i.ytimg.com` / `img.youtube.com`);
  - Google Fonts;
  - KanjiVG (`cdn.jsdelivr.net`);
  - worker PDF (`cdnjs.cloudflare.com`);
  - ảnh đại diện Google (`*.googleusercontent.com`).
- Không có `*` hay `https:` toàn cục. Còn `'unsafe-inline'` cho script và style (index.html có script inline áp theme trước khi vẽ trang). Muốn bỏ thì phải chuyển sang hash/nonce.
- Vi phạm được gửi tới `POST /api/csp-report` và ghi log rút gọn (tối đa 16 KB mỗi báo cáo).
- Đã kiểm bằng Chrome: gắn đúng policy này vào 14 trang (cả trang có video YouTube) → **0 vi phạm**. Thử chèn ảnh từ domain lạ → bắt được vi phạm, nên bộ kiểm tra hoạt động.
- **Chưa kiểm:** đăng nhập Google bằng cửa sổ popup, giọng đọc với tài khoản thật, Safari/Firefox.
- Đề xuất: theo dõi log `[CSP report-only]` trên Vercel 1–2 tuần, dùng thật đủ các tính năng; nếu không có vi phạm thì đổi tên header thành `Content-Security-Policy`.

## Accessibility

- Mỗi trang có `h1` ẩn mang tên trang, lấy từ tiêu đề route.
- Trang nào tự có `h1` thì `h1` ẩn tự bỏ đi bằng CSS `:has()`, nên không bao giờ có 2 `h1`.
- Trang Cá nhân trên điện thoại: tiêu đề `h1` bị `display:none` (trình đọc màn hình cũng mất). Đổi sang ẩn bằng mắt nhưng giữ cho trình đọc màn hình.
- Giao diện không đổi.

## SEO — thí điểm trang công khai N5

- **Mở cho khách (không cần đăng nhập):** `/jlpt/n5/grammar` (danh sách) và `/bunpo/1` … `/bunpo/25` (25 bài N5). Bài 26 trở lên (N4) và mọi trang khác vẫn cần đăng nhập. Đã kiểm: đi từ trang công khai sang `/so-tay` thì màn đăng nhập hiện ra.
- **Không lộ dữ liệu:** API giữ nguyên xác thực. Dữ liệu ngữ pháp N5 vốn nằm trong bundle; khách chỉ thấy giao diện app ở chế độ khách.
- **Metadata:** mỗi trang có tiêu đề riêng ("Ngữ pháp JLPT N5 – Bài 7"), mô tả riêng và `canonical`.
- **Chặn lập chỉ mục trang đăng nhập:** khi khách mở `/tango`, `/admin`… sẽ nhận `noindex`, để Google không lập chỉ mục cùng một trang đăng nhập dưới nhiều URL.
- **`sitemap.xml`:** 26 URL; `robots.txt` trỏ tới sitemap.
- **Rủi ro còn lại:**
  - App vẽ nội dung bằng JavaScript nên Google phải chạy JS mới đọc được.
  - Trang bài học hiện mẫu câu và nghĩa, còn giải thích chi tiết nằm sau thao tác bấm, nên nội dung đọc được còn mỏng.
  - Nên xem Google Search Console sau 2–4 tuần trước khi mở thêm trang.

## Kế hoạch kiểm thử môi trường chưa xác minh

**Chưa thực hiện**, cần thiết bị/công cụ thật:

| Môi trường | Cách kiểm | Nội dung |
|---|---|---|
| Safari macOS, Firefox | Mở trực tiếp hoặc BrowserStack | Đăng nhập Google (popup), Firestore đồng bộ, YouTube Shadowing, giọng đọc, mở đề PDF, nhập Excel (admin), font Noto Sans JP, chế độ tối, vi phạm CSP trong DevTools |
| iPhone thật (iOS Safari + PWA) | Thêm vào màn hình chính | Như trên, cộng thêm: tự phát âm thanh (iOS chặn autoplay), bàn phím che ô gõ romaji, safe-area, ghi âm shadowing |
| Android Chrome thật | Điện thoại tầm trung | Như trên, cộng thêm widget Android |
| Mạng di động thật | PageSpeed Insights (CrUX) cho `/jlpt/n5/grammar`; Chrome DevTools giới hạn mạng "Fast 4G" + CPU 4× | LCP < 2,5 s, INP < 200 ms, CLS < 0,1 |

## Phân loại vấn đề còn lại

- **P0:** không còn.
- **P1:**
  - theo dõi log CSP rồi bật chế độ cưỡng chế;
  - chạy kế hoạch kiểm thử Safari / iPhone;
  - đo PageSpeed trên trang N5 công khai.
- **P2:**
  - nâng PDF.js lên 6.x thành đợt riêng;
  - bỏ `'unsafe-inline'` khỏi CSP;
  - render sẵn HTML (prerender) cho trang N5 để Google không cần chạy JS;
  - làm phần giải thích ngữ pháp hiện sẵn trên trang bài học.
- **Accepted Risk:**
  - cảnh báo grpc-js (chỉ dùng trong Node, không vào trình duyệt);
  - cảnh báo canvas/tar của pdfjs (không được cài, không vào bundle);
  - pdfjs 3.11 (lỗ hổng thật đã chặn bằng `isEvalSupported: false`).

---

# Vòng 4 – Production Verification & SEO (05/12/2026, PR #104)

## Thay đổi đã thực hiện

| # | Thay đổi | Lý do / bằng chứng |
|---|---|---|
| 1 | CSP: thêm `'self'` vào `frame-src` | Lighthouse trên bản thật ghi lỗi console "Framing …/__/auth/iframe": iframe đăng nhập Firebase chạy cùng domain (`/__/auth`). Đây là **vi phạm hợp lệ đầu tiên** do Report-Only phát hiện; nếu đã bật cưỡng chế thì đăng nhập Google sẽ hỏng. Sau khi sửa, Lighthouse không còn lỗi console. |
| 2 | Báo cáo CSP được lưu lại | Trước đây chỉ ghi `console.warn` vào log Vercel, và log chỉ giữ thời gian ngắn nên không đủ cho 1–2 tuần theo dõi. Giờ gom vào Firestore `csp_reports` (mỗi dòng: chỉ thị, origin bị chặn, đường dẫn trang, số lần, lần cuối; không lưu query string hay dữ liệu người dùng). Xem ở **Quản trị → Hệ thống → Vi phạm CSP**. Chống spam: mỗi dòng ghi tối đa 1 lần/phút/instance, tối đa 500 dòng trong bộ nhớ. Log `[CSP report-only]` vẫn giữ. |
| 3 | `script-src` / `style-src`: hash thay cho `'unsafe-inline'` (vẫn Report-Only) | Kiểm kê: index.html có 2 script inline, 1 khối `<style>`, 1 thuộc tính `onload` (tải font). Đã thêm 4 hash SHA-256 (+ `'unsafe-hashes'` cho `onload`). Không tìm thấy thư viện nào chèn `<script>`/`<style>` lúc chạy: 18 trang + bấm thử 11 trang → 0 vi phạm. Thử chèn `<style>` / `<script>` giả → bị bắt đúng. **Lưu ý:** sửa script inline trong `index.html` thì phải cập nhật hash trong `vercel.json`. |
| 4 | Ngữ pháp N5: giải thích + ví dụ hiện ngay trên thẻ mẫu câu | Dữ liệu sẵn có (`explanation`, `exampleSentence`, `exampleTranslation` trong `grammarData.ts`), không viết thêm nội dung. Áp dụng cho mọi cấp. Đã xem ở chế độ sáng/tối, điện thoại/máy tính. |
| 5 | Liên kết thật giữa các bài | Thẻ bài trong danh sách đổi từ `div onClick` sang `<a href="/bunpo/N">` (người dùng bàn phím cũng mở được); nút "Bài sau" là `<a>`. Bấm vẫn chuyển trong app như cũ. |
| 6 | HTML dựng sẵn cho 26 trang công khai | `scripts/prerender-public.mts` chạy sau `vite build`, ghi `dist/bunpo/1..25/index.html` và `dist/jlpt/n5/grammar/index.html`: tiêu đề, mô tả, canonical, h1, từng mẫu câu (h2) với ý nghĩa, giải thích, ví dụ, liên kết bài trước/sau/danh sách. React thay nội dung này khi chạy. **Đã kiểm bằng `curl` trên bản thật** (không chạy JS): `/bunpo/7` trả 200, không chuyển hướng, có đủ nội dung bài 7; `/tango` không có nội dung dựng sẵn. |
| 7 | Mascot: 20 ảnh tư thế (~22 KB/ảnh) thay cho ảnh ghép 436 KB | Lighthouse: ảnh ghép là tài nguyên lớn nhất trên trang N5. Ảnh cắt đúng ô lưới của ảnh ghép, hình không đổi. Trang Thành tựu vẫn dùng ảnh ghép (biểu tượng SVG). |
| 8 | Tải trước (prefetch) không còn báo lỗi | WebKit và Firefox báo "Importing a module script failed" khi rời trang lúc đang tải trước; lỗi không ảnh hưởng chức năng nhưng là promise không được bắt. |

## Kiểm thử sau thay đổi

| Hạng mục | Kết quả |
|---|---|
| Test tự động | 139/139 PASS (thêm `tests/cspReports.test.ts`) |
| Type Check | PASS |
| Build | PASS (kèm bước prerender) |
| 17 trang × 3 khung | Không lỗi |
| Bấm thử nút + theo dõi CSP (11 trang) | Không lỗi, 0 vi phạm |
| H1 | Đúng 1 h1/trang, điện thoại và máy tính |
| CLS (điện thoại) | Trang chủ 0,061; các trang khác 0 |

## Kết quả nhập Excel admin

- **Chưa kiểm bằng tài khoản admin thật:** không có thông tin đăng nhập admin. Không ghi PASS.
- **Đã kiểm thư viện trong 3 trình duyệt** (Chromium, Firefox, WebKit): file xlsx có tiếng Nhật và tiếng Việt đọc đúng theo cả 2 cách app đang dùng:
  - `readAsBinaryString` + `type:'binary'` (AdminDataPanel);
  - `arrayBuffer` + `type:'array'` (AdminKanjiImport, AdminExamImport).
- **File hỏng:** được đọc thành 0 dòng, và AdminDataPanel báo "File Excel trống…".
- **Ghi chú:** lúc đầu thấy chữ Nhật bị méo, nhưng nguyên nhân là trang thử thiếu `<meta charset>`. Bản 0.18.5 cũ cũng méo y hệt trong trang đó; app có charset UTF-8 nên không bị ảnh hưởng.
- **Quy trình kiểm bằng tài khoản admin thật** (thực hiện ở môi trường có quyền):
  1. Tải file mẫu từ nút "Tải mẫu".
  2. Điền 2–3 dòng thử có kanji, hiragana và tiếng Việt.
  3. Nhập file, kiểm bảng xem trước.
  4. **Không bấm lưu** nếu đang ở dữ liệu thật; hoặc lưu rồi xoá ngay các dòng thử.
  5. Nhập file không phải Excel, kiểm thông báo lỗi.

## Kết quả CSP Report-Only

- **Header trên bản thật đã xác nhận bằng `curl`**, có `frame-src 'self'` và các hash.
- **Endpoint `/api/csp-report` trả 204**; báo cáo được ghi vào Firestore và hiện trong trang admin.
- **Vi phạm đã phát hiện và xử lý:** 1 (iframe đăng nhập Firebase, loại "tài nguyên hợp lệ").
- **Chưa đủ điều kiện bật chặn thật.** Thời gian theo dõi mới bắt đầu (05/12/2026), và chưa dùng thật các chức năng: đăng nhập Google bằng popup, giọng đọc với tài khoản thật, nhập Excel.
- **Điều kiện bật chặn thật** (sớm nhất khoảng 19/12/2026):
  1. Trang "Vi phạm CSP" không còn dòng hợp lệ chưa xử lý sau ≥ 1 tuần dùng đủ tính năng.
  2. Đăng nhập, YouTube, giọng đọc và PDF hoạt động bình thường trên bản thật.
  3. Đổi tên header thành `Content-Security-Policy` và kiểm lại toàn bộ trên bản thật.

## Safari / iPhone / Firefox

| Môi trường | Trạng thái |
|---|---|
| WebKit giả lập iPhone 13 (Playwright, engine của Safari, chạy trên Linux) | Đã kiểm 10 trang: không lỗi ứng dụng, không tràn ngang, đúng 1 h1, font Nhật áp dụng; PDF render 22 trang; Excel đọc đúng |
| WebKit desktop, Firefox desktop | Như trên |
| **Safari thật (macOS), iPhone thật** | **Chưa kiểm** (không có thiết bị). WebKit trên Linux không thay được Safari thật: khác font hệ thống, autoplay âm thanh, bàn phím, PWA, đăng nhập popup |
| Đăng nhập, Firebase đồng bộ, giọng đọc | **Chưa kiểm** trên các trình duyệt này (cần tài khoản) |

## PageSpeed Insights

- API PageSpeed Insights trả **429 (hết hạn mức miễn phí)**, nên đo bằng **Lighthouse 13** (cùng bộ máy PSI dùng) chạy cục bộ với Chrome, nhắm vào bản thật `/bunpo/1`.
- Đây là **số đo phòng thí nghiệm (lab)**, không phải số liệu người dùng thật (CrUX): trang mới mở công khai nên chưa có dữ liệu CrUX.
- **INP** không đo được trong lab; Lighthouse thay bằng TBT.

| | Trước vòng 4 (Mobile) | Sau (Mobile, 3 lần) | Trước (Desktop) | Sau (Desktop) |
|---|---|---|---|---|
| Performance | 45 | 45 / 46 / 46 | 72 | 75 |
| Accessibility | 94 | 94 | 94 | 94 |
| Best Practices | 92 | 96 | 100 | 100 |
| SEO | 100 | 100 | 100 | 100 |
| FCP | 1,5 s | 1,3–1,5 s | 0,6 s | 0,6 s |
| LCP | 6,7 s | 7,1–8,5 s | 1,9 s | 1,6 s |
| TBT (thay INP) | 2.900 ms | 2.710–3.500 ms | 440 ms | 430 ms |
| CLS | 0 | 0 | 0 | 0 |
| Tổng dung lượng tải | 1.528 KB | 1.244 KB | 1.425 KB | 1.113 KB |
| Ảnh | 456 KB | 30 KB | 456 KB | 54 KB |

**Đánh giá:**
- **Dung lượng giảm 19%, ảnh giảm 93%,** nhưng **điểm hiệu năng mobile không đổi.** Nút thắt là JavaScript:
  - ~1 MB JS chạy lúc khởi động (React + app shell 344 KB, Motion 160 KB, Firebase 183 KB);
  - iframe đăng nhập Firebase (93 KB + gapi) tải cả cho khách.
  - Trên máy giả lập CPU chậm 4 lần, việc này chặn luồng chính ~3 giây.
- **LCP mobile không tốt hơn** (dao động 7–8,5 s). Một phần có thể do nội dung dựng sẵn bị React thay thế khi khởi động, nên phần tử LCP được tính lại muộn hơn.
- **Đề xuất (P1):**
  - Firebase Auth chỉ tải iframe/popup khi người dùng bấm đăng nhập (`initializeAuth` không kèm `browserPopupRedirectResolver` lúc khởi động);
  - trang N5 công khai không cần Motion/Firebase ở lần tải đầu.
  - Cả hai đụng vào đăng nhập nên cần một đợt riêng có kiểm thử đăng nhập thật.

## Kế hoạch nâng cấp PDF.js 6.x (chưa thực hiện)

- **API đang dùng** (ít, nên rủi ro thấp):
  - `GlobalWorkerOptions.workerSrc` (đang trỏ cdnjs `pdf.worker.min.js` 3.11);
  - `getDocument({ data, isEvalSupported:false })`;
  - `getPage`, `getViewport({scale})`, `page.render({ canvasContext, viewport })`.
- **Thay đổi không tương thích cần xử lý:**
  1. Bản 4+ chỉ phát hành ESM (`pdf.mjs`, `pdf.worker.mjs`). Nên lấy worker từ gói npm qua Vite (`pdfjs-dist/build/pdf.worker.min.mjs?url`) thay vì cdnjs; khi đó bỏ được `cdnjs.cloudflare.com` khỏi CSP.
  2. Bản 5+ dùng `render({ canvas, viewport })` (`canvasContext` còn hỗ trợ nhưng bị đánh dấu cũ).
  3. Bản 4.2.67+ đã vá CVE-2024-4367; `isEvalSupported` vẫn có thể giữ.
  4. Yêu cầu trình duyệt mới hơn (bản 5+ cần ES2022 và một số API mới): cần kiểm Safari iOS cũ (iOS 16 trở xuống).
- **Bộ test hồi quy:** mở 3 đề PDF (2014-07 paper, script, answer-key) trên Chrome, Firefox, WebKit; kiểm số trang, hình trang 1 và 2, chữ Nhật, phóng to/thu nhỏ, chuyển trang, ghi chú và nộp bài.
- **Rollback:** nâng cấp trong một PR riêng chỉ chạm `package.json`, lockfile và `PdfExamBookletViewer.tsx`; hoàn tác bằng revert PR đó.

## Vấn đề chưa thể xác minh

- Nhập Excel bằng tài khoản admin thật.
- Safari và iPhone thật.
- Đăng nhập Google (popup) dưới CSP; giọng đọc với tài khoản thật.
- Số liệu Core Web Vitals của người dùng thật (CrUX) và INP.
- Google lập chỉ mục 26 trang N5: cần Search Console, theo dõi sau 2–4 tuần.

## Phân loại

- **P0:** không có.
- **P1:**
  - theo dõi trang "Vi phạm CSP" đến khoảng 19/12/2026 rồi quyết định bật chặn;
  - kiểm Safari/iPhone thật và nhập Excel bằng admin thật theo quy trình trên;
  - giảm JS khởi động (Firebase Auth tải muộn) để cải thiện mobile;
  - gửi `sitemap.xml` lên Google Search Console.
- **P2:**
  - nâng PDF.js 6.x theo kế hoạch trên;
  - biểu tượng Thành tựu dùng ảnh tư thế thay vì ảnh ghép;
  - cân nhắc giữ nội dung dựng sẵn trùng khớp giao diện app để tránh LCP bị tính lại.
- **Accepted Risk** (giữ nguyên như vòng 3):
  - grpc-js trong `@firebase/firestore` (chỉ dùng trong Node, không vào bundle trình duyệt);
  - canvas/tar của pdfjs-dist (không được cài);
  - pdfjs 3.11 (CVE đã chặn bằng `isEvalSupported:false`).

---

# Vòng 5 – Performance & Production Readiness (05/12/2026, PR #106)

## Nguyên nhân JavaScript tải nặng

Đo bằng **Chrome coverage** trên bản thật `/bunpo/1` (khách, khung điện thoại, 4 giây đầu): **3.862 KB JS được tải và chạy**. Phần lớn là danh sách từ vựng mà trang ngữ pháp không dùng:

| Nguồn | Dung lượng (chưa nén) | Ai kéo vào |
|---|---|---|
| Tango N3 + N4 + N5 + N3 Extra | ~2.020 KB | `notifications.ts` nạp sau 4 giây cho **mọi** người, để phục vụ "thẻ từ vựng nổi" (mặc định **tắt**) |
| VocabularyPractice + VocabularyIllustration | ~650 KB | `App.tsx` tải trước 3 trang hay dùng sau 3 giây, kể cả với khách chỉ xem trang công khai |
| Tango N4 (từ khoá furigana) | 579 KB | `japaneseUtils.ts` nạp sau 4 giây để furigana đủ từ N4 |
| Lõi app, Firebase, Motion, React | ~720 KB | Cần lúc khởi động (giữ nguyên) |

Dynamic import **chạy** module ngay khi tải xong, không chỉ tải về, nên mỗi file dữ liệu vài trăm KB thành một tác vụ dài trên luồng chính. Đây là nguyên nhân chính của TBT ~3 giây trên mobile ở vòng 4. Dung lượng ảnh (đã giảm ở vòng 4) không phải nguyên nhân.

## Các module đã tối ưu

| Thay đổi | Ảnh hưởng chức năng | Kiểm chứng |
|---|---|---|
| `notifications.ts`: chỉ nạp Tango khi "Thẻ từ vựng nổi" đang bật, hoặc khi mở hộp "Nhắc nhở học tập" | Không đổi. Người đã bật vẫn được nạp lúc khởi động như cũ. Worker nhắc nhở bỏ qua danh sách rỗng (`sw.js`), nên không bị xoá danh sách đã lưu | Kiểm cả hai trạng thái: **tắt** → chỉ nạp N4 (furigana), mở hộp cài đặt thì nạp đủ, danh sách có 163 bài; **bật** → nạp đủ lúc khởi động, 163 bài |
| Hộp cài đặt nhắc nhở: danh sách bài tính lại khi dữ liệu nạp xong | Sửa lỗi cũ: `useMemo` có dependency rỗng nên danh sách có thể thiếu nếu mở hộp trước khi dữ liệu nạp xong | Như trên |
| `App.tsx`: tải trước 3 trang chỉ khi **đã đăng nhập**, chạy bằng `requestIdleCallback` | Khách không còn tải trước; người đăng nhập vẫn có, nhưng chạy lúc trình duyệt rảnh | Bấm thử nút: không lỗi |
| `japaneseUtils.ts`: nạp từ khoá N4 trong `requestIdleCallback` | Không đổi (vẫn nạp, chỉ đổi thời điểm) | Test furigana pass |

**Không thay đổi:**
- **Firebase Auth / luồng đăng nhập: không đụng.** Phân tích cho thấy iframe đăng nhập (`/__/auth/iframe`, 93 KB + gapi 34 KB, ~0,45 s CPU trên mobile giả lập) được tải vì `AuthContext` gọi `getRedirectResult(auth)` mỗi lần mở app, và vì `getAuth()` chủ động khởi tạo iframe trên trình duyệt di động.
  - Có thể trì hoãn bằng cách gọi `getRedirectResult` chỉ khi vừa quay về từ đăng nhập redirect (đặt cờ trong `sessionStorage` trước `signInWithRedirect`), và dùng `initializeAuth` + truyền `browserPopupRedirectResolver` khi gọi popup/redirect.
  - Đây là cách Firebase hướng dẫn, nhưng **không kiểm được nếu không có tài khoản Google thật**, nên chưa làm (xem P1).
- `vendor-motion` (157 KB) và lõi app vẫn tải lúc khởi động: dùng cho khung app trên mọi trang.

## Bundle trước và sau (coverage, bản thật `/bunpo/1`, khách, điện thoại)

| | Trước | Sau |
|---|---|---|
| JS tải và chạy trong 4 giây đầu | 3.862 KB | **1.741 KB** (−55%) |
| Phần trong đó thực sự được dùng | 3.138 KB | 1.198 KB |

## Lighthouse trước và sau (lab, cùng URL `https://nihongojlpt.vercel.app/bunpo/1`, Lighthouse 13, Chrome headless)

PageSpeed Insights vẫn báo hết hạn mức, nên đây là **dữ liệu lab**. TBT **không phải** INP; chưa có dữ liệu người dùng thật (CrUX) nên **không** khẳng định Core Web Vitals thực tế đã cải thiện.

| Mobile | Vòng 4 (3 lần) | Vòng 5 (3 lần) |
|---|---|---|
| Performance | 45 / 46 / 46 | 60 / 52 / 83 |
| TBT | 2.710–3.500 ms | **630–1.020 ms** |
| LCP | 7,1–8,5 s | 1,4 / 7,3 / 9,0 s |
| FCP | 1,3–1,5 s | 1,4 s |
| CLS | 0 | 0 |
| Thời gian chạy JS (bootup) | ~5.000 ms (vòng 4, 1 lần) | 1.463–1.929 ms |
| Tổng việc luồng chính | ~9.900 ms (vòng 4, 1 lần) | 4.799–5.410 ms |
| JS truyền tải (đã nén) | — | ~576 KB |
| Tổng dung lượng | 1.244 KB | 1.207–1.249 KB |

| Desktop | Vòng 4 | Vòng 5 |
|---|---|---|
| Performance | 75 | **93** |
| TBT | 430 ms | **10 ms** |
| LCP | 1,6 s | 1,6 s |
| CLS | 0 | 0 |

**Đánh giá:**
- **TBT mobile giảm khoảng 3–4 lần,** desktop gần như hết chặn luồng chính.
- **LCP mobile còn dao động mạnh (1,4–9 s).** Khi phần tử LCP là nội dung HTML dựng sẵn thì LCP 1,4 s. Khi React thay nội dung đó bằng giao diện app (có khối chữ lớn hơn), Lighthouse tính lại LCP ở thời điểm app vẽ xong. Người dùng vẫn thấy nội dung từ 1,4 s. Muốn ổn định cần giao diện app khớp với HTML dựng sẵn (hydrate), nên để P2.
- **Tài nguyên lớn nhất còn lại:** Tango N4 579 KB (furigana, chạy lúc rảnh), lõi app 333 KB, Firebase 178 KB, Motion 157 KB, japaneseUtils 128 KB.

## Kiểm thử hồi quy

| Hạng mục | Kết quả |
|---|---|
| Test tự động | 139/139 PASS |
| Type Check | PASS |
| Build | PASS |
| 17 trang × 3 khung | Không lỗi |
| H1 | Đúng 1/trang |
| Bấm thử nút + CSP | Không lỗi, 0 vi phạm |
| Trắc nghiệm từ vựng (dữ liệu Từ vựng) | Chấm đúng |
| PDF / Kanji / JLPT | Trang mở không lỗi; PDF đã kiểm ở vòng 4, code PDF không đổi |
| CLS | Trang chủ 0,061; N5 0; `/tango` thỉnh thoảng 0,014 (xem dưới) |
| **Google Login** | **Chưa kiểm được** (không có tài khoản). Code đăng nhập **không thay đổi** trong vòng này |
| **Firebase đồng bộ, Text-to-Speech, YouTube khi đăng nhập** | **Chưa kiểm được** với tài khoản thật. YouTube nhúng (khách) mở được trên `/shadowing?v=…` |

**Ghi chú CLS `/tango`:** đo 18 lần trên bản `main` cũ thấy 1 lần dịch 0,014; trên bản mới 4/18 lần. Khung trang đổi lề 12 px → 0 px khoảng 0,7 s sau khi mở. Lỗi có từ trước, không do vòng này; mức vẫn dưới ngưỡng tốt (0,1). Ghi P2.

## CSP

- Vẫn **Report-Only**, không đổi chính sách trong vòng này.
- Thời gian theo dõi thực tế mới **từ 05/12/2026**: **chưa đủ 1–2 tuần**.
- Trang Quản trị → Hệ thống → Vi phạm CSP: **chưa xem được** (cần tài khoản admin). Kiểm tự động 17 trang + bấm thử các nút: 0 vi phạm.
- **Rollback khi bật chặn thật:** đổi tên header `Content-Security-Policy` trở lại `Content-Security-Policy-Report-Only` trong `vercel.json` rồi deploy; hoặc revert PR bật chặn. Không đụng code app.

## Sitemap và Search Console

Đã kiểm trên bản thật:
- `/sitemap.xml`: 200, `application/xml`, 26 URL.
- `/robots.txt`: có dòng `Sitemap:`.
- 26 trang N5 trả **200** kèm HTML dựng sẵn và `canonical` đúng; `/bunpo/26` và `/tango` không có (vẫn sau đăng nhập).
- Liên kết nội bộ trong HTML: bài trước/sau và danh sách.

**Chưa gửi sitemap: không có quyền vào Google Search Console.** Không có bằng chứng Google đã lập chỉ mục.

**Hướng dẫn (chủ tài khoản thực hiện):**
1. Vào https://search.google.com/search-console → *Thêm thuộc tính* → chọn **Tiền tố URL** → nhập `https://nihongojlpt.vercel.app/`. (Không dùng được loại *Miền* vì `vercel.app` không phải domain của bạn.)
2. Xác minh bằng **thẻ HTML**: Google đưa một dòng `<meta name="google-site-verification" content="…">`. Gửi dòng đó cho Claude để thêm vào `index.html` (thẻ meta không ảnh hưởng CSP), deploy, rồi bấm *Xác minh*.
3. Menu **Sơ đồ trang web** → nhập `sitemap.xml` → *Gửi*. Trạng thái mong đợi: "Thành công", 26 URL đã khám phá.
4. **Kiểm tra URL** → dán `https://nihongojlpt.vercel.app/bunpo/1` → *Kiểm tra URL đang hoạt động* → *Xem trang đã kiểm tra*: phần HTML phải có nội dung bài 1. Bấm *Yêu cầu lập chỉ mục* cho `/jlpt/n5/grammar` và vài bài.
5. Sau 1–2 tuần xem **Trang** (Lập chỉ mục) và **Hiệu suất**.

## Checklist các hạng mục chưa tự xác minh (không tính PASS)

**Google Login (mọi thiết bị):**
- [ ] Đăng nhập Google bằng popup trên máy tính; đóng tab, mở lại: vẫn đăng nhập (khôi phục phiên).
- [ ] Đăng nhập trên điện thoại (redirect nếu popup bị chặn): quay về đúng trang, không lặp đăng nhập.
- [ ] Đăng xuất rồi vào `/tango`: thấy màn đăng nhập; vào `/bunpo/1`: xem được.
- [ ] Sau khi đăng nhập, Quản trị → Hệ thống → Vi phạm CSP: không có dòng mới từ trang đăng nhập.

**Safari thật (macOS):** đăng nhập; mở Từ vựng, Kanji, JLPT, `/bunpo/1`; phát giọng đọc; mở 1 đề PDF; xem 1 video Shadowing; Develop → Show JavaScript Console: không có lỗi đỏ, không có cảnh báo CSP.

**iPhone thật (Safari + Thêm vào Màn hình chính):** như Safari, thêm:
- [ ] Âm thanh phát khi bấm (iOS chặn tự phát).
- [ ] Bàn phím không che ô gõ romaji.
- [ ] Thanh dưới không đè nội dung (safe-area).
- [ ] Ghi âm Shadowing xin quyền micro.
- [ ] Đăng nhập lại sau khi đóng app.

**Nhập Excel bằng admin thật:** làm theo 5 bước ở mục Vòng 4; xác nhận không có bản ghi thử nào còn lại trong dữ liệu thật.

**CSP 1–2 tuần (khoảng 19/12/2026):**
- [ ] Trang Vi phạm CSP không còn dòng hợp lệ chưa xử lý.
- [ ] Đã dùng thật: đăng nhập, giọng đọc, YouTube, PDF, nhập Excel.
- [ ] Bật chặn thật, kiểm lại trên bản thật, giữ sẵn cách rollback ở trên.

## Rủi ro còn lại và phân loại

- **P0:** không có.
- **P1:**
  - kiểm Google Login thật;
  - trì hoãn iframe Firebase Auth theo phương án ở trên, **chỉ** khi có tài khoản để kiểm đăng nhập popup, redirect và khôi phục phiên;
  - theo dõi CSP đến khoảng 19/12;
  - Search Console (cần chủ tài khoản).
- **P2:**
  - LCP mobile dao động do nội dung dựng sẵn bị thay;
  - CLS 0,014 thỉnh thoảng ở `/tango`;
  - Tango N4 (579 KB) cho furigana có thể tách theo bài thay vì nạp cả bộ;
  - nâng PDF.js 6.x.
- **Accepted Risk:** như vòng 3–4.
