# enab. Business · Ghi chú thay đổi giao diện

**Ngày 15/12/2026 · Phạm vi** — Trang chủ Business, danh mục, nhà cung cấp, hồ sơ năng lực, yêu cầu báo giá và hộp thư báo giá.

## Vì sao thay đổi

Trước đây, trang Business hiển thị cả đầu trang Marketplace và thanh điều hướng Business. Hai logo, hai nhóm liên kết và ô tìm kiếm bán lẻ khiến người mua khó biết mình đang tìm sản phẩm trong Business hay trên toàn sàn. Việc chọn kết quả tìm kiếm trên đầu trang còn đưa người mua ra khỏi luồng báo giá.

| Thay đổi | Lý do |
| --- | --- |
| Giữ thanh chuyển dịch vụ màu xanh ở phía trên và đánh dấu Business. Trên điện thoại, ưu tiên Marketplace, Academy, Community và Business. | Người mua có thể quay lại Marketplace hoặc đổi dịch vụ bằng một lần nhấn. Kênh người bán và Trợ giúp vẫn có trong menu trên màn hình nhỏ. |
| Dùng một đầu trang với logo enab. Business và bốn mục Tổng quan, Sản phẩm, Nhà cung cấp, Yêu cầu của tôi. | Giúp người mua nhận ra khu vực hiện tại và thấy nội dung chính sớm hơn. Chọn logo để về tổng quan Business. |
| Dùng chung đầu trang với Marketplace, gồm ô tìm kiếm, biểu tượng và hàng danh mục. | Người dùng tìm ở cùng một vị trí. Tại Business, kết quả chỉ gồm nguồn hàng B2B. Danh sách sản phẩm và nhà cung cấp cập nhật khi gõ. |
| Thay Giỏ hàng bằng Yêu cầu báo giá và dùng Danh mục B2B theo nhu cầu. | Người mua có thể bắt đầu hỏi giá mà không rời Business. |
| Trên điện thoại, đưa bốn liên kết Business và Yêu cầu báo giá vào menu. Giữ thanh chuyển dịch vụ, ẩn thanh mua sắm ở cuối màn hình. | Dành chỗ cho nội dung và tránh nhầm giỏ hàng bán lẻ với yêu cầu báo giá. |
| Chỉ giữ đầu trang cố định trên màn hình rộng với cỡ chữ thông thường. | Dành chỗ cho biểu mẫu khi dùng điện thoại hoặc phóng to chữ. |

## Cách kiểm tra

