# V1.3 screen and transition inventory

Default prototype role. Catalog also reads stores. Custom permissions and row scope may override defaults. These are UI rules only.

## identity

| Route | Screen | Role | Editor | Actions (source → target) |
|---|---|---|---|---|
|#buyers|Người mua|verification|—|Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)|
|#seller-app|Hồ sơ đăng ký Seller|verification|—|Duyệt (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt, Đang xét duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Từ chối)<br>Tiếp nhận xét duyệt (Chờ duyệt → Đang xét duyệt)<br>Phân công xét duyệt (Chờ duyệt, Đang xét duyệt → Đang xét duyệt)|
|#representatives|Quyền bán & đại diện|verification|—|Duyệt (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt, Đang xét duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Từ chối)|
|#stores|Gian hàng|verification|—|Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)|
|#claims|Claim hòa nhập & đồng thuận|verification|—|Duyệt (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt, Đang xét duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Từ chối)<br>Thu hồi claim (Đã duyệt → Đã thu hồi)<br>Gia hạn claim (Đã duyệt, Hết hạn → Đã duyệt)|
|#renewal|Tái xác minh & thu hồi|verification|—|Phân công (Chờ xử lý → Đang xử lý)<br>Thu hồi (Đang xử lý, Chờ xử lý → Đã thu hồi)<br>Gia hạn có minh chứng (Đang xử lý, Chờ xử lý → Đã xử lý)|
|#appeals|Giải trình & kháng nghị|verification|—|Phân công (Mới, Chờ xử lý → Đang xử lý)<br>Hoàn tất (Đang xử lý, Chờ xử lý → Đã xử lý)<br>Từ chối (Mới, Chờ xử lý, Đang xử lý → Từ chối)|
|#seller-evidence|Giấy tờ & khảo sát Seller|verification|—|Duyệt (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt, Đang xét duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Từ chối)<br>Nhận tài liệu bổ sung (demo) (Cần bổ sung, Từ chối → Chờ duyệt)|
|#seller-versions|Phiên bản hồ sơ Seller|verification|—|—|
|#buyer-history|Lịch sử hoạt động Buyer|verification|—|—|
|#seller-surveys|Khảo sát & năng lực Seller|verification|—|—|
|#seller-master|Seller Master & gian hàng liên kết|verification|—|—|
|#survey-detail|Chi tiết khảo sát theo chủ thể|verification|—|—|
|#seller-diff|So sánh phiên bản hồ sơ Seller|verification|—|—|

## catalog

| Route | Screen | Role | Editor | Actions (source → target) |
|---|---|---|---|---|
|#products|Product Master & SKU|catalog|yes|Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)|
|#product-review|Duyệt sản phẩm|catalog|—|Duyệt (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt, Đang xét duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Từ chối)|
|#taxonomy|Danh mục & thuộc tính|catalog|yes|Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)|
|#b2c-offers|B2C Offer|catalog|—|Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)|
|#inventory|Tồn kho & công suất|catalog|—|Ghi nhận kiểm tra (Cần kiểm tra → Đã kiểm tra)<br>Điều chỉnh tồn kho (Đang hoạt động, Đã kiểm tra → Đã kiểm tra)|
|#violations|Sản phẩm vi phạm & thu hồi|catalog|—|Tiếp nhận (Chờ xử lý → Đang xử lý)<br>Thu hồi sản phẩm (Đang xử lý, Chờ xử lý → Đã thu hồi)<br>Không vi phạm (Đang xử lý → Đã xử lý)|
|#reviews|Đánh giá sản phẩm|catalog|—|Ẩn đánh giá (Chờ xử lý, Đang hiển thị → Đang ẩn)<br>Khôi phục (Đang ẩn → Đang hiển thị)<br>Giữ nguyên (Chờ xử lý → Đang hiển thị)|
|#variants|Biến thể & thông tin SKU|catalog|yes|Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)|
|#stock-history|Lịch sử tồn kho & giữ chỗ|catalog|—|—|
|#ai-photo|AI kiểm tra ảnh & nhật ký|catalog|—|Mô phỏng kiểm tra lại (Cần kiểm tra, Thất bại → Đã xử lý)<br>Ghi nhận đánh giá (Cần kiểm tra → Đã xử lý)|

## b2b

