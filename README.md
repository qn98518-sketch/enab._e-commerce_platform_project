# enab. Marketplace và Seller Hub — Giai đoạn 1

Next.js/React, NestJS, PostgreSQL schema `enab` 2.1 và Supabase Auth. Branch test chỉ kết nối database Supabase cùng project Auth. Hướng dẫn cấu trúc: [PROJECT_STRUCTURE.md](PROJECT_STRUCTURE.md), [web](apps/web/README.md).

## Cấu hình và chạy

Dùng Node.js 24 và pnpm. Điền file môi trường ignored theo ví dụ, không commit credentials:

- `apps/api/.env`: Supabase URL, publishable key, DATABASE_URL của runtime role riêng cùng project và CA nếu cần. Lấy Direct/Session pooler từ Connect; TLS kiểm tra chứng chỉ luôn bật. Không dùng postgres/schema owner cho runtime.
- `apps/web/.env.local`: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, NEXT_PUBLIC_API_BASE. API cần URL tuyệt đối, HTTPS khi triển khai; HTTP chỉ cho loopback chạy ứng dụng trên máy.
- Không đặt mật khẩu DB/service_role trong NEXT_PUBLIC. Không đặt localhost làm API production. Đổi NEXT_PUBLIC cần build lại web.

```powershell
pnpm install --frozen-lockfile
pnpm db:check
pnpm dev:api
# Terminal khác
pnpm dev
```

Backend mặc định 4000, web 3000. Worktree test hiện dùng API 4100/web 3300 để tách checkout gốc. API kiểm tra schema 2.1, hàm liên kết Auth, phiên và cột nghiệp vụ khi khởi động/tại `/health`; thiếu extension thì không báo khỏe.

URL DB local, private IP, sai project, query override host/user/database hoặc tắt TLS bị từ chối trước khi tạo pool; không có fallback database local. Hai connector legacy cũng bị chặn. Xem [Auth setup](apps/web/features/account/AUTH_SETUP.md), [Supabase](enab_GD1_v2.1/SUPABASE_CONNECTION.md), [báo cáo rà soát](reviews/2026-12-18-supabase-only-audit.md).

## Database

SQL hiện hành trong `enab_GD1_v2.1`: schema/runtime, Auth, giới hạn phiên, account_features.sql, verification_features.sql, verification_assignment.sql. Chỉ chạy migration đã rà soát, bằng quyền quản trị tách riêng; không chạy lại install trên dữ liệu đang dùng. Ứng dụng không tự migrate/seed cloud.

Gói database/phase1 và module backend legacy giữ để đối chiếu bàn giao, không phải database thứ hai cần cài. Entrypoint local, compose, bootstrap và fixture/integration tests kết nối local đã chuyển thành văn bản trong [archive](archive/local-database/README.md). Các lệnh legacy/seed/access local đã bỏ. db:test/test:db chỉ còn alias readiness chỉ đọc trên Supabase, không tạo dữ liệu mẫu.

## Phạm vi đã nối backend

- Supabase Auth, phiên tối đa 168 giờ; hồ sơ, địa chỉ, preferences, đồng thuận và lựa chọn thanh toán chính chủ.
- Catalog, nhãn theo chủ thể/SKU, bằng chứng riêng, báo cáo, consent và công khai có điều kiện.
- Admin phân công; officer chỉ xem/xử lý nhiệm vụ được giao. [Phân quyền](apps/api/PHASE1_VERIFICATION.md).
- Email/role trình duyệt và danh tính demo không tạo quyền backend.

Checkout/giỏ chia sẻ, chat, báo giá và một số workflow Seller/Admin vẫn có phần prototype lưu trên thiết bị, chưa là giao dịch được lưu trên Supabase. Kiểm tra voucher theo giờ máy chủ chưa thay thế dịch vụ đơn hàng/thanh toán thật. Xem các mục chưa nghiệm thu trong báo cáo; build/test đạt chưa có nghĩa toàn SRS hoàn tất.

## Kiểm thử không dùng database local

```powershell
pnpm check
pnpm build
pnpm --filter @enab/api lint
pnpm --filter @enab/api test
pnpm --filter @enab/api test:account
pnpm --filter @enab/api test:verification
pnpm --filter @enab/api test:cloud
```

Unit tests dùng mock, không mở database. test:cloud chỉ đọc Supabase và kiểm tra quyền/readiness. HTTP tests cần API test đang chạy; xem biến môi trường/lệnh trong báo cáo. Build web kiểm tra credential marker trong browser assets. Không dùng script browser cũ giả lập email thay Supabase Auth thật.
