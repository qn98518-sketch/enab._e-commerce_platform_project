# Phát hành Seller / COD thủ công — 20/12/2026 UTC

> **Đồng bộ Git sau phát hành:** Theo yêu cầu người dùng, commit chứa cập nhật này lưu mã nguồn đã đối chiếu với 388 file của deployment Production `dpl_5cUeH6pXXDxq98jEj8PRprsii8Qq` trên branch `codex/test-merge-minh-quan`. Không thay đổi mã ứng dụng hoặc triển khai lại trong bước đồng bộ. Snapshot gốc (base commit/dirty tại thời điểm deploy) được lưu nguyên tại `reviews/2026-12-20-production-source-manifest.json`; đó là lịch sử phát hành, không phải trạng thái Git sau commit. Git chuẩn hóa kết thúc dòng theo cấu hình repository; so sánh index được thực hiện sau chuẩn hóa. Các mô tả “chưa commit/push” bên dưới ghi lại thời điểm phát hành trước bước đồng bộ này.

## Kết quả hiện hành

Production: https://enab-e-commerce-platform.vercel.app — `dpl_5cUeH6pXXDxq98jEj8PRprsii8Qq`, READY, functions arn1. Hai hostname chính và enab-e-commerce-platform-hms-343f.vercel.app đã resolve deployment này. Immutable: enab-e-commerce-platform-ausi49hcf-hms-343f.vercel.app. Source snapshot388file SHA256 `073f2241898ed92eeb78eef30cc612d3ca0c037ace97165d4687320572020656`; base Git6a6534e, dirty=true, **chưa commit/push**. Manifest ở `../tools/production-manual-fulfilment/source-manifest.json` tính từ source/.

Đã thay overview/orders Seller dùng API/Supabase, bàn giao một kiện đủ dòng, chứng từ giao hàng và thu COD riêng, reviewer độc lập, outbox in-app. Không coi toàn bộ Seller Hub/SRS đã hoàn tất; các module khác còn prototype.

## Quyền và migration đã thực hiện

Người dùng chọn thủ công/đối soát độc lập/chứng từ, rồi duyệt rõ migration + role30ngày + integration rollback.

- `supabase/migrations/20261220025241_manual_fulfilment.sql` APPLIED ONCE. Ban đầu local tên20261219193500, đổi cho khớp cloud history để CLI không áp dụng trùng. Một bảng manual_order_proof, RLS/policy theo actor,6functions kiểm quyền/search_path cố định, runtime chỉ đọc proof và5cột shipment + EXECUTE functions. Không thêm direct write payment/shipment/proof hoặc quyền browser.
- `20261220025601_manual_fulfilment_review_identifier.sql` APPLIED: sửa biến order_id→target_order trong function xét duyệt sau khi integration phát hiện42702. Các fixture lỗi đã rollback hoàn toàn.
- `scripts/provision-manual-fulfilment-reviewer.sql` APPLIED ONCE: riêng role manual_fulfilment_reviewer / permission fulfilment.review cho quannmth03121@fpt.edu.vn, ghi nhận qn98518@gmail.com cấp; hết hạn **2027-01-19T02:53:05.911412Z**. Không admin/order.fulfill. Cấm reviewer là owner, buyer, nhân viên shop đang hiệu lực hoặc chính người nộp.
- Giao hàng được duyệt chỉ delivered/unpaid. Chứng từ thu đủ COD riêng, exact amount=total và independent approval mới ghi một payment/completed. Chống replay bằng khóa/unique request/expected state. Từ chối không ghi tiền, được nộp lại.
- Không sửa schema_version2.1 baseline/installer hoặc Auth/SMTP/secret/protection. Base2.1 + extensions/readiness là cấu hình đang chạy. anon/authenticated vẫn không USAGE enab; proof RLS=true.

## Outbox

Chỉ event mới được tag notify_version=1, bounded batch<=20, row-lock SKIP LOCKED, notification+sent_at cùng transaction, unique recipient/event_key, backoff/max8lần. Chỉ in-app, theo quyền và preference. Sáu event lịch sử không bị phát lại. Notifications API catch-up10event/lần; foreground worker tùy chọn, mặc định dry-run; chưa cài scheduler chạy liên tục hoặc gửi mail/SMS.

## Các lỗi phát hành đã xử lý

1. DTS... ERROR: API TypeScript đọc bản @enab/shared cũ trong build cache Vercel, không thấy export fulfilment/newInboxNotice. Web build đã qua, API chưa qua; chưa đổi stable alias.
2. G5... READY nhưng safety rollback về4iz khi local clean-hoisted test phát hiện map declarations toàn cục làm tsx đọc.d.ts thay JS. Không coi đây là một giao dịch tài chính Production đã thất bại; chưa có bằng chứng đã ghi sai tiền/đơn.
3. Bản cuối tách compiler-only mappings vào **tsconfig.build.json**; tsconfig.json mặc định không có alias declarations. API build/check dùng buildconfig, giữ output dist/src. Runtime/tsx dùng package JS thật; Node resolve đã kiểm đúng packages/shared/dist/fulfilment-contracts.js. Toàn workspace3/3 build, strict types và marker scan28 đạt. Không bỏ kiểm kiểu hay cast any để chữa build.
4. Vercel sau rollback giữ alias cũ, nên đã promote rõ5c... rồi đối chiếu cả hai hostname. Không dùng share/bypass link hay tắt protection để kiểm.