| Route | Screen | Role | Editor | Actions (source → target) |
|---|---|---|---|---|
|#b2b-candidates|Ứng viên & lời mời B2B|b2b|—|Gửi lời mời (Đủ để đề xuất, Từ chối, Thiếu KPI, Tự đăng ký → Đã gửi lời mời)<br>Thẩm định hồ sơ tương đương (Tự đăng ký, Thiếu KPI → Đủ để đề xuất)|
|#b2b-app|Hồ sơ năng lực & cam kết|b2b|—|Phê duyệt cấp Pilot (Chờ duyệt, Đang xét duyệt, Cần bổ sung → Đã cấp Pilot)<br>Yêu cầu bổ sung (Chờ duyệt, Đang xét duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Đang xét duyệt, Cần bổ sung → Từ chối)|
|#b2b-grants|Cấp quyền & phạm vi B2B|b2b|—|Nâng lên Active (Pilot → Active)<br>Hạn chế (Pilot, Active → Restricted)<br>Tạm khóa (Pilot, Active, Restricted → Suspended)<br>Thu hồi quyền (Pilot, Active, Restricted, Suspended → Revoked)<br>Khôi phục Pilot (Suspended, Restricted → Pilot)<br>Xét gia hạn Pilot (Pilot → Pilot)<br>Dừng nhận RFQ mới (Pilot, Active, Restricted → Suspended)|
|#b2b-offers|Xét duyệt B2B Offer|b2b|—|Duyệt (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt, Đang xét duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Từ chối)<br>Tạm ẩn offer (Đã duyệt → Suspended)<br>Đưa vào xét duyệt lại (Suspended → Chờ duyệt)|
|#rfqs|RFQ & điều phối nguồn cung|b2b|—|Phân công nhà cung cấp (Mới, Đang xử lý → Đang xử lý)<br>Đóng RFQ (Đang xử lý, Đã báo giá → Đã đóng)<br>Từ chối (Mới, Đang xử lý → Từ chối)|
|#quotes|Báo giá & xác nhận giao dịch|b2b|—|Ghi nhận ngoại lệ (Chờ Buyer xác nhận, Đã chấp nhận → Cần xử lý)<br>Đóng ngoại lệ (Cần xử lý → Đã xử lý)|
|#b2b-orders|Đơn hàng B2B|b2b|—|Ghi nhận ngoại lệ (Đang xử lý → Cần xử lý)<br>Ghi kết quả (Cần xử lý → Đã xử lý)<br>Xác nhận hoàn tất theo mốc (Đang xử lý, Đã xử lý → Hoàn tất)<br>Hủy đơn B2B (Đang xử lý, Cần xử lý → Đã hủy)|
|#b2b-performance|Hiệu suất & vi phạm B2B|b2b|—|Ghi nhận đánh giá (Đủ xem xét, Cảnh báo → Đã kiểm tra)<br>Chuyển xử lý (Cảnh báo, Đã kiểm tra → Cần xử lý)|
|#b2b-invitations|Lời mời & đăng ký B2B|b2b|—|Ghi nhận hết hạn (Đã gửi lời mời → Hết hạn)|
|#b2b-commitments|Cam kết và minh chứng B2B|b2b|—|Yêu cầu bổ sung (Chờ duyệt, Đang xét duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Từ chối)<br>Thu hồi cam kết (Đã duyệt → Đã thu hồi)<br>Xác minh chữ ký & cam kết (Chờ duyệt, Cần bổ sung → Đã duyệt)|
|#b2b-policy|Chính sách năng lực & ngưỡng B2B|b2b|yes|Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)|
|#b2b-order-events|Mốc sản xuất & bàn giao B2B|b2b|—|Phân công (Mới, Chờ xử lý → Đang xử lý)<br>Hoàn tất (Đang xử lý, Chờ xử lý → Đã xử lý)<br>Từ chối (Mới, Chờ xử lý, Đang xử lý → Từ chối)|
|#b2b-assessments|Minh chứng 4 Gate & năng lực|b2b|—|—|
|#b2b-negotiations|Thương lượng & phản hồi RFQ|b2b|—|—|
|#capacity-plans|Kế hoạch công suất & giữ chỗ|b2b|—|—|
|#b2b-enforcement|Cảnh báo & tái đánh giá B2B|b2b|—|—|
|#capability-review|Đánh giá năng lực theo Capability|b2b|—|Xác minh năng lực (Chờ duyệt, Cần bổ sung → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung → Từ chối)|
|#b2b-kpi-detail|Chi tiết KPI & mẫu số B2B|b2b|—|—|
|#b2b-review-cases|Tái đánh giá, kháng nghị & rút quyền B2B|b2b|—|Phân công (Chờ xử lý → Đang xử lý)<br>Từ chối (Chờ xử lý, Đang xử lý → Từ chối)<br>Ghi quyết định (Chờ xử lý, Đang xử lý → Đã xử lý)|

