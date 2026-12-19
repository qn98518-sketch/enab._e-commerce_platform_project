# Kiểm tra giỏ hàng và đặt mua — 19/12/2026

## Trạng thái

Source làm việc: `source/`, branch `codex/test-merge-minh-quan`, base HEAD `4523cfa12ded660be0230bd1938fd2eeba85e9ff`. Các sửa checkout hiện chưa commit/push/deploy; Vercel vẫn là bản mục 13 của HANDOVER. Không merge main/nguyen-quan, không thay protection/Auth/env Vercel.

Người dùng đã chốt: một lần mua nhiều shop, tách đơn theo shop; COD trước, online sau. Migration chính, ba quyền runtime phụ thuộc và cấu hình/quyền ENAB10 đều đã được người dùng phê duyệt và áp dụng vào Supabase `qkafgpdhtqqwduoyojcx`. Không còn yêu cầu duyệt ba quyền đang chờ.

## Thay đổi

- Shared Zod contracts kiểm số lượng, người nhận/địa chỉ, hóa đơn, delivery, COD và mã ở cả UI/server; request đặt chỉ nhận quoteId/requestKey. Không nhận buyer/giá/discount/paid từ browser.
- `apps/api/src/commerce.ts`: giỏ Supabase theo buyer/revision; tính tiền server; báo giá 10 phút; một transaction SERIALIZABLE cho tất cả shop, khóa SKU và voucher, giữ tồn, snapshot đơn/dòng, voucher_use, event/outbox, xóa đúng dòng chọn. Lặp key hoặc quote đã dùng trả lại đơn có sẵn. Hủy pending qua guard DB hiện hữu để hoàn tồn/lượt voucher.
- `CloudCheckout.tsx` và `commerce-api.ts`: giỏ thật, form/review/COD/result/history, giữ trường khi sửa, xác nhận lại giá/phí, phục hồi sau mất phản hồi bằng tra server trước; tham chiếu pending riêng từng tài khoản trong sessionStorage. Không lưu đơn hoặc địa chỉ ở localStorage. Chặn phản hồi/tin giỏ của danh tính cũ; logout/switch xóa tham chiếu riêng.
- BFF allowlist 10 route commerce, bắt buộc Bearer, giữ no-store/kiểm origin/OIDC hiện hữu. API mới fail closed nếu thiếu migration/grant. Endpoint preview prototype trả 410 khi cấu hình remote.
- Sản phẩm hết quyền bán trong giỏ chỉ hiện thông tin không khả dụng; mua ngay không được đọc metadata/SKU code nội bộ của sản phẩm chưa công khai. Không fallback DB local.
- CSS dùng thiết kế checkout hiện hữu; sửa lưới danh sách đơn, ngắt dòng tổng tiền, label/error và select có tên truy cập rõ. Lỗi tải không bị mô tả nhầm thành giỏ/đơn rỗng. Footer remote không còn tuyên bố sai rằng không có giao dịch.

## DB và ENAB10

1. `supabase/migrations/20261219054934_commerce_checkout.sql`: thêm duy nhất bảng `enab.checkout_quote` có RLS, FK/unique nhóm checkout/shop; grant runtime cần thiết theo bảng/cột, không grant browser.
2. `supabase/migrations/20261219060111_commerce_runtime_dependencies.sql`: EXECUTE `enab.can_assist_cart(uuid,uuid)`, SELECT `enab.cart_invite` và `enab.payment` cho `enab_app`. Auto-review từng chặn vì ngoài phê duyệt đầu; chỉ áp dụng sau khi người dùng phê duyệt riêng. Không dùng công cụ khác hoặc SECURITY DEFINER để né.
3. `scripts/provision-enab10.sql` chạy một lần theo phê duyệt: role `voucher_manager` chỉ có `voucher.platform` cho tài khoản hiện hữu `quannmth03121@fpt.edu.vn`, người cấp ghi nhận `qn98518@gmail.com`; không cấp admin hoặc thay quyền xét duyệt. ENAB10 bật, giảm 10%, cap 30.000/lần checkout dùng chung nhiều shop, max 100 lượt, 1 lượt/account, ngân sách 3.000.000; hết hạn **18/01/2027 06:03:07 UTC**. Không chạy lại script để gia hạn/ghi đè.

Kiểm trực tiếp: ba quyền runtime true; anon/authenticated vẫn không có USAGE schema enab. Không tắt trigger hay xác minh TLS.

## Bằng chứng kiểm thử mới

