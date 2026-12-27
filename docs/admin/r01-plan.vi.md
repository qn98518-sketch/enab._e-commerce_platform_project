# Kế hoạch triển khai Admin Portal V1.3

**Bản đối chiếu** · Cuog `59ad6da` • Ma trận R01 `9324361` • main `aaa26eb`

[Ma trận Excel](outputs/R01-59ad6da/Admin-R01.xlsx) giữ quy tắc nghiệp vụ và kết quả nghiệm thu. [Danh mục công việc](r01-work-items.vi.md) gán từng mã cho một đợt chính và nêu phép thử trọng tâm. Bản này đề xuất thứ tự làm việc. Chưa có thay đổi chương trình, cơ sở dữ liệu hay quyền truy cập.

## Phạm vi và cách đọc

- 150 màn hình khớp mã và tên. 4 chức năng dùng chung bao gồm tổng quan, đăng nhập, điều hướng và bảng. Trong 154 mục này có 57 chênh lệch ban đầu và 97 mục cần kiểm chứng.
- 59 luồng và 1 tình huống tiến thời gian cần giao diện thử. Kiểm tra từng đầu nhận trước khi viết mới. Một biểu mẫu có thể phục vụ nhiều tình huống nếu dữ liệu và quyền tương thích.
- 41 yêu cầu tạo và sửa, 15 màn V1.3 mới và 139 cấu hình liên kết là các tập con. Không cộng thêm vào 214. Chỉ 134 màn có khả năng hiện liên kết theo quyền mặc định hiện tại.
- Mỗi đợt bắt đầu bằng cách tái hiện trên dữ liệu giả. Nếu đã đạt quy tắc BA, bổ sung bằng chứng và bỏ qua phần sửa. Phân biệt lỗi, thiếu dữ liệu mẫu, thiếu tích hợp và yêu cầu chưa thống nhất.

## R00 · tiếp nhận nhánh triển khai khi có

1. Ghi lại tên kho, nhánh, SHA triển khai và URL mà trưởng nhóm xác nhận. So sánh trong worktree riêng với Cuog. Giữ nguyên thay đổi cục bộ, phiên thử đang chạy và main.
2. Lần theo `/admin?section=reviews` và `/admin?section=taxonomy` từ tuyến, thành phần giao diện, dịch vụ, API, xác thực đến bảng và migration. Xác nhận tên section thực tế trước khi dùng. Bản Cuog dùng `/admin/portal#reviews` và `#taxonomy`.
3. Lập danh sách tệp thuộc Admin và phụ thuộc bắt buộc. Với commit trộn nhiều phân hệ, lấy phần cần thiết sau khi so sánh. Không nhập thay đổi Marketplace, Seller Hub hoặc dữ liệu ngoài phạm vi chỉ để giảm xung đột.
4. Giữ cấu trúc **Quản lý nghiệp vụ**, tài khoản, trình bày, URL và phân quyền của phiên bản tích hợp nếu đúng bản triển khai. Đối chiếu quyền ở API trước khi thêm liên kết. Không tạo thêm một cổng quản trị sản xuất song song.
5. Chạy lại đối chiếu 214 mã. Ghi trạng thái mới ở E–H của ma trận, giữ đánh giá ban đầu tại C. Ghi rõ mục nào dùng lại, thay thế hoặc dừng chờ BA.

## Việc có thể làm trước khi nhận nhánh

| Đợt | Mã chính | Thay đổi dự kiến | Bằng chứng cần có |
|---|---|---|---|
| R02a | SYS-004, CAT-003 | Quy tắc định dạng dùng chung cho bảng, chi tiết, dữ liệu xuất và thuộc tính danh mục. Không thay lớp điều hướng. | Kiểm thử bộ định dạng và ảnh trước/sau trên dữ liệu giả. |
| R02b | SYS-004, SYS-007, CAT-007 | Tắt xuất ở ma trận quyền. Ẩn toàn bộ khối Màn liên quan bằng cấu hình có chú thích và giữ danh sách liên kết. | Thử bật/tắt, không để khoảng trống hoặc điểm Tab ẩn. Tuyến báo cáo vẫn hoạt động với Moderator. |
| R02c | SYS-001, SYS-003 | Kiểm tra số liệu theo quyền, lọc trạng thái từ lối tắt, chữ lớn, tương phản, bàn phím và thiết bị nhỏ. | Thử 390 và 1440 px, phóng to 200%, Ctrl+K, Escape, trả tiêu điểm và kiểm tra axe. |
| R02d | SYS-004 | Thiết kế sửa theo từng loại bản ghi. Đầu tiên thử trên danh mục ở bản sao cục bộ sau khi chốt hợp đồng dữ liệu. | Sửa đúng trường, hủy không ghi, tải lại giữ kết quả, hai tab sửa cùng bản ghi thì lần sau bị từ chối. |