## orders

| Route | Screen | Role | Editor | Actions (source → target) |
|---|---|---|---|---|
|#orders|Đơn hàng B2C|operations|—|Ghi nhận ngoại lệ (Chờ xác nhận, Đang giao → Cần xử lý)<br>Cập nhật ngoại lệ (Cần xử lý → Đã xử lý)<br>Xác nhận hoàn tất giao hàng (Đang giao, Đã giao → Hoàn tất)<br>Ghi nhận Seller xác nhận (Chờ xác nhận → Đã xác nhận)<br>Xác nhận đã đóng gói (Đã xác nhận → Đã đóng gói)<br>Chấp thuận hủy trước bàn giao (Chờ xác nhận, Đã xác nhận, Đã đóng gói, Cần xử lý, Chờ lấy hàng → Đã hủy)|
|#order-exceptions|Ngoại lệ & đơn hủy|operations|—|Phân công (Mới, Chờ xử lý → Đang xử lý)<br>Hoàn tất (Đang xử lý, Chờ xử lý → Đã xử lý)<br>Từ chối (Mới, Chờ xử lý, Đang xử lý → Từ chối)|
|#shipments|Vận đơn & giao nhận|operations|—|Báo ngoại lệ (Đang giao, Chờ lấy hàng → Cần xử lý)<br>Ghi nhận xử lý (Cần xử lý → Đã xử lý)<br>Xác nhận bàn giao (Chờ lấy hàng, Đã xử lý → Đang giao)<br>Xác nhận đã giao (Đang giao → Hoàn tất)<br>Giao thất bại (Đang giao, Chờ lấy hàng → Cần xử lý)|
|#returns|Đổi trả & yêu cầu hoàn tiền|operations|—|Tiếp nhận (Chờ xử lý → Đang xử lý)<br>Từ chối (Chờ xử lý, Đang xử lý → Từ chối)<br>Xác nhận đã nhận hàng hoàn (Đang xử lý → Đã nhận hàng hoàn)<br>Chuyển Finance (Đã nhận hàng hoàn, Đang xử lý → Chờ hoàn tiền)|
|#disputes|Tranh chấp & bằng chứng|operations|—|Phân công (Mới, Chờ xử lý → Đang xử lý)<br>Hoàn tất (Đang xử lý, Chờ xử lý → Đã xử lý)<br>Từ chối (Mới, Chờ xử lý, Đang xử lý → Từ chối)|
|#carriers|Đối tác vận chuyển|operations|yes|Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)|
|#order-items|Dòng hàng & biến thể đơn|operations|—|—|
|#order-timeline|Timeline xử lý đơn hàng|operations|—|—|
|#fulfillment|Vòng đời giao nhận & vận đơn|operations|—|—|

## finance

