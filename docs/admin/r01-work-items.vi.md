# Danh mục công việc Admin-R01

[Quay lại kế hoạch](r01-plan.vi.md) · [Mở ma trận](outputs/R01-59ad6da/Admin-R01.xlsx)

Mỗi mã có một đợt chịu trách nhiệm chính. Dòng BA là số dòng trong bản Excel gốc. Tra theo mã ADM trong tab Theo dõi để xem việc cần làm (D), nguồn dữ liệu (O), bằng chứng kỹ thuật (P–Q) và tiêu chí (T). Các luồng ở R14 cần phối hợp với đợt sở hữu màn nhận. Mỗi luồng thử dữ liệu hợp lệ, thiếu điều kiện, gửi lặp và kiểm tra bản ghi đích. R02a–b xử lý phần hiển thị trước khi đợt nghiệp vụ xác nhận toàn bộ quy tắc.

## R02 · 3 yêu cầu

| Mã | Tên | Màn hoặc luồng | Dòng BA | Đánh giá ban đầu |
|---|---|---|---:|---|
| ADM-SYS-001 | Tổng quan vận hành Admin | `dashboard` | 200 | Cần kiểm chứng |
| ADM-SYS-003 | Điều hướng và sơ đồ chức năng | `guide / navigation` | 202 | Có chênh lệch |
| ADM-SYS-004 | Thao tác bảng và nhật ký dùng chung | `shared table / modal` | 203 | Có chênh lệch |

## R03 · 14 yêu cầu

| Mã | Tên | Màn hoặc luồng | Dòng BA | Đánh giá ban đầu |
|---|---|---|---:|---|
| ADM-SYS-002 | Đăng nhập, đăng xuất và chuyển vai trò | `login` | 201 | Có chênh lệch |
| ADM-SYS-005 | Nhân sự quản trị | `staff` | 204 | Có chênh lệch |
| ADM-SYS-006 | Vai trò & phân quyền | `roles` | 205 | Cần kiểm chứng |
| ADM-SYS-007 | Ma trận quyền truy cập | `permissions` | 206 | Có chênh lệch |
| ADM-SYS-008 | Nhật ký nghiệp vụ | `audit` | 207 | Có chênh lệch |
| ADM-SYS-009 | Nhật ký truy cập | `access-log` | 208 | Cần kiểm chứng |
| ADM-SYS-010 | Thông báo & mẫu gửi | `notifications` | 209 | Có chênh lệch |
| ADM-SYS-011 | Tích hợp & cấu hình Shared | `integrations` | 210 | Có chênh lệch |
| ADM-SYS-012 | Tệp & hồ sơ lưu trữ | `files` | 211 | Cần kiểm chứng |
| ADM-SYS-013 | Bảo vệ dữ liệu & yêu cầu riêng tư | `privacy` | 212 | Cần kiểm chứng |
| ADM-SYS-014 | Sao lưu & khôi phục | `backup` | 213 | Có chênh lệch |
| ADM-SYS-015 | An toàn hệ thống & cấu hình chung | `security` | 214 | Có chênh lệch |
| ADM-SYS-018 | Phiên đăng nhập Admin | `sessions` | 217 | Cần kiểm chứng |
| ADM-SYS-019 | Gán & thu hồi quyền nhân sự | `role-assignments` | 218 | Có chênh lệch |

## R04 · 14 yêu cầu

