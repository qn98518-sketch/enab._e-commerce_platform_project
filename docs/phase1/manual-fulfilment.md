# Seller / giao hàng / COD thủ công

Cập nhật 2026-12-20 03:36 UTC. Đã triển khai ở https://enab-e-commerce-platform.vercel.app — dpl_5cUeH6pXXDxq98jEj8PRprsii8Qq. Báo cáo release/test/giới hạn: `reviews/2026-12-20-manual-fulfilment-release.md` tính từ source/.

## Luồng thực hiện

1. Seller có `order.fulfill` đúng shop đọc danh sách/chi tiết đơn thật. Overview và Orders không còn nhập initialOrders/enab.orders từ localStorage. Các module Seller prototype khác chưa được thay backend trong đợt này.
2. pending→confirmed→processing; hủy với lý do khi DB cho phép. Bàn giao processing→shipping yêu cầu carrier + mã vận đơn/biên bản, tạo một kiện chứa toàn bộ dòng của đơn. DB guard hiện hữu tiêu thụ giữ tồn/trừ stock/redeem voucher. Chưa mở nghiệp vụ nhiều kiện hoặc hoàn giao thất bại trong UI mới.
3. Seller gửi PDF/PNG/JPEG tối đa2MB, nội dung/thời điểm/tham chiếu về giao hàng. Server kiểm signature/canonical base64, quyền và trạng thái; giới hạn20 chứng từ/ngày và50MB/người nộp. Tệp lưu bảng riêng tư, không có URL public.
4. Reviewer độc lập duyệt/từ chối có lý do. Cấm chủ shop, nhân viên shop còn hiệu lực, người mua và người nộp duyệt giao dịch có liên quan. Có quyền reviewer sản phẩm không tự có quyền này. Duyệt giao hàng chỉ đưa đơn tới delivered, vẫn unpaid.
5. Sau delivered, Seller gửi chứng từ đã nhận/đối soát đủ tiền COD với số tiền chính xác bằng tổng đơn. Reviewer độc lập duyệt mới ghi một payment manual_cod succeeded và completed. Không dùng sự kiện giao hàng thay cho thu tiền. Từ chối giữ trạng thái/tài chính và cho nộp lại hồ sơ mới.
6. Request key + khóa đơn + fingerprint/unique proof ngăn ghi lặp, stale transition409. Duyệt lặp cùng người/cùng kết quả trả kết quả cũ; kết quả khác/đã xử lý bởi người khác409. Không sửa tổng tiền từ client.

## Thay đổi Supabase đã áp dụng

File `supabase/migrations/20261220025241_manual_fulfilment.sql`:

- Thêm đúng một bảng `enab.manual_order_proof`, RLS SELECT theo actor/quyền; ba index phục vụ unique hồ sơ đang chờ/đã duyệt, queue và lịch sử đơn. Không cấp schema/table cho anon/authenticated.
- Thêm permission `fulfilment.review`, role system `manual_fulfilment_reviewer` chỉ chứa permission đó; migration không tự gán role tài khoản; script provisioning riêng đã được duyệt và áp dụng.
- Sáu functions SECURITY DEFINER có search_path cố định, kiểm actor/quyền/tham số: can_review_manual_order, command_seller_order, submit_manual_order_proof, decide_manual_order_proof, tag_order_notifications, dispatch_order_notifications. Chỉ enab_app được EXECUTE, không PUBLIC/anon/authenticated.
- enab_app đọc bảng proof qua RLS và **chỉ SELECT5 cột shipment** (id/order_id/carrier/tracking_no/status), do preflight thực tế cho thấy chưa có quyền SELECT shipment. Không thêm quyền ghi payment/shipment/proof trực tiếp cho runtime.
- Không reset/xóa dữ liệu, không sửa Auth/SMTP/secret, không tạo user/shop/voucher. Guard đơn/tiền/quantity hiện hữu giữ nguyên. Function quyết định đã duyệt là cầu nối backend hẹp, không nhận event_source từ browser.

File `scripts/provision-manual-fulfilment-reviewer.sql` đã áp dụng theo phê duyệt: cấp riêng role trên trong30ngày cho tài khoản active đã xác minh `quannmth03121@fpt.edu.vn`, người cấp ghi nhận `qn98518@gmail.com`; không admin/order.fulfill. Địa chỉ này không được đối soát đơn mình mua hoặc shop/nhân viên có liên quan. Hai email đã được kiểm tồn tại/active trước đề xuất. Không gia hạn grant có sẵn một cách âm thầm.

## Outbox và thông báo

- Chỉ tag `notify_version=1` cho sự kiện order.* mới trong transaction mới. Sáu outbox lịch sử đang unsent tại preflight giữ nguyên; không replay EN-6/7 hoặc tin UAT trước.
- Dispatcher claim batch<=20 bằng row lock FOR UPDATE SKIP LOCKED trong transaction; ghi notification + sent_at cùng commit, unique recipient/event_key chống lặp. Crash rollback cho phép chạy lại; lỗi lưu SQLSTATE an toàn và backoff, tối đa8lần rồi cần vận hành kiểm tra.
- Chỉ in-app cho buyer và người xử lý đúng shop, kiểm account active/preferences orders. Không gửi email/SMS/marketing. Recipient query dựa shop_role, không quét toàn bộ account.
- API notifications chạy catch-up10event/lần khi người dùng mở/poll. Có foreground worker tùy chọn `apps/api/scripts/dispatch-order-notifications.ts`; mặc định dry-run không kết nối. Chưa cài cron/worker dịch vụ chạy liên tục. Khi không có poll/worker, thông báo sẽ chờ outbox, không cam kết phát ngay cho người dùng offline.
- Notice mới dẫn buyer tới /orders hoặc seller tới /seller?section=orders; không nhận redirect bên ngoài. Chứng từ tải qua BFF attachment/no-store/nosniff, không inline HTML.

## Phát hành và khôi phục

Hai migration25241/25601 và reviewergrant30ngày đã áp dụng, không chạy lại. Bản sửa25601 đổi biến nhập nhằng trong reviewfunction. Compiler-only declarations ở tsconfig.build.json; tsx/default config dùng package JS. pnpm12.25.1/Node24/hoisted/TLS/TransactionPooler6543/arn1.

Xem báo cáo release để phân biệt unit/UI fixtures, cloud rollback và real-user read-only UAT. Source snapshot073f2241898ed92eeb78eef30cc612d3ca0c037ace97165d4687320572020656/base6a/dirty chưa commit/push. Rollback app về4iz, giữ dữ liệu và schema. Reviewer hết hạn2027-01-19T02:53:05.911412Z; gia hạn/thu hồi phải ghi audit đúng account_roles, không xóa history.
