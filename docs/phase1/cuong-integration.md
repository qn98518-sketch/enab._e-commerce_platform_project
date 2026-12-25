# Tích hợp chọn lọc Cường

Nguồn đúng tên GitHub `Cuog@a86ba39b2424ed2de3b893e7913fc1b89b98af5b`; tác giả Bui Cuog. User gõ Cuong/Lâm lẫn trong yêu cầu; đã thông báo sẽ lấy đúng phân công Cường và nhánh Cuog. Baseline test0a72040, app ef2789c, Production dpl_8fZRaZHEGRqd3kpzCUz9nmStHdtq. Không merge toàn nhánh, local sessions/public-schema/mock carrier/finance hoặc bộ UI token local-seller.

DOCX enab_FR_NFR_Giai_doan_1 (1).docx, SHA256a9d8c7f7570b96b4efc1e494ece4b40d690360ed16d20a09720034996b5317ca. 28 FR và9NFR, không dùng đề xuất văn bản để ghi đè các quyết định hiện tại.

## Phạm vi

| Mã | Nhóm | Yêu cầu | Hướng xử lý |
| --- | --- | --- | --- |
| SEL-09.01P0 | Quyền người hỗ trợ (Cường) | Mở trung tâm trợ năng. Bật/tắt chế độ đơn giản. | Tùy chọn theo tài khoản; chỉ bước đang làm, đổi chế độ giữ nháp/vị trí; dùng trung tâm trợ năng hiện có. |
| SEL-09.02P0 | Quyền người hỗ trợ (Cường) | Tạo phiếu. Theo dõi tiến độ. | Tái sử dụng phiếu hỗ trợ thật của workspace; sửa correlation policy tải chứng từ đúng hồ sơ. |
| SEL-09.04P0 | Quyền người hỗ trợ (Cường) | Chọn người hỗ trợ. Cấp quyền tác vụ. | Lời mời có bước xác nhận, email, một listing-version, quyền xem/sửa, 1/7/30 ngày. |
| UQ01ĐX | Quyền người hỗ trợ (Cường) | Xác nhận lời mời | Chỉ đúng email đã xác minh nhận trong 24h; gửi lại giữ lời mời, không gia hạn. |
| UQ02ĐX | Quyền người hỗ trợ (Cường) | Giới hạn theo nháp | Endpoint helper riêng, kiểm tra grant sống và phiên bản nháp ở mọi lần lưu/tải ảnh. |
| UQ03ĐX | Quyền người hỗ trợ (Cường) | Giữ quyền chủ shop | Grant không cấp listing.submit/publish, chia lại quyền, đơn hoặc tài chính; giữ các quyền hệ thống độc lập có sẵn. |
| SEL-09.05P0 | Quyền người hỗ trợ (Cường) | Xem nhật ký. Thu hồi quyền. | Nhật ký actor/thời gian/thay đổi; thu hồi chặn lần ghi tiếp theo ở tab đang mở. |
| UQ04ĐX | Quyền người hỗ trợ (Cường) | Kết thúc ủy quyền | Hết hạn/đổi trạng thái nháp đóng quyền; chủ shop rà đúng revision trước submit; helper không tự xét duyệt. |
| SEL-09.03P1 | Quyền người hỗ trợ (Cường) | Yêu cầu hỗ trợ đăng bán/đóng gói nếu khả dụng. | Có trạng thái chưa khả dụng và liên hệ hỗ trợ; CHƯA có đối tác/lịch/giá thật, không port provider giả. |
| SEL-05.01P0 | Đơn bán và giao hang (Cường) | Xem/tìm/lọc đơn. | Tìm mã đơn, trạng thái, 7/30 ngày hoặc kỳ riêng phía server; quyền theo shop; phạm vi ngày thống nhất tổng quan. |
| SEL-05.02P0 | Đơn bán và giao hang (Cường) | Xem chi tiết. Xác nhận. Cập nhật xử lý. | Chi tiết riêng theo ID, hạn xác nhận/bàn giao, cập nhật trạng thái có expected-state/request key. |
| SEL-05.03P0 | Đơn bán và giao hang (Cường) | Chuẩn bị. Đóng gói. Quản lý vận đơn. Bàn giao. | Phân bổ đúng dòng/số lượng nhiều kiện; mã vận chuyển thật; bàn giao đủ toàn đơn có chứng từ; tồn trừ một lần. |
| SEL-05.04P0 | Đơn bán và giao hang (Cường) | Xem tiến độ giao hàng. | Lịch sử từng kiện; sự kiện duyệt đến muộn không làm lùi trạng thái; COD tách giao hàng. |
| SEL-05.05P0 | Đơn bán và giao hang (Cường) | Xem lý do hủy. Xử lý giao thất bại. | Chứng từ thất bại/giao lại/hoàn kiện, reviewer độc lập; nhập lại tồn khi kiểm hàng được duyệt, chống lặp. COD giao một phần rồi thất bại chỉ hủy sau nhận lại đủ kiện. |
| SEL-05.06P1 | Đơn bán và giao hang (Cường) | Gửi yêu cầu lấy hàng nếu khả dụng. | Hiển thị chưa khả dụng; CHƯA có carrier/địa bàn/slot/phí thật, không tạo lịch hoặc booking mẫu. |
| SEL-06.01P0 | Đơn bán và giao hang (Cường) | Xem yêu cầu. Phản hồi. Cung cấp bằng chứng. Theo dõi hoàn tiền. | Tái sử dụng SellerCases/BUY08: phản hồi theo dòng, chứng từ, kết quả và refund thực tách riêng. |
| SEL-06.02P0 | Đơn bán và giao hang (Cường) | Xem hội thoại. Gửi tin. Dùng mẫu. | Tái sử dụng inbox thật; mẫu của đúng shop chỉ điền ô soạn, sửa/kiểm tra khách trước bấm gửi. |
| SEL-06.04P0 | Đơn bán và giao hang (Cường) | Xem thông báo và cảnh báo. | Giữ order outbox, thêm đích điều hướng tác vụ có kiểm UUID; cảnh báo hạn xử lý tạo một lần khi đọc đơn. Không replay outbox cũ. |
| SEL-07.01P0 | Doanh thu, đối soát và phát triển (Cường) | Xem doanh thu. Xem tiền thực nhận. | Doanh thu trước mã/tiền hàng sau mã/phí giao thu hộ/dự kiến kỳ đã duyệt/đã ghi chi tách riêng, có kỳ/currency/as-of. |
| SEL-07.02P0 | Doanh thu, đối soát và phát triển (Cường) | Xem phí, chi phí, khấu trừ. | Dòng phí/hoàn/điều chỉnh phải có căn cứ, chứng từ và duyệt độc lập; không phí mẫu 3%/5%. |
| SEL-07.03P0 | Doanh thu, đối soát và phát triển (Cường) | Xem lịch sử đối soát và chi trả. | Lịch sử kỳ/payout phân trang, lọc ngày/trạng thái; trạng thái pending không coi đã trả. |
| SEL-07.04P0 | Doanh thu, đối soát và phát triển (Cường) | Xem chi tiết khoản chi trả. | Chi tiết kỳ/dòng hàng/sổ/payout, nơi nhận masked, tham chiếu/ngày chi thực. |
| TC01ĐX | Doanh thu, đối soát và phát triển (Cường) | Tra soát sai lệch | Hồ sơ tra soát entry/adjustment tham chiếu dòng gốc, chứng từ/quyết định giữ lại; sổ cũ append-only, thêm bút toán bù. |
| TC02ĐX | Doanh thu, đối soát và phát triển (Cường) | Ngăn chi lặp | Một payout/kỳ; chưa rõ kết quả giữ pending; chứng từ chi được duyệt một lần, unique provider/reference. |
| SEL-07.05P1 | Doanh thu, đối soát và phát triển (Cường) | Nhập chi phí. Xem lợi nhuận ước tính. | Chi phí riêng có version; lợi nhuận ước tính sau hoàn/chi phí, không đổi ledger chính thức. |
| SEL-08.01P1 | Doanh thu, đối soát và phát triển (Cường) | Xem thống kê sản phẩm. | Sản phẩm/khoảng ngày, đơn hoàn tất đã thu, số bán/hoàn, phân biệt chưa có dữ liệu với 0. |
| SEL-08.02P1 | Doanh thu, đối soát và phát triển (Cường) | Tạo/quản lý khuyến mại cơ bản. | Voucher shop thật: nháp/SKU/hiệu lực/ngân sách/lượt/funding seller; chỉ bật khi hợp lệ, tạm dừng, điều kiện đã công bố bất biến. |
| SEL-06.03P1 | Doanh thu, đối soát và phát triển (Cường) | Xem và phản hồi đánh giá. | Phản hồi đánh giá theo version riêng; không thay buyer/stars/body/visibility. |
| A01 | Trợ năng và trải nghiệm (Cường) | Bàn phím và thiết bị chuyển mạch | Native controls và điều hướng bằng bàn phím; không thao tác chỉ hover. |
| A02 | Trợ năng và trải nghiệm (Cường) | Tiêu điểm | Dialog native, focus xác nhận/quay lại; ẩn dialog khi chưa open; giữ focus/step khi đơn giản hóa. |
| A03 | Trợ năng và trải nghiệm (Cường) | Tương phản | Dùng màu dự án teal/white/ink; chưa là chứng nhận contrast toàn website. |
| A04 | Trợ năng và trải nghiệm (Cường) | Dàn trang | Browser fixture helper 320px/640px và chữ 200% không tràn ngang; các màn khác dùng grid co giãn. |
| A05 | Trợ năng và trải nghiệm (Cường) | Khoảng cách chữ | Form/label/card tự xuống dòng, không fixed-height nội dung; cần tiếp tục kiểm toán toàn website khi mở rộng. |
| A06 | Trợ năng và trải nghiệm (Cường) | Vùng thao tác | Điều khiển chính cao tối thiểu 48px, focus-visible rõ. |
| A07 | Trợ năng và trải nghiệm (Cường) | Trình đọc màn hình | Tên điều khiển rõ, loading/status/error riêng; không phát lại thông báo ở mỗi lần polling. |
| A08 | Trợ năng và trải nghiệm (Cường) | Lỗi biểu mẫu | Validation server strict; form lỗi mạng/thu hồi giữ nội dung; HTML required/min/max và thông báo lỗi có tên trường. |
| A09 | Trợ năng và trải nghiệm (Cường) | Chuyển động và âm thanh | Không autoplay/chuyển cảnh mới; giữ cấu hình reduced motion hiện có. |

