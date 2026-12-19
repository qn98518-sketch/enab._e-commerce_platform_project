# Đọc trước khi tích hợp backend enab. • Giai đoạn 1

**Phụ trách: Cường · Nhánh `Cuog` · PostgreSQL cục bộ `2.1-cuog.2`**

Backend hỗ trợ người bán quản lý bản nháp, ủy quyền, đặt lịch hỗ trợ, xử lý đơn, trao đổi với khách, theo dõi hoàn tiền, đối soát và quản lý hoạt động kinh doanh. Phần A và B đã được Cường kiểm thử thủ công. Các phần C–G còn cần nhóm kiểm tra trên giao diện. Thanh toán, vận chuyển và đặt lịch với đối tác đang được mô phỏng.

## Chọn tài liệu theo công việc

| Bạn cần làm gì? | Đọc theo thứ tự |
| --- | --- |
| Hiểu nhanh Cường đã làm gì | [Bài trình bày tiếng Việt](presentation-guide.vi.md) → [Bàn giao và việc còn mở](handoff.md) |
| Trưởng nhóm rà soát tiến độ | [Bàn giao](handoff.md) → [Mã yêu cầu và trạng thái](requirements-tracker.md) → [Phiên bản cơ sở dữ liệu](../backend/database.md) |
| Frontend kết nối API | [Cài đặt và ví dụ TypeScript](../frontend/README.md) → [Danh sách API](../frontend/routes.md) → [Đặt lịch hỗ trợ](../backend/assistance.md) |
| Kiểm thử trên máy cá nhân | [Cài đặt](../frontend/README.md) → [Demo cấp quyền](presentation-guide.vi.md) → [Kiểm thử B23–B25](../backend/assistance.md) → [Danh sách kiểm tra liên chức năng](handoff.md) |

## Danh mục tài liệu hiện hành

| Tệp | Dùng để làm gì? |
| --- | --- |
| [presentation-guide.vi.md](presentation-guide.vi.md) | Lời trình bày, sơ đồ, demo PowerShell, hỏi đáp và bảng thuật ngữ Anh–Việt. |
| [presentation-guide.md](presentation-guide.md) | Bản trình bày tiếng Anh. |
| [handoff.md](handoff.md) | Kết quả kiểm thử, các quyết định cần thống nhất và phạm vi còn lại. |
| [requirements-tracker.md](requirements-tracker.md) | Đối chiếu từng nhóm yêu cầu với mức ưu tiên và tiến độ. |
| [docs/frontend/README.md](../frontend/README.md) | Chạy dự án, tạo tài khoản mẫu, gọi API và xử lý các điểm khác biệt giữa dữ liệu giao diện và máy chủ. |
| [routes.md](../frontend/routes.md) | Tra cứu phương thức HTTP và đường dẫn. Xem chi tiết trường dữ liệu trong [Swagger trên máy đang chạy API](http://127.0.0.1:3100/docs). |
| [assistance.md](../backend/assistance.md) | Kiểm thử SEL-09.03 với lịch, phí mẫu, trường hợp hết chỗ và hủy yêu cầu. |
| [docs/backend/database.md](../backend/database.md) | Tạo và cập nhật cơ sở dữ liệu dùng chung, cấp lại phiên một giờ, kiểm tra quá trình nâng cấp. |
| [README.md ở thư mục gốc](../../README.md) | Điểm bắt đầu của kho mã và cách chạy riêng giao diện mẫu. |

## Ba lưu ý trước khi chạy

1. Dùng Node 22 cho API. Chạy `shared:start` để dùng lược đồ chung. `shared:demo` tạo shop mới, còn `shared:refresh` cấp phiên mới cho shop đã có. Không gửi tệp môi trường, mã phiên, mã mời hay bản sao cơ sở dữ liệu qua nhóm chat.
2. Giao diện mẫu vẫn có phần dùng bộ nhớ trình duyệt. Màn hình seller cũ cần điều chỉnh cách đọc `profit` và `promotions.items`. Xem [ghi chú cho frontend](../frontend/README.md#existing-client-gaps) trước khi báo lỗi dữ liệu.
3. Khi báo lỗi, ghi lại nhánh hoặc mã commit, vai trò đang dùng, đường dẫn API, kết quả mong đợi, kết quả thực tế và `X-Request-Id`. Che thông tin riêng tư trong ảnh chụp.

## Tài liệu cũ để tra cứu khi cần

[README backend cũ](../backend/README.md) và các ghi chú [B](../backend/phase-b.md), [C](../backend/phase-c.md), [D](../backend/phase-d.md), [E](../backend/phase-e.md), [F](../backend/phase-f.md), [G](../backend/phase-g.md) mô tả các mốc phát triển trước khi tích hợp đầy đủ lược đồ chung. Một số lệnh, tên trường, trạng thái và số lượng kiểm thử đã thay đổi. Khi cài đặt hoặc tích hợp, ưu tiên các tài liệu hiện hành ở trên.
