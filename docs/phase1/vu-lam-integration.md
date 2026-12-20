# Tích hợp chọn lọc vu-lam theo FR/NFR

User yêu cầu kiểm tra và kết hợp đúng tính năng Lâm phụ trách vào Production hiện tại; không merge giao diện chung, chỉ lấy UI mới do Lâm tạo. Tài liệu nguồn `C:/Users/Admin/Downloads/enab_FR_NFR_Giai_doan_1 (1).docx`, SHA256 a9d8c7f7570b96b4efc1e494ece4b40d690360ed16d20a09720034996b5317ca. Branch nguồn vu-lam eadac073156a21e3859782fb115954e09f02012f; baseline test f4ee937 / app9150f71 / Production dpl_7Bh2yPBSysMANRDK9aArjWrA2SKZ.

## Quy tắc lựa chọn

Không git merge toàn branch/cherry-pick cả commit: branch demo thay116file, dùng apps/web/app cũ và backend/api public-schema/local, tài khoản giả và nhiều seed/test phá dữ liệu. Không nhập demoSession, demo auth headers, DemoSignIn, local DB/compose, demo payout/label seeds, fixtures tài chính, globalstyles/header/homepage/checkout cũ hoặc chức năng ngoài người phụ trách. Không chạy test branch demo trên Supabase. Auth/session7ngày, checkoutCOD/multishop/ENAB10, buyer-after-sales7/7/30, avatar, shared-cart và giao diện Production giữ nguyên.

Chỉ chuyển UI mới độc lập `ReviewWorkspace.tsx`, `ShopOperations.tsx`, phần SupportTickets của `Communications.tsx`, `BuyerLibrary.tsx` và thành phần hiển thị/chấp thuận của `DemoPolicies.tsx` sang thư mục feature đúng quy tắc hiện tại. Đổi API/auth/DB về Supabase enab và quyền sống; không cho role client quyết định quyền. Inbox/notifications và claims hiện tại được tái dùng, kiểm tra ngữ cảnh và quyền lại.

## Phạm vi44yêu cầu

