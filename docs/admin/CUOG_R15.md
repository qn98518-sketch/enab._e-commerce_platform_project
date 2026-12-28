# Kiểm tra Admin Portal ngày 28/12/2026

## Phạm vi tích hợp

Đối chiếu `origin/Cuog@adbe091` với `aa61644` và các sửa đổi đang có trên `codex/test-merge-minh-quan`. Giữ cổng `/admin`, liên kết cũ `/admin/portal#orders`, phiên Supabase, proxy Next và API Nest. Không đưa máy chủ demo, mã vào vai, dữ liệu mẫu hay trang người bán cục bộ vào ứng dụng.

| Khu vực | Điều đã kiểm tra |
| --- | --- |
| Tài khoản, quyền, nhật ký | Tải lại quyền khi phiên thay đổi, ẩn xuất CSV ở ma trận quyền, chỉ trả cặp trạng thái hợp lệ trong lịch sử khóa và mở khóa |
| Người bán và danh mục | Đối chiếu phiên bản hồ sơ, số minh chứng, sửa danh mục theo quyền và phiên bản, giữ lựa chọn không yêu cầu minh chứng |
| B2B | Hiển thị bốn điều kiện đánh giá và số liệu cung ứng. API danh sách loại thông tin người đánh giá và khóa gửi lại |
| Giao hàng, tài chính | Thời hạn, bàn giao, khiếu nại và khoản hoàn. Kiểm tra giao dịch hỏng, chênh lệch số tiền hoặc tiền tệ theo đơn |
| CMS, Academy, Community | Xem trước văn bản đang nhập và ảnh đã lưu, ngưỡng điểm và số học phần còn thiếu, kiểm tra phiên bản khi mở khóa |
| Hỗ trợ, báo cáo | Chặn khóa đội còn lịch, đối chiếu hiệu lực đồng thuận theo ngày Việt Nam, tìm luồng theo nhóm và mã yêu cầu |
| Giao diện | Màu trạng thái, nút, ô chọn, bảng, thẻ, menu, bàn phím và giảm chuyển động của hệ điều hành hoặc trang web |

## Kiểm tra lại

Chạy trong thư mục gốc của dự án, dùng các phụ thuộc đã cài. Kịch bản PostgreSQL dùng PGlite 0.3.14 trong bộ nhớ. Nếu cài ngoài dự án, đặt `NODE_PATH` trỏ tới thư mục `node_modules` chứa PGlite.

```powershell
pnpm --filter @enab/api test:admin
pnpm --filter @enab/api test:admin:postgres
pnpm --filter @enab/api check
pnpm --filter web build
pnpm --filter web start -H 127.0.0.1 -p 3047
```

Mở một cửa sổ PowerShell khác ở thư mục gốc để chạy Chrome với phiên và dữ liệu giả lập.

```powershell
$env:ADMIN_ALL_SCREENS = '1'
node scripts/admin-cuong-ui.mjs
```

## Kết quả và giới hạn

- Chrome đã mở đủ 150 màn thuộc 11 nhóm với phiên và API giả lập, kiểm tra tiêu đề, đường dẫn API và chiều rộng 390 px cùng 1440 px. Đã mở hộp chi tiết của 104 màn dạng bảng. Cả 59 hướng dẫn đều có liên kết đích hợp lệ. Menu, tìm kiếm và phím Escape được thử thêm ở 320 px. Kiểm tra giảm chuyển động theo hệ điều hành và tùy chọn của web đều đạt.
- PostgreSQL trong bộ nhớ đã qua các ca sửa danh mục, gửi lại, từ chối phiên bản cũ, lọc nhật ký, chênh lệch thanh toán, ngưỡng chứng nhận, khóa đội đang có lịch, quyền Community, cam kết B2B và rút đồng thuận. Các giao dịch thử đã được hoàn tác.
- Đạt 86 kiểm thử Admin và 93 kiểm thử liên quan tới Academy, tài khoản người bán, đơn hàng, giao nhận, công cụ người bán và proxy. Kiểm tra kiểu API, bản dựng web và quét 74 tài nguyên trình duyệt đều thành công.
- `apps/api/scripts/admin-read-models-readonly.ts` xác nhận 109 truy vấn bảng và 19 hàng đợi bằng giao dịch chỉ đọc với `LIMIT 0`. Hai cột trạng thái trong nhật ký được API tính từ trường nguồn. Phép kiểm tra xác nhận cấu trúc truy vấn và quyền trên cột, không xác nhận số liệu thực tế của từng tài khoản.
- Không chạy migration hay ghi giao dịch trên hệ thống thật. Bộ kiểm thử này không thay thế nghiệm thu 214 yêu cầu với người dùng theo vai trò. Tám màn thử dùng dữ liệu riêng và trang tra cứu 59 luồng chỉ hỗ trợ đối chiếu liên kết.
