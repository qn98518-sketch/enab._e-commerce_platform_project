> Lịch sử trước bản Supabase-only ngày 18/12/2026: hướng dẫn chạy database/legacy local trong tài liệu này đã ngừng áp dụng. Xem README ở root và reviews/2026-12-18-supabase-only-audit.md.

# Hợp nhất do-hong-minh và nguyen-quan theo SRS

## Kết quả và phiên bản

- Branch test: `codex/test-merge-minh-quan`, tạo từ `origin/nguyen-quan` rồi merge `origin/do-hong-minh`, không thay đổi hai branch nguồn hoặc main.
- Quân: `45686019dd72140ee14b02dc0fca432909a0abb7`.
- Minh: `dac667d0939d7260c40dfcd449ca4aae44f5dcf9`.
- Worktree riêng: `C:\Users\Admin\.codex\worktrees\merge-minh-quan\enab._e-commerce_platform_project`.
- Đối chiếu SRS V0.3 đã cung cấp, các quy tắc P-01/P-03/P-07/P-08, BR-BUY-06/BR-BUY-12/BR-ADM-02 và các nhóm FR tài khoản, checkout, nhãn/xác minh và trạng thái lỗi. Đây là nghiệm thu tích hợp kỹ thuật trong phạm vi mã đã có, không phải xác nhận hoàn tất toàn bộ SRS.

Git phát hiện 24 file xung đột, nhiều file là add/add vì giao diện đã từng được đồng bộ bằng commit khác nhau. Dùng bản bàn giao chung `b97ee32` để phân biệt thay đổi mới của từng bên, thay vì chọn nguyên một phía. Kết quả giữ thay đổi giao diện/checkout/chat của Minh và logic Supabase Auth/account/verification của Quân.

## Xung đột logic đã xử lý

| Vấn đề | Kết quả hợp nhất | Căn cứ / kiểm chứng |
| --- | --- | --- |
| Hai entrypoint API dùng hai hệ Auth, hai schema và hai hợp đồng response | Mặc định `src/main.ts` dùng Supabase + enab 2.1. Module demo/local-token chỉ được mở qua `legacy-main.ts`, có opt-in development. Không đưa global guard/envelope `/api` của legacy lên các route account/verification hiện hành. | HTTP: `/account` từ chối token local 64 ký tự; `/api/me` và partner simulator không tồn tại trên API mặc định. P-07, BR-BUY-06. |
| Migrations legacy có thể nhắm cùng PostgreSQL local 55432 | Legacy development chuyển 55438, disposable tests 55439. Migrator kiểm tra và từ chối database có `enab.account`; lệnh đặt tên `legacy:*`. | Test trên database disposable; normal SQL/account tests dùng 55432 riêng. Không migrate hoặc seed Supabase trong công việc merge. |
| Quân có guard account/address/payment, Minh đổi confirmOrder sang async preview | Giữ cả hai: kiểm tra mạng/server clock và chặn lặp; đọc lại account, địa chỉ, phương thức được hỗ trợ trước xác nhận. Kiểm tra actor không đổi sau await. Hủy request khi thay lựa chọn/địa chỉ/phương thức/giao hàng/mặt hàng hoặc rời trang. | Unit preflight: sai actor, địa chỉ xóa/sửa, phương thức không hỗ trợ. Browser đặt đơn thử, mất kết nối, giữ thông tin, thử lại/double click không tạo đơn lặp. |
| URL chat dựa tên shop dễ lẫn gian hàng/đổi tên | Giữ `shopId` xuyên suốt link sản phẩm, gian hàng, đơn và hội thoại; tên chỉ dùng để hiển thị. | Browser từ sản phẩm local → đúng shop UUID → đúng sản phẩm trao đổi. Đây vẫn là inbox prototype. |
| Nhãn/raw demo booleans có thể quay lại sau merge UI | Giữ `hasValidClaim`, điều kiện public theo đúng SKU/shop, consent và thời hạn. Không khôi phục đăng nhập qua email demo hoặc shortcut role. | Verification SQL tests, public contract và UI trust/Seller Hub/admin. Nhãn cao 48 px, reflow trang trust ở 320 px đạt. |
| Minh cho cấu hình API base `/api`, nhưng hệ Quân không có proxy tương ứng | Chỉ chấp nhận URL backend tuyệt đối: HTTPS; HTTP chỉ loopback. Từ chối credential/query/fragment/backslash và `/api` chưa được cấu hình. | Node test API base; build web và browser dùng API 4100. Không để catalog/auth gọi nhầm Next catch-all. |
| Migration account/verification giả định role Supabase tồn tại trên PostgreSQL local | Luôn revoke PUBLIC; chỉ revoke anon/authenticated nếu role tồn tại. Giữ cùng hiệu lực bảo mật trên Supabase, không tạo role browser trên local. | Đã áp dụng idempotent thành công trên PostgreSQL local; chạy lại SQL integration. |
| Dependency, build output, Jest và README khác nhau | Hợp nhất dependencies/lockfile; giữ build shared trước API/web; dùng đúng `dist/src/main.js`; tách tsconfig Jest và giữ static credential scan của Minh. Viết lại hướng dẫn active/legacy, đánh dấu handoff database cũ. | Frozen install, typecheck, lint, unit/integration và production build. |

