# Nhãn hòa nhập và xác minh giai đoạn 1

## Dữ liệu minh họa cho bản test

Theo yêu cầu chủ dự án, `scripts/seed-inclusion-preview.sql` phân sáu sản phẩm mẫu đã có thành ba nhóm owned/benefit/made, mỗi nhóm hai sản phẩm. Cấu hình nằm trong `shop.profile.inclusion_preview` của gian hàng có `is_sample=true`. Có thể chạy lại mà không tạo thêm sản phẩm hoặc tài khoản.

API công khai trả nhóm này qua trường riêng `sampleGroups`, chỉ giữ sản phẩm thuộc catalog công khai của chính gian hàng. UI luôn ghi “Dữ liệu mẫu · Chưa xác minh”, có nhãn mẫu trên từng thẻ. Đây là nhóm mô phỏng giao diện, không khẳng định tình trạng hoặc hoạt động của người bán/sản phẩm thực tế. Không tạo claim, bằng chứng, đồng thuận giả hoặc cấp thêm quyền xét duyệt. API `/products?made=1`, `visible_claim` và nhãn thật tiếp tục chỉ phản ánh kết quả xác minh thật.

## Đối chiếu yêu cầu

| Mã | Hành vi |
| --- | --- |
| BUY-03.01 | Nhãn là liên kết dùng được bằng Tab/Enter và chạm, dẫn tới ý nghĩa, tiêu chí, phạm vi, giới hạn. Phân biệt chủ thể kinh doanh với một SKU. |
| BUY-03.02 | `GET /products?made=1` lọc từ `visible_claim`. Chỉ SKU đúng phạm vi, được duyệt, còn hạn, chủ thể hợp lệ và có đồng thuận mới nhận nhãn. SKU cùng product không kế thừa. Frontend tính lại nhãn từ claim được công khai, bỏ cờ mẫu `made`/`verified`. |
| BUY-03.03 | `/inclusive/owned` lấy gian hàng có hồ sơ owned đang được công khai. Hàng bán lại không nhận nhãn made. |
| BUY-03.04 | `/inclusive/benefiting` công bố mô tả hoạt động benefit đã duyệt và giới hạn, không suy ra tiền đóng góp trên đơn. |
| BUY-12.01 | `/trust` có tiêu chí, quy trình, giới hạn và biểu mẫu báo cáo. |
| BUY-12.02 | Nhãn verified áp dụng cho người bán/đại diện, không bảo đảm chất lượng hoặc giao hàng. Nhãn theo SKU chỉ áp dụng đúng SKU. |
| BUY-12.03 | Báo cáo chọn shop/SKU/claim, lý do và file tùy chọn. Trả UUID tiếp nhận, theo dõi bằng tài khoản gửi. API công khai không trả người báo cáo, giấy tờ hoặc ID bằng chứng. |
| SEL-02.01 | Chủ shop có application approved, hoạt động và quyền đại diện còn hạn mới gửi được. Inclusive còn cần hồ sơ doanh nghiệp/đại diện có tên tổ chức và thông tin đăng ký. Chờ duyệt không công khai. |
| SEL-02.02 | Mỗi nhãn là claim và quyết định riêng. Từ chối/thu hồi một loại không sửa loại khác. Có phản hồi, thời hạn, bổ sung hồ sơ và rút đồng thuận. |
| SEL-02.03 | Made bắt buộc một UUID SKU active thuộc shop đang sở hữu, chọn từ API. Server kiểm tra lại, chặn UUID giả hoặc SKU của shop khác. |

## Dữ liệu và quyền

### Bản sửa theo SRS ngày 17/12/2026

Áp dụng `verification_assignment.sql` sau `verification_features.sql`, hoặc chạy `pnpm --filter @enab/api db:verification-assignment`. Migration đã áp dụng trên Supabase đang kết nối. Thêm một cột `claim.assigned_to` và index; dùng lại `ticket.assigned_to`, không thêm bảng.

