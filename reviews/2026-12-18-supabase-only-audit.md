# Rà soát branch test — Supabase-only — 18/12/2026

## Kết luận

Branch `codex/test-merge-minh-quan` đã được rà lại sau lỗi đăng nhập. Database hoạt động là Supabase cùng project Auth; mã kết nối không còn cho phép PostgreSQL local hoặc fallback local. Các kiểm thử mô tả bên dưới đạt trong phạm vi nêu rõ.

**Chưa đủ điều kiện nghiệm thu toàn bộ giai đoạn 1 theo SRS V0.3.** Có phần nghiệp vụ vẫn là prototype và có luồng chưa được kiểm thử với email, seller/officer thật hoặc dịch vụ bên ngoài. Không dùng kết quả build, HTTP 401 hay danh sách rỗng để tuyên bố các luồng đó hoàn tất.

Nguồn đối chiếu: `enab_SRS_V0.3_Primera_Format (1).docx`, các ma trận FR trước đó, source hai branch đã hợp nhất, SQL hiện hành và database Supabase đang kết nối. Tài liệu nguồn không bị sửa. Báo cáo này thay hướng dẫn chạy local trong báo cáo merge trước đó.

## Các lỗi/đường rủi ro đã sửa

1. API chỉ nhận Direct/Session pooler của project Supabase Auth đã cấu hình, database postgres, TLS xác minh chứng chỉ. Từ chối local/private IP, sai project, runtime dùng owner và query parameter có thể override host/user/database/SSL. Không có biến test để bỏ qua.
2. Chỉ còn một nơi tạo pg Pool hoạt động. Hai adapter legacy ném lỗi ngay. Entrypoint local-token, compose, bootstrap và các integration test local được lưu thành .txt trong archive; bỏ các lệnh legacy/seed/access local. db:test/test:db chỉ còn kiểm tra readiness Supabase, không seed/migrate.
3. Startup và /health kiểm tra Auth functions/quyền thực thi, chạy thử truy vấn deadline không gắn người dùng thật, kiểm tra extension tài khoản/xác minh. Thiếu schema nghiệp vụ không còn báo API khỏe.
4. Guard phân biệt token không hợp lệ (401), tài khoản không được phép (403), lỗi dịch vụ/DB (503). Supabase SDK trả lỗi mạng, 429 hoặc 5xx cũng được phân loại 503; trước đây nhánh SDK trả error có thể bị coi nhầm là phiên không hợp lệ.
5. Web giữ account cache/dữ liệu nhập khi cùng danh tính gặp lỗi dịch vụ; đổi danh tính hoặc nhận 403 thì xóa dữ liệu cũ. Thời hạn phiên không được gia hạn bởi lỗi dịch vụ. Backend vẫn kiểm tra Auth/quyền trong mỗi request.
6. README, file môi trường ví dụ và hướng dẫn DB đã được sửa để không dẫn người chạy về PostgreSQL local.
7. Bắt được lỗi DNS thực tế EAI_AGAIN với endpoint Direct. Đổi cấu hình private sang Session pooler đã xác nhận trong dashboard, giữ trusted CA và rejectUnauthorized=true. Pool thử lại đúng một lần khi mở kết nối lỗi DNS/timeout/reset; không retry SQL hoặc transaction, không retry lỗi mật khẩu/chứng chỉ. Timeout mở kết nối 20 giây, idle 60 giây, giữ tối thiểu 1 kết nối sau khi mở, keepalive bật và pool tối đa 5. Global exception filter trả lỗi DB tạm thời thành 503, giữ nguyên status/field errors của lỗi validation/quyền, không ghi SQL/parameters vào log lỗi.

Không thay mật khẩu, gửi email kiểm thử, cấp quyền cho tài khoản thật, chạy seed demo hoặc thay schema cloud trong lần rà này.

## Bằng chứng kiểm thử