## Kiểm thử đã chạy

| Bộ kiểm tra | Kết quả / phạm vi thực tế |
| --- | --- |
| `pnpm install --offline --frozen-lockfile --ignore-scripts` | Đạt, lockfile hợp lệ sau hợp nhất. Dependencies đã được cài/build script cần thiết trong lần install đầu. |
| `pnpm check` | Shared/API/web đạt TypeScript; bao gồm module/test của cả hai branch. |
| API lint | Đạt `eslint src test`. |
| API + web production build | Đạt; có route `/api/checkout/preview` và static browser credential scan. |
| Unit legacy | 4 suites, 17 tests đạt. |
| Integration legacy | 13 suites, 47 tests đạt, 1 suite/1 test rollback tùy chọn bị skip vì chưa bật ENAB_TEST_ROLLBACK. Chạy PostgreSQL 18 native ở loopback 55439, không dùng shared DB/cloud. |
| Account SQL | Đạt strict validation, chính chủ, profile chỉ xem, địa chỉ/default, masking/gỡ phương thức, preferences và consent version/history. |
| Verification SQL | Đạt scope SKU/shop, điều kiện doanh nghiệp, bằng chứng riêng, phân công/thu hồi role, chống tự duyệt, lifecycle/consent, report receipt/idempotency và SQL checks schema 2.1. |
| Session SQL + unit | Đạt đúng/sai user, biên 168 giờ, expired/revoked/not_after; 3 unit tests session/recovery đạt. |
| Account/verification HTTP | 13 + 13 route bảo vệ đạt; chạy đúng API branch test cổng 4100. |
| Merged-runtime HTTP | Đạt isolation API/legacy, từ chối local token, catalog/label shape, server-time voucher preview/no-store và mã sai 409. |
| Web unit/operations | Preflight account + client field errors + API base validation đạt; 2 availability tests đạt. |
| Browser production build | Sản phẩm API local, đúng stock/giá; Mua ngay; giỏ/voucher; lỗi kết nối/thử lại/double click; chat shop UUID; form Auth không demo; Seller/admin guest guard; trust 48 px và 320 px. |

Ca browser dùng SKU `local-bag`, giá 259.000 VND, phí mô phỏng 25.000. Mã ENAB10 giảm 25.900, tổng 258.100. Khi server preview bị dừng, UI báo chưa gửi và giữ người nhận; khởi động lại rồi nhấn lặp chỉ tạo thêm một đơn mô phỏng. Hai lần đặt chủ đích cho đúng hai bản ghi trên UI. Không tạo đơn, thanh toán, claim hoặc bằng chứng thật trên cloud.

SQL account/verification dùng fixture transaction/rollback ở `127.0.0.1:55432/enab_local`. Legacy dùng cluster riêng và đã dừng sau test. Không chạy các script browser cũ tự chèn email demo để thay thế việc đăng nhập Supabase.

## Chạy lại bản test