## Quyết định đã chốt trong chat

- Lời mời24h; quyền1/7/30ngày tính từ khi nhận. Đúng email đã xác minh, một listing-version cụ thể, xem/sửa nháp; không publish/submit/redelegate/đơn/nhận tiền. Quyền sống ở lần ghi, thu hồi/hết hạn chặn tab cũ. Chủ shop rà đúng revision sau helper trước gửi duyệt.
- Tài chính dùng dữ liệu thực; không mặc định3%/5% hoặc ghi kết quả chuyển tiền giả. Đối soát/ghi nhận chi trả thủ công có chứng từ và reviewer độc lập, không thực hiện chuyển tiền. Quyền finance.review 30 ngày đã được user duyệt và cấp như phần triển khai bên dưới.
- COD/manual fulfilment độc lập, avatar, giỏ/checkoutnhiềushop, ENAB10,7/7/30, 7policy sample nháp và support/contentroles vừa triển khai phải giữ.
- Dịch vụ đối tác/P1 chỉ mở khi có dữ liệu/provider thật; không nhập slot/provider/giá/lịch demo vào Supabase.

## Triển khai và kiểm chứng — 2026-12-21

Database đã áp dụng 6 migration, đúng lịch sử Supabase (không chạy lại):

- `20261221063207_cuong_seller_workflows.sql`
- `20261221063733_cuong_manual_finance.sql`
- `20261221064733_cuong_parcel_workflow.sql`
- `20261221065110_cuong_parcel_event_timestamp.sql`
- `20261221070342_cuong_support_attachment_scope.sql`
- `20261221071312_cuong_partial_return_resolution.sql`

