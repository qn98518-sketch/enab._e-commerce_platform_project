# Xử lý liên kết nhắn tin tới gian hàng của chính mình

Đây là snapshot kiểm thử trước phát hành, được đưa vào cùng commit với bản sửa trên branch `codex/test-merge-minh-quan`, base `909807bac4da6bcbb7c9ae7c62ce18fa99505eab`. Deployment sau đó phải được đối chiếu bằng commit/alias; kết quả local bên dưới không tự chứng minh đã lên Vercel. Các báo cáo audit có sẵn được giữ nguyên.

## Nguyên nhân

API trước đây gộp shop không tồn tại, không active và shop thuộc người đang đăng nhập vào một lỗi 400: “Gian hàng không phù hợp để bắt đầu trao đổi.” UI đưa mọi lỗi vào banner đỏ với nút Thử lại, dù thử lại không thể thay đổi quyền sở hữu.

Đối chiếu Supabase: gian hàng mẫu vẫn active, có 6 SKU công khai và thuộc tài khoản chủ mẫu người dùng đã chọn trước đó. Không suy ra tài khoản đang đăng nhập chỉ từ ảnh; trường hợp ảnh phù hợp với điều kiện API chặn tự nhắn.

## Thay đổi

- API tiếp tục cấm tạo hội thoại với chính shop của mình, trả 403 và mã `INBOX_OWN_SHOP`; shop không khả dụng trả 404 và mã `INBOX_SHOP_UNAVAILABLE`, không tiết lộ chủ sở hữu.
- Hai mã lỗi được định nghĩa trong contract dùng chung. Client chỉ chấp nhận mã thuộc enum và xử lý cùng HTTP status tương ứng.
- UI dựa trên danh sách shop từ tài khoản đã được server xác minh để tránh POST tự nhắn ngay từ đầu. API vẫn là nơi kiểm tra quyền cuối cùng.
- Dùng EmptyState chung: “Đây là gian hàng của bạn”, nút “Mở hộp thư” và “Khám phá gian hàng”. Shop không khả dụng có nội dung riêng. Không gán hai trường hợp này thành lỗi kết nối hoặc đăng xuất người dùng.
- Lỗi tạm thời vẫn có Thử lại. Đổi URL hoặc chuyển sang thông báo trong lúc đang mở hội thoại sẽ reset trạng thái loading, bỏ kết quả request cũ khi đã rời ngữ cảnh.
- Không đổi DB schema, seed, quyền, tài khoản, cấu hình Auth hay bảo vệ Vercel. Không xử lý các phát hiện khác của báo cáo audit trong thay đổi này.

## Bằng chứng kiểm thử

- 20 test unit/contract/Auth/BFF/session đều qua, gồm ba test mới cho tự nhắn, shop không khả dụng và khách độc lập mở hội thoại.
- Typecheck API qua; production build Next.js và TypeScript web qua; quét 28 browser assets không thấy credential markers.
- `scripts/inbox-ui.mjs`: Chrome headless, profile tạm, localhost, Auth/API giả lập. Qua các ca chủ shop không POST/không có nút retry vô ích, API từ chối tự nhắn, shop không khả dụng, retry khi lỗi 503, bỏ loading sau khi hủy ngữ cảnh; guest, empty state, giữ draft/idempotency khi gửi lại, mobile 390px và chữ 200% đều qua. Lần chạy đầu cần giới hạn assertion vào banner `.pt-cloud-error` thay vì live-region alert của framework; không đổi logic ứng dụng để làm test qua.
- `apps/api/scripts/inbox-cloud.test.ts`: runtime role kết nối Supabase thật; toàn bộ thao tác nằm trong một outer transaction luôn rollback. Qua chặn tự nhắn/shop thiếu, khách độc lập mở và gửi, chủ shop trả lời, thông báo, con trỏ đọc, idempotency, opt-out và từ chối truy cập chéo.
- Query sau test xác nhận không còn message fixture có dấu rollback và không có conversation buyer là owner của shop. Không đọc/xuất nội dung tin nhắn thật, không xóa dữ liệu người dùng khi số liệu tổng thay đổi.
- `git diff --check` qua. Chưa UAT lại phiên người dùng thật trên Vercel vì chưa triển khai bản sửa.

## CSS homepage đi cùng bản phát hành

Quy tắc margin dành cho mũi tên được giới hạn vào SVG con trực tiếp của thẻ, tránh đẩy icon bên trong ô nền. Thẻ khám phá dùng grid ba cột icon/nội dung/mũi tên, tiêu đề thẳng hàng; selector riêng giữ padding/viền trước override mobile. Kiểm tra bản production local ở bảy chiều rộng 320–1637px, chữ 100% và 200%: icon đúng tâm, cột không chồng lấn, tiêu đề/cao thẻ cùng hàng bằng nhau, không tràn ngang. Build/typecheck web, formatting CSS và quét 28 browser assets đều qua. Không thay đổi dependency hoặc nội dung/liên kết của thẻ.

Khi được giao phát hành: commit/push đúng branch test, deploy cả API test và web Preview, giữ nguyên Require Log In của API và cơ chế BFF OIDC; kiểm tra lại alias, health, guest/owner/buyer và trường hợp lỗi tạm thời. Không promote frontend production hoặc thay bảo vệ để sửa thông báo UI.