Worktree có cấu hình ignored riêng: web 3300, API 4100. Sau sửa lỗi đăng nhập, API tương tác dùng database cùng project Supabase Auth; database local 55432 chỉ dùng cho SQL fixtures. Cấu hình API-local trước đó không phù hợp để thử đăng nhập Supabase thật vì không có kho `auth.sessions`. Checkout gốc của Quân vẫn giữ 3000/4000. `.env` không được commit. Bản clone mới cần điền cấu hình theo README; không lấy credentials từ report.

### Bổ sung sau kiểm thử đăng nhập thật

Người dùng phát hiện lỗi “Không thể tải tài khoản” tại 3300. Log xác nhận API 4100 dùng PostgreSQL local thiếu `enab.auth_session_deadline(uuid,uuid)`. Đã đổi cấu hình private của API về database Supabase đã kết nối và giữ URL/cổng web test. Không tạo bảng session giả, không bỏ kiểm tra phiên 168 giờ. Thêm readiness check cho hàm liên kết danh tính, hàm session và quyền EXECUTE; thiếu migration thì API không báo khỏe/khởi động như bình thường. Lỗi query session được trả 503 có kiểm soát. SQL fixture vẫn chỉ dùng local và rollback.

Đã dùng lại phiên đăng nhập sẵn có trên Chrome để mở “Tài khoản của tôi” và tải “Thông tin cá nhân” thành công, không nhập/đọc mật khẩu hoặc thay thông tin hồ sơ. Readiness unit, API build, lint và HTTP route guard được chạy lại sau sửa.

```powershell
pnpm check
pnpm --filter @enab/api lint
pnpm --filter @enab/api build
pnpm --filter web build
node apps/api/node_modules/tsx/dist/cli.mjs --tsconfig apps/api/tsconfig.json apps/api/scripts/merged-runtime-http.test.ts
node apps/api/node_modules/tsx/dist/cli.mjs --tsconfig apps/web/tsconfig.json --test apps/web/features/checkout/account-preflight.test.ts apps/web/features/verification/api.test.ts
node --test apps/web/scripts/security/api-base.test.mjs scripts/operations/availability.test.mjs
```

HTTP tests cần server branch test đang chạy; có thể đổi MERGED_TEST_API/MERGED_TEST_WEB bằng URL loopback tương ứng. Cách test account/verification/session nằm trong báo cáo SRS trước đó. Backend legacy phải có môi trường test riêng; không chạy legacy migrator với schema enab.

## Giới hạn còn lại của hệ thống, không được che bằng merge

- Email xác nhận/khôi phục, thay mật khẩu thật, token sau global logout cần UAT với Supabase và chủ tài khoản. Test marker/session/database không thay vòng email thật. Không chỉnh mật khẩu người dùng trong lần kiểm tra.
- Checkout vẫn ghi đơn mô phỏng trên thiết bị; chưa có một hệ giao dịch hoàn chỉnh nối UI → trusted quote → enab order/payment/carrier. Callback/reconciliation/refund của Minh mới được kiểm chứng trong legacy, không được xem là cổng thật đã tích hợp.
- Inbox/chat, báo giá và một số Seller/Admin workflow còn prototype. Không dùng dữ liệu/role local làm quyền thao tác backend. Các kết quả có dữ liệu thật phải đi qua API và kiểm tra quyền server trước khi phát hành.
- Worker gửi thông báo, kháng nghị riêng, chuẩn VI/EN, kiểm thử trình đọc màn hình và toàn bộ NFR production vẫn có phần chưa hoàn tất từ trước. Không tự chốt các CQ nghiệp vụ còn mở trong SRS bằng dữ liệu demo.
- Chưa deploy bản merge lên Vercel hoặc thay main. Việc phát hành cần frontend và API cùng phiên bản, DB extensions đúng thứ tự và cấu hình HTTPS phù hợp.

Bản branch test giải quyết các xung đột đã phát hiện và giữ được các luồng có sẵn qua kiểm thử. Các giới hạn trên được giữ công khai để tránh nhầm “merge chạy được” với “toàn SRS đã nghiệm thu”.