- Role `admin` có permission `claim.assign`: chỉ xem metadata nhiệm vụ (mã, loại nhãn, trạng thái, người xử lý, thời điểm) và danh sách officer đang có quyền. Quyền phân công không cho đọc nội dung/bằng chứng.
- Role `verification_officer` có `claim.review`: chỉ xem hàng đợi, tải bằng chứng và quyết định với nhiệm vụ được giao cho mình. Quyền này không cho tự phân công hoặc nhận hồ sơ của người khác.
- `PATCH /verification/tasks/:type/:id/assignment` (`type=claim|report`) nhận `{assigneeId, expectedAssigneeId, reason}`. Người nhận có thể null để gỡ phân công. Server kiểm tra quyền, role/trạng thái người nhận, xung đột lợi ích, trạng thái nhiệm vụ và giá trị phân công cũ. Khóa bản ghi trong transaction; phân công cũ không khớp trả 409. Nhật ký ghi actor, from/to, lý do, thời điểm.
- Không giao claim cho chủ shop/người nộp; không giao báo cáo cho người gửi hoặc chủ shop bị báo cáo. Người phân công không tự động có quyền xét duyệt.
- Bằng chứng chưa gắn nhiệm vụ chỉ chủ tệp được tải. Chuyển/gỡ nhiệm vụ hoặc thu hồi role chặn lần tải/xử lý tiếp theo của officer cũ. Nhiệm vụ kết thúc không tiếp tục cấp quyền tải cho officer; chủ file vẫn tải được file của mình.
- Không tự gán role cho tài khoản thật. Hồ sơ cũ có `assigned_to=NULL` cần quản trị phân công. Không có cơ chế bỏ qua phân công cho admin/super_admin.

`/admin?section=verify` có phân công và hàng đợi cá nhân. Tải lại khi focus/mỗi 60 giây; API vẫn kiểm tra mỗi thao tác. Lỗi kết nối giữ biểu mẫu; mất quyền sẽ xóa dữ liệu nhạy cảm khi tải lại hàng đợi.

Biểu mẫu giữ `fields` từ lỗi server, gắn `aria-invalid`/`aria-describedby`, focus trường lỗi và giữ input. Trang trợ giúp tự tải dữ liệu public khi thiếu props. Vùng nhấn nhãn tối thiểu 48×48; Inclusive ghi rõ không phải chứng nhận nhà nước.

**Chính sách này thay thế quyền đọc toàn cục của officer trong mô tả triển khai ban đầu bên dưới.**

Tái sử dụng `claim`, `ticket`, `content`, `consent`, `audit_event`, `application`, `shop`, `sku` và RBAC. Bổ sung `claim.public_summary`, ngày tạo claim và đối tượng báo cáo trong ticket. Chỉ thêm **một bảng riêng `verification_evidence`** để lưu bằng chứng nhỏ khi project chưa có kho file riêng.

Tệp PDF/PNG/JPEG tối đa 2 MB; kiểm tra định dạng, chữ ký file, kích thước và tên; giới hạn 10 file/ngày, tổng 50 MB/tài khoản. File lưu bytea trong schema riêng, không có URL công khai. Tải bằng endpoint có Auth, chỉ chủ file hoặc officer có `claim.review` được phân công nhiệm vụ còn mở; luôn trả attachment với nosniff. Không đưa file vào localStorage, public bucket, public product JSON hoặc Git. Với dung lượng lớn hơn, chuyển phần body sang object storage riêng sau này và giữ hợp đồng owner/purpose/endpoint.

Schema gốc có 58 bảng; sau extension này là 59. `verification_features.sql` đã áp dụng lên project Supabase đang kết nối. Browser roles không có USAGE schema `enab` hoặc SELECT bảng bằng chứng. Runtime NestJS nhận quyền cần thiết. Không tạo tài khoản hoặc cấp quyền quản trị cho người đang đăng nhập.

Mọi endpoint ghi dùng Zod strict, actor từ Auth guard và transaction/khóa tài khoản. Retry cùng UUID và cùng nội dung trả lại biên nhận; UUID đã dùng với nội dung khác bị từ chối. Chỉ có một yêu cầu đang chờ cho cùng loại/phạm vi. Hồ sơ needs_info được thay thế bằng hồ sơ bổ sung mới, giữ bản cũ và nhật ký.