Tên mã rút gọn trong kế hoạch đều có tiền tố ADM-. R02 có thể chuẩn bị dữ liệu và kiểm thử ngay. Áp dụng thay đổi giao diện thật sau khi biết tệp mà bản triển khai sử dụng. R03 phải kiểm tra quyền trước khi bật ghi dữ liệu tích hợp.

### Hợp đồng dữ liệu cho hai lỗi đã báo

**Danh mục.** `apps/api/operations/catalog.ts` trả hai giá trị NULL cho thuộc tính và thứ tự. `create.ts` mới nhận tên và mã cha. Bảng gốc trong `archive/cuog-api/shared/sql/enab_GD1_PostgreSQL_v2.sql` không có rules. Migration `supabase/migrations/20261220175559_vu_lam_workspace_integration.sql` thêm rules. `apps/api/src/workspace/index.ts` đọc revision, attributes và origin_evidence_required. `products.ts` dùng quy tắc khi xử lý sản phẩm. Đối chiếu schema đang chạy và nguồn thứ tự hiển thị trước khi đề xuất migration. Không chạy lại toàn bộ migration trên dữ liệu dùng chung.

| Đầu vào | Trên bảng | Trong chi tiết hoặc khi lưu |
|---|---|---|
| attributes rỗng, cờ false | Chưa thiết lập thuộc tính · Không yêu cầu minh chứng xuất xứ | Hiện phiên bản và cờ riêng. Giữ nguyên false khi lưu. |
| Có thuộc tính, cờ true | Tên hoặc số thuộc tính · Yêu cầu minh chứng xuất xứ | Liệt kê từng trường và điều kiện bắt buộc. Kiểm tra ảnh hưởng đến Seller. |
| NULL, thiếu cờ hoặc sai kiểu | Chưa có dữ liệu hoặc Cấu hình không hợp lệ | Không suy diễn false. Không tự ghi đè cấu hình lỗi. |
| Thuộc tính lạ, văn bản dài, HTML, công thức CSV | Chỉ hiển thị trường đã duyệt, ngắt dòng hợp lý | Hiển thị dạng văn bản, không thực thi. Giữ bảo vệ công thức và giới hạn dữ liệu xuất. |

Giữ payload có kiểu cho các trường cấu hình. Không phân tích JSON trên mọi ô. Tách nhãn tiếng Việt khỏi mã dùng để lọc và ghi. Phân biệt phiên bản quy tắc với revision dùng chống ghi đè. Không thay đổi ID, điểm đánh giá của Buyer hoặc trường hệ thống qua biểu mẫu chung.

**Màn liên quan.** SYS-003 và SYS-004 vẫn yêu cầu điều hướng liên quan. Đề xuất ẩn khối giao diện theo yêu cầu hiện tại, giữ ánh xạ và kiểm tra quyền. Nếu BA chỉ muốn bỏ liên kết từ reviews đến reports, bật lại khối và ẩn riêng cặp đó. Không xóa màn Community, API, dữ liệu hoặc quyền. Trên Cuog mặc định, Catalog và Moderator không cùng quyền xem hai màn nên cần dữ liệu thử có liên kết hợp lệ để kiểm tra thay đổi toàn cục.

## Đợt nghiệp vụ và phụ thuộc

Đường dẫn dưới đây tính từ `apps/api/operations/`. Giao diện dùng `apps/web/app/admin/portal/` với page.tsx, Records.tsx, ReviewDetails.tsx, transport.ts, portal.css, prototype.css và proxy service. Đây là điểm kiểm tra trên Cuog. Cần xác minh lại sau R00.

