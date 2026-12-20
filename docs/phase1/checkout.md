> **Cập nhật20/12/2026:** Production5c đã có Seller/COD thủ công và outbox in-app cho event mới. Xem manual-fulfilment.md và báo cáo release20/12; các dòng “chưa nối Seller/outbox” bên dưới là trạng thái lịch sử. Source mới đã UAT đọc bằng hai account thật; tài chính manual kiểm rollback, không commit tiền mẫu.

# BUY-07 / GD01–GD06 — checkout Supabase

Quyết định người dùng ngày 19/12/2026: mua nhiều gian hàng trong một lần xác nhận, tách một đơn/shop; COD trước, online triển khai sau. Không dùng paymentOutcome giả. Supabase duy nhất; code cũ ở orders/ và Checkout.tsx chỉ là lịch sử prototype, không mount cho checkout remote.

## Quy tắc

- Giỏ cá nhân lưu cart/cart_item; gộp đúng SKU, biến thể khác SKU là dòng riêng; chỉ tính và mua dòng selected. Số lượng nguyên 1–999, tối đa 100 SKU, kiểm catalog/tồn ở server khi sửa. Sửa theo revision, không ghi đè thay đổi tab khác.
- Tính tiền VND nguyên đồng. Phí tiêu chuẩn 25.000/shop, nhanh 40.000/shop. Hiện không có thuế/phí bổ sung ngoài giá niêm yết (0); khi có chính sách Finance phải đổi phiên bản phí và buộc xác nhận báo giá mới.
- Voucher lấy từ DB, kiểm công bố/hiệu lực/phạm vi/minimum/quota/ngân sách. Mã platform tính trên toàn bộ dòng hợp lệ trong lần checkout, cap dùng chung, không nhân cap theo số shop. Phân bổ cộng dồn làm tròn để tổng giảm từng dòng/đơn đúng tổng giảm. Số lượt voucher đếm nhóm checkout; đơn cũ không có quote được tính từng đơn.
- Báo giá lưu server 10 phút, chứa snapshot người nhận/hóa đơn/giá/tồn/phí/lựa chọn. Browser chỉ gửi quoteId + requestKey khi đặt; không nhận giá/discount/paid từ browser. Lỗi mã giữ nguyên giỏ và form.
- Xác nhận khóa SKU theo thứ tự, chạy SERIALIZABLE và kiểm lại trạng thái/tồn/giá/mã/địa chỉ. Không mở rộng quyền cập nhật duyệt shop/listing chỉ để khóa catalog. Transaction serialization failure trả trạng thái cần tải lại; không replay ghi đơn bằng một key mới.
- Thay đổi báo giá trả 409 với quote mới và danh sách chênh lệch. Không tạo bất kỳ đơn nào cho đến lần xác nhận mới. Tất cả đơn/shop, dòng, giữ tồn, voucher_use, sự kiện và xóa dòng đã mua nằm trong cùng transaction.
- Quote chỉ tiêu thụ một lần; khóa idempotency theo buyer. Mất phản hồi giữ tham chiếu quote/key theo tài khoản trong sessionStorage, tải kết quả từ server trước khi gửi lại. Không lưu đơn hoặc địa chỉ vào localStorage. Truy cập quote/đơn người khác trả 404.
- COD là đơn chưa thanh toán, không tạo payment thành công. Giữ tồn là cam kết cho đơn đến khi hủy/xuất giao; không dùng TTL thanh toán online cho COD. Người mua được hủy pending; DB trigger hoàn held/voucher và giữ lịch sử. Giao/thu tiền COD cần Seller Hub/carrier về sau.
- ENAB10 đã được người dùng phê duyệt và bật: 10%, tối đa 30.000/lần checkout, 100 lượt, 1 lượt/tài khoản, ngân sách 3.000.000, hết hạn 18/01/2027 06:03:07 UTC. Role `voucher_manager` chỉ có `voucher.platform`, cấp cho tài khoản xét duyệt hiện hữu theo phê duyệt; không cấp admin. `scripts/provision-enab10.sql` đã chạy một lần, không chạy lại hoặc tắt guard. Đơn hủy giải phóng lượt giữ voucher.

## Migration và rollback

Migration `supabase/migrations/20261219054934_commerce_checkout.sql` được tạo bằng Supabase CLI chính thức. Chỉ áp dụng cho enab v2.1 hiện có: thêm một bảng quote có RLS và FK nhóm đơn, bổ sung quyền runtime theo cột cho các bảng nghiệp vụ cần ghi; không thay dữ liệu/bảng hiện có, Auth, roles người dùng hoặc API public.

