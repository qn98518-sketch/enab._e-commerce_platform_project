# Tài khoản giai đoạn 1

> Bổ sung avatar đã triển khai mã và cấu hình Storage sau phê duyệt, **chưa commit/push/deploy ứng dụng mới**. Chi tiết hành vi, kiểm thử và phạm vi cấu hình cần duyệt tại [account-avatar.md](../../docs/phase1/account-avatar.md).

Mã nguồn dùng Next.js, NestJS, Supabase Auth, PostgreSQL và hợp đồng Zod dùng chung trong `packages/shared/account-contracts.ts`. Database nghiệp vụ hiện kết nối Supabase qua TLS. Không thêm bảng mới cho phần tài khoản này.

| FR | Hành vi đã nối vào hệ thống |
| --- | --- |
| BUY-06.01 | Xác minh email trước khi cấp quyền nghiệp vụ, kiểm tra token trên Auth server, kiểm tra phiên còn tồn tại và giới hạn 168 giờ. Đăng xuất toàn bộ phiên qua SDK, xóa giao diện và dữ liệu riêng trên trình duyệt. |
| BUY-06.02 | Yêu cầu email khôi phục, mở liên kết hoặc nhập/dán OTP. Supabase kiểm tra mã dùng một lần và hết hạn. Trạng thái biểu mẫu khôi phục được giữ trong sessionStorage theo người dùng và thời hạn token. Sau khi đổi mật khẩu phải đăng nhập lại. Marker trình duyệt chỉ điều khiển giao diện. |
| BUY-10.01 | Hiển thị tên, email, điện thoại, trạng thái xác minh, mã/trạng thái tài khoản, ngày tạo/cập nhật, lần đăng nhập gần nhất, ngôn ngữ và múi giờ của chính mình. Tên được sửa trực tiếp; thông tin hệ thống và điện thoại chỉ xem, API từ chối sửa các trường này. Đổi email cần mật khẩu hiện tại, xác nhận trên cả email cũ và mới. Email nghiệp vụ chỉ đồng bộ từ email đã xác minh của Supabase. Giữ input khi lỗi. Số điện thoại giao hàng thuộc sổ địa chỉ; chưa bật xác minh danh tính bằng SMS. |
| BUY-10.02 | Địa chỉ riêng theo tài khoản, thêm/sửa/xóa/chọn mặc định trong transaction có khóa tài khoản. Tối đa 50 địa chỉ và tối đa một mặc định. Xóa địa chỉ đang chọn làm mất lựa chọn khi checkout tải lại hoặc lấy focus. Không cập nhật thông tin nhận hàng của đơn cũ. Đơn giao diện được bổ sung bản chụp người nhận. |
| BUY-10.03 | Chọn phương thức đang hỗ trợ. Mặc định chỉ COD. Danh sách phương thức liên kết chỉ trả nhãn đã che, không trả token của đối tác. Gỡ bằng soft delete. Checkout lấy lại lựa chọn qua API. |
| BUY-10.04 | Đổi mật khẩu cần xác thực lại với mật khẩu hiện tại. Ghi lựa chọn đồng thuận, thời điểm do server tạo và ID nội dung có phiên bản. Thu hồi đồng thuận đồng thời tắt ưu đãi. |
| BUY-10.05 | Lưu độc lập đơn hàng/ưu đãi theo kênh email/trong ứng dụng. Hàm `enab.can_send_account_notification` kiểm tra lựa chọn hiện hành, tài khoản còn hoạt động và đồng thuận đúng phiên bản trước mỗi lần gửi. Bảo mật thiết yếu được xử lý riêng. |
| BUY-10.06, BUY-16.01 | Cỡ chữ, tương phản, giảm chuyển động và đặt lại. Lưu trong preferences của từng tài khoản. Áp dụng tại shell dùng chung Marketplace/Seller Hub. Đăng xuất/đổi người dùng đặt lại trước khi áp dụng cấu hình của người mới. |
| BUY-16.02 | Trạng thái tải, danh sách rỗng, yêu cầu đăng nhập, lỗi quyền, lỗi kết nối, thử lại; chặn gửi lặp và giữ dữ liệu nhập khi lưu lỗi. |

## API và quyền

Mọi route `/account` dùng cùng auth guard với `/auth/me`. Không nhận user ID từ trình duyệt. NestJS lấy actor từ token đã được `getUser` xác minh, kiểm tra session và tài khoản còn hoạt động. Mọi câu lệnh sửa dữ liệu dùng parameter và điều kiện chủ sở hữu. Zod strict từ chối trường thừa, UUID sai, số điện thoại sai, lựa chọn ngoài danh sách và tùy chọn thông báo trùng.

