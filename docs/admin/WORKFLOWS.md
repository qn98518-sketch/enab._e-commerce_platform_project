# Admin V1.3 · 33 màn bổ sung

Đã nối 33 mã màn cuối của [danh sách tích hợp](CUONG_INTEGRATION.md). Trong 150 màn hiện không còn mã chờ triển khai. [Bảng 214 yêu cầu](TRACEABILITY.md) phân biệt chức năng local, mô phỏng và các ca liên thông cần nghiệm thu.

## Phạm vi

| Nhóm | Số màn | Chức năng |
|---|---:|---|
| Tiếp nhận từ tài khoản | 6 | Vi phạm sản phẩm, đóng gói hoặc lấy hàng, quyền riêng tư, cam kết B2B, xét lại quyền B2B và đồng thuận báo cáo tác động |
| Quản trị và điều phối | 13 | Vận chuyển, phí, đội hỗ trợ, danh mục Academy, báo cáo tác động, báo cáo vận hành, mẫu thông báo, tích hợp, sao lưu, bảo mật, rà soát ảnh, lời mời B2B và hướng dẫn |
| Giám sát | 5 | Nhật ký truy cập, phiên quản trị, tài khoản Community, lịch sử quyền B2B và callback khớp giao dịch |
| Phiên thử | 8 | Trò chuyện, lô, giá đặt, đơn, giao nhận, tài chính đấu giá, Donate và chi trả |
| Tra cứu liên thông | 1 | Tìm 59 luồng theo tên hoặc mã, mở màn được cấp quyền và thử mốc thời gian riêng |

## Thử theo vai trò

1. Người dùng vào **Hỗ trợ → Yêu cầu chuyên biệt** tại /support. Sau khi quản trị viên phản hồi, thông báo nội bộ dẫn về /support?case=<mã hồ sơ>. Danh sách lấy tối đa 100 hồ sơ gần nhất của tài khoản.
2. Quản trị viên mở /admin. Sáu hàng đợi mới hiển thị theo quyền. Quyết định được kiểm tra theo phiên bản, người phụ trách và quyền của người gửi. Mỗi lệnh lưu lịch sử và khóa gửi lại trong cùng giao dịch.
3. Với dịch vụ tại chỗ, tạo và kích hoạt đội hỗ trợ, nhận yêu cầu đúng dịch vụ và địa bàn, hẹn lịch và báo chi phí. Khách xác nhận trước khi đội bắt đầu đúng lịch. Khách không cần quyền xem danh bạ nội bộ.
4. Với B2B, gửi lời mời cho gian hàng hoạt động. Chủ gian hàng chấp nhận, nộp hồ sơ theo SKU và ký cam kết. Khi đã có hồ sơ ký, cần duyệt cam kết tại đúng màn trước khi cấp Pilot. Vẫn phải có chính sách hiệu lực, đủ bốn Gate và hạn phù hợp. Tự nguyện dừng chặn giao dịch mới. Quyết định thay đổi đúng quyền và giữ đơn đã chốt.
5. Với sản phẩm bị phản ánh, kiểm tra phiên bản và người duyệt độc lập trước khi dừng bán. Rút đồng thuận loại chủ thể khỏi các lần tổng hợp sau. Hướng dẫn đã duyệt và xuất bản xuất hiện trong Hỗ trợ. Danh mục Academy bị khóa không được chọn cho khóa học mới.
6. Thu hồi phiên chặn các yêu cầu API tiếp theo của phiên đã ghi nhận. Khóa Community chặn thao tác ghi của tài khoản trong Community, vẫn giữ lối kháng nghị. Quản trị viên không thể tự khóa mình qua hai chức năng này.
7. Dùng /admin?section=channel-preview để bắt đầu phiên thử riêng. Tạo một lô, mở, đặt giá, tăng thời gian, kiểm tra người thắng, thử đối soát và xử lý giao hàng hoặc tranh chấp. Donate dùng nguồn giao dịch riêng. Đặt lại chỉ xóa trạng thái phiên thử của chính tài khoản.

