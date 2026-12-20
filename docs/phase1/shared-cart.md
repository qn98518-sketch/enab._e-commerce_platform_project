# GC01–GC08 — giỏ chia sẻ và quyền chủ giỏ

## Trạng thái hiện tại

Đang triển khai local trên branch `codex/test-merge-minh-quan`, sau HEAD `e1240f9`. Chưa commit/push/deploy; Production C4 vẫn là bản avatar trước giỏ chia sẻ. Migration `supabase/migrations/20261220051634_shared_cart_workflow.sql` **APPLIED ONCE** trên Supabase `qkafgpdhtqqwduoyojcx`, theo phê duyệt cụ thể của người dùng ngày 2026-12-20. File ban đầu `20261220044449` đã đổi tên khớp version remote; không áp dụng lần hai. Cloud tests đã chạy và rollback, xem kết quả bên dưới.

Người dùng đã chọn **thông báo trong enab + liên kết chia sẻ trước**, chưa tích hợp SMTP/email nghiệp vụ. Lời mời định danh bằng email đã xác minh; URL UUID không tự cấp quyền. Không dùng Supabase Auth inviteUserByEmail để gửi lời mời mua sắm.

## Phạm vi nghiệp vụ

| Mã | Hành vi |
| --- | --- |
| GC01 | Một lượt có một email và một giỏ shared riêng. UI hiện người nhận/phạm vi/24h chờ/30 ngày từ lúc mời. owner+requestKey unique, client giữ key khi mất phản hồi. Retry thông báo dùng invite ID cũ và event key cố định; không gia hạn hoặc tạo trùng. Không tiết lộ tài khoản đích có tồn tại hay không. |
| GC02 | Chỉ account active đã xác minh đúng email nhận lời mời trong 24h. Gắn helper_id sau chấp nhận, giữ nguyên expires_at ban đầu. Chủ không tự nhận; nhận lại idempotent; người khác404. |
| GC03 | Giỏ chia sẻ tách biệt hai giỏ personal. Gộp SKU/tách biến thể, số lượng nguyên1–999, tối đa100SKU; kiểm catalog/tồn server và DB. Mọi ghi theo revision, không replay add cũ làm tăng số lượng lần hai. |
| GC04 | DTO helper chỉ có phạm vi, sản phẩm/tạm tính; không recipient/address/payment/order/quote ID riêng. Pending/chấm dứt không gửi dòng hàng. Chỉ owner được mở nguồn shared ở checkout; không nhận owner ID từ browser. |
| GC05 | Giỏ có hàng mới bàn giao. State review khóa helper và owner chỉnh dòng; owner có nút mở lại. Handoff gửi thông báo vận hành in-app cho owner, dedup theo invite+revision. |
| GC06 | Owner duyệt đúng submitted_revision hiện tại trước khi vào thông tin nhận. Mở lại/xóa duyệt khi sửa; thay đổi revision, revoke/expiry khiến báo giá cũ bị từ chối. Giá/tồn/voucher/phí vẫn dùng báo giá server và quy trình xác nhận lại hiện có. |
| GC07 | Owner thu hồi ngay, kể cả phiên helper đang mở; mọi ghi khóa chung cart/invite, kiểm thời gian server. Pending hết24h, grant hết30ngày từ mời. Thời hạn và danh tính invitation bất biến. |
| GC08 | Chỉ owner xác nhận COD; một lần nhiều shop tách đơn như quyết định trước. Cùng transaction ghi orders/reservations/quote placed, đóng cart+invite, ghi completed_checkout_id/completed_by/at và audit. Retry sau mất mạng trả nhóm đơn cũ. Hủy đơn không mở lại hỗ trợ. |

Các thông báo lời mời/bàn giao/thu hồi là thông báo vận hành của chính lượt chia sẻ trong enab; không phải tiếp thị. Người nhận chưa có tài khoản dùng link rồi đăng ký/xác minh đúng email trong hạn. Giới hạn20 lời mời/owner/ngày, danh sách100lượt gần nhất; link cũ vẫn truy cập được theo quyền.

## Kiến trúc và thay đổi cần áp dụng

- Shared contract mới `@enab/shared/shared-cart`; dùng Next16/TypeScript/NestJS/pg/Supabase hiện tại, không thêm dependency hoặc DB local.
- `apps/api/src/shared-cart.ts`: owner/helper scopes, GET/create/retry/accept/add/change/remove/handoff/approve/resume/revoke. `/commerce/shared` chỉ qua auth guard7ngày + BFF allowlist/Origin/Bearer.
- `shared-cart-access.ts`: khóa cùng cart/invite, lọc owner/accepted helper/pending verified email. CommerceService source shared lấy duy nhất cart đã duyệt; không dùng giỏ personal hoặc danh sách dòng client.
- UI `/shared` dùng API thật, không mount localStorage prototype; không chờ catalog để hiện trạng thái chính. Poll10s/focus, ngừng tabẩn, có thời gian server, lỗi quyền/không có dữ liệu, giữ requestKey và input khi lỗi. Scope phiên checkout tách personal/shared trong sessionStorage, logout xóa draft email/request key.
- Inbox notice shared_cart mở đúng inviteID, server vẫn kiểm quyền lại; không encode địa chỉ/số đơn riêng vào notice cho helper.
- Migration dùng **bảng có sẵn**, thêm8cột cart và1cột cart_invite; unique request key/per-cart, indexes tìm email/owner; đổi shared_order_once từ cart sang cart+shop kèm trigger chỉ cho **một checkout đã duyệt** của owner.
- Ba guard function/trigger mới (cart,invite,order), sửa can_assist_cart dùng clock_timestamp; SECURITY INVOKER, search_path cố định, EXECUTE cho runtime, không browser enab access. Chỉ thêm INSERT cart_invite và UPDATE các cột chuyển trạng thái/duyệt/đóng cần thiết cho enab_app. Không cấp admin/user role hoặc bỏ kiểm quyền để sửa lỗi.
- SQL legacy place_order không phải đường ghi đang dùng; shared orders mới bắt buộc checkout_quote đã duyệt, backend hiện tại là CommerceService nhiều shop.