| Method | Route | Chức năng |
| --- | --- | --- |
| GET | `/account` | Hồ sơ, địa chỉ, phương thức, lựa chọn, đồng thuận đang hiệu lực |
| PATCH | `/account/profile` | Tên hiển thị |
| POST | `/account/email` | Yêu cầu thay email sau xác thực lại |
| POST | `/account/password` | Đổi mật khẩu sau xác thực lại |
| POST | `/account/addresses` | Thêm địa chỉ |
| PATCH, DELETE | `/account/addresses/:id` | Sửa/xóa địa chỉ của mình |
| PATCH | `/account/payment` | Phương thức ưu tiên |
| PATCH, DELETE | `/account/payment/:id` | Chọn/gỡ phương thức đã được đối tác token hóa |
| PATCH | `/account/preferences` | Trợ năng |
| POST | `/account/consent` | Quyết định theo phiên bản nội dung |
| PATCH | `/account/notifications` | Tùy chọn đủ 4 cặp loại/kênh |

Áp dụng `enab_GD1_v2.1/account_features.sql` bằng chủ schema. Runtime `enab_app` chỉ nhận quyền cần thiết trên bảng/cột. Không cấp schema nghiệp vụ cho `anon` hoặc `authenticated`. Hàm `can_send_account_notification` không phải SECURITY DEFINER. Đã áp dụng migration trên project Supabase hiện tại cùng cập nhật hàm đồng bộ email đã xác minh trong `auth_access.sql`.

## Thiết lập Auth đã kiểm tra trên dashboard

Ngày 17/12/2026, SMTP Gmail đang bật. Xác nhận email và xác nhận cả hai địa chỉ khi đổi email đang bật. Đã lưu minimum password length 12 và Require current password when updating. Chế độ recovery thực sự được Supabase miễn yêu cầu mật khẩu cũ. Xem [cấu hình Auth chính thức](https://supabase.com/docs/guides/local-development/cli/config#auth.email.require_current_password).

Email reset đã có `{{ .Token }}` và `{{ .ConfirmationURL }}`. OTP dài 8 chữ số, hạn 3600 giây theo dashboard. Chưa thực hiện gửi/nhận email và đổi mật khẩu thật của người dùng trong lần kiểm thử này. Bước nhập mật khẩu cần chủ tài khoản tự thao tác.

## Kiểm chứng

Từ thư mục gốc sau khi cài dependencies và build shared:

```powershell
node packages/shared/node_modules/typescript/bin/tsc -p packages/shared/tsconfig.json
node apps/api/node_modules/typescript/bin/tsc -p apps/api/tsconfig.json
node apps/api/node_modules/tsx/dist/cli.mjs --tsconfig apps/api/tsconfig.json apps/api/scripts/account-database.test.ts
node apps/api/node_modules/tsx/dist/cli.mjs --test apps/web/lib/auth/recovery.test.ts apps/api/scripts/session-policy.test.ts
# Khi API local đang chạy
node apps/api/node_modules/tsx/dist/cli.mjs --tsconfig apps/api/tsconfig.json apps/api/scripts/account-http.test.ts
```

SQL integration test bắt buộc đích `127.0.0.1:55432/enab_local`, dùng dữ liệu ngẫu nhiên trong transaction và rollback toàn bộ. Controller chạy với quyền `enab_app`; kiểm tra validation, sửa/xóa chéo tài khoản, mặc định địa chỉ, phương thức đã che/gỡ, cách ly hồ sơ/trợ năng, tắt ưu đãi, lịch sử/phiên bản đồng thuận. Không tạo Auth user hoặc mật khẩu demo.

Đã kiểm tra HTTP 13 route tài khoản trả 401 khi thiếu token và từ chối token giả. Build web production đạt. Trình duyệt thật đã kiểm tra mã recovery sai bị từ chối, giữ input sau lỗi và kết hợp/đặt lại trợ năng. Các kiểm thử này chưa thay thế vòng kiểm thử nhận email và đổi mật khẩu thật.

## Giới hạn tích hợp còn lại

- Chưa tích hợp cổng thanh toán và tạo phương thức liên kết mới. `PAYMENT_ONLINE_ENABLED` mặc định false; chỉ bật sau khi có cổng thật. Luồng đặt đơn/thanh toán hiện có vẫn là bản trải nghiệm, chưa trở thành API thương mại hoàn chỉnh qua thay đổi này.
- Chưa có worker gửi ưu đãi/đơn hàng trong API hiện tại. Khi thêm worker, phải gọi `can_send_account_notification` ngay trước mỗi lần gửi, kể cả tác vụ xếp hàng trước khi người dùng tắt. Không lưu kết quả cho phép gửi lâu dài. Thông báo Auth do Supabase gửi theo thiết lập bảo mật riêng.
- Code frontend/API đang ở workspace của branch `nguyen-quan`. Chưa push/deploy. Vercel cần code mới và backend HTTPS có `NEXT_PUBLIC_API_BASE` đúng trước khi nghiệm thu production.
- Cảnh báo Supabase về leaked password protection còn tồn tại; dashboard ghi tính năng này cần Pro. Không nâng gói trong công việc này.