| Mã | Tác vụ | Kết quả tích hợp |
| --- | --- | --- |
| BUY-11.01 | Xem hội thoại. Gửi tin. | Tái sử dụng Production; hồi quy API/BFF |
| BUY-11.02 | Xem và đánh dấu đã đọc. | Tái sử dụng Production; hồi quy API/BFF |
| BUY-11.03 | Xem danh sách và chi tiết hỗ trợ. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| BUY-13.01 | Mở trung tâm trợ giúp. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| BUY-13.02 | Duyệt FAQ. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| BUY-13.03 | Đọc bài hướng dẫn. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| BUY-13.04 | Tạo phiếu. Mô tả vấn đề. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| BUY-13.05 | Xem tiến độ phiếu. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| BUY-09.01 | Thêm/xóa yêu thích. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| BUY-09.02 | Theo dõi/bỏ theo dõi. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| BUY-14.01 | Đọc chính sách mua hàng. | Cơ chế phiên bản đã tích hợp; nội dung chính thức chờ phê duyệt |
| BUY-14.02 | Đọc chính sách vận chuyển. | Cơ chế phiên bản đã tích hợp; nội dung chính thức chờ phê duyệt |
| BUY-14.03 | Đọc điều kiện đổi trả/hoàn tiền. | Cơ chế phiên bản đã tích hợp; nội dung chính thức chờ phê duyệt |
| BUY-14.04 | Đọc cơ chế bảo vệ người mua. | Cơ chế phiên bản đã tích hợp; nội dung chính thức chờ phê duyệt |
| BUY-14.05 | Đọc điều khoản. | Cơ chế phiên bản đã tích hợp; nội dung chính thức chờ phê duyệt |
| BUY-14.06 | Đọc chính sách riêng tư. | Cơ chế phiên bản đã tích hợp; nội dung chính thức chờ phê duyệt |
| BUY-14.07 | Đọc tuyên bố trợ năng. | Cơ chế phiên bản đã tích hợp; nội dung chính thức chờ phê duyệt |
| BUY-09.03 | Xem lịch sử sản phẩm. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| BUY-09.04 | Xem voucher và điều kiện. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SEL-01.01 | Xem quyền lợi và điều kiện. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SEL-01.02 | Chọn chủ thể. Khai báo. Gửi hồ sơ. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SEL-01.03 | Nộp bằng chứng danh tính, quyền bán, đại diện. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SEL-01.04 | Khai báo tổ chức và hồ sơ ưu tiên. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SEL-01.05 | Khai báo/cập nhật tài khoản nhận tiền theo quyền. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SEL-01.06 | Theo dõi. Bổ sung. Kháng nghị. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SEL-02.04 | Nộp bằng chứng. Quản lý đồng thuận. | Tái sử dụng Production; hồi quy API/BFF |
| SEL-02.05 | Gửi tái xác minh/kháng nghị. | Tái sử dụng Production; hồi quy API/BFF |
| SEL-03.01 | Xem tổng quan. Xem việc cần làm. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SEL-03.02 | Thiết lập/sửa tên, giới thiệu, logo, banner. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SEL-03.03 | Thiết lập chính sách trong giới hạn sàn. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SEL-03.04 | Xem trước gian hàng. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SEL-04.01 | Xem/tìm/lọc sản phẩm. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SEL-04.02 | Tạo/sửa sản phẩm theo từng bước. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SEL-04.03 | Chọn danh mục. Nhập thuộc tính. Tải ảnh. Nhập mô tả ảnh. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SEL-04.04 | Tạo SKU. Đặt giá. Cập nhật tồn và công suất. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SEL-04.05 | Khai báo nguồn gốc. Tải chứng từ. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SEL-04.06 | Lưu nháp. Xem trước. Gửi duyệt. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SP01 | Tiếp tục bản nháp | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SP02 | Khôi phục sau lỗi | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SP03 | Xử lý sửa đồng thời | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SEL-04.07 | Xem kết quả. Sửa theo yêu cầu. Ngừng bán. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SP04 | Đồng bộ danh mục | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SP05 | Sửa hàng đang bán | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |
| SEL-04.08 | Tạo yêu cầu hỗ trợ đăng sản phẩm. | Đã chuyển sang API/Supabase enab; xem phạm vi kiểm thử bên dưới |


## Quyết định đã thực hiện

- Bảy chính sách từ vu-lam chỉ là **nháp minh họa**, `workspace_sample=true`, `published_at=NULL`. API từ chối công bố trực tiếp các bản này. Không bắt khách đồng ý mẫu. Khi có nội dung chính thức, tạo phiên bản mới rồi người có `content.moderate` công bố.
- `qn98518@gmail.com` có riêng `workspace_support_operator → support.manage` và `workspace_content_editor → content.moderate`; người cấp được user chốt là `quannmth03121@fpt.edu.vn`. Không admin, không application/listing review, không quyền tài chính mới. Hai grant không tự hết hạn; thu hồi bằng cơ chế revoked_at hiện có, giữ lịch sử.
- Auth và 7 ngày cố định, các giao diện đăng nhập/đăng ký, header/homepage, mua nhiều shop COD, ENAB10, đổi/trả 7 ngày – khiếu nại 7 ngày – đánh giá 30 ngày giữ theo quyết định hiện tại.
- Nội dung trợ giúp mới lấy từ bảng content. Không nhập phiếu, hội thoại, đơn, đánh giá, voucher hoặc nhãn xác minh giả. FAQ biên tập sẵn của Production vẫn giữ và có thêm tra cứu nội dung quản lý trên Supabase.

## Kiến trúc và đường dẫn

