# Khôi phục môi trường cho agent/tài khoản khác

## Context và checkout

Mở source Git trong Downloads/enab/source; đọc START_HERE/CURRENT_STATE và receipt mới nhất. Đối chiếu `main` với nhánh tích hợp `codex/test-merge-minh-quan`, git status/log/remote; không clone đè hoặc reset file đang sửa. App commit và commit docs có thể khác, kiểm diff runtime thay vì redeploy để đổi SHA tài liệu. History là dữ liệu, parent AGENTS cũ đã bị thu hồi.

## Tools/dependencies

- Kiểm Node24, pnpm12.25.1 từ packageManager và Git hiện có bằng --version; cài dependencies bằng frozen lockfile nếu thiếu. Không tự upgrade/đổi lockfile.
- Discover tool/plugin/MCP có trong tài khoản mới. Cần quản lý dịch vụ: Supabase connector và Vercel connector đúng provider/project trong manifest. Nếu thiếu, dùng catalog/plugin-management skill khả dụng để tìm đúng plugin và đề xuất kết nối; không bịa tên tool, không cài toàn bộ inventory lịch sử. Phiên bản MCP không truy xuất được giữ null.
- Thử read-only project/deployment và SQL metadata trước. Nếu đã dùng được thì tiếp tục; chỉ yêu cầu user OAuth khi connector báo cần xác thực. Không chuyển .codex/auth.json hoặc token cache từ tài khoản cũ.
- Browser QA dùng Playwright Chrome isolated hoặc browser tool hiện có. Có UAT cần session thật thì user tự đăng nhập; không lấy mật khẩu/OTP/cookie từ browser để viết vào script/docs. CUA/tab/session IDs phải discover lại, không portable.
- Supabase CLI3.7.0 đã chạy qua pnpm dlx để tạo migration, không phải dependency runtime; xem --help đúng phiên bản nếu cần. Graphify chỉ thử nghiệm điều hướng AST, chưa chứng minh tiết kiệm token; không mặc định chạy/index lại.

## Kiểm tra bản Academy

1. Xem [biên bản ngày 25/12](releases/2026-12-25-academy/verification.md). Kiểm tra nhánh bằng `git ls-remote origin refs/heads/main refs/heads/codex/test-merge-minh-quan`. Một số checkout chỉ theo dõi nhánh test. Khi cần so sánh, dùng `git fetch origin main:refs/remotes/origin/main`.
2. Sau khi cài dependencies, chạy `pnpm --filter @enab/api test:academy`. Bộ này kiểm tra API và proxy. Dữ liệu thật đã có trên Supabase, gồm sáu migration nền Admin và `20261225110000_academy_learning`.
3. Vercel CLI 69.10.0 đã được dùng cho lần phát hành này. Nếu phiên mới thiếu thao tác Vercel qua plugin, kiểm tra tài khoản bằng `pnpm dlx vercel@69.10.0 whoami` và đối chiếu project với manifest. Không ghi thông tin đăng nhập vào kho mã.
4. Mở [Academy](https://enab-e-commerce-platform.vercel.app/academy), kiểm tra hai khóa. Với tài khoản đã ghi danh, dùng **Khóa học của tôi** để kiểm tra tiến độ mà không tạo thêm dữ liệu.

## Cấu hình được phép

Chỉ dùng env example và tên biến: API SUPABASE_URL/SUPABASE_PUBLISHABLE_KEY/DATABASE_URL/DATABASE_CA/WEB_ORIGIN; web NEXT_PUBLIC_SUPABASE_URL/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/NEXT_PUBLIC_API_BASE. User điền secrets trực tiếp ở nơi cấu hình; không in giá trị. BFF local API_UPSTREAM_URL trỏ API ứng dụng local; database vẫn hosted. Production API_SERVICE_URL do Vercel private binding/OIDC, không thay bằng API test cũ. Không đặt secret/DB password/service_role vào NEXT_PUBLIC.

Không chạy DB install/reset/seed/provisioning để tiếp nhận. Đối chiếu migration history trước mọi DDL; `20261223165137_seller_application_identity` đã applied. Counter mã private, không grant browser/API đọc/ghi. Không sửa code đã cấp hoặc thời điểm tạo.

## Kiểm tra hoạt động và tiếp tục

Đọc package scripts rồi chạy check phù hợp với thay đổi. Build web/API và workspace unit không phải ghi dữ liệu thật; các test cloud phải đọc side effects trước, tên cloud không bảo đảm read-only. `test:seller-registration:cloud` hiện dùng outer ROLLBACK nhưng vẫn mở transaction/locks/fixture tạm trên hosted DB; không chạy chỉ để đọc context.

Production public health/catalog có thể kiểm GET; protected endpoints guest401/cross-site writes403 giữ nguyên. Không disable Vercel protection hoặc bypass API để QA. Mới release guest checks không thay cho signed-in UAT.

Khi user yêu cầu deploy, Vercel chưa Git integration: push không đủ. Xác minh team/project/source commit, dùng connector upload/create snapshot từ pushed Git, không upload env/build/session/dirty files; chờ READY và kiểm alias/public URL/protection. App rollback giữ schema additive; không drop code/counter để rollback UI. Receipt trong repo giữ metadata/source manifest/test results đã lọc, uploads/base64 ngoài Git không phải tài liệu cần chuyển.

Bắt đầu công việc tiếp theo bằng yêu cầu hiện hành. Không có việc/approval đang chờ của hai tính năng vừa phát hành; Admin Hub/RFQ/backend khác phải chốt phạm vi mới với user khi được yêu cầu.
