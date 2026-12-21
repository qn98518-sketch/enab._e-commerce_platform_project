# Tích hợp chọn lọc Cuog — kiểm chứng trước phát hành

Nguồn Cuog@a86ba39; phạm vi 28 FR + 9 NFR của Cường theo DOCX SHA256 a9d8c7f7570b96b4efc1e494ece4b40d690360ed16d20a09720034996b5317ca. Không merge nguyên nhánh, giữ giao diện chung hiện hành. Chi tiết và ma trận tại [cuong-integration](../docs/phase1/cuong-integration.md).

Đã áp dụng 6 migration Supabase, quyền finance.review 30 ngày theo phê duyệt, không thêm admin/tài khoản/tiền/nhà cung cấp mẫu. API/web build đạt; 123 unit/API/BFF, 14 tập trung, 41 seller-tools rollback, 41 parcel rollback, 39 workspace rollback; 10 nhóm UI fixture, 15 HTTP local thật. Tất cả fixture database rollback. Chưa chạy UAT browser đăng nhập thật trên bản Production mới.

Đã sửa các lỗi tìm thấy khi tích hợp: payload retry khác nội dung, self-review sau hỗ trợ nháp, guard owner-review, ảnh helper/private evidence, gửi chứng từ khi gần quota, SKU view không có code/stock, timestamp shipment_event bắt buộc, correlation policy chứng từ hỗ trợ, modal hiện khi chưa mở, toggle đơn giản phản hồi chậm, chi tiết đơn bị giữ dữ liệu cũ, tìm chọn đơn tài chính bằng mã nghiệp vụ.

Giới hạn: booking hỗ trợ/lấy hàng chưa mở khi không có đối tác thật; không gọi chuyển tiền ngân hàng; thu COD đủ toàn đơn. Không tuyên bố chứng nhận WCAG/pentest. Cảnh báo Supabase cũ về leaked-password protection vẫn còn, không thay gói/cấu hình bảo vệ.

Deployment/commit/snapshot và smoke Production: ĐANG CHỜ, cập nhật sau khi deployment READY.