| Route | Screen | Role | Editor | Actions (source → target) |
|---|---|---|---|---|
|#payments|Giao dịch thanh toán|finance|—|Ghi nhận kiểm tra (Đang xác minh, Thất bại, Thành công → Cần đối soát)<br>Xác nhận đối chiếu mẫu (Cần đối soát, Chờ hoàn tiền, Hoàn một phần, Đã hoàn tiền, Thành công → Đã đối soát)|
|#reconcile|Đối soát & sai lệch|finance|—|Tiếp nhận sai lệch (Cần đối soát → Đang xử lý)<br>Ghi kết quả đối soát (Đang xử lý, Khớp, Cần đối soát, Chờ đối soát → Đã đối soát)|
|#refunds|Hoàn tiền & điều chỉnh|finance|—|Duyệt yêu cầu hoàn (Chờ duyệt, Cần bổ sung → Đã duyệt)<br>Ghi nhận hoàn tiền mẫu (Đã duyệt → Đã hoàn tiền)<br>Từ chối (Chờ duyệt, Cần bổ sung → Từ chối)|
|#payouts|Chi trả Seller & điều chỉnh|finance|—|Duyệt chi trả (Chờ duyệt → Đã duyệt)<br>Ghi nhận chi trả mẫu (Đã duyệt → Đã chi trả)<br>Đề nghị điều chỉnh (Chờ duyệt, Đã duyệt → Cần bổ sung)|
|#fees|Cấu hình phí & ưu đãi|finance|yes|Xuất bản (Bản nháp, Đang ẩn → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)|
|#donate-finance|Tài chính Donate|finance|—|Tiếp nhận đối soát (Đang xác minh, Thành công → Cần đối soát)<br>Ghi kết quả mẫu (Cần đối soát, Chờ hoàn tiền, Hoàn một phần, Đã hoàn tiền, Thành công → Đã đối soát)<br>Tạo yêu cầu hoàn (Thành công, Đã đối soát → Chờ hoàn tiền)|
|#donate-payout|Chi trả Donate|finance|—|Duyệt mẫu (Chờ duyệt → Đã duyệt)<br>Ghi nhận chi trả mẫu (Đã duyệt → Đã chi trả)|
|#auction-finance|Thanh toán đấu giá|finance|—|Kiểm tra giao dịch (Đang xác minh, Thành công → Cần đối soát)<br>Ghi nhận đối chiếu (Cần đối soát, Chờ hoàn tiền, Hoàn một phần, Đã hoàn tiền, Thành công → Đã đối soát)<br>Đề nghị hoàn tiền đấu giá (Thành công, Đã đối soát, Hoàn một phần → Chờ hoàn tiền)|
|#finance-report|Báo cáo tài chính|finance|—|Xuất bản (Bản nháp, Đang ẩn → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)|
|#adjustments|Phiếu điều chỉnh tài chính|finance|yes|Duyệt (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt, Đang xét duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Từ chối)<br>Ghi sổ mẫu (Đã duyệt → Đã xử lý)|
|#bank-accounts|Tài khoản nhận chi trả|finance|—|Duyệt (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt, Đang xét duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Từ chối)|
|#payment-callbacks|Callback thanh toán & chống trùng|finance|—|—|
|#settlement-sources|Nguồn đối soát & chi trả|finance|—|—|
|#payment-exceptions|Giao dịch thanh toán bất thường|finance|—|Tiếp nhận (Chờ xử lý → Đang xử lý)<br>Đóng sau xử lý (Đang xử lý, Chờ xử lý → Đã xử lý)|
|#settlement-batches|Kỳ đối soát & chi trả|finance|—|—|

## cms

| Route | Screen | Role | Editor | Actions (source → target) |
|---|---|---|---|---|
|#banners|Banner & trang chủ|content|yes|Xuất bản (Đã duyệt → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)<br>Gửi duyệt (Bản nháp, Cần bổ sung, Từ chối → Chờ duyệt)<br>Duyệt nội dung (Chờ duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt → Từ chối)|
|#collections|Bộ sưu tập & sản phẩm nổi bật|content|yes|Xuất bản (Đã duyệt → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)<br>Gửi duyệt (Bản nháp, Cần bổ sung, Từ chối → Chờ duyệt)<br>Duyệt nội dung (Chờ duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt → Từ chối)|
|#stories|Câu chuyện & nội dung hòa nhập|content|yes|Xuất bản (Đã duyệt → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)<br>Gửi duyệt (Bản nháp, Cần bổ sung, Từ chối → Chờ duyệt)<br>Duyệt nội dung (Chờ duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt → Từ chối)|
|#vouchers|Voucher & chương trình ưu đãi|content|yes|Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)|
|#policies|FAQ & chính sách|content|yes|Xuất bản (Đã duyệt → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)<br>Gửi duyệt (Bản nháp, Cần bổ sung, Từ chối → Chờ duyệt)<br>Duyệt nội dung (Chờ duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt → Từ chối)|
|#b2b-cms|Nội dung Business B2B|content|yes|Xuất bản (Đã duyệt → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)<br>Gửi duyệt (Bản nháp, Cần bổ sung, Từ chối → Chờ duyệt)<br>Duyệt nội dung (Chờ duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt → Từ chối)|
|#cms-versions|Phiên bản & duyệt xuất bản|content|—|Trả lại chỉnh sửa (Chờ duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung → Từ chối)<br>Duyệt phiên bản (Chờ duyệt → Đã duyệt)<br>Xuất bản bản đã duyệt (Đã duyệt → Đã xuất bản)<br>Tạo bản nháp khôi phục (Đã xuất bản → Đã xuất bản)|
|#cms-slots|Bố cục trang & lịch hiển thị|content|yes|Xuất bản (Đã duyệt → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)<br>Gửi duyệt (Bản nháp, Cần bổ sung, Từ chối → Chờ duyệt)<br>Duyệt nội dung (Chờ duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt → Từ chối)|
|#featured-stores|Gian hàng nổi bật|content|yes|Xuất bản (Đã duyệt → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)<br>Gửi duyệt (Bản nháp, Cần bổ sung, Từ chối → Chờ duyệt)<br>Duyệt nội dung (Chờ duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt → Từ chối)|
|#cms-preview|Xem trước nội dung & bản duyệt|content|—|—|
|#publication-preview|Xem trước trang & lịch xuất bản|content|—|—|

