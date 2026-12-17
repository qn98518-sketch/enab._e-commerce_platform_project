# PostgreSQL local và kết nối ứng dụng

Bản sửa SRS: chạy `verification_assignment.sql` sau `verification_features.sql` (`pnpm --filter @enab/api db:verification-assignment`). Dùng lại role admin để phân công và verification_officer để xử lý đúng nhiệm vụ; không thêm bảng hoặc tự gán role cho tài khoản.

Phần mở rộng nhãn xác minh bổ sung một bảng bằng chứng riêng, nâng tổng số bảng lên 59 sau khi áp dụng `verification_features.sql`. Luồng API, quyền truy cập và đối chiếu FR được ghi tại [Nhãn hòa nhập và xác minh](../apps/api/PHASE1_VERIFICATION.md).

Schema chuẩn là bản 2.1 gồm 58 bảng, 538 cột và 3 view. Bộ SQL này giữ nguyên cấu trúc đã chốt. Backend mới nằm trong `apps/api`, dùng NestJS, Drizzle và driver `pg`. Frontend đọc danh mục qua `GET /products`.

## Khởi động local

Yêu cầu Node.js 24, pnpm và PostgreSQL đã cài. Script Windows tự tìm PostgreSQL trong Program Files. Có thể đặt `POSTGRES_BIN` nếu cài ở nơi khác.

Chạy tại thư mục gốc dự án.

```powershell
pnpm install
powershell -ExecutionPolicy Bypass -File scripts/postgres-local.ps1
pnpm db:install
pnpm --filter @enab/api db:access
pnpm --filter @enab/api db:seed
pnpm db:check
pnpm db:test
pnpm dev:api
```

`db:install` chỉ chạy lần đầu trên database trống. Các lần khởi động sau chỉ chạy script PostgreSQL và `pnpm dev:api`. Dữ liệu nằm ở `.local-postgres/data`, cổng `55432`, database `enab_local`. Instance chỉ lắng nghe loopback. Script tạo mật khẩu ngẫu nhiên trong `apps/api/.env`, được Git bỏ qua. Tài khoản `enab_owner` chạy migration, `enab_app` phục vụ API với quyền đọc cần thiết. Script không sử dụng instance PostgreSQL khác đang có trên máy.

Mở terminal thứ hai để chạy frontend.

```powershell
pnpm dev
```

`apps/web/.env.local` đã cấu hình `NEXT_PUBLIC_API_BASE=http://localhost:4000`. Khởi động lại frontend sau khi đổi biến môi trường. API chạy ở `http://localhost:4000`, website ở `http://localhost:3000`. HTTPS được dùng khi triển khai. Local loopback dùng HTTP và PostgreSQL không TLS.

API đọc fixture `local-bag` giá 259.000 đ, tồn 13. Ảnh mẫu nằm trong thư mục public của frontend. Dữ liệu thử này không tạo đơn hoặc chuyển tiền.

## Thứ tự chạy SQL

| Trạng thái database | Script cần chạy |
|---|---|
| Trống | `install_2_1.sql`, sau đó `local_access.sql` cho tài khoản local |
| Đã có schema 2.0 | Sao lưu, chạy `upgrade_2_0_to_2_1.sql`, sau đó rà quyền kết nối |
| Kiểm thử riêng | `check_2_1.sql` với dữ liệu giả và ROLLBACK |
| Muốn có sản phẩm local | `local_seed.sql`, chỉ dùng database thử |

`queries.psql` chạy cài mới theo thứ tự bằng psql, với đường dẫn tương đối dựa trên vị trí script. Không chạy cả cài mới lẫn nâng cấp trên cùng database. `business_queries.sql` là các câu lệnh tham số dùng riêng trong backend, gồm đọc danh mục, đơn mua, đơn bán, đặt đơn, lưu nháp và đối soát. Không chạy toàn bộ file mẫu như một migration.

