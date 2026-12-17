# Đăng nhập và đăng ký

Project Supabase đã được kết nối. Trạng thái cấu hình cloud và các bước còn lại được ghi trong [Supabase connection](../../../../enab_GD1_v2.1/SUPABASE_CONNECTION.md). Các bước bên dưới dùng để tái lập cấu hình hoặc thiết lập môi trường mới.

Luồng tài khoản dùng Supabase Auth, SDK JavaScript, Next.js và NestJS. PostgreSQL nghiệp vụ hiện kết nối Supabase qua TLS; database local được giữ riêng cho kiểm thử. Supabase giữ mật khẩu, xác minh email và phiên. NestJS gọi `getUser(token)` tới Auth server trước khi liên kết tài khoản vào `enab.account` và `account_identity`. Không tự ghép tài khoản bằng email, không tự cấp quyền shop hoặc quản trị.

## Cấu hình Supabase lần đầu

1. Mở https://supabase.com/dashboard, đăng nhập và tạo project cho môi trường phát triển. Việc này cần tài khoản của chủ dự án.
2. Trong Authentication, bật Email/password và xác nhận email. Trong URL Configuration, đặt Site URL là `http://localhost:3000` và cho phép redirect `http://localhost:3000/account?view=signin` cùng `http://localhost:3000/account?view=reset`.
3. Trong phần API Keys của project, lấy Project URL và publishable key hoặc anon key. Các giá trị này không phải service_role key.
4. Điền `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` vào `apps/web/.env.local`. Điền cùng giá trị vào `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` trong `apps/api/.env`. Dùng DATABASE_URL của môi trường backend đích và TLS cho kết nối cloud.
5. Chạy `pnpm --filter @enab/api db:auth` bằng tài khoản quản lý schema. Local đã được áp dụng script này. Nó thêm hàm liên kết danh tính và quyền backend, không thêm bảng.
6. Khởi động lại API và frontend. Cấu hình SMTP trước khi thử gửi email tới người dùng ngoài nhóm dự án, theo cấu hình cho phép của Supabase project.

## Hành vi

- Đăng ký thu tên, email, mật khẩu và xác nhận mật khẩu. Mật khẩu mới tối thiểu 12 ký tự. Có thể dán và dùng trình quản lý mật khẩu.
- Email chưa xác minh không được tạo hồ sơ nghiệp vụ. Sau khi xác minh và đăng nhập, API trả hồ sơ từ PostgreSQL. Gửi lại cùng danh tính không tạo hồ sơ mới.
- Khôi phục gửi liên kết và OTP trong email. Có thể nhập/dán mã tại `/account?view=reset`, khôi phục trạng thái khi tải lại và đăng nhập lại sau khi đặt mật khẩu mới. Supabase kiểm tra mã sai/hết hạn/đã dùng.
- Supabase SDK giữ phiên trong localStorage và tự làm mới token để mở lại trình duyệt vẫn sử dụng được. Phiên sessionStorage cũ được chuyển sang localStorage. Backend giới hạn thời gian sử dụng tại enab là 168 giờ từ auth.sessions.created_at. Làm mới token không kéo dài mốc này. Trình duyệt gửi Bearer token qua API, không gửi email để làm bằng chứng danh tính.
- Đăng xuất yêu cầu Supabase hủy phiên, xóa dữ liệu riêng trong bộ nhớ giao diện và browser cache nghiệp vụ. Phiên email demo cũ bị xóa khi mở giao diện.
- Seller Hub chỉ mở shop do API trả về từ quan hệ sở hữu trong PostgreSQL. Không có email mẫu để tự nhận quyền bán. Trang quản trị không cho tự chọn vai trò trong trình duyệt.
- Khi chưa cấu hình Auth, form thông báo chưa khả dụng và khóa nút gửi. Không tự tạo tài khoản local hoặc chuyển về xác thực demo.

## Kiểm thử

Chạy `node apps/api/node_modules/tsx/dist/cli.mjs apps/api/scripts/auth-verify.ts` từ thư mục gốc để kiểm tra liên kết danh tính, trùng email, khóa tài khoản và không tự cấp role. Kiểm tra TypeScript và build frontend trước khi chạy trình duyệt.

Khi có project thật, thử đăng ký, xác nhận email, sai mật khẩu, đăng nhập đúng, tải lại trang, khôi phục, đăng xuất và mở lại trang riêng. Kiểm tra /auth/me từ chối thiếu token và token giả. Chưa thể nghiệm thu gửi email và xác thực thật trước khi cấu hình project.

Các chức năng đơn hàng, thanh toán và hồ sơ Seller ngoài xác thực vẫn cần API nghiệp vụ riêng. Tài khoản không còn quyền demo, nhưng điều đó không có nghĩa toàn bộ dữ liệu thương mại trong bản mẫu đã được chuyển sang database. Các công cụ QA tạo phiên demo cũ không còn phù hợp.

Tham khảo [Supabase password authentication](https://supabase.com/docs/guides/auth/passwords) và [xác minh người dùng trên server](https://supabase.com/docs/reference/javascript/auth-getuser).

Chi tiết các mục hồ sơ, địa chỉ, phương thức thanh toán, đồng thuận, thông báo, trợ năng và phạm vi kiểm thử hiện tại tại [Tài khoản giai đoạn 1](../../../api/PHASE1_ACCOUNT.md).