| Lớp kiểm tra | Kết quả và giới hạn |
| --- | --- |
| TypeScript, lint, build | pnpm check, API lint và build workspace đạt; Next.js build kiểm tra 26 browser assets không có credential marker. |
| Unit thuần legacy | 17/17 đạt, không kết nối DB. Không thay thế integration cloud cho module legacy. |
| Auth/session/readiness/config/lỗi DB | 16/16 đạt: xác thực thành công phải tải business account, email chưa xác minh, session hết hạn/thu hồi, tài khoản khóa, sub giả, thiếu SQL, gián đoạn SDK, mốc 168 giờ, từ chối URL local/query override, phân loại lỗi an toàn và retry kết nối có giới hạn. Provider/pool dùng mock. |
| Contract xác minh/input | 2/2 đạt: made đúng scope SKU, bằng chứng, policy, reason, payload strict; không nhận trường role/assignment giả. |
| Web auth/recovery/verification/checkout | 4/4 đạt: recovery đúng người/hạn, giữ field error, checkout kiểm tra account/address/payment hiện hành, 503 giữ dữ liệu cùng buyer nhưng đổi buyer/403 xóa dữ liệu cũ. Dùng mock, không gửi email/đặt hàng thật. |
| API origin + operations | 3/3 đạt: URL backend hợp lệ, thống kê outage và loại response lỗi/rỗng. |
| HTTP account | 13 route yêu cầu đăng nhập; invalid token bị từ chối; no-store. Đây là kiểm tra bảo vệ, không phải CRUD đầy đủ với nhiều tài khoản thật. |
| HTTP verification | 13 route bảo vệ, định nghĩa/public shape, không rò bằng chứng/danh tính riêng, parser upload và shape bộ lọc made. |
| HTTP bản merge | Health, catalog, từ chối local token, không mount simulator/local API, server-clock voucher preview/no-store và mã sai 409 đạt. Preview chưa kiểm tra lượt dùng voucher/giữ tồn/đơn hàng trên DB. |
| Supabase readonly | Auth/business readiness, runtime role không superuser/bypass RLS/create role/create DB; browser roles không vào schema enab; runtime không sửa email/stock trực tiếp; truy vấn claim công khai đạt. Trước sửa có các lượt thất bại chập chờn; log xác nhận DNS EAI_AGAIN và probe kết nối xác định yêu cầu trusted CA. Kết quả chuỗi cold connection sau sửa được ghi tại mục TCP cuối. |
| Supabase business transaction | Chạy reviews/supabase-rollback-audit.sql trực tiếp trên cloud: tách assign/review, chặn tự duyệt, FK chặn SKU shop khác, made thiếu SKU, trùng scope pending, pending/chưa consent không công khai, SKU anh em không kế thừa, thu hồi độc lập từng nhãn, không sửa summary đã duyệt, rút consent và hết hạn mất nhãn, một địa chỉ mặc định, predicate thông báo. Toàn bộ fixture rollback trong subtransaction và transaction; kiểm lại còn 0 account fixture. Không đi qua HTTP Auth hoặc kiểm chứng assignment API bằng nhiều phiên thật. |
| Giao diện bằng phiên thật | Sau khởi động lại API Supabase, tải lại hồ sơ thành công; vào account, sổ địa chỉ, phương thức thanh toán, bảo mật/quyền riêng tư và thông báo không còn lỗi tải tài khoản. Không sửa thông tin người dùng. |

Cloud hiện có **0 SKU trong catalog và 0 claim công khai**. Kiểm tra bộ lọc trên HTTP hiện chỉ chứng minh endpoint/shape, không chứng minh có dữ liệu sản phẩm thật; ca có dữ liệu được kiểm tra bằng transaction rollback riêng nêu trên.

## Đối chiếu luồng theo SRS

