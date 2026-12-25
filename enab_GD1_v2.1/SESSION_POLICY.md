# Thời hạn đăng nhập 7 ngày

Ứng dụng lưu phiên Supabase vào localStorage để duy trì đăng nhập khi đóng và mở lại trình duyệt. Phiên được lưu trong sessionStorage trước đây được chuyển khi đọc lần đầu. Đây là cấu hình browser storage, chưa dùng cookie HttpOnly.

Mỗi lần xác minh tài khoản, NestJS gọi Supabase getUser trước. Sau khi token đã được xác minh, backend đọc session_id và sub rồi tra auth.sessions bằng hàm enab.auth_session_deadline. Session phải tồn tại, thuộc đúng người dùng và chưa hết hạn. Mốc tối đa là created_at cộng 168 giờ, hoặc not_after sớm hơn nếu Supabase đã đặt. Không dùng thời điểm token được làm mới hoặc thời gian do trình duyệt gửi lên để kéo dài phiên.

Sau hạn, API trả 401. Frontend xóa trạng thái tài khoản, đăng xuất phiên hiện tại và chuyển tới trang đăng nhập. Khi người dùng đăng nhập lại bằng mật khẩu, Supabase cấp phiên mới. Một mốc 7 ngày mới bắt đầu từ phiên đó.

Mốc này giới hạn quyền sử dụng API enab, không thay đổi thời hạn refresh token ở chính dịch vụ Supabase. Schema enab vẫn chặn truy cập Data API từ anon/authenticated. Hiện API riêng tư là /auth/me. Khi thêm các API riêng tư khác, phải dùng cùng bước xác minh token và chính sách thời hạn trước khi đọc hoặc ghi dữ liệu.

Hàm SQL nằm trong auth_session_lifetime.sql. Đã áp dụng trên project Supabase hiện tại. Không cần thêm bảng hoặc nâng cấp gói để thực hiện giới hạn tại backend. Các thiết lập session lifetime trực tiếp trong Supabase là tính năng riêng theo gói dịch vụ.

Kiểm thử bao gồm phiên còn hạn, đúng biên 168 giờ, quá hạn, sai người dùng, not_after sớm hơn và phiên đã bị thu hồi. Kiểm thử SQL dùng database local và ROLLBACK, không sửa ngày tạo của phiên người dùng thật. Kiểm thử TypeScript dùng thời gian mô phỏng, không cần chờ thực tế 7 ngày.

Giữ đăng nhập qua lần đóng/mở trình duyệt phụ thuộc browser còn lưu localStorage. Xóa dữ liệu website, duyệt riêng tư, đăng xuất hoặc thu hồi phiên có thể yêu cầu đăng nhập sớm hơn 7 ngày. Trạng thái hết hạn được kiểm tra lại khi mở hoặc quay lại tab, ngoài bộ hẹn giờ giao diện.