Hàm `place_order` và các trigger đã xử lý giữ tồn, lượt voucher và lịch sử chuyển đơn. API nghiệp vụ phải gọi trong cùng giao dịch, truyền người thao tác từ phiên đã xác thực và kiểm tra quyền. Không tự cộng trừ tồn thêm lần nữa.

## Phạm vi kết nối hiện tại

Đã nối danh mục PostgreSQL → NestJS → gateway frontend. API chỉ có `GET /health` và `GET /products`. Danh mục rỗng sẽ hiển thị rỗng, lỗi kết nối không tự chuyển sang dữ liệu mẫu.

Đăng nhập, giỏ, checkout, hội thoại và Seller Hub vẫn có logic mô phỏng trong trình duyệt. Các chức năng đó chưa lưu vào PostgreSQL. POST sản phẩm chưa mở vì cần xác thực, quyền shop và luồng kiểm duyệt. Cần triển khai API và thay thế từng nguồn localStorage trước khi nghiệm thu lưu dữ liệu xuyên suốt. Không dùng vai trò mô phỏng của giao diện làm danh tính backend.

## Kiểm chứng

```powershell
pnpm --filter @enab/api check
pnpm --filter @enab/api build
pnpm --filter @enab/api test:integration
pnpm check
```

Kiểm thử tích hợp cần API đang chạy và fixture đã được thêm. Nó kiểm tra số bảng, API danh mục, giá và tồn của mẫu, đồng thời xác nhận tài khoản ứng dụng bị từ chối ghi SKU. `db:test` chỉ cho chạy khi `DATABASE_TEST_ONLY=true`. Sequence có thể tăng dù bộ thử ROLLBACK.

Dừng instance local khi cần.

```powershell
powershell -ExecutionPolicy Bypass -File scripts/postgres-local.ps1 stop
```

## Chuyển sang Supabase

1. Chọn cùng major PostgreSQL với môi trường đích trước khi thử migration. Máy local hiện dùng PostgreSQL 18.
2. Đặt `DATABASE_ADMIN_URL` bằng tài khoản chạy migration, `DATABASE_URL` bằng tài khoản backend riêng. Dùng Direct connection hoặc Session pooler. Đặt `DATABASE_TLS=true`, `DATABASE_TEST_ONLY=false`. Nếu nhà cung cấp yêu cầu CA riêng, cấu hình `DATABASE_CA`. Giữ kiểm tra chứng chỉ TLS.
3. Với project trống, chạy cùng `install_2_1.sql`. Tạo role backend và cấp các quyền cần thiết tương đương `local_access.sql`, theo tên role thực tế. Không chạy fixture local trên database thật.
4. Giữ schema `enab` riêng khỏi schema Auth. Tắt Data API cho bảng nghiệp vụ hoặc chặn truy cập qua các role anon/authenticated. Backend sử dụng kết nối PostgreSQL và kiểm tra danh tính trước mỗi nghiệp vụ riêng.
5. Thay URL API trong frontend bằng URL HTTPS của NestJS, cấu hình `WEB_ORIGIN` bằng origin frontend. Đổi cơ chế cấp ảnh sang signed URL cho bucket riêng tư. `PRODUCT_IMAGE_BASE_URL` chỉ phục vụ ảnh công khai, không dùng cho chứng từ.
6. Chạy lại kiểm thử trên database staging, thử khóa đồng thời và khôi phục dữ liệu trước khi đưa vào sử dụng.

Drizzle đang thực thi truy vấn SQL lên schema đã chốt. Chưa tạo một bản khai báo ORM cho toàn bộ bảng. Các script SQL là nguồn schema hiện tại, cần đưa vào một luồng migration duy nhất khi bổ sung drizzle-kit để tránh hai hệ thống tự thay đổi cùng schema.

Tài liệu kỹ thuật tham khảo gồm [NestJS](https://docs.nestjs.com/first-steps) và [TLS của node-postgres](https://node-postgres.com/features/ssl).