## support

| Route | Screen | Role | Editor | Actions (source → target) |
|---|---|---|---|---|
|#tickets|Yêu cầu hỗ trợ|support|yes|Phân công (Mới, Chờ xử lý → Đang xử lý)<br>Hoàn tất (Đang xử lý, Chờ xử lý → Đã xử lý)<br>Từ chối (Mới, Chờ xử lý, Đang xử lý → Từ chối)<br>Phản hồi khách hàng (Đang xử lý, Chờ xử lý → Chờ phản hồi)<br>Mở lại ticket (Đã xử lý, Từ chối, Chờ phản hồi → Đang xử lý)<br>Chuyển bộ phận (Đang xử lý, Chờ phản hồi → Đang xử lý)|
|#physical|Dịch vụ đóng gói & lấy hàng|support|—|Chấp nhận yêu cầu (Đã phân công → Đang xử lý)<br>Từ chối (Chờ xử lý, Đã phân công → Từ chối)<br>Xác nhận hoàn thành (Đang xử lý → Đã xử lý)<br>Phân công nhân sự (Chờ xử lý → Đã phân công)<br>Ghi nhận lịch hẹn (Đang xử lý → Đã hẹn)<br>Bắt đầu phục vụ (Đã hẹn → Đang xử lý)<br>Hủy yêu cầu (Đã phân công, Đã hẹn, Đang xử lý → Hủy)|
|#assisted|Assisted Commerce & phạm vi hỗ trợ|support|—|Cấp quyền hỗ trợ (Chờ duyệt → Đang hoạt động)<br>Thu hồi (Đang hoạt động → Đã thu hồi)|
|#support-quality|Chất lượng dịch vụ hỗ trợ|support|yes|Xuất bản (Bản nháp, Đang ẩn → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)|
|#support-messages|Hội thoại hỗ trợ & phản hồi|support|—|Phản hồi (Mới, Đang xử lý → Đã xử lý)|
|#guidance|Hướng dẫn tác vụ & trợ năng|support|yes|Xuất bản (Đã duyệt → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)<br>Gửi duyệt (Bản nháp, Cần bổ sung, Từ chối → Chờ duyệt)<br>Duyệt nội dung (Chờ duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt → Từ chối)|
|#delegation-log|Nhật ký thao tác được ủy quyền|support|—|—|
|#support-teams|Nhân sự hỗ trợ tại địa phương|support|yes|Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)|

## academy

