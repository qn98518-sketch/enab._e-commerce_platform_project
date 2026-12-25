# Rà soát bảo mật và logic ENAB — 18/12/2026

## Kết quả và phạm vi

Snapshot: branch `codex/test-merge-minh-quan`, commit `909807bac4da6bcbb7c9ae7c62ce18fa99505eab`. Đối chiếu code đang hoạt động, SQL và các hợp đồng dùng chung; kiểm tra chỉ đọc Supabase và HTTP trên hai alias Vercel test lúc khoảng 19:16 UTC. Không sửa mã ứng dụng, thay cấu hình, ghi dữ liệu nghiệp vụ, commit, push hay deploy trong lần rà soát này.

Có **hai lỗi logic đã tái hiện bằng chương trình**, hai điểm cấu hình bảo mật cần tăng cường, và sáu advisory mức moderate trong dependency phát triển. Chưa phát hiện lỗ hổng critical/high có bằng chứng trong phần đã kiểm tra. Kết quả này không chứng nhận toàn bộ hệ thống đã an toàn hoặc hoàn tất SRS.

Entry đang chạy là `apps/api/src/main.ts`, không phải toàn bộ module Nest cũ trong repository. Nhiều màn giỏ/đơn/thanh toán còn là prototype; trạng thái đó được tách riêng bên dưới.

## Phát hiện cần sửa

### L01 — P1: Tải bằng chứng xác minh luôn bị BFF biến thành lỗi 503

- Backend: `apps/api/src/verification.ts:248`, đặc biệt dòng 272, trả file hợp lệ với `Content-Type: application/octet-stream`, attachment và nosniff.
- BFF: `apps/web/lib/backend/proxy.ts:143` chỉ cho JSON/PDF/JPEG/PNG đi qua. Octet-stream bị hủy body và trả 503.
- Client: `apps/web/features/verification/api.ts`, hàm `downloadEvidence`, đi qua BFF và báo không tải được.
- Tác động: ngay cả chủ hồ sơ hoặc reviewer có quyền cũng không tải được bằng chứng; chặn bước đọc tài liệu xét duyệt. Không phải bằng chứng rò rỉ file cho người không có quyền.
- Tái hiện bằng chính hàm `proxyBackend`: upstream 200 + octet-stream → BFF 503; cùng payload nhưng application/pdf → BFF 200. Không cần tải file thật của người dùng.
- Đề xuất: backend trả MIME đã được kiểm tra/lưu của bằng chứng, giữ attachment/nosniff; hoặc mở đúng MIME cho riêng route tải bằng chứng. Không nới BFF cho HTML/redirect hoặc tất cả kiểu nội dung. Thêm test đi xuyên contract backend–BFF cho cả ba loại file và trường hợp từ chối quyền.

### L02 — P2: Phía gian hàng bị phân loại theo cá nhân gửi thay vì bên tham gia

- `apps/api/src/inbox.ts:96`: `mine` chỉ so `sender_id === actor`.
- `apps/api/src/inbox.ts:41`: unread đếm mọi người gửi khác actor, nhưng phía shop dùng chung `shop_read_sequence`.
- `apps/web/features/portals/Inbox.tsx:704`: UI chỉ dựa vào `mine` để xếp bong bóng; không có tên người gửi để phân biệt đồng nghiệp với khách.
- Kịch bản: shop có chủ và nhân viên support; support B gửi trả lời khách. Khi chủ/support A xem lịch sử, câu trả lời của B có `mine:false`, cùng phía hiển thị với khách. Nếu nằm sau con trỏ shop, câu trả lời này cũng thỏa điều kiện unread của A.
- Tái hiện: gọi `InboxService.history` với SQL fixture có viewer A ở `side:shop`, buyer riêng, sender B cùng shop; kết quả thực tế `mine:false`. Fixture không chứng minh quyền của tài khoản thực; quyền ở đây được giả lập có chủ ý để cô lập phép phân loại. Điều kiện unread được kiểm tra trực tiếp từ câu SQL.
- Đề xuất: trả rõ phía gửi buyer/shop và tác giả; xếp bong bóng theo phía hội thoại. Shop chỉ đếm tin từ buyer là tin đến; buyer đếm tin từ shop. Nếu cần unread theo từng nhân viên, dùng mô hình con trỏ theo thành viên thay vì trộn với con trỏ shop hiện tại. Kiểm cả chủ shop + hai support và trường hợp thu hồi quyền support.