## Dữ liệu và giới hạn

- [Migration 20261227033304](../../supabase/migrations/20261227033304_admin_workflows.sql) bổ sung sáu bảng, chính sách RLS, kiểm tra phiên bị thu hồi và quyền đọc các cột sự kiện cần thiết. Đã áp trên Supabase enab và đối chiếu lịch sử migration. Không gán thêm quyền cho người dùng hay thêm dữ liệu mẫu.
- Thử ghi bằng PostgreSQL trong bộ nhớ với bảng nền và quyền mô phỏng. Dùng vai trò enab_app, chạy các truy vấn mới và rollback cả migration. Kết quả kiểm thử trên Supabase được ghi riêng bên dưới.
- Cấu hình vận chuyển, phí, thông báo, tích hợp, an toàn và biên bản sao lưu phục vụ quản trị nội bộ. Chưa kích hoạt nhà cung cấp, tính phí, gửi tin ra ngoài, sửa xác thực hoặc khôi phục dữ liệu. Rà soát ảnh kiểm tra dữ liệu ảnh hiện có. Không gọi AI bên ngoài.
- Phiên thử dùng dữ liệu tách theo tài khoản, tối đa một lô và một khoản Donate mỗi lần. Không phát video, chuyển tiền, tạo đơn Marketplace hoặc thay đổi tồn kho. Mốc thời gian mô phỏng không đổi đồng hồ vận hành. Màn callback thật chỉ đọc sự kiện đã nhận khớp đối tác và mã giao dịch.

## Kết quả tại máy ngày 27/12/2026

- TypeScript shared và API, bản build Next và quét 45 tệp trình duyệt đều đạt. 179 kiểm thử tự động đạt, không bỏ qua ca nào.
- PostgreSQL trong bộ nhớ chạy 24 truy vấn, sáu hàng đợi bổ sung, thao tác trên 19 loại hồ sơ, thu hồi phiên, khóa Community và tách phiên thử. Sau rollback, bảng admin_case không còn tồn tại trong DB thử.
- Chrome kiểm tra 33 màn ở chiều rộng 390 px, tạo danh mục Academy, theo dõi lô qua nhiều màn, tiến đồng hồ thử, mở đúng hồ sơ từ thông báo và gửi yêu cầu. Kịch bản dùng API giả lập. Bài kiểm tra trình duyệt này dùng dữ liệu tách biệt.

## Kiểm tra trên Supabase trước khi cấp Super Admin ngày 27/12/2026

- Lịch sử Supabase ghi nhận admin_workflows phiên bản 20261227033304. Sáu bảng mới bật RLS. Vai trò anon và authenticated không có quyền đọc bảng trực tiếp. Kết nối enab_app đọc được các cột cho phép và gọi được hàm kiểm tra thu hồi phiên.
- 109 truy vấn và 19 hàng đợi qua kiểm tra cấu trúc. Khi thực thi dưới RLS của ứng dụng có 39 truy vấn trả về ít nhất một dòng. Hai tài khoản QA thấy lần lượt 78 và 97 mục. Tài khoản thứ nhất đọc đúng quyền 58 bảng, 11 bảng có dữ liệu. Đây là lần đo trong quá trình kiểm tra.
- admin-live-coverage.cjs kiểm tra danh mục, phiên bản cũ, cô lập yêu cầu riêng tư, phản ánh và rà soát ảnh sản phẩm đang bán, phiên và mô phỏng. Các thay đổi thử được rollback. admin-domain-cloud.test.ts đạt 9 nhóm và admin-b2b-cloud.test.ts đạt 3 nhóm. Không gán thêm quyền, thay đổi dấu xác minh hoặc chuyển tiền.
- Chrome chạy bản build tại máy với dữ liệu của tài khoản QA thứ hai lấy qua AdminService, giao dịch READ ONLY và một phiên giao diện giả lập. 60 bảng đã hiển thị, 17 bảng mở được chi tiết và 43 bảng trống. Không lưu nội dung từng dòng. Chưa xác minh đăng nhập Supabase Auth trên trình duyệt bằng tài khoản QA thật.
- Gian hàng QA chưa có tài khoản nhận tiền được xác minh. Đã xác nhận chặn cấp Pilot. Chưa chạy đường thành công qua chào bán, yêu cầu báo giá và giữ hàng đến đơn B2B trên DB thật. Quyền QA chưa bao phủ toàn bộ 150 màn.