1. Mở [Business](http://127.0.0.1:3000/business). Chọn **Nhà cung cấp**, tìm **Nhà Mây** và mở hồ sơ. Mục **Nhà cung cấp** vẫn được đánh dấu.
2. Tạo yêu cầu báo giá từ sản phẩm. Mở rồi đóng **Trợ năng** và kiểm tra dữ liệu vừa nhập.
3. Chọn **Marketplace** trên thanh chuyển dịch vụ màu xanh. Đầu trang bán lẻ xuất hiện trở lại. Quay lại Business bằng nút Quay lại của trình duyệt.
4. Xem [ảnh máy tính](screenshots/business.png), [ảnh điện thoại](screenshots/business-390.png) và [menu điện thoại](screenshots/business-menu-390.png).

Thay đổi này chỉ áp dụng cho giao diện Business. Quy trình báo giá, giỏ hàng và dữ liệu mô phỏng giữ nguyên.

## Đối chiếu trang Business với mẫu HTML và sitemap

Đối chiếu ngày 15/12/2026 với `enab-business-homepage-final.html`, trang 7 của Master Sitemap V2.0, mục 15 của SRS V0.2 và quy tắc thương hiệu BIS. Phạm vi triển khai là Business. Các khu vực còn lại bên dưới là nhận xét để BA lập kế hoạch.

[Trước khi sửa](docs/business/before.png) · [Mẫu HTML khi mở ngoại tuyến](docs/business/reference.png) · [Bản mới](screenshots/business.png) · [Bản mới trên điện thoại](screenshots/business-390.png)

| Trước | Sau | Vì sao |
| --- | --- | --- |
| Ảnh đơn và một đoạn giới thiệu chung | Cụm ảnh xưởng may, công đoạn may và đan lát lấy từ mẫu. Hai lối vào để tìm hàng hoặc gửi yêu cầu ngay. | Người đã có quy cách không cần xem hết danh mục. Người đang tìm ý tưởng thấy sản phẩm được làm như thế nào. |
| Bốn sản phẩm gợi ý, đưa người mua về trang bán lẻ | Năm nhóm nhu cầu, bộ lọc tức thời, chi tiết B2B, liên kết đến hồ sơ và báo giá đúng sản phẩm. | Bên mua cần hỏi đơn giá theo lô, số lượng tối thiểu và ngày giao. Giá lẻ không phải cam kết bán sỉ. |
| Tên gian hàng, nhóm sản phẩm và nhãn | Thêm mô tả năng lực, điều kiện cần xác nhận, liên kết xem hồ sơ và hỏi giá. | Xác minh danh tính không đồng nghĩa với xác nhận công suất hay chất lượng. |
| Phần hướng dẫn ngắn cuối trang | Câu chuyện người thợ, phiên chợ minh họa, tiêu chí hòa nhập, năm cách mua, quy trình bốn bước và sáu câu hỏi thường gặp. | Có thể xem cách đặt mẫu, đặt định kỳ, in logo và hỏi về hóa đơn trước khi điền biểu mẫu. |
| Hành trình kết thúc ở báo giá | Ghi chú theo dõi riêng, ghi nhận vấn đề và yêu cầu mới cho cùng sản phẩm. | Người mua có thể ghi lại tiến độ mà không phát sinh đơn hàng hay thanh toán. |

**Các điểm chủ động khác mẫu.** Giữ thanh chuyển dịch vụ và một đầu trang Business theo quyết định trước. Ô tìm kiếm trên đầu trang chỉ tìm nguồn hàng B2B. Chuyển chiến dịch minh họa xuống dưới danh sách nhà cung cấp để ưu tiên việc tìm hàng. Dùng ảnh khác nhau cho phần lớn nhóm nhu cầu và hàng nổi bật. Giảm nhãn tiếng Anh lặp lại. Dùng danh sách cho giải pháp và câu hỏi, dành thẻ có ảnh cho hàng hóa và nhà cung cấp. Không gán câu chuyện báo chí cho gian hàng mẫu.

### Mức độ đáp ứng trang 7

| Hạng mục | Trạng thái trong bản mẫu | Cần chốt trước khi vận hành |
| --- | --- | --- |
| BIZ-01, BIZ-02, tìm và xem hồ sơ nhà cung cấp | Có thể duyệt theo nhu cầu, tìm không dấu, lọc theo ngành, xem chi tiết và hỏi giá. | Năm nhóm là bộ lọc minh họa. Cần dữ liệu năng lực, số lượng tối thiểu và quyền công khai từ nhà cung cấp. |
| RFQ-01, RFQ-02, RFQ-03 | Tạo, kiểm tra, gửi thử, nhận mã, xem lịch sử, trạng thái và báo giá. | Mỗi yêu cầu hiện gửi tới một nhà cung cấp cho một sản phẩm. Chưa có hạn phản hồi, hủy hay gửi nhiều bên. |
| Seller Hub | Hộp thư mẫu, xác nhận năng lực, từ chối hoặc báo giá, điều kiện và ngày giao. | Cần phân quyền máy chủ, tách hộp thư từng gian hàng và bảo vệ lịch sử. |
| Thực hiện giao dịch có điều kiện | Người mua tự ghi tiến độ về điều khoản, chứng từ, mẫu thử, chất lượng, giao nhận, nghiệm thu và thanh toán. Mỗi yêu cầu có một ghi nhận vấn đề có thể chỉnh sửa. | Chưa ký hợp đồng, tải bằng chứng, tạo đơn, thu tiền, mở hồ sơ tranh chấp hay gửi cho hỗ trợ. Thông tin chỉ lưu trên trình duyệt. |
| Mở rộng P2 | Khi có hai phản hồi, người mua có thể so sánh báo giá. Có thể ghi mã PO, trạng thái phê duyệt mẫu và tạo lại yêu cầu. Nhà cung cấp có thể thêm một mức giá theo số lượng. | Cần luồng duyệt nhiều cấp trên máy chủ, phân quyền theo tổ chức, hợp đồng, giá nhiều bậc và mua lại tự động. |

### Đối chiếu các khu vực khác

Xem [bảng đối chiếu sitemap](docs/sitemap-review.md) và [bộ ảnh máy tính, điện thoại](screenshots/sitemap/index.html). Các màn hình dùng dữ liệu mô phỏng. Việc chuyển trạng thái trên thiết bị không thể thay thế xác thực, phân quyền hay phê duyệt trên máy chủ.