| Route | Screen | Role | Editor | Actions (source → target) |
|---|---|---|---|---|
|#courses|Khóa học & duyệt xuất bản|academy|yes|Duyệt nội dung (Chờ duyệt → Đã duyệt)<br>Xuất bản (Đã duyệt → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)<br>Yêu cầu chỉnh sửa (Chờ duyệt → Cần bổ sung)<br>Gửi nội dung duyệt (Bản nháp, Cần bổ sung → Chờ duyệt)<br>Từ chối (Chờ duyệt → Từ chối)|
|#course-categories|Danh mục & lộ trình học|academy|yes|Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)|
|#lessons|Chương, bài học & học liệu|academy|yes|Xuất bản (Đã duyệt → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)<br>Gửi duyệt (Bản nháp, Cần bổ sung, Từ chối → Chờ duyệt)<br>Duyệt nội dung (Chờ duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt → Từ chối)|
|#materials|Tài nguyên & trợ năng học tập|academy|yes|Duyệt (Chờ duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt, Đang xét duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Từ chối)<br>Công bố học liệu (Đã duyệt → Đã xuất bản)<br>Gửi duyệt (Bản nháp, Cần bổ sung, Từ chối → Chờ duyệt)|
|#instructors|Giảng viên & đơn vị đào tạo|academy|yes|Duyệt (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt, Đang xét duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Từ chối)|
|#quizzes|Bài kiểm tra & bài thực hành|academy|yes|Xuất bản (Đã duyệt → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)<br>Gửi duyệt (Bản nháp, Cần bổ sung, Từ chối → Chờ duyệt)<br>Duyệt nội dung (Chờ duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt → Từ chối)|
|#submissions|Bài nộp & đánh giá|academy|—|Phân công (Mới, Chờ xử lý → Đang xử lý)<br>Hoàn tất (Đang xử lý, Chờ xử lý → Đã xử lý)<br>Từ chối (Mới, Chờ xử lý, Đang xử lý → Từ chối)|
|#learners|Học viên & tiến độ|academy|—|Xác nhận ghi danh (Chờ xử lý → Đang học)|
|#certificates|Kết quả & chứng nhận|academy|—|Duyệt cấp (Chờ duyệt → Đã duyệt)<br>Thu hồi (Đã duyệt → Đã thu hồi)|
|#workshops|Workshop & lịch đào tạo|academy|yes|Xuất bản (Đã duyệt → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)<br>Gửi duyệt (Bản nháp, Cần bổ sung, Từ chối → Chờ duyệt)<br>Duyệt nội dung (Chờ duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt → Từ chối)|
|#event-regs|Đăng ký workshop & điểm danh|academy|—|Duyệt (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt, Đang xét duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Từ chối)<br>Ghi nhận điểm danh (Đã duyệt → Đã duyệt)<br>Hủy đăng ký (Chờ duyệt, Đã duyệt → Hủy)|
|#academy-report|Báo cáo đào tạo & phản hồi|academy|yes|Xuất bản (Bản nháp, Đang ẩn → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)|
|#chapters|Chương & xây dựng chương trình|academy|yes|Xuất bản (Đã duyệt → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)<br>Gửi duyệt (Bản nháp, Cần bổ sung, Từ chối → Chờ duyệt)<br>Duyệt nội dung (Chờ duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt → Từ chối)|
|#questions|Câu hỏi & đáp án|academy|yes|Xuất bản (Đã duyệt → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)<br>Gửi duyệt (Bản nháp, Cần bổ sung, Từ chối → Chờ duyệt)<br>Duyệt nội dung (Chờ duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt → Từ chối)|
|#learning-events|Tiến độ từng bài học|academy|—|—|
|#academy-dashboard|Tổng quan Academy|academy|—|—|
|#workshop-waitlist|Danh sách chờ workshop|academy|—|Xác nhận chỗ (Đang chờ → Đã xác nhận)<br>Hủy (Đang chờ → Hủy)|
|#academy-feedback|Phản hồi & đánh giá khóa học|academy|—|Tiếp nhận (Mới → Đang xử lý)<br>Phản hồi (Mới, Đang xử lý → Đã xử lý)<br>Ẩn phản hồi vi phạm (Mới, Đang xử lý, Đã xử lý → Đang ẩn)<br>Khôi phục (Đang ẩn → Mới)|
|#certificate-eligibility|Xét điều kiện phát hành chứng nhận|academy|—|—|

## community

