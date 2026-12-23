# BUY-08 / DH01 — Đơn mua, hậu mãi và đánh giá

**Cập nhật hiện hành 22/12/2026:** c252e9b đã phát hành bộ lọc đơn mua không nút Tìm đơn: chọn status tự áp dụng, giữ mã, Enter tìm mã, offset về0. Production session thật đã kiểm lọc/search/reload/clear. Xem [receipt](../handover/releases/2026-12-22-c252e9b/verification.md); các giới hạn UAT cũ bên dưới cần đọc theo ngày.

## Trạng thái phát hành

**Đã commit/push và deploy Production:** mã ứng dụng `9150f71c62f736f2784350787d3224f79663f4ed`, deployment `dpl_7Bh2yPBSysMANRDK9aArjWrA2SKZ` READY (arn1), https://enab-e-commerce-platform.vercel.app/orders. Cả2alias đã đối chiếu đúng deployment. Branch `codex/test-merge-minh-quan`. Snapshot425file SHA256 `93f24f340395ffcfa374279dad8055238bfa1eee324eccdaf3321f750b6448ae`; mã nguồn lấy từ Git đã push, không env/protection thay đổi.

Người dùng đã chốt **đổi/trả 7 ngày kể từ giao thành công, khiếu nại 7 ngày kể từ quyết định, gửi/sửa đánh giá 30 ngày kể từ giao thành công**, đồng thời cho phép áp dụng migration, kiểm thử, commit/push test và deploy Vercel.

## Phạm vi đã viết mã

| Mã | Hành vi |
| --- | --- |
| BUY-08.01 | Tổng quan đơn, chờ xác nhận/đang giao, hồ sơ cần bổ sung, đánh giá đã gửi và đơn gần đây; liên kết lọc đúng số đếm. |
| BUY-08.02 | Tìm mã EN-, lọc trạng thái, phân trang máy chủ 25 đơn; mọi truy vấn bắt buộc buyer từ phiên xác thực. |
| BUY-08.03 | Snapshot đơn/dòng/SKU/biến thể/giá/giảm/phí/thuế/tổng, người nhận, hóa đơn và lịch sử; ghi SKU code cho đơn mới. Không định giá lại đơn cũ. |
| BUY-08.04 | Vận đơn, carrier, trạng thái, cập nhật, dự kiến/ngoại lệ và sự kiện; chưa có mã hiển thị đang chuẩn bị. |
| DH01 | Hủy pending/confirmed/processing trước bàn giao, có lý do; khóa đơn, kiểm tra bàn giao, tái dùng trigger hoàn giữ tồn/voucher và sự kiện. Race trả 409 + trạng thái mới/hướng dẫn. |
| BUY-08.05–07 | Danh sách/hồ sơ theo dòng; số lượng còn lại, hạn, lý do, hướng return/refund/exchange; chứng cứ riêng tư; bổ sung/khiếu nại trên hồ sơ gốc; phản hồi/quyết định và giao dịch hoàn tiền riêng. |
| BUY-08.08 | Đơn delivered/completed có mốc giao xác thực, hạn theo snapshot; một review hiện hành/dòng, optimistic version + lịch sử audit; chỉ đánh giá public được công bố/tính trung bình, không tạo review giả cho dòng chưa đánh giá. |
| Seller Hub liên quan | Mục service dùng quyền shop `return.respond` sẵn có; nhận/xem xét/yêu cầu bổ sung/chấp thuận/từ chối/nhận hàng trả/đóng và xem xét khiếu nại. Chặn tự xử lý hồ sơ mua của mình. |

Frontend kết nối thật dùng API mới; không đọc prototype orders/returns/reviews localStorage trong chế độ remote. API Nest đăng ký trong main.ts; không dùng các module public-schema cũ chưa được đăng ký.

## Database đã áp dụng

Supabase `qkafgpdhtqqwduoyojcx`, đã xác nhận migration history (không chạy lại):

- `20261220161917_buyer_after_sales.sql`: chính sách, event/evidence, quyền và các hàm.
- `20261220162548_buyer_review_audit_shape.sql`: sửa audit changed_fields đúng text[], previous review trong reason riêng tư.
- `20261220162829_buyer_review_audit_correlation.sql`: correlation_id bắt buộc theo order, shop/actor metadata.

