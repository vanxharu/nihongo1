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
