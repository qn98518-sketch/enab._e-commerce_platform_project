# Supabase enab

Đã áp dụng migration `verification_task_assignment_scope`: thêm `claim.assigned_to`, index hàng đợi và permission `claim.assign` cho role admin. Browser vẫn không có USAGE schema `enab`. SQL nguồn: `verification_assignment.sql`; hướng dẫn/quyền: [PHASE1_VERIFICATION.md](../apps/api/PHASE1_VERIFICATION.md).

Phần mở rộng nhãn xác minh bổ sung một bảng bằng chứng riêng, nâng tổng số bảng lên 59 sau khi áp dụng `verification_features.sql`. Luồng API, quyền truy cập và đối chiếu FR được ghi tại [Nhãn hòa nhập và xác minh](../apps/api/PHASE1_VERIFICATION.md).

Đã kết nối project `qkafgpdhtqqwduoyojcx`, tên `qn98518-sketch's Project`, vùng eu-north-1, PostgreSQL 17.

## Đã thực hiện

- Cài schema 2.1 vào schema riêng `enab`, kiểm đếm 58 bảng và 538 cột.
- Tạo tài khoản backend `enab_app` riêng, không có quyền quản trị database hoặc vượt RLS. Cấp quyền đọc, DML trên bảng/cột cần thiết cho API tài khoản và hàm liên kết danh tính Auth; xem `account_features.sql`.
- Chặn role `anon` và `authenticated` truy cập schema nghiệp vụ trực tiếp.
- Áp dụng hàm liên kết Supabase Auth với `account` và `account_identity`.
- Đặt search_path cố định cho `enab.api_actor`, kiểm tra advisors không còn cảnh báo tại thời điểm thiết lập.
- Cập nhật URL và publishable key vào các file môi trường local. Đã thêm hai biến frontend Auth vào Production, Preview và Development của project Vercel `enab-e-commerce-platform`.
- Backend chạy trên máy dùng Session pooler của Supabase qua TLS có kiểm tra CA và hostname; endpoint đã xác nhận trong dashboard. Cấu hình `.env.local-postgres` đã bỏ khỏi worktree test. Connector từ chối database local, sai project và query override. Script local đã ngừng dùng; xem README hiện hành.

Các giá trị mật khẩu và CA nằm trong file môi trường được Git bỏ qua. Không sao chép nội dung các file này vào tài liệu hoặc commit. DATABASE_ADMIN_URL đã được bỏ khỏi cấu hình runtime cloud. Thay đổi schema cloud tiếp tục thực hiện qua công cụ Supabase/migration được kiểm tra.

## Còn cần hoàn tất

Đã đăng nhập dashboard và lưu Site URL cùng đủ 6 Redirect URLs bên dưới. Đã kiểm tra giao diện xác nhận cấu hình được lưu.

Site URL hiện là `https://enab-e-commerce-platform.vercel.app`. Các redirect local và production đã được lưu.

```text
http://localhost:3000/account?view=signin
http://localhost:3000/account?view=reset
https://enab-e-commerce-platform.vercel.app/account?view=signin
https://enab-e-commerce-platform.vercel.app/account?view=reset
https://enab-e-commerce-platform-hms-343f.vercel.app/account?view=signin
https://enab-e-commerce-platform-hms-343f.vercel.app/account?view=reset
```

Email/password đang bật, đăng ký được cho phép, xác nhận email đang bắt buộc. Custom SMTP Gmail hiện đang bật, cổng 465. Form đăng ký local đã mở với các trường tên, email, mật khẩu và xác nhận mật khẩu, nút gửi đã khả dụng. Chưa kiểm chứng email thực tế tới hộp thư hoặc vòng đời tài khoản người dùng. Người dùng cần tự nhập mật khẩu để kiểm thử tài khoản. Mẫu email khôi phục đã bổ sung OTP 8 chữ số bên cạnh liên kết; hạn 3600 giây. Chính sách mật khẩu mới tối thiểu 12 ký tự và yêu cầu mật khẩu hiện tại khi đổi thông thường đã được lưu.

Frontend trên Vercel còn cần bản code Auth được commit và triển khai, cùng `NEXT_PUBLIC_API_BASE` trỏ đến backend HTTPS đã triển khai. Hiện mới có backend local, nên chưa thể coi Auth production đã hoạt động xuyên suốt. Không đặt localhost vào cấu hình API production. Chưa tạo dịch vụ Render hoặc thay đổi kiến trúc backend trong bước kết nối Supabase này.

Database cloud chưa nhập sản phẩm hoặc tài khoản mẫu. API danh mục hiện trả danh sách rỗng. Không chạy local_seed.sql trên cloud để tạo dữ liệu như thể đó là dữ liệu thực.

Mã nguồn có thể khởi động local với `pnpm dev:api` và `pnpm dev` sau khi cài dependencies. Cần build lại frontend sau khi đổi các biến NEXT_PUBLIC_.