## Kiểm thử và bằng chứng

- Trong đợt này77 API/BFF tests đạt;8testfulfilment/proxy được chạy lại sau khi tách config mặc định và đạt (8là tập con, không cộng thành85unique). Bao gồm Auth/session/retry, verification download, inbox, checkout, fulfilment, BFF Origin/body/method/MIME.
- Commerce/inbox cloud rollback suites đạt sau migration; fulfilment cloud rollback đạt cả trước và sau clean-hoisted runtime JS. Kiểm RLS/file, role denial, idempotency/one parcel/stock, delivery vẫnunpaid, wrong COD amount, reject/resubmit, một payment/completion, outbox không trùng; finally rollback và xác minh fixtureorder biến mất/tồn nguyên. Chưa tạo đơn/biên nhận tiền mới được commit để thử manual flow.
- Ba UI fixtures loopback cuối cùng đạt: fulfilment progression/proof/review; inbox skeleton702ms/cold-message1822ms/warm-return85ms/confirmed-send254ms/notice-nav84ms,0pageerror; checkout multi-shop/cap/reconfirm/response-loss/CODunpaid/mobile. Auth/API mock, không phải latency hoặc UAT live.
- Người dùng tự đăng nhập lại hai Chrome contexts sau gián đoạn. Qua UI /profile kiểm đúng owner qn98518@gmail.com và reviewer quannmth03121@fpt.edu.vn, không xuất session/token/cookie. Live trên bản5c: owner GETorders200, xem EN-7 cancelled; reviewer GETqueue200/empty; cả hai đọc đúng2tin của room57e00bca-e847-499e-b5ed-cc2670f21994. Owner không có review role bị403; reviewer gọi chat không thuộc mình bị404,0privatebubbles.0businesswrite/0pageerror. JSON: `2026-12-20-authenticated-production-uat.json`.
- Guest browser trên Production: Seller/review cần đăng nhập enab, một main landmark, mobile390/200%, form đăng nhập không chuyển Vercel;10JS/CSSpublic assets scan trong RAM không marker/giá trị credential riêng,0pageerror. `2026-12-20-production-readonly-ui.json`.
- HTTP15/15 đúng: home/Seller/review/auth200, health200ok/arn1, products6/không SKU shop UAT đã đóng, guest private401, Origin ngoài403, Bearer sai401. `2026-12-20-manual-fulfilment-http.json`. Không có error/fatal runtime logs trong cửa sổ10phút kiểm sau live QA.

## Dữ liệu và tác động UAT

UAT84.200đ trước đó đã xong: EN-6/7 cancelled, giữ tồn/voucher released, stock10/2 held0, cartempty, shopUATclosed. Lượt kiểm cuối: manualproof0, payment0, taggedoutbox0, oldpendingoutbox6. Sequences có thể tăng/khoảng trống sau fixture rollback, không phải đơn bị mất hoặc tạo trùng. EN-4 cũ giữ nguyên.

Sai lệch QA ban đầu đã ghi trong báo cáo19/12: một tin phản hồi `[UAT ENAB]` được gửi vào room cũ15a292be-09ff-43b3-9b72-2effaa6ade71 khi chọn nhầm notice trước khi đổi đúng chat57e.... Không xóa/sửa lịch sử để che sai lệch; các lượt cuối chỉ đọc, không gửi thêm tin.

## Môi trường local và giới hạn

- Sửa generated virtualStoreDir còn OneDrive; `pnpm@12.25.1 install --frozen-lockfile` đồng bộ nodeLinkerhoisted,601packages reused/0download, không đổi lockfile/version. Test scripts dùng createRequire(APIpackage.json) thay đường dẫn node_modules cố định. Không tạo lại OneDrive. Native CUA vẫn lỗi cwd267; dùng Chrome/Playwright riêng, không đọc profile/cookie của Chrome thường.
- S02: organization hiện planFree, leaked-password protection vẫn một WARN, không nâng gói trả phí. S03:6moderate dev,0critical/high; Jest30.5.2 còn glob13, drizzlekit0.31.11 còn loader cũ; chưa ép override major. Xem security-follow-up + auditJSON.
- Chưa hoàn tất giao thất bại/hoàn hàng/nhiều kiện/settlement/fullSeller/giỏ chia sẻ/appeal/online, signup/reset mail mới, load/p95/DR/pentest/WCAG đầy đủ. Chưa thực hiện manual money commit UAT trên Production bằng ba actor độc lập; tài chính đã kiểm trong rollback DB + UI fixtures, live user chỉ đọc.
- Rollback ứng dụng về4iz nếu cần, giữ nguyên schema/proof/order/payment/audit, không đảo succeeded hoặc DROP để rollback. Không rerun migrations/provision/UATSQL. Commit/push chỉ khi người dùng giao tiếp.
