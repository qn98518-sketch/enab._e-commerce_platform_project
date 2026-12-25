# Bộ local đã ngừng dùng

Các file .txt tại đây là bản lưu lịch sử, không được build, import hoặc thực thi. Chúng gồm bootstrap PostgreSQL, compose, entrypoint local-token và kiểm thử kết nối database local của hai branch trước khi hợp nhất.

Không chạy lại fixture/seed này trên Supabase đang dùng. Kết quả integration lịch sử trong báo cáo ngày 17–18/12 không phải integration cloud mới. Nguồn dữ liệu hoạt động hiện tại chỉ là Supabase cùng project Auth; hai connector legacy trong source ném lỗi ngay, không tạo pool.

Hướng dẫn hiện hành: [README](../../README.md). Dữ liệu cluster cũ không bị xóa; project không khởi động hoặc kết nối chúng.