| Mã | Tên | Màn hoặc luồng | Dòng BA | Đánh giá ban đầu |
|---|---|---|---:|---|
| ADM-ID-001 | Người mua | `buyers` | 9 | Cần kiểm chứng |
| ADM-ID-002 | Hồ sơ đăng ký Seller | `seller-app` | 10 | Cần kiểm chứng |
| ADM-ID-003 | Quyền bán & đại diện | `representatives` | 11 | Cần kiểm chứng |
| ADM-ID-004 | Gian hàng | `stores` | 12 | Cần kiểm chứng |
| ADM-ID-005 | Claim hòa nhập & đồng thuận | `claims` | 13 | Cần kiểm chứng |
| ADM-ID-006 | Tái xác minh & thu hồi | `renewal` | 14 | Cần kiểm chứng |
| ADM-ID-007 | Giải trình & kháng nghị | `appeals` | 15 | Cần kiểm chứng |
| ADM-ID-008 | Giấy tờ & khảo sát Seller | `seller-evidence` | 16 | Cần kiểm chứng |
| ADM-ID-009 | Phiên bản hồ sơ Seller | `seller-versions` | 17 | Cần kiểm chứng |
| ADM-ID-010 | Lịch sử hoạt động Buyer | `buyer-history` | 18 | Cần kiểm chứng |
| ADM-ID-011 | Khảo sát & năng lực Seller | `seller-surveys` | 19 | Cần kiểm chứng |
| ADM-ID-012 | Seller Master & gian hàng liên kết | `seller-master` | 20 | Cần kiểm chứng |
| ADM-ID-013 | Chi tiết khảo sát theo chủ thể | `survey-detail` | 21 | Cần kiểm chứng |
| ADM-ID-014 | So sánh phiên bản hồ sơ Seller | `seller-diff` | 22 | Có chênh lệch |

## R05 · 10 yêu cầu

| Mã | Tên | Màn hoặc luồng | Dòng BA | Đánh giá ban đầu |
|---|---|---|---:|---|
| ADM-CAT-001 | Product Master & SKU | `products` | 29 | Có chênh lệch |
| ADM-CAT-002 | Duyệt sản phẩm | `product-review` | 30 | Cần kiểm chứng |
| ADM-CAT-003 | Danh mục & thuộc tính | `taxonomy` | 31 | Có chênh lệch |
| ADM-CAT-004 | B2C Offer | `b2c-offers` | 32 | Cần kiểm chứng |
| ADM-CAT-005 | Tồn kho & công suất | `inventory` | 33 | Cần kiểm chứng |
| ADM-CAT-006 | Sản phẩm vi phạm & thu hồi | `violations` | 34 | Cần kiểm chứng |
| ADM-CAT-007 | Đánh giá sản phẩm | `reviews` | 35 | Có chênh lệch |
| ADM-CAT-008 | Biến thể & thông tin SKU | `variants` | 36 | Có chênh lệch |
| ADM-CAT-009 | Lịch sử tồn kho & giữ chỗ | `stock-history` | 37 | Cần kiểm chứng |
| ADM-CAT-010 | AI kiểm tra ảnh & nhật ký | `ai-photo` | 38 | Cần kiểm chứng |

## R06 · 19 yêu cầu

| Mã | Tên | Màn hoặc luồng | Dòng BA | Đánh giá ban đầu |
|---|---|---|---:|---|
| ADM-B2B-001 | Ứng viên & lời mời B2B | `b2b-candidates` | 41 | Cần kiểm chứng |
| ADM-B2B-002 | Hồ sơ năng lực & cam kết | `b2b-app` | 42 | Cần kiểm chứng |
| ADM-B2B-003 | Cấp quyền & phạm vi B2B | `b2b-grants` | 43 | Cần kiểm chứng |
| ADM-B2B-004 | Xét duyệt B2B Offer | `b2b-offers` | 44 | Cần kiểm chứng |
| ADM-B2B-005 | RFQ & điều phối nguồn cung | `rfqs` | 45 | Cần kiểm chứng |
| ADM-B2B-006 | Báo giá & xác nhận giao dịch | `quotes` | 46 | Cần kiểm chứng |
| ADM-B2B-007 | Đơn hàng B2B | `b2b-orders` | 47 | Cần kiểm chứng |
| ADM-B2B-008 | Hiệu suất & vi phạm B2B | `b2b-performance` | 48 | Có chênh lệch |
| ADM-B2B-009 | Lời mời & đăng ký B2B | `b2b-invitations` | 49 | Cần kiểm chứng |
| ADM-B2B-010 | Cam kết và minh chứng B2B | `b2b-commitments` | 50 | Cần kiểm chứng |
| ADM-B2B-011 | Chính sách năng lực & ngưỡng B2B | `b2b-policy` | 51 | Có chênh lệch |
| ADM-B2B-012 | Mốc sản xuất & bàn giao B2B | `b2b-order-events` | 52 | Cần kiểm chứng |
| ADM-B2B-013 | Minh chứng 4 Gate & năng lực | `b2b-assessments` | 53 | Cần kiểm chứng |
| ADM-B2B-014 | Thương lượng & phản hồi RFQ | `b2b-negotiations` | 54 | Cần kiểm chứng |
| ADM-B2B-015 | Kế hoạch công suất & giữ chỗ | `capacity-plans` | 55 | Cần kiểm chứng |
| ADM-B2B-016 | Cảnh báo & tái đánh giá B2B | `b2b-enforcement` | 56 | Cần kiểm chứng |
| ADM-B2B-017 | Đánh giá năng lực theo Capability | `capability-review` | 57 | Có chênh lệch |
| ADM-B2B-018 | Chi tiết KPI & mẫu số B2B | `b2b-kpi-detail` | 58 | Có chênh lệch |
| ADM-B2B-019 | Tái đánh giá, kháng nghị & rút quyền B2B | `b2b-review-cases` | 59 | Cần kiểm chứng |