| Route | Screen | Role | Editor | Actions (source → target) |
|---|---|---|---|---|
|#posts|Bài viết & thảo luận|moderator|—|Duyệt bài (Chờ duyệt → Đã xuất bản)<br>Ẩn bài (Đã xuất bản, Chờ duyệt → Đang ẩn)<br>Khôi phục (Đang ẩn → Đã xuất bản)|
|#comments|Bình luận & phản hồi|moderator|—|Cho hiển thị (Chờ duyệt → Đã xuất bản)<br>Ẩn bình luận (Đã xuất bản, Chờ duyệt → Đang ẩn)<br>Khôi phục (Đang ẩn → Đã xuất bản)|
|#groups|Nhóm & chủ đề|moderator|yes|Duyệt nhóm (Chờ duyệt → Đang hoạt động)<br>Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)|
|#members|Thành viên & vai trò nhóm|moderator|—|Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)<br>Cập nhật vai trò nhóm (Đang hoạt động → Đang hoạt động)|
|#mentors|Mentor & chuyên gia|moderator|yes|Duyệt (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt, Đang xét duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Từ chối)|
|#partners|Đối tác & trung tâm hỗ trợ NKT|moderator|yes|Duyệt (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt, Đang xét duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Từ chối)|
|#mentor-requests|Yêu cầu kết nối Mentor|moderator|—|Phân công (Mới, Chờ xử lý → Đang xử lý)<br>Hoàn tất (Đang xử lý, Chờ xử lý → Đã xử lý)<br>Từ chối (Mới, Chờ xử lý, Đang xử lý → Từ chối)|
|#tags|Xác minh tag Community|moderator|—|Duyệt (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt, Đang xét duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Từ chối)<br>Thu hồi tag (Đã duyệt → Đã thu hồi)<br>Tái xác minh tag (Đã duyệt, Hết hạn → Đã duyệt)|
|#lives|Livestream & quyền nhận Donate|moderator|—|Duyệt lên lịch (Chờ duyệt → Đã lên lịch)<br>Tạm dừng live (Đang phát, Đã lên lịch → Tạm dừng)<br>Cho phép tiếp tục (Tạm dừng → Đã lên lịch)<br>Hủy phiên (Bản nháp, Chờ duyệt, Đã lên lịch, Tạm dừng → Hủy)<br>Kết thúc live (Đang phát, Tạm dừng → Đã kết thúc)|
|#auction-lots|Phiên đấu giá & lô sản phẩm|moderator|—|Mở lô (Bản nháp, Đã lên lịch → Đang đấu giá)<br>Đóng lô (Đang đấu giá → Đã kết thúc)<br>Tạm dừng (Đang đấu giá → Tạm dừng)<br>Tiếp tục (Tạm dừng → Đang đấu giá)<br>Hủy lô (Bản nháp, Đang đấu giá, Tạm dừng → Hủy)<br>Chốt lô tạm dừng (Tạm dừng → Đã kết thúc)|
|#reports|Báo cáo vi phạm Community|moderator|—|Phân công (Mới, Chờ xử lý → Đang xử lý)<br>Hoàn tất (Đang xử lý, Chờ xử lý → Đã xử lý)<br>Từ chối (Mới, Chờ xử lý, Đang xử lý → Từ chối)|
|#community-sanctions|Xử lý vi phạm & khiếu nại|moderator|—|Duyệt (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt, Đang xét duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Từ chối)<br>Gỡ hạn chế (Đã duyệt → Đã thu hồi)<br>Ghi quyết định kháng nghị (Đã duyệt, Cần bổ sung → Đã xử lý)|
|#topics|Danh mục & chủ đề Community|moderator|yes|Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)|
|#live-monitor|Giám sát phiên live|moderator|—|—|
|#live-chat|Chat live & cảnh báo|moderator|—|Ẩn chat (Đang hiển thị, Chờ xử lý → Đang ẩn)<br>Khôi phục (Đang ẩn → Đang hiển thị)|
|#auction-bids|Lịch sử đặt giá|moderator|—|—|
|#auction-orders|Hậu mãi & đơn đấu giá|moderator|—|Ghi nhận tranh chấp (Chờ thanh toán, Đã thanh toán → Cần xử lý)<br>Hoàn tất đơn đấu giá (Đã thanh toán, Đang giao, Đã giao → Hoàn tất)<br>Hủy khi quá hạn (Chờ thanh toán → Hủy)|
|#community-report|Báo cáo hoạt động Community|moderator|—|—|
|#community-dashboard|Tổng quan Community|moderator|—|—|
|#community-accounts|Tài khoản & quyền Community|moderator|—|Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)|
|#moderation-history|Lịch sử quyết định kiểm duyệt|moderator|—|—|
|#auction-aftersales|Giao nhận & hậu mãi đấu giá|moderator|—|—|
|#moderation-appeals|Kháng nghị quyết định kiểm duyệt|moderator|—|Tiếp nhận (Chờ xử lý → Đang xử lý)<br>Ghi quyết định (Chờ xử lý, Đang xử lý → Đã xử lý)<br>Từ chối (Chờ xử lý, Đang xử lý → Từ chối)|