## Kiểm tra sau khi cấp Super Admin ngày 27/12/2026

- [Biên bản phân quyền](DATABASE_APPLIED.md) ghi rõ thay đổi vai trò. AdminService trả đủ 150 mã màn thuộc 11 nhóm, có quyền quản lý từng nhóm và quyền cấp vai trò. Tổng quan có 19 hàng đợi. Danh sách đơn hàng có 18 đơn tại thời điểm đo.
- Chrome mở đủ 104 màn dạng bảng. 39 màn có dữ liệu mở được hộp chi tiết bản ghi đầu tiên. 65 màn hiển thị trạng thái trống. Không có lỗi hiển thị trong lượt chạy này.
- 46 màn còn lại qua kiểm tra tiêu đề, phản hồi đọc và cảnh báo trong vùng quản trị. Gồm 8 màn hồ sơ, 1 duyệt sản phẩm, 2 xác minh, 5 tài chính, 9 CMS, 8 Academy, 2 hỗ trợ, 1 chính sách, 1 giao hàng, 8 mô phỏng và 1 xem trước. Một số màn dùng chung giao diện và yêu cầu dữ liệu.
- Kịch bản chạy Next cục bộ với phiên giao diện giả lập. Dữ liệu quản trị lấy qua dịch vụ hoặc controller thật bằng enab_app trong giao dịch READ ONLY, lưu tạm trong bộ nhớ. Hai câu SELECT dùng chung với thao tác ghi ở phần hồ sơ và sản phẩm bỏ khóa FOR UPDATE riêng trong bài kiểm tra. Các điều kiện quyền và truy vấn lọc giữ nguyên. Chưa kiểm tra tranh chấp khóa. Chín màn mô phỏng hoặc xem trước vẫn dùng dữ liệu thử.
- Nhật ký Production ghi nhận lần truy cập của tài khoản sau khi cấp quyền. Kết nối tới tab trình duyệt thật bị ngắt sau khi tải lại. Chưa xác nhận trực quan toàn bộ hành trình đăng nhập qua Supabase Auth. Kiểm tra đọc không bao gồm duyệt hồ sơ, chuyển tiền, phát video hoặc mọi nhánh của 214 yêu cầu. Điều kiện tài khoản nhận tiền cho Pilot B2B vẫn chưa đạt.

## Lặp lại kiểm tra

- Build @enab/shared trước khi kiểm thử API và web. Chạy pnpm test:admin trong apps/api.
- Chạy pnpm test:admin:postgres trong apps/api khi có @electric-sql/pglite 0.3.14 trong đường dẫn nạp module của Node. Kịch bản tự tạo DB bộ nhớ, không dùng chuỗi kết nối của ứng dụng.
- Chạy bản build Next trên 127.0.0.1 cổng 3047, sau đó chạy node scripts/admin-cuong-ui.mjs từ thư mục gốc. Có thể đổi cổng qua ADMIN_QA_PORT. Kịch bản Chrome dùng phiên và API giả lập, chặn kết nối ra ngoài.
- Khi tài khoản QA thứ hai có quyền xem toàn bộ, chạy Next trên 127.0.0.1 như trên. Từ apps/api, dùng `node --import tsx scripts/admin-live-ui.mjs` cho các bảng và `node --import tsx scripts/admin-live-ui.mjs --modules` cho các màn chuyên biệt. Bài kiểm tra không tự cấp quyền.
- Chạy kiểm tra chỉ đọc admin-read-models-readonly.ts. Từ apps/api dùng node --import tsx scripts/admin-live-coverage.cjs --run để kiểm tra Supabase bằng hai tài khoản QA và rollback. Đối chiếu từng tiêu chí trong TRACEABILITY.md.