## R07 · 9 yêu cầu

| Mã | Tên | Màn hoặc luồng | Dòng BA | Đánh giá ban đầu |
|---|---|---|---:|---|
| ADM-ORD-001 | Đơn hàng B2C | `orders` | 73 | Cần kiểm chứng |
| ADM-ORD-002 | Ngoại lệ & đơn hủy | `order-exceptions` | 74 | Cần kiểm chứng |
| ADM-ORD-003 | Vận đơn & giao nhận | `shipments` | 75 | Cần kiểm chứng |
| ADM-ORD-004 | Đổi trả & yêu cầu hoàn tiền | `returns` | 76 | Cần kiểm chứng |
| ADM-ORD-005 | Tranh chấp & bằng chứng | `disputes` | 77 | Cần kiểm chứng |
| ADM-ORD-006 | Đối tác vận chuyển | `carriers` | 78 | Có chênh lệch |
| ADM-ORD-007 | Dòng hàng & biến thể đơn | `order-items` | 79 | Cần kiểm chứng |
| ADM-ORD-008 | Timeline xử lý đơn hàng | `order-timeline` | 80 | Cần kiểm chứng |
| ADM-ORD-009 | Vòng đời giao nhận & vận đơn | `fulfillment` | 81 | Cần kiểm chứng |

## R08 · 15 yêu cầu

| Mã | Tên | Màn hoặc luồng | Dòng BA | Đánh giá ban đầu |
|---|---|---|---:|---|
| ADM-FIN-001 | Giao dịch thanh toán | `payments` | 88 | Cần kiểm chứng |
| ADM-FIN-002 | Đối soát & sai lệch | `reconcile` | 89 | Cần kiểm chứng |
| ADM-FIN-003 | Hoàn tiền & điều chỉnh | `refunds` | 90 | Cần kiểm chứng |
| ADM-FIN-004 | Chi trả Seller & điều chỉnh | `payouts` | 91 | Cần kiểm chứng |
| ADM-FIN-005 | Cấu hình phí & ưu đãi | `fees` | 92 | Có chênh lệch |
| ADM-FIN-006 | Tài chính Donate | `donate-finance` | 93 | Cần kiểm chứng |
| ADM-FIN-007 | Chi trả Donate | `donate-payout` | 94 | Cần kiểm chứng |
| ADM-FIN-008 | Thanh toán đấu giá | `auction-finance` | 95 | Cần kiểm chứng |
| ADM-FIN-009 | Báo cáo tài chính | `finance-report` | 96 | Cần kiểm chứng |
| ADM-FIN-010 | Phiếu điều chỉnh tài chính | `adjustments` | 97 | Có chênh lệch |
| ADM-FIN-011 | Tài khoản nhận chi trả | `bank-accounts` | 98 | Cần kiểm chứng |
| ADM-FIN-012 | Callback thanh toán & chống trùng | `payment-callbacks` | 99 | Cần kiểm chứng |
| ADM-FIN-013 | Nguồn đối soát & chi trả | `settlement-sources` | 100 | Cần kiểm chứng |
| ADM-FIN-014 | Giao dịch thanh toán bất thường | `payment-exceptions` | 101 | Có chênh lệch |
| ADM-FIN-015 | Kỳ đối soát & chi trả | `settlement-batches` | 102 | Có chênh lệch |

## R09 · 11 yêu cầu