## Kế hoạch kiểm thử

Đã đạt 45 kiểm thử hồi quy API/BFF/Auth (bao gồm 8 kiểm thử shared-cart), workspace build 3/3 và scan 28 browser assets. Sau sửa cuối, API build/shared 8/8 và web build/scan đã chạy lại thành công. UI fixture 11 tình huống đạt, không page error. Đây chưa phải UAT giỏ chia sẻ có đăng nhập thật trên Production.

- `test:shared-cart`: mốc24h/30d, strict inputs, DTO không lộ riêng tư, pending/closed không có lines, helper403 trên approve/revoke/reopen/quote, revision cũ và retry lời mời.
- `scripts/shared-cart-cloud.test.ts`: runtime enab_app, hai account QA hiện có, third active account chỉ dùng denial, SKU mẫu; outertransaction luôn ROLLBACK kể cả lỗi. Nhận/sửa/gửi duyệt/DBguard/dedup notification/dựng quote/bị đổi/reapprove/place/retry/close/revoke quote đang mở; giữ nguyên hai giỏ personal, không commit đơn/tồn/thông báo.
- `scripts/shared-cart-multishop-rollback.sql`: đã đạt kiểm tra DB hai shop, một checkout/two orders, đóng quyền và chống đặt trùng; shop UAT cũ chỉ active trong transaction rồi rollback. Connector không có quyền SET ROLE enab_app; test DB này chạy dưới role quản trị sẵn có và vẫn thực thi actor guards. Không cấp membership để test. Quyền runtime đã được kiểm tra riêng bằng bộ TS một shop ở trên. Không gọi SQL fixture là UAT trình duyệt nhiều shop.
- UI Chrome loopback với hai phiên giả lập và API dùng state chung; kiểm owner/helper/third, revision stale, handoff/approve/revoke, reload, source checkout, response-loss, privacy và mobile390/200%. Không gọi mock là UAT Production.

Người dùng đã yêu cầu commit/push/deploy và UAT hai tài khoản; phát hành đang thực hiện. Migration đã áp dụng; rollback ứng dụng giữ cột/triggers/history và không reset database. Lưu ý shared_order_once thay đổi để hỗ trợ nhiều shop đã được user chốt trước; không triển khai khi chỉ có type check mà chưa test transaction.


## Kết quả Supabase ngày 2026-12-20

- Runtime `enab_app`: toàn bộ vòng mời/nhận/sửa/xóa/bàn giao/duyệt/đặt COD/response-loss replay/đóng/thu hồi đã đạt trong transaction luôn rollback. Hai giỏ personal không thay đổi; fixture còn lại0, đơn commit0. Scope sai/helper duyệt và báo giá cũ bị từ chối ở service lẫn DB.
- Hồi quy `test:commerce:cloud` sau migration đã đạt: giỏ cá nhân/dòng chưa chọn, COD, idempotency, voucher, hoàn tồn và kiểm tra lại báo giá/địa chỉ; luôn rollback.
- SQL hai shop đã đạt; shop mẫu trở lại closed, SKU UAT stock2/held0. Không lưu lời mời, shared cart, shared order hoặc shared notification sau test.
- `anon` và `authenticated` không có USAGE schema enab. Không thêm account/admin/browser grant.
- Advisor security chỉ còn cảnh báo S02 có sẵn `auth_leaked_password_protection`; chưa bật tính năng cần gói khác, chưa thay Auth. Hướng dẫn: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection
- UX retry đã sửa để cảnh báo thất bại biến mất sau khi xử lý thành công, kể cả reload. UI fixture kiểm tra lại điều này.

## Tiếp tục phát hành

Đang thực hiện yêu cầu phát hành và UAT thật; trạng thái trước release: code local, Production đang chạy avatar `e1240f9` / deployment C4; migration additive đã sẵn sàng tương thích bản đó. Khi người dùng yêu cầu phát hành: commit đúng các file tính năng/báo cáo liên quan (giữ 5 report local cũ và supabase/.temp ngoài Git), push branch test, deploy cùng Vercel project hiện tại, rồi UAT owner/helper có đăng nhập thật. Không xuất cookies/token để chuyển phiên.

UAT Production cần kiểm lại thông báo+link đúng email, phiên helper đang mở bị thu hồi, chủ duyệt rồi checkout; việc tạo lời mời/đơn lưu thật phải có phạm vi dữ liệu cụ thể được duyệt trước. Bộ hiện tại không gửi email nghiệp vụ. Rollback app giữ migration/history, không reset DB.
