# Tích hợp chọn lọc tính năng vu-lam — bản chờ phát hành

Nguồn `vu-lam@eadac073156a21e3859782fb115954e09f02012f`; đích `codex/test-merge-minh-quan` từ f4ee937. Đã kiểm lại remote: không đổi. Ma trận 44 FR và các quyết định ở [vu-lam-integration](../docs/phase1/vu-lam-integration.md).

Chuyển các màn mới/logic của Lâm sang NestJS + enab schema + Auth thật. Không merge commit/branch/global UI cũ, không dùng local DB, demo role, seed đơn/voucher/nhãn giả hoặc test destructive của nhánh nguồn. Khung Marketplace/Seller hiện tại giữ nguyên; nối các chức năng qua BFF allowlist riêng.

## Kiểm tra trước phát hành

- API build/check và web build thành công; browser secret scan 28 assets đạt.
- 85 API/BFF unit/regression (51 + 34); riêng workspace 7, sau khi chuyển 2 test proxy sang đúng apps/web vẫn 7/7.
- Hosted runtime enab_app: **39 kiểm tra** trong transaction SERIALIZABLE luôn rollback. Tất cả fixture sản phẩm/hồ sơ/shop/ticket/consent/đơn/thông báo không lưu. Báo giá và COD thật qua CommerceService; thử chính sách official chỉ bên trong rollback, không công bố mẫu.
- Bootstrap read-only: cả Seller và reviewer lấy được hồ sơ, role, dữ liệu và bộ đếm phân trang; chủ shop không có application.review.
- 11 HTTP local từ API build thật: health/catalog/policies/help/categories 200; capabilities/tickets/drafts/payout/policy drafts/private file 401 khi chưa đăng nhập. Catalog vẫn 6 SKU, public official policy/help rỗng.
- Playwright Chrome: **9/9** với fixture localhost cô lập, không ghi DB, không dùng credentials thật. Guest gate, retry ticket giữ nội dung và request key, xóa lịch sử qua API, voucher thật theo response, mẫu không có nút công bố, mẫu không lộ public, tra cứu hướng dẫn và link, autosave nháp, mobile390/chữ200%; **0 lỗi JavaScript**. Đã sửa overflow input file và tên truy cập textarea phát hiện trong lượt đầu.

Các lỗi trong quá trình test đã được sửa: target tệp product/listing; revision ổn định xuyên phiên bản; archive bản approved cũ atomic; dashboard đếm SQL/phân trang; ảnh riêng dùng authenticated blob; BFF binary allowlist; FK ticket dùng listing thật với ID sản phẩm ổn định; test rollback bọc BEGIN SERIALIZABLE bằng savepoint; test BFF đặt đúng rootDir; khóa server-only và provider reauth mock đúng kiểu. Không lược bỏ auth/RLS/guard để cho test qua.

## Cấu hình đã áp dụng

- Migration **20261220175559_vu_lam_workspace_integration** đã áp dụng lên qkafgpdhtqqwduoyojcx; không chạy lại.
- User cho phép `qn98518@gmail.com` làm hỗ trợ/nội dung; user xác nhận `quannmth03121@fpt.edu.vn` là người cấp độc lập. Chỉ support.manage +content.moderate, không admin/application/listing review. Grant có role_history; không tự mở quyền khác.
- Bảy policy sample vẫn draft, unpublished; API chặn công bố trực tiếp. Nội dung official cần được chuẩn bị/phê duyệt sau.
- PAYOUT_DATA_KEY đã được thiết lập trong local API .env bị bỏ qua và Vercel Production dạng sensitive. Không ghi giá trị vào report/Git. Lưu đích nhận tiền cần password reauth, mã hóa, trả masked label; chưa xác minh ngân hàng/chưa chi trả online.
- Advisor chỉ còn cảnh báo cũ Auth leaked-password protection disabled. Không đổi gói trả phí hoặc tắt bảo vệ.

## Giới hạn

Không tuyên bố toàn bộ SRS, kiểm thử tải, WCAG hay pentest hoàn tất. Chưa UAT browser bằng phiên người dùng thật cho phần mới; kiểm thử reauth thành công dùng provider mock. Điều khoản thật chưa được công bố theo yêu cầu người dùng. Chưa tích hợp bank verification, online payout hoặc helper-edit ngoài phạm vi; tạo ticket nháp không tự cấp quyền chỉnh sửa.

## Phát hành

Đang chờ chốt commit/push test và deploy Vercel. Production trước thay đổi: `dpl_7Bh2yPBSysMANRDK9aArjWrA2SKZ`. Khi deploy xong, bổ sung SHA, deployment/alias và kết quả HTTP/browser live vào mục này; không suy ra đã deploy từ migration.

Rollback app về deployment trước, giữ schema/dữ liệu/khóa mã hóa/audit. Không drop/reset hoặc xóa lịch sử.