| Mã | Tên | Màn hoặc luồng | Dòng BA | Đánh giá ban đầu |
|---|---|---|---:|---|
| ADM-CMS-001 | Banner & trang chủ | `banners` | 111 | Có chênh lệch |
| ADM-CMS-002 | Bộ sưu tập & sản phẩm nổi bật | `collections` | 112 | Có chênh lệch |
| ADM-CMS-003 | Câu chuyện & nội dung hòa nhập | `stories` | 113 | Có chênh lệch |
| ADM-CMS-004 | Voucher & chương trình ưu đãi | `vouchers` | 114 | Có chênh lệch |
| ADM-CMS-005 | FAQ & chính sách | `policies` | 115 | Có chênh lệch |
| ADM-CMS-006 | Nội dung Business B2B | `b2b-cms` | 116 | Có chênh lệch |
| ADM-CMS-007 | Phiên bản & duyệt xuất bản | `cms-versions` | 117 | Cần kiểm chứng |
| ADM-CMS-008 | Bố cục trang & lịch hiển thị | `cms-slots` | 118 | Có chênh lệch |
| ADM-CMS-009 | Gian hàng nổi bật | `featured-stores` | 119 | Có chênh lệch |
| ADM-CMS-010 | Xem trước nội dung & bản duyệt | `cms-preview` | 120 | Cần kiểm chứng |
| ADM-CMS-011 | Xem trước trang & lịch xuất bản | `publication-preview` | 121 | Có chênh lệch |

## R10 · 8 yêu cầu

| Mã | Tên | Màn hoặc luồng | Dòng BA | Đánh giá ban đầu |
|---|---|---|---:|---|
| ADM-SUP-001 | Yêu cầu hỗ trợ | `tickets` | 122 | Có chênh lệch |
| ADM-SUP-002 | Dịch vụ đóng gói & lấy hàng | `physical` | 123 | Cần kiểm chứng |
| ADM-SUP-003 | Assisted Commerce & phạm vi hỗ trợ | `assisted` | 124 | Cần kiểm chứng |
| ADM-SUP-004 | Chất lượng dịch vụ hỗ trợ | `support-quality` | 125 | Có chênh lệch |
| ADM-SUP-005 | Hội thoại hỗ trợ & phản hồi | `support-messages` | 126 | Cần kiểm chứng |
| ADM-SUP-006 | Hướng dẫn tác vụ & trợ năng | `guidance` | 127 | Có chênh lệch |
| ADM-SUP-007 | Nhật ký thao tác được ủy quyền | `delegation-log` | 128 | Cần kiểm chứng |
| ADM-SUP-008 | Nhân sự hỗ trợ tại địa phương | `support-teams` | 129 | Có chênh lệch |

## R11 · 19 yêu cầu

| Mã | Tên | Màn hoặc luồng | Dòng BA | Đánh giá ban đầu |
|---|---|---|---:|---|
| ADM-ACA-001 | Khóa học & duyệt xuất bản | `courses` | 133 | Có chênh lệch |
| ADM-ACA-002 | Danh mục & lộ trình học | `course-categories` | 134 | Có chênh lệch |
| ADM-ACA-003 | Chương, bài học & học liệu | `lessons` | 135 | Có chênh lệch |
| ADM-ACA-004 | Tài nguyên & trợ năng học tập | `materials` | 136 | Có chênh lệch |
| ADM-ACA-005 | Giảng viên & đơn vị đào tạo | `instructors` | 137 | Có chênh lệch |
| ADM-ACA-006 | Bài kiểm tra & bài thực hành | `quizzes` | 138 | Có chênh lệch |
| ADM-ACA-007 | Bài nộp & đánh giá | `submissions` | 139 | Cần kiểm chứng |
| ADM-ACA-008 | Học viên & tiến độ | `learners` | 140 | Cần kiểm chứng |
| ADM-ACA-009 | Kết quả & chứng nhận | `certificates` | 141 | Cần kiểm chứng |
| ADM-ACA-010 | Workshop & lịch đào tạo | `workshops` | 142 | Có chênh lệch |
| ADM-ACA-011 | Đăng ký workshop & điểm danh | `event-regs` | 143 | Cần kiểm chứng |
| ADM-ACA-012 | Báo cáo đào tạo & phản hồi | `academy-report` | 144 | Có chênh lệch |
| ADM-ACA-013 | Chương & xây dựng chương trình | `chapters` | 145 | Có chênh lệch |
| ADM-ACA-014 | Câu hỏi & đáp án | `questions` | 146 | Có chênh lệch |
| ADM-ACA-015 | Tiến độ từng bài học | `learning-events` | 147 | Cần kiểm chứng |
| ADM-ACA-016 | Tổng quan Academy | `academy-dashboard` | 148 | Cần kiểm chứng |
| ADM-ACA-017 | Danh sách chờ workshop | `workshop-waitlist` | 149 | Cần kiểm chứng |
| ADM-ACA-018 | Phản hồi & đánh giá khóa học | `academy-feedback` | 150 | Cần kiểm chứng |
| ADM-ACA-019 | Xét điều kiện phát hành chứng nhận | `certificate-eligibility` | 151 | Có chênh lệch |

