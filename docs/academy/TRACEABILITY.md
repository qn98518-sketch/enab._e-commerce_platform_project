# Đối chiếu chức năng Academy

Nguồn Excel: sheet `Danh sách chức năng`, ACA-001…ACA-064 (hàng 9–72). Đây là đối chiếu mã hiện tại, không phải biên bản nghiệm thu đủ 64 mục. Prototype có cả mục đề xuất; không coi nó là lệnh cấp quyền hoặc chính sách đã chốt.

| Mã | Chức năng | Trạng thái/giới hạn |
|---|---|---|
| ACA-001 | Hiển thị trang chủ Academy | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-002 | Hiển thị danh mục kỹ năng đào tạo | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-003 | Hiển thị khóa học nổi bật và đề xuất | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-004 | Hiển thị khóa học đang học | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-005 | Hiển thị workshop sắp diễn ra | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-006 | Hiển thị danh sách tất cả khóa học | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-007 | Tìm kiếm khóa học | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-008 | Lọc khóa học theo chủ đề và trình độ | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-009 | Sắp xếp khóa học | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-010 | Xem chi tiết khóa học | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-011 | Xem thông tin giảng viên | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-012 | Xem chương trình và nội dung khóa học | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-013 | Đăng ký tham gia khóa học | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-014 | Kiểm tra điều kiện tham gia khóa học | Có kiểm tài khoản hoạt động; chính sách phân biệt đối tượng/khóa cụ thể cần chốt nếu hạn chế Seller. |
| ACA-015 | Xem danh sách khóa học của tôi | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-016 | Lọc khóa học đang học và đã hoàn thành | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-017 | Tiếp tục khóa học đang học | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-018 | Xem video bài học | Có iframe Drive chuẩn/native video; nguồn đầu đã phát thật trên Chrome. Chưa xác nhận toàn bộ37 video hoặc iframe trên web bằng JWT thật. |
| ACA-019 | Điều khiển trình phát video | Điều khiển thật do player cung cấp; Drive phụ thuộc nhà cung cấp. |
| ACA-020 | Bật/tắt phụ đề video | Có track VTT/native player; chưa được cung cấp phụ đề thật cho 37 video. |
| ACA-021 | Điều chỉnh tốc độ phát video | Native video có tốc độ; Drive dùng điều khiển của nhà cung cấp, không giả nút điều khiển iframe. |
| ACA-022 | Xem bài học dạng văn bản | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-023 | Xem và tải tài liệu học tập | Có mở tài liệu nguồn; thư mục hiện chỉ có video, chưa có PDF/tài liệu kèm. |
| ACA-024 | Điều hướng giữa các bài học | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-025 | Tạo và chỉnh sửa ghi chú cá nhân | Có API/RLS và UX ghi chú; Supabase runtime đã kiểm own-only, retry/stale/cross-account; fixtures rollback. |
| ACA-026 | Đánh dấu hoàn thành bài học | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-027 | Làm bài thực hành trắc nghiệm | Có form quiz, key riêng theo phiên bản và chấm điểm máy chủ; Supabase runtime grading/retry đã đạt. |
| ACA-028 | Làm bài thực hành tự luận | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-029 | Nộp bài thực hành | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-030 | Xem kết quả và phản hồi bài thực hành | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-031 | Lưu tiến độ học tập | Có tiến độ bắt buộc và notes/vị trí native video; không đọc được thời gian trong iframe Drive. |
| ACA-032 | Xem tỷ lệ hoàn thành từng khóa học | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-033 | Xem kết quả học tập cá nhân | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-034 | Xem danh sách buổi học và workshop | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-035 | Xem chi tiết buổi học | Có thông tin chi tiết trên thẻ workshop; chưa có trang detail riêng cho workshop đã kết thúc. |
| ACA-036 | Đăng ký tham gia workshop | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-037 | Hủy đăng ký workshop | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-038 | Quản lý lịch học cá nhân | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-039 | Tham gia buổi học trực tuyến | Chỉ mở join URL do vận hành cấu hình cho đăng ký hợp lệ; không tạo phòng/video provider giả. |
| ACA-040 | Nhận thông báo nhắc lịch học | Chưa có scheduler nhắc lịch; chưa chốt giờ/kênh gửi, không phát thông báo giả. |
| ACA-041 | Xem tài liệu và nội dung workshop | Chưa có tài liệu workshop thật được cung cấp. |
| ACA-042 | Gửi yêu cầu hỗ trợ chuyên gia | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-043 | Lựa chọn chuyên môn và hình thức hỗ trợ | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-044 | Kết nối Mentor trong Community | Có danh sách mentor được duyệt và yêu cầu thật; chưa thay toàn bộ UI Community demo. |
| ACA-045 | Theo dõi yêu cầu và phản hồi hỗ trợ | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-046 | Kết nối nhóm thảo luận trong Community | Chưa nối nhóm thảo luận Community thật theo từng khóa. |
| ACA-047 | Liên kết bài học với Seller Hub để thực hành | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-048 | Quản lý tổng quan Academy | Admin Academy có quản lý nội dung; dashboard thống kê chuyên biệt còn pending trong phạm vi Admin V1.3. |
| ACA-049 | Quản lý danh mục khóa học | Có category theo khóa và lọc động; màn quản lý taxonomy/lộ trình độc lập chưa triển khai. |
| ACA-050 | Quản lý thông tin giảng viên | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-051 | Tạo khóa học | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-052 | Chỉnh sửa khóa học | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-053 | Lưu nháp, xuất bản và ẩn khóa học | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-054 | Quản lý chương trình và bài học | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-055 | Quản lý video và phụ đề | Có nguồn video, transcript/URL VTT và cờ pending rõ ràng theo quyết định user; đã thử video nguồn đầu. Bản chữ/phụ đề thật của37 video chưa được cung cấp. |
| ACA-056 | Quản lý tài liệu học tập | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-057 | Quản lý câu hỏi và đáp án | Có form biên soạn và key riêng theo phiên bản; QA Admin + Supabase runtime đã đạt. |
| ACA-058 | Quản lý và chấm bài thực hành | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-059 | Quản lý học viên đăng ký | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-060 | Theo dõi tiến độ và kết quả học viên | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-061 | Tạo và quản lý workshop | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-062 | Quản lý danh sách người đăng ký workshop | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-063 | Quản lý điểm danh workshop | Có mã nối API hiện tại; kiểm thử fixture hoặc kế thừa luồng Admin đã có, còn nghiệm thu runtime/browser theo vai trò. |
| ACA-064 | Báo cáo và thống kê hoạt động đào tạo | Báo cáo Academy chuyên biệt còn pending; không dùng số liệu mẫu. |
