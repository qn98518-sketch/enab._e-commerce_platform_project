# Buyer order filters — 22/12/2026 (local)

**Update bàn giao:** bản sửa đã phát hành c252e9b. Giới hạn chưa UAT lọc đơn đăng nhập đã được giải quyết bằng Production session thật (3 đơn, shipping0/cancelled3, EN-0/reload/clear). [Receipt trong repo](../docs/handover/releases/2026-12-22-c252e9b/verification.md). Bên dưới giữ lịch sử triển khai local.

> Phát hành toàn bộ thay đổi theo yêu cầu mới: commit chứa bản sửa phân trang Nhà cung cấp, tự lọc đơn mua và đăng nhập Seller Hub được push branch test và dùng để deploy Production. Trạng thái thực tế ghi tại `C:/Users/Admin/Downloads/enab/tools/business-suppliers-buyer-seller/release/verification.md`. Các dòng local/chưa commit/deploy bên dưới là lịch sử kiểm thử trước phát hành.

Yêu cầu: bỏ nút Tìm đơn/Tìm kiếm trên trang Đơn hàng của tôi; chọn trạng thái tự áp dụng.

- Form `BuyerOrderFilters` không có nút submit; select áp dụng ngay giá trị mới, giữ mã đơn đang nhập. Mã đơn vẫn tìm bằng Enter, có gợi ý trong placeholder.
- URL lọc mới chỉ chứa q/status, bỏ offset để về trang đầu. `/orders` dùng callback replaceFilters hiện có của Marketplace: thay URL + route client, không reload toàn bộ document. Các đường chi tiết/hậu mãi không thay đổi.
- Giữ nguyên ShoppingAccess và kiểm quyền API. Không thay schema, server logic, role hoặc dữ liệu Supabase.
- UI QA trên component thật bằng màn tạm local không chứa đơn/dữ liệu riêng: 0 nút tìm; EN-18 + shipping tự gọi đúng một lần; chọn completed giữ mã; nhập EN-42 + Enter giữ completed; xóa mã + All áp dụng lại. Payload chỉ q/status, không offset. Console không lỗi. Màn QA đã xóa trước final build.
- 13 test `pnpm --filter @enab/api test:buyer` PASS (buyer/commerce proxy, quyền xem đơn, IDOR, evidence và trạng thái hủy).
- Đây là kiểm thử form/callback và hồi quy API; chưa UAT luồng lọc đơn đăng nhập trên bản local mới. Không chuyển token/cookie Production.
- Giữ nguyên các thay đổi phân trang Nhà cung cấp đang chờ commit từ tác vụ trước và các file untracked audit/cache.
- Chưa commit/push/deploy trong tác vụ này.

Final web build + TypeScript PASS, quét 28 browser assets PASS; màn QA không có trong route manifest.