## R12 · 23 yêu cầu

| Mã | Tên | Màn hoặc luồng | Dòng BA | Đánh giá ban đầu |
|---|---|---|---:|---|
| ADM-COM-001 | Bài viết & thảo luận | `posts` | 157 | Cần kiểm chứng |
| ADM-COM-002 | Bình luận & phản hồi | `comments` | 158 | Cần kiểm chứng |
| ADM-COM-003 | Nhóm & chủ đề | `groups` | 159 | Có chênh lệch |
| ADM-COM-004 | Thành viên & vai trò nhóm | `members` | 160 | Cần kiểm chứng |
| ADM-COM-005 | Mentor & chuyên gia | `mentors` | 161 | Có chênh lệch |
| ADM-COM-006 | Đối tác & trung tâm hỗ trợ NKT | `partners` | 162 | Có chênh lệch |
| ADM-COM-007 | Yêu cầu kết nối Mentor | `mentor-requests` | 163 | Cần kiểm chứng |
| ADM-COM-008 | Xác minh tag Community | `tags` | 164 | Cần kiểm chứng |
| ADM-COM-009 | Livestream & quyền nhận Donate | `lives` | 165 | Cần kiểm chứng |
| ADM-COM-010 | Phiên đấu giá & lô sản phẩm | `auction-lots` | 166 | Cần kiểm chứng |
| ADM-COM-011 | Báo cáo vi phạm Community | `reports` | 167 | Cần kiểm chứng |
| ADM-COM-012 | Xử lý vi phạm & khiếu nại | `community-sanctions` | 168 | Cần kiểm chứng |
| ADM-COM-013 | Danh mục & chủ đề Community | `topics` | 169 | Có chênh lệch |
| ADM-COM-014 | Giám sát phiên live | `live-monitor` | 170 | Cần kiểm chứng |
| ADM-COM-015 | Chat live & cảnh báo | `live-chat` | 171 | Cần kiểm chứng |
| ADM-COM-016 | Lịch sử đặt giá | `auction-bids` | 172 | Cần kiểm chứng |
| ADM-COM-017 | Hậu mãi & đơn đấu giá | `auction-orders` | 173 | Cần kiểm chứng |
| ADM-COM-018 | Báo cáo hoạt động Community | `community-report` | 174 | Cần kiểm chứng |
| ADM-COM-019 | Tổng quan Community | `community-dashboard` | 175 | Cần kiểm chứng |
| ADM-COM-020 | Tài khoản & quyền Community | `community-accounts` | 176 | Cần kiểm chứng |
| ADM-COM-021 | Lịch sử quyết định kiểm duyệt | `moderation-history` | 177 | Cần kiểm chứng |
| ADM-COM-022 | Giao nhận & hậu mãi đấu giá | `auction-aftersales` | 178 | Cần kiểm chứng |
| ADM-COM-023 | Kháng nghị quyết định kiểm duyệt | `moderation-appeals` | 179 | Cần kiểm chứng |

## R13 · 4 yêu cầu

| Mã | Tên | Màn hoặc luồng | Dòng BA | Đánh giá ban đầu |
|---|---|---|---:|---|
| ADM-IMP-001 | Đồng thuận & phạm vi dữ liệu | `consents` | 193 | Cần kiểm chứng |
| ADM-IMP-002 | Báo cáo tác động xã hội | `impact-report` | 194 | Có chênh lệch |
| ADM-IMP-003 | Báo cáo vận hành tổng hợp | `ops-report` | 195 | Có chênh lệch |
| ADM-IMP-004 | Đối tượng & minh chứng tác động | `beneficiaries` | 196 | Cần kiểm chứng |