| Nhóm FR/phạm vi | Trạng thái sau rà soát |
| --- | --- |
| BUY-06.01 đăng ký/đăng nhập/đăng xuất | Tải account/hồ sơ bằng phiên thật đạt; backend kiểm tra provider, session và business account. Chưa lặp đăng ký qua email, global logout rồi thử token cũ trong audit này. |
| BUY-06.02 xác minh/khôi phục | Có validation và recovery state đúng người/hạn. Chưa chạy toàn vòng thư, link/mã một lần, đổi mật khẩu thật trong lượt này. |
| BUY-10.01 hồ sơ/email | UI hồ sơ tải dữ liệu thật; input strict, email/phone verified chỉ đọc. Chưa đổi email và nhận cả thư xác nhận thật. Số điện thoại chưa có SMS provider để thêm/xác minh thật. |
| BUY-10.02 địa chỉ | UI tải dữ liệu chính chủ; DB chặn nhiều mặc định. Chưa UAT CRUD hai buyer, xóa địa chỉ đang chọn và đơn hàng giữ snapshot xuyên suốt vì checkout backend chưa tích hợp. |
| BUY-10.03 thanh toán | Chỉ hiện lựa chọn hiện được API hỗ trợ, không có linked method giả. Chưa nối provider/tokenization/payment lifecycle; lựa chọn COD hiện có chưa phải quyết định nghiệp vụ thay các CQ còn mở trong SRS. |
| BUY-10.04 mật khẩu/quyền riêng tư | Form có reauth và consent version/time; schema strict. Chưa đổi mật khẩu thật; không tự thao tác credentials người dùng. |
| BUY-10.05 thông báo | UI/prefs và predicate kênh/consent đạt phần đã kiểm tra. Chưa có worker gửi thật để nghiệm thu “tắt trước lần gửi tiếp theo” hoặc thông báo quyết định duyệt. |
| BUY-10.06, BUY-16.01 trợ năng | Preferences/schema và hạ tầng shell có sẵn. Chưa nghiệm thu lưu/khôi phục xuyên Marketplace–Seller Hub bằng hai tài khoản thật, VI/EN, NVDA/VoiceOver/TalkBack. |
| BUY-16.02 tải/rỗng/lỗi/quyền | HTTP 401/503, field errors và giữ dữ liệu khi gián đoạn có kiểm thử. Chưa kiểm hết mọi màn hình và mọi trạng thái cạnh tranh trong giao dịch prototype. |
| BUY-03.01–04, BUY-12.01–02 nhãn/trust | Có public definitions, phân biệt chủ thể/SKU và giới hạn. SQL cloud kiểm tra điều kiện công khai và nhãn đúng SKU đạt. Chưa UAT directory với shop/claim thật. |
| BUY-12.03 báo cáo/bằng chứng | Có API riêng tư, receipt/idempotency và quyền trong source. HTTP chặn guest, contract payload đạt. Chưa nộp/bổ sung/theo dõi bằng nhiều tài khoản thật trên cloud. |
| SEL-02.01–04 yêu cầu xác minh | Điều kiện shop/enterprise, made SKU, consent và quyền được kiểm tra ở server; SQL các ràng buộc chính đạt. Chưa UAT seller thật → admin phân công → officer xử lý → seller đồng thuận lại. Không tự cấp role cho người hiện tại để đánh dấu đạt. |
| Phân quyền xét duyệt | Mã dùng permission + nhiệm vụ được giao, dispatch chỉ metadata, optimistic assignment/transaction/audit. Cloud kiểm tra tách role assign/review; kết quả integration controller đầy đủ ở lượt local trước là lịch sử, chưa phải kết quả nhiều phiên cloud mới. |
| SEL-02.05 tái xác minh/kháng nghị | Có nộp lại hồ sơ; chưa có đầy đủ luồng kháng nghị gắn quyết định cũ theo SRS. |
| Mua hàng/đơn/voucher/vận chuyển/hoàn tiền | Có UI/prototype và một số module legacy, chưa nối xuyên suốt UI → API tin cậy → transaction Supabase → provider/callback/reconcile. Không nghiệm thu giao dịch production. |
| Seller Hub ngoài claim | Đăng sản phẩm, tồn kho, xử lý đơn, tài chính, chat/RFQ và một số Admin workflow còn prototype/chưa nối backend hiện hành; không được coi quyền localStorage là RBAC server. |
| NFR production | Chưa nghiệm thu tải, availability SLA, backup/restore/DR, pentest, đầy đủ WCAG/AT và triển khai web + API HTTPS cùng phiên bản. |

## Kiểm tra không dùng DB local

- Dừng cluster project trên 55432; cluster legacy 55438/55439 không chạy. Không xóa dữ liệu cluster cũ.
- Cấu hình runtime của worktree test dùng Supabase; đã bỏ file backup .env.local-postgres trong worktree.
- Factory duy nhất apps/api/src/database.ts tạo SupabasePool; constructor luôn gọi policy Supabase-only. Các tên localPool/phase1Pool còn để tương thích type và luôn ném lỗi trước khi kết nối.
- Các test kết nối local không còn nằm trong tsconfig/test runner. Bộ SQL local cũ là tài liệu lịch sử, không được gọi bởi lệnh check/test hiện hành.
- Snapshot TCP cuối được ghi riêng sau restart: xem kết quả cuối dưới đây. Kiểm tra phạm vi project; không dừng dịch vụ PostgreSQL không thuộc project.
- Localhost:3300/4100 vẫn là HTTP web/API trên máy; chúng không phải database local. localStorage còn dùng cho phần prototype phía trình duyệt, đã ghi rõ ở bảng phạm vi.