| Đợt | Phụ thuộc | Tệp và việc chính | Thử bắt buộc |
|---|---|---|---|
| R03 · Hệ thống | R02, R00 cho đăng nhập thật | server.ts, sources.ts, reviews.ts, monitoring.ts. Phiên, phạm vi theo nhiệm vụ, nhân sự, truy cập tệp, nhật ký trước/sau, xuất dữ liệu. | Sai vai trò, truy cập trực tiếp, hết hạn, thu hồi phiên, khóa nhân sự, che dữ liệu. Không cho mã demo vào môi trường thật. |
| R04 · Xác minh | R03 | identity.ts, reviews.ts. Chủ thể, ủy quyền, tài liệu, khảo sát, so sánh phiên bản và shop. | Ba loại chủ thể, hồ sơ trùng, ủy quyền hết hạn, yêu cầu bổ sung, nộp lại, duyệt hai lần chỉ tạo một shop. |
| R05 · Danh mục | R02, R03, shop R04 | catalog.ts, create.ts. Danh mục, SKU, tồn kho, kiểm duyệt và lịch sử. | Chặn vòng lặp danh mục, SKU sai shop, giảm dưới tồn giữ chỗ, sửa điểm Buyer. |
| R06 · B2B | R04–05, dữ liệu đơn R07 cho KPI | business.ts, channels.ts, monitoring.ts, reviews.ts. Hồ sơ, Pilot, năng lực, RFQ, giá, đàm phán và đánh giá. | Thiếu bằng chứng, sai MOQ, công suất thiếu, kỳ 90 ngày và mẫu số 0. Thu hồi một Grant không sửa Grant khác. |
| R07 · Đơn hàng | R05, phối hợp R08 | fulfilment.ts, delivery.ts. Đặt hàng, đóng gói, giao, ngoại lệ, hoàn hàng. | Sự kiện lặp hoặc đến sai thứ tự, không giao trước đóng gói, đối chiếu dòng thời gian và tồn kho. |
| R08 · Tài chính | R07, xác nhận kênh | finance.ts, receipts.ts, reviews.ts. Callback, ngoại lệ, hoàn tiền, phí, ngân hàng, nguồn và kỳ thanh toán. | Sai số tiền, callback muộn, chứng từ dùng lại, hoàn một phần, không ghi nhận hai lần. Chỉ thử dữ liệu giả. |
| R09 · Nội dung | R02–03, đồng thuận R13 khi có | catalog.ts, versions.ts. Nháp, duyệt, lịch, xem trước máy tính và điện thoại, khôi phục. | Không công bố khi chưa duyệt, kiểm tra bản công khai độc lập với nháp và quyền xem trước. |
| R10 · Hỗ trợ | R03–04, R13 | fulfilment.ts, server.ts. Phiếu, ủy quyền, đặt lịch hỗ trợ, phí và năng lực. | Hai yêu cầu tranh suất cuối, hủy chỉ trả suất một lần, ủy quyền bị thu hồi chặn thao tác kế tiếp. |
| R11 · Academy | R03, nguồn sự kiện học | academy.ts, channels.ts. Khóa học, bài bắt buộc, bài thi, chứng nhận và danh sách chờ. | Tiến độ 100% nhưng thiếu bài bắt buộc, cấp trùng và hai lượt đăng ký suất cuối. |
| R12 · Community | R03, R07–08 cho đấu giá | community.ts, channels.ts, receipts.ts. Báo cáo, kháng nghị, live, đấu giá, hậu mãi và Mentor. | Khôi phục đúng bài, giá thấp hoặc đến sau đóng phiên, hai giá đồng thời, người thắng và thanh toán khớp. |
| R13 · Tác động | R03–04, làm phần đồng thuận trước R09–10 | community.ts, sources.ts, server.ts. Đồng thuận theo chủ thể, mục đích và báo cáo. | Rút đồng thuận, sai chủ thể, lọc dữ liệu xuất và báo cáo phát sinh sau khi rút. |
| R14 · Liên thông | Thiết kế ngay, nối từng đợt sau khi đầu nhận sẵn sàng | channels.ts, monitoring.ts, receipts.ts, demo.mjs, demo.sql. 59 tình huống, thời gian giả lập và phục hồi. | Đầu vào đúng/sai/lặp, xem kết quả ở màn nhận, khôi phục không tự đánh dấu thành công. |
| R15 · Nghiệm thu | R00 và R02–14 | check.mjs, browser.mjs, tài liệu và ma trận. Đối chiếu từng mã, kiểm tra nhánh tích hợp và cài mới. | Tách kết quả demo, tích hợp và BA. Ghi rõ mục chưa đủ chứng cứ hoặc còn chờ. |

## Thứ tự thực hiện và điều kiện hoàn tất