## R14 · 65 yêu cầu

| Mã | Tên | Màn hoặc luồng | Dòng BA | Đầu nhận hoặc đánh giá |
|---|---|---|---:|---|
| ADM-ID-015 | Nộp hồ sơ Seller | `seller-app / seller` | 23 | R04 |
| ADM-ID-016 | Bổ sung hồ sơ | `seller-app / resubmit` | 24 | R04 |
| ADM-ID-017 | Lưu bản nháp Seller | `seller-app / sellerDraft` | 25 | R04 |
| ADM-ID-018 | Tiếp tục và gửi bản nháp | `seller-app / sendDraft` | 26 | R04 |
| ADM-ID-019 | Chỉnh sửa bản nháp / bổ sung khảo sát | `seller-app / draftEdit` | 27 | R04 |
| ADM-ID-020 | Nộp giải trình hồ sơ | `appeals / sellerAppeal` | 28 | R04 |
| ADM-CAT-011 | Gửi duyệt sản phẩm | `product-review / product` | 39 | R05 |
| ADM-CAT-012 | Buyer đánh giá đơn đã hoàn tất | `reviews / reviewB2C` | 40 | R05 |
| ADM-B2B-020 | Đăng ký nhà cung cấp B2B | `b2b-app / apply` | 60 | R06 |
| ADM-B2B-021 | Phản hồi lời mời B2B | `b2b-invitations / invite` | 61 | R06 |
| ADM-B2B-022 | Ký cam kết cung ứng | `b2b-commitments / commit` | 62 | R06 |
| ADM-B2B-023 | Gửi Offer B2B | `b2b-offers / offer` | 63 | R06 |
| ADM-B2B-024 | Gửi yêu cầu báo giá | `rfqs / rfq` | 64 | R06 |
| ADM-B2B-025 | Gửi báo giá cho Buyer | `quotes / quote` | 65 | R06 |
| ADM-B2B-026 | Buyer chấp nhận báo giá | `b2b-orders / acceptQuote` | 66 | R06 |
| ADM-B2B-027 | Buyer yêu cầu sửa báo giá | `b2b-negotiations / negotiate` | 67 | R06 |
| ADM-B2B-028 | Báo tiến độ sản xuất / bàn giao | `b2b-order-events / milestone` | 68 | R06 |
| ADM-B2B-029 | Buyer nghiệm thu B2B | `b2b-orders / acceptDelivery` | 69 | R06 |
| ADM-B2B-030 | Đề nghị xét năng lực tương đương | `b2b-candidates / manualKPI` | 70 | R06 |
| ADM-B2B-031 | Yêu cầu tái đánh giá / rút quyền | `b2b-review-cases / reviewGrant` | 71 | R06 |
| ADM-B2B-032 | Cập nhật minh chứng năng lực | `capability-review / supplierCapacity` | 72 | R06 |
| ADM-ORD-010 | Yêu cầu đổi trả | `returns / return` | 82 | R07 |
| ADM-ORD-011 | Đặt hàng B2C | `orders / checkout` | 83 | R07 |
| ADM-ORD-012 | Tạo vận đơn sau xác nhận đóng gói | `shipments / createShipment` | 84 | R07 |
| ADM-ORD-013 | Buyer xác nhận đã nhận hàng | `orders / buyerReceive` | 85 | R07 |
| ADM-ORD-014 | Callback mốc vận đơn | `shipments / shippingEvent` | 86 | R07 |
| ADM-ORD-015 | Người thắng khiếu nại đơn đấu giá | `disputes / auctionDispute` | 87 | R07 |
| ADM-FIN-016 | Gửi Donate trong live | `donate-finance / donate` | 103 | R08 |
| ADM-FIN-017 | Xác nhận giao dịch Donate | `donate-finance / receipt` | 104 | R08 |
| ADM-FIN-018 | Xác nhận thanh toán B2C/B2B | `payments / payCallback` | 105 | R08 |
| ADM-FIN-019 | Xác nhận thanh toán đấu giá | `auction-finance / auctionCallback` | 106 | R08 |
| ADM-FIN-020 | Khởi tạo thanh toán B2B | `payments / requestB2BPay` | 107 | R08 |
| ADM-FIN-021 | Lập kỳ chi trả từ nguồn | `payouts / settlement` | 108 | R08 |
| ADM-FIN-022 | Gửi thông tin tài khoản nhận tiền (giả lập) | `bank-accounts / bankSubmit` | 109 | R08 |
| ADM-FIN-023 | Ghi nhận callback sai lệch để điều tra | `payment-exceptions / paymentMismatch` | 110 | R08 |
| ADM-SUP-009 | Gửi yêu cầu hỗ trợ | `tickets / ticket` | 130 | R10 |
| ADM-SUP-010 | Thao tác được ủy quyền | `delegation-log / assist` | 131 | R10 |
| ADM-SUP-011 | Yêu cầu đóng gói / lấy hàng | `physical / physicalRequest` | 132 | R10 |
| ADM-ACA-020 | Hoàn thành bài học | `learning-events / study` | 152 | R11 |
| ADM-ACA-021 | Nộp bài thực hành | `submissions / submit` | 153 | R11 |
| ADM-ACA-022 | Đăng ký workshop | `event-regs / workshop` | 154 | R11 |
| ADM-ACA-023 | Học viên ghi danh khóa học | `learners / enroll` | 155 | R11 |
| ADM-ACA-024 | Học viên gửi phản hồi khóa học | `academy-feedback / academyFeedback` | 156 | R11 |
| ADM-COM-024 | Đăng ký tag xác minh | `tags / tag` | 180 | R12 |
| ADM-COM-025 | Đề xuất phiên livestream | `lives / live` | 181 | R12 |
| ADM-COM-026 | Bắt đầu phát live | `lives / startLive` | 182 | R12 |
| ADM-COM-027 | Đặt giá đấu giá | `auction-bids / bid` | 183 | R12 |
| ADM-COM-028 | Thanh toán đơn đấu giá | `auction-orders / auctionPay` | 184 | R12 |
| ADM-COM-029 | Host tạo lô đấu giá | `auction-lots / auctionLot` | 185 | R12 |
| ADM-COM-030 | Tạo bài viết | `posts / communityPost` | 186 | R12 |
| ADM-COM-031 | Gửi bình luận | `comments / communityComment` | 187 | R12 |
| ADM-COM-032 | Tham gia / rời nhóm | `members / communityJoin` | 188 | R12 |
| ADM-COM-033 | Gửi báo cáo vi phạm | `reports / communityReport` | 189 | R12 |
| ADM-COM-034 | Yêu cầu xem xét lại hạn chế | `moderation-appeals / moderationAppeal` | 190 | R12 |
| ADM-COM-035 | Gửi chat trong livestream | `live-chat / liveChat` | 191 | R12 |
| ADM-COM-036 | Yêu cầu kết nối Mentor | `mentor-requests / mentorRequest` | 192 | R12 |
| ADM-IMP-005 | Đồng thuận công bố nội dung | `consents / consentStory` | 197 | R13 |
| ADM-IMP-006 | Đồng thuận báo cáo tác động | `consents / consentImpact` | 198 | R13 |
| ADM-IMP-007 | Seller cấp đồng thuận ủy quyền | `consents / assistedConsent` | 199 | R13 |
| ADM-SYS-016 | Sự kiện liên thông & retry | `sync-events` | 215 | Cần kiểm chứng |
| ADM-SYS-017 | Lịch sử thông báo | `delivery-log` | 216 | Cần kiểm chứng |
| ADM-SYS-020 | Liên thông các kênh enab | `channel-preview` | 219 | Có chênh lệch |
| ADM-SYS-021 | Sự kiện lỗi & thử lại đồng bộ | `event-failures` | 220 | Cần kiểm chứng |
| ADM-SYS-022 | Giám sát & khôi phục đồng bộ | `sync-recovery` | 221 | Có chênh lệch |
| ADM-SYS-023 | Tiến thời gian mô phỏng (lịch, expiry, đấu giá) | `channel-preview / time` | 222 | Đồng hồ thử |