Endpoint Session pooler và cách chọn kết nối được kiểm tra theo dashboard project và [tài liệu Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres). Banner sự cố EU lúc kiểm tra chỉ mô tả project operations; [trang trạng thái](https://status.supabase.com/) nói database/API của project đang chạy không bị ảnh hưởng. Không quy lỗi DNS trên máy cho sự cố đó.

### Chuỗi kết nối cuối

Sau cấu hình pooler + CA tin cậy + xử lý kết nối mới, chuỗi kiểm tra cuối gồm 5 tiến trình độc lập: **5 đạt, 0 lỗi**. Đây là kiểm chứng tại thời điểm audit, không phải chứng nhận availability hoặc bằng chứng mạng không bao giờ lỗi. Những lần DNS/timeout thất bại trước đó không bị loại khỏi phần phát hiện ở trên.

## Chạy lại

```powershell
pnpm check
pnpm build
pnpm --filter @enab/api lint
pnpm --filter @enab/api test
pnpm --filter @enab/api test:account
pnpm --filter @enab/api test:verification
pnpm --filter @enab/api test:cloud
$env:ACCOUNT_TEST_API='http://localhost:4100'
$env:VERIFICATION_TEST_API='http://localhost:4100'
pnpm --filter @enab/api test:account:http
node apps/api/node_modules/tsx/dist/cli.mjs --tsconfig apps/api/tsconfig.json apps/api/scripts/verification-http.test.ts
node apps/api/node_modules/tsx/dist/cli.mjs --tsconfig apps/api/tsconfig.json apps/api/scripts/merged-runtime-http.test.ts
node apps/api/node_modules/tsx/dist/cli.mjs --tsconfig apps/web/tsconfig.json --test apps/web/lib/auth/recovery.test.ts apps/web/lib/auth/session.test.ts apps/web/features/checkout/account-preflight.test.ts apps/web/features/verification/api.test.ts
node --test apps/web/scripts/security/api-base.test.mjs scripts/operations/availability.test.mjs
```

HTTP tests mặc định nhắm 4100/3300 trong worktree test (account/verification cần biến trên). Không chạy lại seed/integration archive trên Supabase đang dùng. Script SQL rollback là kiểm thử có quyền quản trị, không chạy tự động trong ứng dụng. Không có migration hoặc dữ liệu mẫu lưu lâu dài được tạo bởi audit này.
### Snapshot và lượt kiểm tra sau cùng

- Health: ok; TCP của API test: 0 kết nối DB local, 1 kết nối DB từ xa; 0 listener trên 55432/55438/55439. Log lỗi web/API trống sau restart và lượt HTTP cuối.
- 42 unit tests đạt (17 legacy thuần + 16 Auth/runtime/config + 2 contract + 4 web + 3 origin/operations); API lint/typecheck/build và web build đạt.
- HTTP cuối: account 13 route bảo vệ, verification 13 route bảo vệ và merged-runtime đều đạt. Giữ lại các lần 503/timeout trước sửa trong phát hiện; một chuỗi cold connection đạt không thay thế HTTP/UAT.
- Token sai định dạng bị chặn ngay trước khi gọi provider/DB. Token có định dạng hợp lệ vẫn phải qua Supabase getUser, kiểm tra subject/session deadline và tải business account; không dùng bước decode để cấp quyền.
- Bộ HTTP merge đã được sửa để báo đúng endpoint lỗi/timeout và kiểm tra status public verification trước khi đọc labels; không đọc JSON lỗi như dữ liệu thành công.

Các thay đổi mã và báo cáo nằm ở workingtree của branch test. Không có thay đổi schema hoặc seed lưu lâu dài trên Supabase. Những phần ghi “chưa nghiệm thu” vẫn cần hoàn tất trước khi chốt toàn giai đoạn 1.