### S01 — P2: Trang web chưa có chính sách chống nhúng iframe

- HTTP GET thật tới `https://enab-test-hms-343f.vercel.app/messages` trả HTML 200 nhưng không có `Content-Security-Policy` hoặc `X-Frame-Options`.
- `apps/web/next.config.mjs:4` không định nghĩa security headers. Tìm trong code web không thấy cấu hình frame-ancestors/frame-busting.
- Đây là thiếu lớp phòng vệ clickjacking. Chưa thực hiện kịch bản lừa người dùng bấm hoặc chứng minh chiếm tài khoản. Cookie SameSite không phải biện pháp đủ để dựa vào trong kiến trúc session localStorage hiện tại.
- Đề xuất: nếu ENAB không có yêu cầu nhúng vào trang khác, thêm `Content-Security-Policy: frame-ancestors 'none'` và `X-Frame-Options: DENY` cho HTML. Triển khai CSP toàn diện cần kiểm thử riêng để không làm hỏng Next.js/Supabase; không ghép tùy tiện chính sách script nghiêm ngặt.
- Tham khảo: [OWASP Clickjacking Defense](https://cheatsheetseries.owasp.org/cheatsheets/Clickjacking_Defense_Cheat_Sheet.html).

### S02 — P2, cấu hình: Supabase đang tắt bảo vệ mật khẩu đã bị lộ

- Supabase Security Advisor tại project đang dùng trả một WARN: `auth_leaked_password_protection`, “Leaked Password Protection Disabled”. Không có advisor security khác trong phản hồi kiểm tra này.
- Độ dài/độ phức tạp mật khẩu không thay thế kiểm tra mật khẩu đã xuất hiện trong dữ liệu rò rỉ. Đây là thiếu phòng vệ, không có bằng chứng mật khẩu hoặc tài khoản ENAB hiện đã bị lộ.
- Đề xuất: kiểm tra khả năng hỗ trợ của gói Supabase rồi bật trong Auth; xác minh hành vi lỗi đăng ký/đổi/khôi phục mật khẩu. Chưa thay đổi setting trong lượt audit.
- Hướng dẫn: [Supabase password security](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

### S03 — P3, công cụ phát triển: Sáu advisory moderate trong lockfile

`pnpm@12.25.1 audit --json`: 0 critical, 0 high, 6 moderate, 0 low. Mọi finding được registry trả về đều `dev:true`; chưa có bằng chứng các nhánh dependency này phục vụ request của ứng dụng production.

| Package đang có | Advisory | Ngưỡng bản vá theo audit |
| --- | --- | --- |
| esbuild 0.18.20 qua drizzle-kit | [GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99) | >=0.25.0 |
| minimatch 9.0.9/10.2.6 qua Jest/coverage | [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) | >=11.0.1 |
| glob 10.5.0 qua Jest/coverage | [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) | >=14.0.0 |
| glob 13.0.7 qua Jest | [GHSA-qxr8-q827-836c](https://github.com/advisories/GHSA-qxr8-q827-836c) | >=14.0.6 |
| minimatch 9.0.9/10.2.6 qua Jest/coverage | [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) | >=11.0.8 |
| glob 10.5.0/13.0.7 qua Jest/coverage | [GHSA-c6wh-w8c3-cv3g](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g) | >=14.0.6 |

Các vấn đề liên quan dev server, glob/ignore/escape và giới hạn tài nguyên; điều kiện khai thác khác nhau. Ưu tiên nâng dependency cha tương thích và kiểm tra lại lockfile/build/test; không ép override major một cách máy móc. Chưa chạy audit --fix hoặc nâng dependency. Chi tiết registry được lưu tại `2026-12-18-dependency-audit.json` cùng thư mục.

## Khoảng trống nghiệp vụ đã tồn tại — không được coi là đã sẵn sàng bán thật

`apps/web/features/checkout/Checkout.tsx:573` có bước kiểm tra lại tài khoản/địa chỉ/phương thức, nhưng đoạn 703–738 tự tạo mã đơn và lưu `BuyerOrder` bằng `writeLocal(ORDERS_KEY, next)`. Preview chỉ xác nhận thời gian/voucher; không phải API ghi đơn. Thanh toán còn có `paymentOutcome` mô phỏng. Việc có bảng Supabase hoặc có API module cũ trong repo không làm luồng hiện tại tự ghi vào DB.

Do đó luồng đặt hàng hiện **chưa tạo đơn bền vững trong Supabase, chưa có giao dịch giữ/trừ tồn, chưa có xử lý thanh toán thật**. Đây là phạm vi prototype đã ghi nhận trong bàn giao, không phải lỗ hổng mới cho phép sửa đơn đã ghi trên server. Cần hoàn thiện backend giao dịch và idempotency hoặc giới hạn rõ chế độ thử trước khi cho người dùng đặt đơn thật. Không trình bày màn thành công của prototype như xác nhận shop đã nhận đơn.

Một rủi ro UI thấp hơn cần kiểm thêm: effect mở hội thoại tại `Inbox.tsx:293–329` chỉ reset `opening` nếu request còn `live`; đổi URL bỏ `targetShop` giữa lúc request chờ có thể để spinner tồn tại. Mới xác định qua đường điều khiển code, chưa tái hiện bằng UI nên không tính vào hai lỗi logic đã xác nhận.

## Kiểm tra đã qua và giới hạn

- TypeScript API và web: exit 0 cả hai.
- 53 test hiện có đã qua: auth, phiên tối đa bảy ngày, readiness, xử lý lỗi, Supabase config/TLS/pool, contract xác minh, dữ liệu mẫu, inbox, BFF, redirect/recovery/registration/session, validation và checkout account preflight. Lần gom test đầu có một file không load được alias `@/` khi chạy với tsconfig API; 52 test còn lại qua. File đó chạy lại với tsconfig web: 1/1 qua. Đây là lỗi cấu hình lệnh test ban đầu, không phải lỗi ứng dụng.
- Script tái hiện hai phát hiện chạy thành công: `node apps/api/node_modules/tsx/dist/cli.mjs --tsconfig apps/api/tsconfig.json reviews/2026-12-18-audit-repro.ts`. Script dùng upstream và SQL giả lập, không kết nối/ghi DB thật. Các assertion xác nhận hành vi lỗi hiện tại, không có nghĩa lỗi đã được sửa.
- Live BFF health 200, status ok, no-store. Guest account 401; token giả truy cập inbox 401; POST từ Origin ngoài 403. Không gửi request nghiệp vụ có danh tính thật.
- Direct API test `/health` với Accept JSON vẫn 401 do Vercel Authentication. Không tắt bảo vệ hoặc tạo link bypass.
- SQL metadata trực tiếp: `anon` và `authenticated` không có USAGE/CREATE schema enab, không có direct table grants. `enab_app` có USAGE và 42 direct table grants, không có CREATE. Số grant không phải bằng chứng mọi query đã được kiểm chứng phân quyền.
- Rà active handlers thấy SQL tham số hóa, kiểm danh tính server, ownership/assignment và cấm tự duyệt. Chưa thấy đường bỏ qua quyền cụ thể trong phạm vi đã đọc/test. Không đánh đồng kết quả với kiểm thử xâm nhập đầy đủ.
- Không có kiểm thử tải/DoS, fuzz toàn diện, gửi mail/SMS mới, tạo user mới, hoặc UAT hai người dùng thực trong lượt này. Những bài kiểm tra cloud rollback/UAT từ đợt triển khai trước là bằng chứng lịch sử trong HANDOVER, không tính là chạy lại hôm nay.

Thứ tự xử lý đề xuất: L01 → L02 → S01/S02 → dependency; đồng thời giữ luồng đặt hàng prototype ngoài phạm vi bán thật cho tới khi có backend hoàn chỉnh.