- `apps/api/src/workspace/*`: context/kiểm quyền sống, files, library, content, support, applications, products, shops; đăng ký trong main.ts. `packages/shared/workspace-contracts.ts` là schema đầu vào strict.
- `apps/web/features/workspace/*`: chỉ các màn/khối mới, CSS dưới `.lam-workspace`. Khung Seller Hub hiện tại được giữ; thay phần form local ở sản phẩm/hồ sơ/gian hàng/tài khoản nhận tiền bằng API thật. Orders/claims/hậu mãi tiếp tục dùng tính năng Production hiện có.
- BFF chỉ mở từng method/path cụ thể. Ghi cần Bearer và nguồn cùng origin; không nhận role/user/giá/quyền do browser tự khai. Tệp riêng qua BFF có attachment/nosniff/no-store; chỉ ảnh WebP đã được duyệt mới có đường dẫn media công khai. PDF/chứng từ không công khai.
- `/seller?section=products|onboarding|shop|finance`: đăng ký bán, hồ sơ, nháp nhiều bước, xem trước và gửi duyệt. `/review`: duyệt bán hàng độc lập theo application.review/listing.review, không suy ra từ tên tài khoản.
- `/support`: phiếu của chính mình; `/support?queue=1`: xử lý nếu có support.manage. Ticket có liên kết đơn hoặc sản phẩm/step, request key/hash, lịch sử và thông báo. Liên kết nháp không tự cấp quyền trợ giúp.
- `/history`, `/wallet`, `/saved`, `/account?view=following`: dữ liệu theo tài khoản trên Supabase; yêu thích/lịch sử dùng SKU UUID, URL công khai vẫn giữ legacy ID. Ngừng hiển thị không làm lộ bản nháp.
- `/help`, `/help/admin`, `/policy`, `/policies/admin`: đọc/tra cứu và quản lý nội dung. Chính sách theo ID phiên bản; bản đã công bố không sửa body/version. Báo giá chụp phiên bản; đặt hàng kiểm lại, ghi consent thật và `sales_order.policy_snapshot` bất biến. Đơn cũ không gắn nhầm chính sách hôm nay.

## Database/cấu hình

Migration **20261220175559_vu_lam_workspace_integration** đã áp dụng một lần lên qkafgpdhtqqwduoyojcx. Tái sử dụng bảng enab; chỉ thêm một bảng private workspace_file (RLS), các cột phiên bản/snapshot và grants runtime cần thiết. Không reset hoặc dùng backend/api của nhánh Lâm.

`workspace_file`: ảnh/PDF tối đa 2 MB, kiểm bytes, Sharp chuẩn hóa ảnh thành WebP, giới hạn 16 MP; tối đa 30 tệp/đối tượng và 50 MB/chủ tài khoản để hạn chế lạm dụng. Chủ tệp hoặc đúng người xét duyệt/hỗ trợ theo phạm vi được xem. Publication chỉ áp dụng ảnh sản phẩm/gian hàng đã duyệt; bản công khai cũ giữ phục vụ ảnh lịch sử. Chưa có màn dọn tệp cũ; khi chạm quota cần xử lý hỗ trợ, không xóa hồ sơ/audit tự động.

Script `scripts/provision-vu-lam-workspace.sql` đã áp dụng: đúng hai quyền + bảy chính sách nháp. Role/grant/policy có kiểm tra tránh lặp; không chạy lại migration để thử sửa dữ liệu.

`PAYOUT_DATA_KEY` đã cấu hình server-only trong API .env local bị Git bỏ qua và Vercel Production dạng sensitive. Tài liệu này chỉ ghi tên biến. Mã nhận tiền được mã hóa AES-256-GCM, chỉ trả masked label; cập nhật cần xác thực lại mật khẩu Supabase và phiên gốc còn hạn. Chưa xác minh tài khoản ngân hàng/không thực hiện chi trả hay thanh toán online. Khi đổi khóa phải có kế hoạch chuyển dữ liệu cũ; không ghi đè khóa để deploy lại.

