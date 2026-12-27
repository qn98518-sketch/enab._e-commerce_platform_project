# Quản trị và vận hành hiện có — Giai đoạn 1

Cập nhật 22/12/2026, đối chiếu source ứng dụng commit **c252e9b**. Xem [trạng thái bàn giao](../handover/CURRENT_STATE.md). Lượt này kiểm kê source/quyền, không cấp quyền, sửa nghiệp vụ hoặc UAT ghi dữ liệu.

> Cập nhật local 25/12/2026: Admin V1.3 đã có shell/dashboard và backend mới đang phát triển, đã áp 6 migration và 10 binding QA có hạn theo phê duyệt; chưa deploy application. Phần dưới là kiểm kê bản Production cũ; không dùng để kết luận mã local chưa có Admin. Xem [triển khai đang làm](../admin/IMPLEMENTATION.md) và [214 yêu cầu](../admin/TRACEABILITY.md).

## Kết luận bản Production được kiểm kê

Có các màn quản trị dùng API/Supabase thật, phân quyền theo nghiệp vụ; **chưa có Admin Dashboard thống nhất**. `/admin` và `/admin?section=login` chỉ render card Quản trị/yêu cầu quyền/Đăng nhập. Link footer Quản trị không phải một cơ chế cấp quyền.

Các hàm Admin mẫu còn trong source Portals dùng local state nhưng không được route production gốc gọi như một hệ thống admin thật. Không phục hồi `enab-admin-preview-role-v1`/localStorage role làm quyền backend.

## Màn đang nối thật

Base URL: `https://enab-e-commerce-platform.vercel.app`.

| Chức năng | Route | Quyền API cần có | Điểm vào source |
|---|---|---|---|
| Duyệt hồ sơ bán, sản phẩm | `/review` | `application.review` / `listing.review` | Web WorkspacePage/SellerManagement; API workspace |
| Duyệt claim xác minh, xử lý báo cáo | `/admin?section=verify` | `claim.review`; phân công cần `claim.assign` | VerificationReview; API verification.ts |
| Đối soát và xét chứng từ tài chính | `/admin?section=finance` | `finance.review` | SellerFinance review; API seller-tools/finance.ts |
| Xét chứng từ giao hàng/thu COD | `/admin?section=fulfilment` | `fulfilment.review` | ManualFulfilmentReview; API fulfilment.ts |
| Xử lý hàng đợi phiếu hỗ trợ | `/support?queue=1` | `support.manage` | WorkspacePage/SupportTickets; API workspace/support.ts |
| Quản lý bài trợ giúp/FAQ | `/help/admin` | `content.moderate` | HelpAdmin; API workspace/content.ts |
| Soạn/công bố phiên bản chính sách | `/policies/admin` | `content.moderate` | WorkspacePolicyAdmin; API workspace/content.ts |

Các component web ở `apps/web/features/`; API ở `apps/api/src/`. Router nối màn tại `features/marketplace/Marketplace.tsx`. Workspace capabilities ở API `workspace/index.ts`; backend tiếp tục gọi `enab.has_permission`/kiểm phạm vi đối tượng cho mỗi nghiệp vụ. UI ẩn nút không thay thế API authorization.

## Cách phân quyền cần hiểu đúng

- Đăng nhập Supabase chung hệ thống; không có tài khoản admin mặc định, email đặc biệt hoặc mật khẩu admin được tạo trong bước bàn giao.
- Các quyền support/content/review/finance/fulfilment là quyền riêng, không đồng nghĩa toàn quyền admin. Tài khoản seller có quyền shop không tự có quyền duyệt/đối soát.
- Tài khoản chủ shop/người nộp không tự duyệt hồ sơ/chứng từ của mình. Giao hàng, thu COD và đối soát thủ công có bằng chứng/lịch sử, reviewer độc lập; không gọi chuyển tiền ngân hàng.
- Các grant lịch sử được user duyệt có tài liệu provisioning riêng. Ví dụ support/content cho tài khoản chủ shop, finance/fulfilment reviewer có thời hạn. Đây không phải trạng thái quyền live đã xác minh lại hôm nay; kiểm capabilities/grant hiệu lực trước khi kết luận ai đang truy cập được. Không tự chạy lại script hoặc gia hạn.
- Runtime `enab_app`, Supabase Auth admin/service-role, tài khoản Vercel và quyền nhân sự vận hành enab là các lớp khác nhau. Không đưa secret/DB owner vào browser để làm màn admin.

## Phần chưa có/không được suy diễn

- `/admin` chưa có shell/dashboard, menu tập trung, KPI và điều hướng thống nhất cho các quyền trên.
- Chưa xác nhận có màn user/role manager tập trung đang nối thật trong các route hoạt động đã kiểm kê; các script cấp quyền không phải UI quản lý người dùng.
- Chưa nghiệm thu toàn bộ admin end-to-end/WCAG/load; đọc từng báo cáo để phân biệt code inventory, unit, rollback integration và UAT người thật.
- Policy mẫu đang draft, không đồng nghĩa đã có bộ chính sách chính thức được duyệt.

User mới hỏi trạng thái admin và yêu cầu cập nhật docs. Chưa giao việc xây Admin Hub hoặc cấp role mới. Nếu có yêu cầu triển khai tiếp, tái sử dụng các màn/API đã có, thống nhất phạm vi trước khi thêm user/role manager; giữ kiểm quyền phía server và các quy tắc độc lập hiện hành.
