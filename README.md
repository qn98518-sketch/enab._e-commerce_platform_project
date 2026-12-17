# enab. Marketplace và Seller Hub — Giai đoạn 1

Next.js/React, NestJS, PostgreSQL schema `enab` 2.1 và Supabase Auth. Hướng dẫn thư mục: [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md), [web](apps/web/README.md).

## Cấu hình và chạy

Dùng Node.js 24 và pnpm. Từ root:

```powershell
pnpm install --frozen-lockfile
pnpm check
pnpm dev:api
# Terminal khác
pnpm dev
```

- Backend mặc định: `apps/api/src/main.ts`, cổng 4000; cấu hình private trong `apps/api/.env` theo `.env.example`. Dùng runtime role chuyên biệt, không dùng postgres/schema owner cho ứng dụng.
- Khi dùng Supabase Auth thật, database API phải là database cùng project Supabase có `auth.sessions`, `auth_access.sql` và `auth_session_lifetime.sql`. Database PostgreSQL local chỉ dùng cho SQL fixtures/kiểm thử cô lập; không thể thay kho phiên Auth trên cloud chỉ bằng cách cài schema nghiệp vụ. API kiểm tra các hàm/quyền Auth ngay khi khởi động và tại `/health`.
- Web: cổng 3000; `apps/web/.env.local` chứa Supabase URL, publishable key và `NEXT_PUBLIC_API_BASE`. Chỉ dùng HTTPS ngoài loopback. Không đưa mật khẩu DB/service_role vào NEXT_PUBLIC.
- Xem [Auth setup](apps/web/features/account/AUTH_SETUP.md), [database local](enab_GD1_v2.1/LOCAL_DATABASE.md), [Supabase](enab_GD1_v2.1/SUPABASE_CONNECTION.md).
- Thiếu cấu hình Auth thì form tài khoản không tạo danh tính local. Email/role tự chọn trên trình duyệt không tạo quyền truy cập.

## Database

SQL chạy thật nằm trong `enab_GD1_v2.1`: schema, runtime, Auth, giới hạn phiên, `account_features.sql`, `verification_features.sql`, rồi `verification_assignment.sql`. Không chạy lại install lên dữ liệu đang dùng. Branch test không tự migrate/seed cloud.

[Gói database/phase1 của Minh](database/phase1/README.md) giữ contract/bàn giao cũ và adapter nội bộ; không phải schema thứ hai cần cài song song. Đối chiếu metadata với extension hiện hành trước khi dùng contract cũ.

## Phạm vi đã nối backend

- Supabase Auth và phiên tối đa 168 giờ; hồ sơ, địa chỉ, preferences, đồng thuận và lựa chọn thanh toán chính chủ.
- Catalog, nhãn theo chủ thể/SKU, bằng chứng riêng, báo cáo, consent và công khai theo điều kiện hợp lệ.
- Admin phân công; officer chỉ xem/xử lý nhiệm vụ được giao. [Phân quyền và kiểm thử](apps/api/PHASE1_VERIFICATION.md).
- Không cấu hình API thì catalog minh họa vẫn duyệt được; không tạo nhãn xác minh thật từ dữ liệu minh họa.

Checkout/giỏ chia sẻ, chat, báo giá và workflow seller còn có phần prototype lưu trên thiết bị. Kiểm tra voucher bằng server clock không biến đơn prototype thành đơn thương mại thật. Chưa có cổng thanh toán thật. Không dùng prototype làm bằng chứng nghiệm thu production.

## Kiểm thử

```powershell
pnpm check
pnpm --filter @enab/api build
pnpm --filter web build
pnpm --filter @enab/api test:account
pnpm --filter @enab/api test:verification
```

SQL tests tài khoản/xác minh chỉ chạy `127.0.0.1:55432/enab_local`, fixture ngẫu nhiên và rollback. HTTP tests cần API test đang chạy. Build web kiểm tra credential marker trong browser assets. Các script browser cũ có giả lập danh tính demo không được dùng làm kiểm thử Supabase Auth thật.

## Backend legacy của Minh — chỉ kiểm thử cô lập

Các module Drizzle public-schema/local-token được giữ cùng test của Minh. Chúng không được import vào entrypoint Supabase; local token không thay thế Supabase Auth và email trình duyệt không tạo quyền backend.

- Entrypoint riêng: `apps/api/src/legacy-main.ts`; development cần `ENAB_LEGACY_DEMO_ENABLED=1`.
- Lệnh: `legacy:dev`, `legacy:start`, `legacy:migrate`, `legacy:demo`, `legacy:session`.
- DB legacy development dùng loopback 55438, disposable test dùng 55439; tách khỏi 55432. Legacy migrator từ chối database có `enab.account`.
- [PHASE1.md](apps/api/PHASE1.md), [OPERATIONS.md](apps/api/OPERATIONS.md), [handoff Minh](docs/phase1/minh.md) mô tả kết quả local và các tích hợp chưa phát hành. Thông tin legacy không ghi đè chính sách Auth/schema hiện hành.

Các test callback thanh toán, đối soát, hoàn tiền, upload và replay của legacy dùng dữ liệu giả/tiền giả, chưa phải dịch vụ đã nối vào Supabase.