Hai lỗi audit đã được phát hiện bằng integration rollback trước phát hành. Giữ cả các migration đã áp dụng để tái tạo đúng history; không sửa/squash chúng sau khi đã chạy.

- Tái sử dụng `enab.sales_order/order_item/order_event/shipment/shipment_event/return_case/refund/review`.
- Snapshot policy trên đơn và trigger cấm sửa; request key/payload trên return_case; trạng thái khiếu nại riêng; version/created_at của review.
- Một bảng mới `after_sale_event` lưu lịch sử bất biến và ảnh chứng cứ. RLS chỉ người mua hoặc shop có quyền; API chỉ SELECT bảng, ghi qua hàm kiểm quyền.
- 3 hàm API SECURITY DEFINER cố định search_path, thu hồi PUBLIC/anon/authenticated: delivered timestamp, case command, submit review. Thêm một trigger function bảo vệ policy, không có endpoint cho browser.
- Chỉ runtime enab_app được đọc hậu mãi/refund/shipment/event và EXECUTE 3 hàm; không cấp quyền ghi tiền hoặc quyền browser/admin.
- Ảnh nhận JPG/PNG/WebP <=1 MB/16 MP, giải mã thật và chuẩn hóa WebP <=512 KB, loại metadata. Tối đa 100 sự kiện và 5 MB ảnh/hồ sơ. Tải chứng cứ phải xác thực/quyền, WebP attachment/no-store, không URL công khai.
- Khóa order rồi item/case; kiểm tra idempotency sau khóa. Cùng key khác nội dung/actor bị từ chối. Một hồ sơ đang xử lý/dòng; tổng quantity của hồ sơ không bị từ chối không vượt đã nhận. Guard hiện hữu vẫn kiểm trần hoàn và điều kiện nhận lại hàng.
- Chấp thuận hồ sơ không tạo/chuyển tiền. UI chỉ đọc refund thật. Chưa tích hợp cổng hoàn tiền/online, không báo hoàn thành giả.
- Review đã ẩn không bị public lại khi sửa. Dòng trả/đổi toàn bộ đã được chấp thuận không được gửi/sửa thêm review; retry đúng nội dung không ghi thêm.

API mới **fail closed khi thiếu migration** qua requireBuyerDatabase. Runtime readiness sau migration đã đạt bằng role enab_app.

## Bằng chứng kiểm thử hiện có

- API build đạt (gồm ghi sku_code_snapshot).
- `pnpm --filter @enab/api test:account`: 22/22, gồm readiness fail closed.
- `pnpm --filter @enab/api test:commerce`: 14/14. Fixture B05 cập nhật đúng trường hợp chưa có shipment, không bỏ kiểm tra bàn giao.
- `pnpm --filter @enab/api test:buyer`: 13/13: input nghiêm ngặt, IDOR đơn/case/evidence, ảnh giả bị chặn, cancel race, lỗi DB an toàn, guest 401, evidence MIME/no-store và public GET-only.
- Web build cuối/TypeScript/scan28 assets đạt; ảnh bản build xác nhận padding24px/16pxmobile.
- `../tools/buyer-orders-ui.mjs` đã qua 9 nhóm trên bản build: search/count, snapshot không đổi theo catalog, giữ draft + cùng request key sau503, supplement/appeal hồ sơ gốc, một review/version/public/XSS, cancelrace, account/Seller entry, Seller giữ draft+key khi503 và cập nhật đúng action/expectedStatus qua approved → received → closed, mobile390/200%. Không pageerror, **fixture chỉ trong browser, 0 ghi DB thật**. Cả9nhóm đạt trên bản build cuối, 11 request ghi chỉ trong fixture browser.
- Ảnh/JSON: `../tools/buyer-order-detail.png`, `buyer-order-mobile.png`, `buyer-orders-ui-result.json`. Ảnh đã được kiểm tra trực tiếp, sửa padding panel24px/16pxmobile theo giao diện chung.
- `git diff --check` đạt. QA server3023 đã dừng sau kiểm tra; không tác động localhost3000.
- `pnpm --filter @enab/api test:buyer:cloud` đạt trên Supabase bằng runtime enab_app: checkout snapshot SKU, giao hàng qua chủ shop và reviewer độc lập, hạn7/30, search/count/IDOR, chưa nhận không được trả/review, hủy sau bàn giao, một review và phiên bản, ảnh chuẩn hóa/tải riêng tư, retry/duplicate/số lượng, supplement, tự duyệt bị chặn và khóa hàng bằng hai kết nối. Outer transaction ROLLBACK; so sánh lại stock/held/price/code bằng trước test. Đây là API integration theo actor tin cậy, không phải UAT đăng nhập browser.
- `scripts/buyer-after-sales-rollback.sql` đạt qua connector: seller processing/needs_info/reject/appeal/approve/receive/close, hạn7/7/30, policy không sửa, quyền actor, metadata grants, idempotency/version, remaining quantity, cấm đóng trước nhận hàng, tách case/refund pending. Connector không được SET ROLE enab_app; script không cấp membership/nới quyền. RLS/runtime thực tế thuộc bộ runtime nói trên, không coi truy vấn admin là bằng chứng RLS.
- Security readback: event RLS bật, functions search_path cố định, anon/authenticated không EXECUTE hoặc đọc evidence, enab_app không ghi refund/payment trực tiếp. Advisors chỉ cảnh báo cũ leaked_password_protection disabled (không đổi gói/cấu hình Auth).
- Hồi quy sau migration: buyer13/13, shared-cart8/8, fulfilment8/8 đạt. API build gồm script mới đạt. SQL test chạy tuần tự sau runtime để tránh hai fixture cùng khóa SKU; lock_timeout bảo vệ không chờ vô hạn.
- Sau tất cả rollback: sales_order5, return_case0, review0, refund0, after_sale_event0, active shop1. Không tạo tài khoản, role hay đơn thanh toán lâu dài; không phát lại outbox cũ.
- Chưa UAT BUY08 bằng đăng nhập browser thật; không mượn phiên/token từ browser. Kiểm tra Production sau deploy sẽ ghi riêng bằng chứng guest/public và runtime logs.