Chỉ thêm hai bảng chứng từ riêng tư (`manual_finance_proof`, `manual_shipment_proof`); tái sử dụng draft_grant/listing/shipment/items/events/ledger/settlement/payout/expense/voucher/review. Không seed shop, đơn, tiền, phí hoặc nhà cung cấp giả. Không thay khóa mã hóa nơi nhận, Auth, SMTP hay Vercel protection.

Người dùng đã phê duyệt `finance.review` riêng cho `quannmth03121@fpt.edu.vn`, grantor `qn98518@gmail.com`; đã cấp, hết hạn **2027-01-20 06:37:44 UTC**. Không tự gia hạn hoặc chạy lại provisioning sau khi hết hạn. Không admin. Quyền này chỉ chuẩn bị/xem đối soát và xét chứng từ; không được tự duyệt nếu là chủ shop/người nộp.

Mã mới tại `apps/api/src/seller-tools`, hợp đồng `packages/shared/seller-tools-contracts.ts`, UI trong `apps/web/features/workspace/Seller{Delegations,Finance,Business,Parcels}.tsx`. API/BFF chỉ mở route `seller-tools` cụ thể và bắt buộc bearer đã xác thực; không có mock callback/operator/token local. UI chung chỉ nối route/link, không merge header/homepage/global style của Cuog. Màn `/local-seller` của nguồn bị loại vì yêu cầu token local.

Các lệnh kiểm tra:

```text
pnpm --filter @enab/api test:seller-tools
pnpm --filter @enab/api test:seller-tools:cloud
pnpm --filter @enab/api test:parcels:cloud
pnpm --filter @enab/api test:workspace:cloud
pnpm --filter @enab/api build
pnpm --filter web build
```

Cloud tests **luôn ROLLBACK** và phải chạy tuần tự, không mở đồng thời các fixture giữ khóa. Parcel test yêu cầu đúng shop UAT đã đóng, chỉ tạm active/tồn 4 bên trong transaction; không fallback sang shop công khai. Không coi rollback test là không có khóa tạm thời. Hết test xác minh shop UAT vẫn closed, stock 2, các bảng mới rỗng. Sau rollback có 5 đơn lịch sử; kiểm tra cuối 11:40 UTC thấy 7 đơn trên hệ thống, giữ nguyên dữ liệu phát sinh ngoài bộ test. Có thể có khoảng trống sequence mã đơn do PostgreSQL sequence không rollback; không có đơn thử được lưu.

