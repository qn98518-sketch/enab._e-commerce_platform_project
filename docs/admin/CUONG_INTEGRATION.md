# Tích hợp Admin của Cường vào enab

**Cập nhật 28/12/2026.** Đã tích hợp có chọn lọc các thay đổi quản trị đến `origin/Cuog@adbe091` vào mã nguồn hiện tại. Xem [phạm vi, cách chạy và kết quả kiểm tra R15](CUOG_R15.md). Phần dưới ghi lại lần tích hợp trước.

Nguồn là nhánh `origin/Cuog` tại `59ad6da`. Bản tích hợp nằm trong working tree của `codex/test-merge-minh-quan`. Đã đối chiếu 150 mã màn hình. Các phần chuyển sang web chính gồm điều hướng của Portal và Records, biểu mẫu ReviewDetails, cùng truy vấn từ identity, finance, monitoring, business, academy và community. Web dùng Supabase Auth, Next BFF, Nest và schema enab hiện tại. Không cần cổng 4310/4320, mã truy cập theo vai trò, Docker demo hoặc schema admin_ops.

## Điểm vào và kiểm tra nghiệp vụ

- Mở `/admin` bằng tài khoản đã có quyền. Liên kết của Cường như `/admin/portal#orders` chuyển đến `/admin?section=orders`. Khi đăng nhập lại, web giữ màn và mã liên kết hợp lệ. API xác minh quyền tại từng yêu cầu.
- Trang tổng quan và menu hiển thị số hồ sơ theo quyền. Sơ đồ chức năng hiển thị các màn đã được cấp quyền để đối chiếu với [214 yêu cầu](TRACEABILITY.md).
- Chọn hồ sơ người bán hoặc sản phẩm, lọc gian hàng và đối chiếu tài liệu. Mỗi biểu mẫu gửi quyết định kèm lý do và phiên bản của đúng hồ sơ. Màn duyệt sản phẩm và số hồ sơ chờ dùng chung điều kiện loại trừ chủ gian hàng, người tạo, người sửa, thành viên và người hỗ trợ có liên quan.
- Trong Chi tiết, dùng **Cùng hồ sơ** để tra cứu theo mã đơn, SKU, sản phẩm, người mua, gian hàng, hồ sơ B2B hoặc ghi danh. **Xem tất cả** bỏ phạm vi liên kết. Mỗi màn đích vẫn yêu cầu quyền riêng.
- Báo cáo thu ròng tính thanh toán thành công trừ khoản hoàn thành công theo tháng tại Việt Nam, kênh và tiền tệ. KPI 90/180 ngày là dữ liệu tham khảo, chưa tự áp ngưỡng hoặc gửi lời mời. Pilot cần hồ sơ chờ duyệt, đủ bốn Gate và các điều kiện của B2BService. Chứng nhận dùng điều kiện theo phiên bản ghi danh và kiểm tra lại khi cấp.

## 14 màn đã nối thêm

- Ứng viên & lời mời B2B (`b2b-candidates`)
- Hiệu suất & vi phạm B2B (`b2b-performance`)
- Báo cáo tài chính (`finance-report`)
- Báo cáo đào tạo & phản hồi (`academy-report`)
- Lịch sử hoạt động Buyer (`buyer-history`)
- Giám sát phiên live (`live-monitor`)
- Báo cáo hoạt động Community (`community-report`)
- Tổng quan Academy (`academy-dashboard`)
- Tổng quan Community (`community-dashboard`)
- Minh chứng 4 Gate & năng lực (`b2b-assessments`)
- Đánh giá năng lực theo Capability (`capability-review`)
- Chi tiết KPI & mẫu số B2B (`b2b-kpi-detail`)
- Giao dịch thanh toán bất thường (`payment-exceptions`)
- Xét điều kiện phát hành chứng nhận (`certificate-eligibility`)

## Kiểm tra tại máy trước đợt 33 màn

- Build shared trước khi chạy API và web. Kiểm tra TypeScript API, Next production build và quét 43 tệp trình duyệt đều đạt. 167 test tự động đã qua trong các nhóm admin, đăng nhập, workspace, Academy, đơn hàng, vận chuyển, công cụ người bán và hộp thư.
- Chrome chạy qua 5 kịch bản trong `scripts/admin-cuong-ui.mjs` và 15 kịch bản hồi quy quản trị bằng phiên và dữ liệu giả lập. Chạy bản build web với Next trên 127.0.0.1 cổng 3047 rồi chạy `node scripts/admin-cuong-ui.mjs` từ thư mục gốc để lặp lại 5 kịch bản mới.
- `apps/api/scripts/admin-read-models-readonly.ts` kiểm tra 85 truy vấn bảng và 13 hàng đợi trên Supabase. Đã kiểm tra thêm hai truy vấn lọc gian hàng của workspace. Giao dịch chỉ đọc LIMIT 0 kiểm tra cấu trúc và quyền SQL, chưa xác nhận số liệu thực tế từng tài khoản.
- Chưa nghiệm thu ghi trên tài khoản thật. Không thay đổi quyền, dữ liệu hoặc schema trên cloud. Chưa phát hành.

## 33 màn bổ sung trong bản local

Xem [phạm vi và hướng dẫn kiểm thử](WORKFLOWS.md). 24 màn nối dữ liệu, 8 màn dùng phiên thử và một màn tra cứu liên thông. Đã áp migration 20261227033304 và kiểm tra bằng vai trò enab_app trên Supabase.

- Sản phẩm vi phạm & thu hồi (`violations`)
- Đối tác vận chuyển (`carriers`)
- Cấu hình phí & ưu đãi (`fees`)
- Tài chính Donate (`donate-finance`)
- Chi trả Donate (`donate-payout`)
- Thanh toán đấu giá (`auction-finance`)
- Dịch vụ đóng gói & lấy hàng (`physical`)
- Danh mục & lộ trình học (`course-categories`)
- Phiên đấu giá & lô sản phẩm (`auction-lots`)
- Báo cáo tác động xã hội (`impact-report`)
- Báo cáo vận hành tổng hợp (`ops-report`)
- Nhật ký truy cập (`access-log`)
- Thông báo & mẫu gửi (`notifications`)
- Tích hợp & cấu hình Shared (`integrations`)
- Bảo vệ dữ liệu & yêu cầu riêng tư (`privacy`)
- Sao lưu & khôi phục (`backup`)
- An toàn hệ thống & cấu hình chung (`security`)
- AI kiểm tra ảnh & nhật ký (`ai-photo`)
- Lời mời & đăng ký B2B (`b2b-invitations`)
- Cam kết và minh chứng B2B (`b2b-commitments`)
- Hướng dẫn tác vụ & trợ năng (`guidance`)
- Chat live & cảnh báo (`live-chat`)
- Lịch sử đặt giá (`auction-bids`)
- Hậu mãi & đơn đấu giá (`auction-orders`)
- Đối tượng & minh chứng tác động (`beneficiaries`)
- Phiên đăng nhập Admin (`sessions`)
- Liên thông các kênh enab (`channel-preview`)
- Cảnh báo & tái đánh giá B2B (`b2b-enforcement`)
- Callback thanh toán & chống trùng (`payment-callbacks`)
- Nhân sự hỗ trợ tại địa phương (`support-teams`)
- Tài khoản & quyền Community (`community-accounts`)
- Tái đánh giá, kháng nghị & rút quyền B2B (`b2b-review-cases`)
- Giao nhận & hậu mãi đấu giá (`auction-aftersales`)