## Phát hành và rollback

Chỉ stage file BUY08 mới/chỉnh sửa; giữ các report untracked18–19/12 và supabase/.temp. Commit/push `codex/test-merge-minh-quan`, kiểm tra SHA remote, deploy project Vercel hiện hữu qua snapshot gồm mọi file API/web/shared mới. Không đổi env, API protection hoặc dùng DB local. Sau deploy kiểm tra READY/aliases, health/catalog/offers/public reviews, private endpoints guest401, phản hồi validation và runtime logs. Ghi biên nhận và cập nhật checkpoint.

Rollback ứng dụng về `8675e07`/`dpl_9fcCc5kXngHT28YxiyN74f6MrxAR` nếu cần, **giữ schema additive và lịch sử**. Không drop bảng/xóa lịch sử/hoàn tiền hoặc chạy lại UAT đơn tự động.

## Xác minh Production — 2026-12-20

- Vercel build2/2task thành công; khoảng63s từ build đến READY. Mã source9150f71 đúng Git local/remote và metadata deployment. Các cảnh báo cache env của Turborepo không in giá trị; live health/API đã kiểm thành công.
- 15HTTP checks và5nhóm browser thật đạt, **không fixture/mock trên Production**: health/catalog/offers/public reviews200; SKU sai400; toàn bộ buyer/list/detail/case/review/manage/evidence/cart guest401+no-store; POST case guest401 và POST public reviews404. 6 sản phẩm public vẫn nguyên.
- Guest /orders chặn dữ liệu, link đăng nhập giữ next và không chuyển Vercel login; product feed đọc Supabase/empty thật; trang inclusive/dropdown4mục còn đúng; mobile390/200% không tràn. Không pageerror.
- Runtime errors/fatal trong10phút sau smoke: 0 nhóm ghi nhận. Không có monitoring/drain mới được cấu hình; chỉ xác nhận phạm vi quét này.
- Chưa làm UAT đăng nhập browser thật BUY08 trên Production; bằng chứng luồng private là runtime API integration+SQL rollback trên Supabase và9nhóm browser fixture đã ghi ở trên. Không tự lấy token/phiên browser.
- Biên nhận/snapshot/ảnh/script/JSON nằm tại `../tools/production-buyer-orders/`, gồm deployment.json/source-manifest.json/ui-result.json. Giữ nguyên database additive, ảnh/chứng cứ và lịch sử thật khi rollback ứng dụng.