## impact

| Route | Screen | Role | Editor | Actions (source → target) |
|---|---|---|---|---|
|#consents|Đồng thuận & phạm vi dữ liệu|impact|—|Ghi nhận thu hồi (Đang hoạt động → Đã thu hồi)|
|#impact-report|Báo cáo tác động xã hội|impact|yes|Xuất bản (Bản nháp, Đang ẩn → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)|
|#ops-report|Báo cáo vận hành tổng hợp|impact|yes|Xuất bản (Bản nháp, Đang ẩn → Đã xuất bản)<br>Ẩn (Đã xuất bản → Đang ẩn)|
|#beneficiaries|Đối tượng & minh chứng tác động|impact|—|Duyệt (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Đã duyệt)<br>Yêu cầu bổ sung (Chờ duyệt, Đang xét duyệt → Cần bổ sung)<br>Từ chối (Chờ duyệt, Cần bổ sung, Đang xét duyệt → Từ chối)|

## system

| Route | Screen | Role | Editor | Actions (source → target) |
|---|---|---|---|---|
|#staff|Nhân sự quản trị|system|yes|Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)|
|#roles|Vai trò & phân quyền|system|—|Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)|
|#permissions|Ma trận quyền truy cập|system|—|—|
|#audit|Nhật ký nghiệp vụ|system|—|—|
|#access-log|Nhật ký truy cập|system|—|—|
|#notifications|Thông báo & mẫu gửi|system|yes|Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)|
|#integrations|Tích hợp & cấu hình Shared|system|yes|Kích hoạt (Tạm khóa, Bản nháp, Tạm dừng → Đang hoạt động)<br>Tạm khóa (Đang hoạt động → Tạm khóa)|
|#files|Tệp & hồ sơ lưu trữ|system|—|Tạm khóa truy cập (Đang hoạt động → Tạm khóa)<br>Mở lại (Tạm khóa → Đang hoạt động)|
|#privacy|Bảo vệ dữ liệu & yêu cầu riêng tư|system|—|Phân công (Mới, Chờ xử lý → Đang xử lý)<br>Hoàn tất (Đang xử lý, Chờ xử lý → Đã xử lý)<br>Từ chối (Mới, Chờ xử lý, Đang xử lý → Từ chối)|
|#backup|Sao lưu & khôi phục|system|yes|Phân công (Mới, Chờ xử lý → Đang xử lý)<br>Hoàn tất (Đang xử lý, Chờ xử lý → Đã xử lý)<br>Từ chối (Mới, Chờ xử lý, Đang xử lý → Từ chối)|
|#security|An toàn hệ thống & cấu hình chung|system|yes|Phê duyệt cấu hình (Bản nháp, Chờ duyệt → Đang hoạt động)|
|#sync-events|Sự kiện liên thông & retry|system|—|Gửi lại sự kiện (Lỗi, Chờ gửi → Đã đồng bộ)|
|#delivery-log|Lịch sử thông báo|system|—|Đánh dấu đã đọc (Mới → Đã đọc)|
|#sessions|Phiên đăng nhập Admin|system|—|Thu hồi phiên (Đang hoạt động → Đã thu hồi)<br>Khởi tạo phiên demo (Đã thu hồi → Đang hoạt động)|
|#role-assignments|Gán & thu hồi quyền nhân sự|system|yes|Thu hồi quyền (Đang hoạt động → Đã thu hồi)<br>Cấp quyền theo nhiệm vụ (Chờ duyệt → Đang hoạt động)|
|#channel-preview|Liên thông các kênh enab|system|—|—|
|#event-failures|Sự kiện lỗi & thử lại đồng bộ|system|—|Thử lại (Thất bại → Đã đồng bộ)|
|#sync-recovery|Giám sát & khôi phục đồng bộ|system|—|—|