Người có permission `claim.assign` phân công và người có `claim.review` (role `verification_officer`) xử lý nhiệm vụ được giao tại `/admin?section=verify`. API và trigger database cấm tự duyệt. Approve cần thời hạn tương lai; thay mô tả khi duyệt làm mất đồng thuận cũ, chủ shop cần chấp thuận lại nội dung đã duyệt trước khi công khai. Hồ sơ approved chỉ được thu hồi; sửa phạm vi phải nộp mới. Bản duyệt mới thay bản cũ chỉ trong cùng loại và đúng SKU/phạm vi. Mọi quyết định ghi audit.

## Đường dẫn và API

- Công khai: `/trust`, `/inclusive`, `/inclusive/owned`, `/inclusive/benefiting`, `/products?made=1`.
- Người bán: `/seller?section=claims` (cần gian hàng đã duyệt).
- Xét duyệt: `/admin?section=verify` (cần quyền đã được cấp độc lập).
- `GET /verification/public` chỉ trả nhãn được công khai, shop và nội dung đồng thuận hiện hành.
- `POST /verification/evidence`, `GET /verification/evidence/:id` là tài nguyên riêng.
- `GET /verification/seller/:shopId`, `POST /verification/claims` quản lý yêu cầu của chủ shop.
- `POST /verification/claims/:id/consent`, `PATCH /verification/claims/:id/withdraw` quản lý đồng thuận.
- `POST, GET /verification/reports` tiếp nhận và theo dõi báo cáo riêng.
- `GET /verification/review`, `PATCH /verification/claims/:id/review`, `PATCH /verification/reports/:id/review` cho người xét duyệt.

Hồ sơ chỉ hiển thị khi được duyệt, còn hạn, có đồng thuận và chủ thể hợp lệ. Các trang lấy mới khi được focus và mỗi 60 giây; API luôn kiểm tra lại tại thời điểm truy vấn, trả no-store. Tệp riêng không được service worker cache.

## Tái lập và kiểm thử

Database mới cần schema 2.1, role runtime và các extension tài khoản trước extension xác minh. Dùng chủ schema để chạy `account_features.sql`, rồi `verification_features.sql` một lần. Có thể dùng `pnpm --filter @enab/api db:account` và `db:verification` với `DATABASE_ADMIN_URL` đúng môi trường. Không chạy seed trên production.

```powershell
node packages/shared/node_modules/typescript/bin/tsc -p packages/shared/tsconfig.json
node apps/api/node_modules/typescript/bin/tsc -p apps/api/tsconfig.json
node apps/api/node_modules/tsx/dist/cli.mjs --tsconfig apps/api/tsconfig.json apps/api/scripts/verification-database.test.ts
node apps/api/node_modules/tsx/dist/cli.mjs --tsconfig apps/api/tsconfig.json apps/api/scripts/verification-http.test.ts
```

SQL integration test chỉ cho phép `127.0.0.1:55432/enab_local`, tạo dữ liệu ngẫu nhiên trong transaction và rollback. Kiểm tra nộp/duyệt/từ chối, SKU cùng dòng và shop khác, hồ sơ doanh nghiệp, quyền đọc file, riêng tư báo cáo, phiên bản đồng thuận, sửa nội dung, thu hồi/hết hạn, không tự duyệt, thay thế hồ sơ và retry. Dùng đúng role runtime để chạy controller, sau đó chạy lại bộ kiểm thử nghiệp vụ schema 2.1 trong cùng transaction. Trang công khai đã kiểm tra bằng trình duyệt thật, gồm mở nhãn bằng Enter, trạng thái danh sách rỗng và yêu cầu đăng nhập ở kênh xét duyệt. Không tạo claim thật hoặc hồ sơ minh họa trên Supabase.

Chưa push/deploy những thay đổi này. Các tài khoản thật cần hồ sơ shop và vai trò được cấp đúng quy trình trước khi sử dụng Seller Hub hoặc xét duyệt. Tiêu chí, phạm vi và giới hạn được công bố tại `/trust`; tài liệu do người có quyền xét duyệt độc lập kiểm tra.