| Kiểm tra | Kết quả và phạm vi |
| --- | --- |
| 14 test commerce/shared/BFF/readiness | Đạt: số lượng sai/giá-owner-paid giả bị từ chối, tính 259.000 − 25.900 + 25.000 = 258.100, cap/phân bổ nhiều shop, quote changes, idempotency, buyer scope, locked account, SKU không công khai, readiness thiếu quyền và guest BFF. |
| 10 test Auth/session/shopping-return | Đạt: provider/business account, deadline 168h theo phiên gốc, token/subject, outage và đổi danh tính, redirect nội bộ. Không UAT mail thật trong lượt này. |
| Shared/API TypeScript và web production build | Đạt với dependency/lockfile hiện hữu; Next webpack build gồm typecheck. Không nâng dependency. |
| Browser credential marker scan | Đạt trên 28 browser assets của build local mới. |
| Chrome headless, API/Auth fixtures | Đạt: mã sai giữ giỏ; selected-only; cap nhiều shop; giữ trường khi edit; đổi delivery rà soát lại; giá đổi buộc xác nhận lại; mất phản hồi sau tạo rồi reload GET kết quả, không POST đơn thêm; COD unpaid; dòng chưa chọn được giữ. Cả cart/checkout/success/orders không tràn ở 1440/390/320px và chữ 200% tại 390px; giá không vỡ thành cột dọc. 503 không hiện giỏ rỗng, retry phục hồi; không có pageerror. Đây là UI giả lập, không phải browser end-to-end cloud. |
| Supabase runtime service, outer rollback | Đạt: merge SKU, chọn/bỏ chọn, revision guard, mã sai, ENAB10 quota/cap, COD unpaid, idempotent replay/reload, cross-account 404, hủy hoàn held và voucher. Đổi giá/hết hạn trả quote mới và không tạo đơn; thiếu tồn không tạo đơn; địa chỉ không hợp lệ bị chặn. |
| Hai kết nối Supabase | Đạt: transaction đầu chiếm món cuối trong fixture chưa commit; writer thứ hai không vượt row lock (55P03 với timeout); cả hai rollback. Không coi là UAT hai buyer tạo đơn có commit. |
| API mới tại localhost:4021 | Readiness/health 200; cả 10 route từ chối guest và token sai, kể cả header giả owner/admin: 20 kiểm tra 401 + no-store. API kết nối Supabase thật, không DB local. |
| Đối chiếu sau rollback | 0 quote, 0 đơn/dòng/voucher_use có tên fixture; mọi SKU giữ 0 ≤ held ≤ stock. Không xóa đơn/dữ liệu thật để ép số liệu về 0. |

Lệnh phục vụ QA: `pnpm --filter @enab/api test:commerce`, `test:commerce:cloud`, `test:commerce:stock`, `test:commerce:http`; suite account và web build theo package scripts. Dùng pnpm 12.25.1 đã pin; các lượt trên gọi trực tiếp TypeScript/tsx/Next đã cài để không đổi lockfile. UI: `node scripts/checkout-ui.mjs` khi web production local ở port 3020. Test cloud luôn rollback, chỉ dùng tài khoản hiện hữu đã chọn, không tạo Auth user/gửi mail.

Build local từng gặp EPERM ở cache `.next` do quyền/reparse point Windows/OneDrive; giữ cache cũ bằng Move-Item tới thư mục riêng trong node_modules/.cache đã kiểm tra nằm trong workspace, rồi build sạch đạt. Cấu hình Next giữ nguyên.

## Giới hạn và bước kế tiếp

- Chưa UAT xuyên browser thật → BFF → API → Supabase sau deploy; chưa deploy bản checkout này. DB hiện chỉ có một shop public phù hợp nên multi-shop kiểm qua shared contracts/tính phân bổ và UI fixtures; không tạo shop/claim thật để làm test đạt.
- Phí là chính sách giai đoạn hiện tại: tiêu chuẩn 25.000/shop, nhanh 40.000/shop, thuế/phí thêm 0; không phải tích hợp hãng vận chuyển. Cần chủ dự án duyệt chính sách nếu đưa vào bán thật. Hóa đơn là yêu cầu lưu trong đơn, chưa phát hành điện tử.
- COD tạo đơn chưa thanh toán. Nối Seller Hub xác nhận/giao/thu tiền và notification outbox worker ở công việc tiếp; online theo quyết định người dùng làm sau. Giỏ chia sẻ BUY-09 chưa mở trong luồng remote này.
- Supabase security advisor không có cảnh báo mới sau migration; còn cảnh báo đã biết [Leaked Password Protection Disabled](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). Không tự đổi Auth/plan trong tác vụ checkout; không coi kết quả này là chứng nhận bảo mật/SRS/WCAG toàn bộ.
- Khi được giao commit/push/deploy, đọc lại diff có sẵn và giữ bốn báo cáo audit cũ untracked. Deploy đúng web Preview test/API Production của project test; kiểm alias, health, quyền và bundle. Rollback deployment theo HANDOVER mục 13, giữ schema/dữ liệu mới; không DROP/reset/reseed.