Đã qua: 123 unit/API/BFF toàn bộ; 14 test tập trung sau tách test BFF; 41 kiểm tra seller-tools trên enab_app; 41 parcel/COD/return (kể cả giao một phần rồi nhận lại đủ); 39 hồi quy workspace; 10 nhóm browser fixture, không pageerror; 15 HTTP API thật (public/guest/giả role). API và web Production build, scan 28 browser assets. Browser fixture chạy local, không tạo phiên giả trên Production và không thay UAT đăng nhập thật.

Ứng dụng đã phát hành Production: commit `769aa570ad100778fcbe3094cdec0e452616e450`, deployment `dpl_EF1H2CFVGerNmGZzfLSGxsd3LN6i` READY, region arn1, cả hai alias đã đối chiếu. Snapshot 468 file, SHA256 `ffd6852bb3d7ba77edbafb5cd04fa4179328d5b3b77d4cc1d9c2b3217869cc8f`. Chi tiết trong `reviews/2026-12-21-cuong-integration.md`; receipt ở tools/cuong-integration/production.

## Giới hạn chủ đích và vận hành

- Hai P1 phụ thuộc đối tác (SEL-09.03, SEL-05.06) chưa mở booking vì không có provider/slot/phí thật. Không dùng mẫu để làm đầy.
- Tài chính chỉ ghi sổ/ghi nhận chứng từ chi thủ công. Người vận hành chịu trách nhiệm kiểm tra giao dịch bên ngoài trước khi duyệt; app không chuyển tiền. Giảm giá do nền tảng tài trợ chỉ bổ sung vào sổ khi có bút toán bù và căn cứ, không tự xem như đã được hoàn tiền cho seller.
- Mỗi kỳ ngày Việt Nam `[from,to)`, chỉ mở kỳ đã kết thúc, không chồng lấn. Sale phải đúng tiền hàng sau mã của đơn completed/đã thu đủ; phí thực tế số âm; refund không vượt khoản đã hoàn; adjustment tham chiếu dòng gốc. Chốt kỳ đối chiếu đúng net; nhận tiền encrypted chỉ trả masked. Chưa rõ kết quả payout không tạo khoản thứ hai.
- COD giai đoạn 1 thu đủ toàn đơn. Đóng gói có thể nhiều kiện, bàn giao đủ toàn đơn; giao lại trước khi hoàn kiện. Nếu giao một phần rồi thất bại, phải có chứng từ nhận lại cả phần đã giao (COD chưa thu) trước hủy toàn đơn, không tự chia tiền hay báo đã thanh toán một phần.
- Giới hạn lời mời: 20/ngày/chủ shop, 5 pending/active còn hạn/nháp; retry cùng key không tính lượt mới. Chứng từ mới tối đa 2 MB/tệp, 30/ngày/người nộp, quota kết hợp 50 MB với workspace. Mẫu trả lời tối đa 20/shop, 1.200 ký tự.
- Chưa chứng nhận toàn bộ WCAG, chưa pentest độc lập. Supabase security advisor chỉ còn cảnh báo lịch sử Leaked Password Protection Disabled; không tự thay gói trả phí. Xem [hướng dẫn Supabase](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

## Rollback

Giữ lịch sử/schema/grants đã duyệt; không drop bảng, xóa sổ hoặc sửa payout để rollback UI. Baseline app trước tích hợp: `ef2789cf262bbf638780778d228db6067fa52851`, deployment `dpl_8fZRaZHEGRqd3kpzCUz9nmStHdtq`. Trước rollback, kiểm tra các lời mời/nháp cần chủ shop rà soát và chứng từ pending; UI cũ không có owner-review hay tài chính mới. Giữ guard bắt buộc review, xử lý pending ở bản hiện tại hoặc chuẩn bị bản vá tương thích, không tự đánh dấu đã review để lách guard. Không replay outbox cũ.

Bổ sung kiểm tra phát hành: AuthForm dùng allowlist quay lại workspace cụ thể cho lời mời helper/finance/support; không mở redirect tùy ý. Unit kiểm tra domain ngoài, path giả, ID sai và query trùng.

Production đã qua 22 HTTP và 7 nhóm browser anonymous không mock, không Vercel login, 0 pageerror; không phát hiện runtime error cluster trong cửa sổ 10 phút kiểm tra. Đây không phải UAT đăng nhập thật trên Production. Auth redirect thêm 4 unit và browser local guest→sign-in→đúng lời mời.