1. R02a–b trước. Chuẩn bị bộ dữ liệu thử cho 59 luồng từ đầu. R00 có thể chen vào bất kỳ lúc nào khi nhận được nhánh. Đối chiếu lại trước khi chuyển phần sửa lên giao diện tích hợp.
2. R02c–d và R03. Tách quyền xem, tạo, sửa, xử lý và xuất. API xác minh phiên, phạm vi bản ghi, trạng thái và trường cho phép. Với cập nhật, gửi ID, phiên bản, phần sửa hợp lệ và lý do. Ghi thay đổi và nhật ký trong cùng giao dịch. Trả 409 nếu dữ liệu đã đổi, không tự ghi đè.
3. R04, R05 và phần đồng thuận R13. Sau đó R07, R08, R06 và các luồng tài chính của R12. R09–11 và phần cộng đồng độc lập có thể làm khi nguồn dữ liệu liên quan sẵn sàng. Hoàn tất báo cáo R13 sau khi có dữ liệu.
4. R14 chỉ chạy điều khiển giả lập trong môi trường thử. Tách dữ liệu từng lần chạy, giữ khóa kênh và chứng từ phía máy chủ. Ghi mã sự kiện, nguồn, đích, kết quả, số lần thử. Không đổi giờ hệ điều hành hoặc gọi ngân hàng. Đồng hồ thử phải đặt lại được.
5. R15 kiểm tra trên bản cài sạch và bản tích hợp. Thử vai trò đúng và sai, URL trực tiếp, dữ liệu trống, lỗi mạng, hết phiên, ghi đồng thời, dữ liệu sau tải lại, thao tác bàn phím và hiển thị trên điện thoại. So sánh ảnh với phiên bản BA đã duyệt.

**Mỗi lần bàn giao.** Dừng demo trong môi trường thử riêng trước khi chạy `pnpm admin:demo:test` và `pnpm admin:demo:browser` lần lượt. Chạy `pnpm exec tsc -p apps/api/operations --noEmit` và `pnpm exec tsc -p apps/web --noEmit`. Dùng `pnpm admin:demo` để thử thủ công. Không dừng phiên người khác. Với nhánh tích hợp, bổ sung bộ test của nhánh và kiểm tra các luồng dùng chung ngoài Admin bị ảnh hưởng.

**Bằng chứng.** Ghi mã ADM, SHA, môi trường, vai trò, ID giả, bước thực hiện, mong đợi, thực tế và liên kết bằng chứng đã che dữ liệu. Chỉ ghi Đạt khi thử đủ quy tắc. Tải được bảng không đủ để xác nhận nghiệp vụ. Mục chưa có dữ liệu hoặc phụ thuộc nhánh khác ghi rõ lý do. Cập nhật ma trận, tài liệu, kiểm tra diff và đẩy từng đợt lên Cuog. Không tự merge vào main.

**Khôi phục.** Tách phần giao diện, API và migration thành thay đổi có thể hoàn tác riêng. Giữ dữ liệu cũ đọc được khi bổ sung trường. Thử migration trên bản sao, xác minh số liệu trước và sau, chuẩn bị cách trở lại phiên bản cũ. Nếu lỗi, tắt tính năng mới hoặc hoàn tác commit liên quan. Không reset volume, sửa lịch sử Git hoặc xóa nhật ký.

## Những điểm cần xác nhận trước khi tích hợp

| Người xác nhận | Điểm cần chốt | Trong lúc chờ |
|---|---|---|
| Trưởng nhóm | Nhánh, SHA triển khai, đường dẫn, cách xác thực, API và schema hiện hành | Làm trên demo và tách kiểm thử phần dùng lại được. |
| BA | Ẩn toàn bộ Màn liên quan hay chỉ cặp reviews → reports, cần lối tắt thay thế ở đâu | Giữ dữ liệu liên kết, lập phương án ẩn có thể đảo ngược. |
| BA và phụ trách dữ liệu | Thứ tự danh mục, đơn vị KPI, quy tắc ngoại lệ, trường được sửa và quyền xuất | Không tự đặt giá trị mặc định cho dữ liệu chưa biết. |
| Phụ trách từng kênh | Mẫu sự kiện, định danh, bằng chứng, xử lý lặp, trạng thái đích và môi trường thử | Dùng sự kiện giả và đánh dấu rõ phần chưa kiểm tra với nguồn thật. |