Migration chính trên **đã áp dụng** vào Supabase `qkafgpdhtqqwduoyojcx` sau khi người dùng duyệt. Kiểm tra trực tiếp: bảng quote có RLS; anon/authenticated vẫn không có USAGE schema enab. Quyền voucher và ENAB10 được phê duyệt riêng, không gộp vào migration schema.

Migration bổ sung `20261219060111_commerce_runtime_dependencies.sql` **đã áp dụng sau phê duyệt riêng của người dùng**: `EXECUTE enab.can_assist_cart(uuid,uuid)` và `SELECT enab.cart_invite`, `SELECT enab.payment` cho duy nhất `enab_app`. Trigger giỏ hiện hữu gọi hàm/quyền đọc đầu tiên; màn trạng thái đơn cần quyền đọc payment. Test ban đầu dừng tại 42501 và rollback. Auto-review từng từ chối vì ngoài phạm vi phê duyệt đầu; sau đó người dùng đã cho phép chính xác ba quyền, không còn bước duyệt này chờ. Kiểm trực tiếp cả ba quyền true, anon/authenticated vẫn không có USAGE schema. Startup readiness kiểm tra phần phụ thuộc này; chỉ deploy khi test cloud đạt và được giao triển khai.

Kiểm tra trước: schema/grants/triggers/function hiện tại và counts commerce. Sau: runtime role hoạt động, anon/authenticated vẫn không có enab USAGE, advisors không có cảnh báo mới. Test fixtures luôn rollback; không commit tin nhắn/đơn thử vào dữ liệu người dùng. Hai kết nối dùng lock_timeout để kiểm cạnh tranh tồn, không commit đơn thử chỉ để chứng minh race.

Rollback vận hành hiện tại: web và private API ở một project Vercel Services Production; đối chiếu deployment và pooling policy mới trong báo cáo Production UX trước khi rollback; để nguyên quote và đơn đã tạo để bảo toàn dữ liệu. Không DROP bảng/cột hoặc xóa lịch sử để rollback. Chỉ thu hồi phần grant mới sau khi kiểm tác động với các feature khác. Không chạy lại installer hoặc db reset. Source này không tự commit/push/deploy nếu chưa được giao.

## Kiểm tra và giới hạn

- `pnpm --filter @enab/api test:commerce`: unit/contract và BFF, không cần DB. Các test runtime-readiness ở suite account kiểm migration/grant thiếu phải fail closed.
- `pnpm --filter @enab/api test:commerce:cloud`: dùng tài khoản kiểm thử hiện hữu đã được chọn; outer transaction + savepoint và finally ROLLBACK giữ nguyên giỏ thật. Không tạo tài khoản Auth, không gửi mail, không commit đơn thử. Kết quả chạy mới nhất xem báo cáo `reviews/2026-12-19-commerce-checkout.md`; test service rollback không thay thế UAT browser thật.
- `node scripts/checkout-ui.mjs` từ source sau web production build/start port 3020: Chrome headless profile riêng, Auth/API giả lập, không tạo đơn cloud. Kiểm ENAB10, nhiều shop, validation/giữ trường, đổi phí/giá và xác nhận lại, mất phản hồi rồi reload lấy đơn server, chỉ xóa dòng chọn, mobile/chữ 200%.
- `test:commerce:stock` kiểm khóa tồn bằng hai kết nối thật, không commit; `test:commerce:http` kiểm API localhost:4021 readiness và 20 ca guest/token sai trên 10 route. Cả hai đã đạt. Báo cáo mới nhất ghi kết quả 24 unit/regression tests và các ca Supabase/UI riêng, không cộng thành chứng nhận toàn bộ SRS.
- UAT browser thật → BFF → API → Supabase hai shop đã đạt ngày 19/12/2026: EN-6/EN-7 tổng 84.200đ, ENAB10 giảm 3.800đ, một POST, reload không trùng, hủy ngay cả hai, hoàn held/voucher và đóng shop UAT theo phê duyệt. Xem `reviews/2026-12-19-production-ux-uat.md`. Chưa UAT hai buyer tranh món cuối bằng hai browser; thu COD/carrier và online chưa hoàn tất.
- Phí vận chuyển là chính sách cố định của giai đoạn này, không phải báo giá hãng vận chuyển. Hóa đơn chỉ ghi yêu cầu, không phát hành hóa đơn điện tử tự động. Xử lý giữ tồn/thu COD và notification outbox worker cần nối Seller Hub theo luồng tiếp theo.

## Cập nhật Production UX 19/12/2026

Runtime Vercel dùng Supabase Transaction Pooler 6543 (enab_app/TLS verify, max2/min0), region arn1. Không rerun migrations/provision/uat-multi-shop.sql. Phê duyệt EN-6/7 đã thực hiện xong; không dùng để đặt đơn mới. Seller/COD/outbox xem `seller-cod-next.md`.