Nháp sản phẩm: ID product ổn định, revision tăng xuyên phiên bản listing; xung đột 409 giữ bản cục bộ để đối chiếu. Bản sửa nằm riêng, bản được duyệt tiếp tục hiển thị; duyệt archive bản cũ và cập nhật SKU trong cùng transaction. SKU trùng trong shop/giá/số nguyên/tồn đã giữ/thuộc tính danh mục/chứng từ bắt buộc đều kiểm lại phía server. Công suất đặt trước không được cộng thành tồn có thể mua. Danh mục/thuộc tính quản trị thuộc người phụ trách khác nên không mở API quản trị danh mục ngoài phạm vi Lâm.

Tổng quan dùng số đếm SQL và phân trang 25 theo kỳ 7/30 ngày và loại việc. Không đếm mảng 200/500 dòng rồi hiển thị như tổng hệ thống.

## Kiểm thử và giới hạn bằng chứng

- 85 kiểm thử đơn vị/hồi quy API/BFF (51 + 34, gồm 7 kiểm thử mới workspace): auth phiên/identity, inbox, COD, hậu mãi, shared cart, fulfilment, claims, strict input, MIME, phân quyền/proxy, payout reauth và policy change.
- `apps/api/scripts/workspace-cloud.test.ts`: 39 kiểm tra qua kết nối runtime **enab_app thật**, cùng transaction SERIALIZABLE luôn rollback. Kiểm yêu thích/theo dõi/lịch sử không trùng, ticket retry/file, evidence binding, hồ sơ/duyệt độc lập, private image trước duyệt, sửa đồng thời, giữ bản live, thay bản không nhân catalog, shop preview/publish, COD không có chính sách mẫu, phản hồi/đóng phiếu, bản chính sách chính thức chỉ trong transaction, đồng ý trước đặt và chụp đúng phiên bản.
- Payout reauth thành công được kiểm bằng provider mock cô lập, không dùng hay thu thập mật khẩu thật. Không gọi đây là UAT ngân hàng hoặc chi trả.
- API build + web build thành công; quét 28 browser assets không thấy dấu thông tin xác thực. 9 luồng UI fixture đã đạt (retry giữ nội dung/key, kho cá nhân, chính sách nháp, trợ giúp, autosave, mobile 390px/chữ 200%, 0 page error); 11 HTTP local trên API build thật đạt; bootstrap Seller/reviewer read-only trên Supabase đạt. Receipt Production ghi ở báo cáo phát hành, không suy diễn là UAT bằng phiên người thật.
- Advisor Supabase: cảnh báo Auth leaked-password protection đang tắt vẫn là vấn đề đã biết của cấu hình/gói hiện có. Không tắt RLS hoặc giảm bảo vệ API để chạy tính năng mới.
- Không tuyên bố toàn bộ 44 tiêu chí đã qua mọi tình huống, WCAG đầy đủ, tải lớn hoặc pentest. Chính sách chính thức vẫn là việc của người phụ trách nội dung; bản mẫu không đại diện điều khoản vận hành thật.

## Rollback

Nếu cần, đưa alias về dpl_7Bh2yPBSysMANRDK9aArjWrA2SKZ; giữ migration/cột/dữ liệu/audit vì bổ sung tương thích ngược. Không xóa bảng/đơn/ảnh đã có người dùng. Thu hồi hai grant bằng revoked_at/revoked_by/reason nếu user yêu cầu. Khóa mã hóa và bằng chứng riêng phải được bảo toàn. Không khôi phục local DB/demo auth từ nhánh vu-lam.

## Bản phát hành

Code `ef2789cf262bbf638780778d228db6067fa52851` đã push nhánh test. Production `dpl_8fZRaZHEGRqd3kpzCUz9nmStHdtq` READY; hai alias chính/team khớp. Snapshot451file SHA256590cf66412f19ac2ad6457015f6abfb0004e3a4beabe58840c7f27c1fd25532d. Live18HTTP và6nhómbrowser smoke đạt, 0pageerror; không UAT đăng nhập thật. Báo cáo [phát hành](../../reviews/2026-12-20-vu-lam-integration.md).
