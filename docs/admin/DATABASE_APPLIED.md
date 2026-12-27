# Admin database

## Bổ sung ngày 27/12/2026

Áp dụng admin_workflows trên cùng dự án Supabase. Bản đầu bị từ chối khi tạo hàm có tham số cấu hình tùy chỉnh, đã xác nhận không tồn tại bảng hoặc dòng lịch sử sau lỗi. Bản sửa khôi phục phạm vi kiểm tra trong thân hàm. Lịch sử Supabase cấp mã 20261227033304. Tệp migration trong repo đã đổi tên theo mã đó. Supabase quản lý giao dịch khi áp dụng, có giới hạn chờ khóa 4 giây. SHA-256 tệp local là 336EA11C2EF1F7789A77B85AD5884B71FC5B9262D6FFA72D6E9414C78E77CD4C.

Migration không thay đổi vai trò tài khoản hoặc gia hạn quyền. Xem [phạm vi kiểm tra](WORKFLOWS.md).

## Phân quyền sau khi phát hành ngày 27/12/2026

Theo xác nhận của chủ dự án, đã khởi tạo Super Admin đầu tiên qua kênh quản trị Supabase lúc 11:00 giờ Việt Nam. Trước bước này chưa có tài khoản giữ vai trò `super_admin`. Bổ sung quyền cho chính vai trò này từ 1 lên 34 mã quyền. Mọi tài khoản được gán vai trò đó sau này cũng nhận đủ 34 quyền. Không thay đổi quyền của người dùng khác.

Chỉ một tài khoản được gán vai trò, có người phê duyệt riêng do chủ dự án chỉ định, lưu lịch sử và sự kiện `admin.role.grant`. Quyền không hết hạn và có thể thu hồi. Các vai trò QA tạm thời giữ nguyên thời hạn. Đây là cấu hình trên dự án đang chạy, độc lập với migration. Khi dựng môi trường khác, không tự cấp quyền cho bất kỳ email nào.

Kiểm tra sau gán cho thấy 1 tài khoản giữ vai trò, 34 mã quyền, 1 sự kiện cấp quyền tương ứng và 150 màn hợp lệ. Nhật ký phiên ghi nhận lần truy cập Admin sau khi cấp quyền lúc 11:02 giờ Việt Nam. Đây là bằng chứng gọi API truy cập. Các yêu cầu độc lập giữa người tạo và người duyệt, phạm vi dữ liệu và điều kiện nghiệp vụ vẫn áp dụng.

## Biên bản áp dụng 25/12/2026

Target: Supabase `qkafgpdhtqqwduoyojcx`, schema `enab`. Không triển khai application mới lên Vercel trong bước này.

User duyệt cụ thể sáu migration và mười lượt gán vai trò trong bảy ngày. Gói `tools/admin-portal/apply-admin-approved.sql` áp dụng một transaction, gồm DDL, sáu dòng migration history, và quyền UAT. SQL Editor trả:

`ADMIN_APPROVED_SETUP_APPLIED | migrations=6 | active_bindings=10`

Hai tài khoản `qn98518@gmail.com`, `quannmth03121@fpt.edu.vn` mỗi tài khoản có năm role `admin_catalog_operator`, `admin_cms_operator`, `admin_academy_operator`, `admin_community_operator`, `admin_b2b_operator`. Mỗi lượt gán ghi tài khoản kia là grantor. Quyền có phạm vi năm miền của toàn project, không chỉ fixture; không kèm `system.grant`, `account.manage`, chuyển tiền hoặc quyền DB browser.

Hạn quyền từ `2027-01-01T07:58:28.264967Z` đến `2027-01-01T07:58:28.278713Z` (14:58 giờ Việt Nam). Không chạy lại provisioning hoặc tự gia hạn. `has_permission` kiểm hạn trong runtime.

## Kiểm tra trước áp dụng

- Sáu DDL + RLS/quyền browser/runtime + 71 projection LIMIT 0 trong transaction owner: `ADMIN_SCHEMA_ROLLBACK_OK 71 true true true true true`.
- Sáu DDL + lịch sử migration + đúng mười binding và permission assertions: `ADMIN_UAT_ROLE_ROLLBACK_OK true 0 0`.
- Owner không có membership `enab_app`; không cấp membership để test. Kiểm owner và test runtime là hai phần riêng.
- RLS được viết tường minh từng bảng, không bấm bỏ qua cảnh báo tạo bảng thiếu RLS.

## Migration và SHA-256

- `20261224170000_admin_portal_core.sql` — `82eb544939fddd5a72aad86382bfc3ed590f953e8d4edf1fd00d97aa0d2423b1`
- `20261224171000_academy.sql` — `6f208c562a2be04fb89a08c2afe1f50980519d52cc9cab8e2a1e75024ed93dc4`
- `20261224172000_b2b_workflows.sql` — `c6defbb881db6d957270fc57643536aa962ae6fb273e1b4b22285cdc4011a5da`
- `20261224173000_community.sql` — `7e54c732cdfb9d0f8a8ad2a4a30253204037f6bf335bd7b89d4b4d4df5014b86`
- `20261224174000_admin_catalog.sql` — `ebd714753021a61dd0ed6c1249eda15a085149fdc74f85aa1a2b52b9633379b8`
- `20261224175000_managed_content.sql` — `e4bf699c37aa77cf28bbb046f3f534c1a453c22479d1531c188c1298db075910`

## Kiểm thử sau áp dụng

`pnpm --filter @enab/api test:admin:cloud --run` dùng kết nối `enab_app` thực, outer transaction luôn ROLLBACK, không tạo account/role/provider. Báo cáo kết quả ở `tools/admin-portal/domain-cloud-result.json`. Đây là kiểm service/SQL/RLS, không thay UAT đăng nhập JWT/giao diện hai trình duyệt hoặc chứng minh concurrency.

Chưa công bố policy B2B, nội dung, khóa học, giao dịch hay video thật. Mã Admin chưa commit/push/deploy. Còn nhiều mục trong TRACEABILITY chưa hoàn tất; migration thành công không đồng nghĩa nghiệm thu toàn bộ 214 yêu cầu.

Kết quả: tổng hợp 9 nhóm và B2B riêng 3 nhóm đạt, dữ liệu thử rollback sạch. Chi tiết và giới hạn ở [VERIFICATION](VERIFICATION.md).
