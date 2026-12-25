# Production Auth / inbox / multi-shop / UX — 19/12/2026 UTC

## Kết quả hiện hành

Đã kiểm thật hai phiên đăng nhập độc lập trên https://enab-e-commerce-platform.vercel.app, chat hai chiều + đọc/thông báo + reload, một checkout hai shop COD/ENAB10 được duyệt, hủy cả hai đơn và đóng shop UAT. Đây là phạm vi UAT cụ thể, không phải chứng nhận toàn bộ SRS, tải, bảo mật hoặc WCAG.

Branch `codex/test-merge-minh-quan`, base HEAD `6a6534edc6ff773b0b72b28fd651b20647d7a24b`. Các sửa mới **chưa commit/push**; Production deploy từ snapshot dirty có SHA256. Không merge về main/nguyen-quan. Bảo toàn các báo cáo audit/UAT và cache CLI cũ.

## Sửa lỗi và UX

- Lỗi live trước sửa: `/account` 500 và `/auth/me` timeout; có 15 backend Supavisor/enab_app idle, backend cũ nhất khoảng 3.512 giây. Session Pooler 5432 + pool min 1/max 5 không phù hợp các instance serverless bị freeze.
- Runtime Vercel giờ dùng **cùng hosted project/pooler/role enab_app và TLS CA xác minh**, chuyển port 6543 trong bộ nhớ; max 2/min 0/idle 10s. Không thay secret, không tắt TLS, không thêm DB local. Admin/non-Vercel giữ policy session cũ. Code chỉ dùng unnamed queries, BEGIN/COMMIT/ROLLBACK và SET LOCAL; thêm readonly test live xác minh isolation. Lỗi max-client được map 503 retryable, không lộ SQL/credential.
- Web + private API cùng project Vercel Services; đặt function default region **arn1** gần Supabase eu-north-1. Config root/per-service riêng chưa đủ ở các deployment đầu; PATCH resourceConfig.functionDefaultRegions rồi deploy mới. Runtime thực đã thấy `hkg1::arn1`. Không đặt API_SERVICE_URL thủ công.
- Gộp các request `/auth/me` đồng thời cùng session, không cache quyền/expiry server. Response identity cũ không được ghi đè tài khoản mới. Giữ form cùng phiên khi background check gặp gián đoạn.
- Inbox không chờ catalog không liên quan. Skeleton có bố cục; cache RAM tab theo account, tối đa 20 mục/TTL 30s, xóa khi đổi phiên, revalidate server; không lưu tin vào browser storage. Abort GET cũ, backoff 10–60s sau lỗi, pause tab ẩn/focus resume. Hiển thị tin ngay sau POST thật thành công; mở thông báo không chờ mark-read xong mới điều hướng.
- Giữ kiểm tra server về danh tính, hạn phiên gốc 168h, permission, sở hữu, giá/tồn/voucher và idempotency; không đổi cơ chế lưu session SDK localStorage thành cookie.

## Deployment và rollback

- Current READY: `dpl_4iznnYoKjeRusyfhhEtimqxn6Vfq`, region arn1.
- Immutable host: `enab-e-commerce-platform-6xlsiel6i-hms-343f.vercel.app`.
- Hai alias đã đối chiếu: `enab-e-commerce-platform.vercel.app`, `enab-e-commerce-platform-hms-343f.vercel.app`.
- Source SHA256 `119c1466e1349344d563a895b3671242de5f843778f666baadad6dc7eadb6229`, base 6a6534e, gitMetadata dirty:true. Manifest 379 file: `tools/production-ux-uat/source-manifest.json` ngoài source. Đây không phải commit mới trên GitHub.
- Original rollback trước lượt sửa: `dpl_DRZMnXXHZNZzUocjHaAAfBhQuNYc`; rollback này khôi phục pool/region cũ nên có thể tái phát lỗi. Ưu tiên giữ snapshot đã sửa pool khi rollback UI. Không rollback bằng DROP/xóa đơn/schema.
- Một build upload đầu ERROR (`dpl_4pcnLjBq72gzR4wsPtbmG1Rg7mJ3`) vì bộ lọc loại nhầm 5 JSON runtime trong thư mục data. Đã sửa manifest trước alias; giữ các data runtime khi upload. Cet3/Bfsg READY trung gian dùng iad1, không còn là release mới nhất.
- Không thay protection/secret/SMTP/Auth redirect trong lượt này; private API không mở route công khai, legacy enab-api-test giữ nguyên.

## UAT thật và dữ liệu đã hoàn nguyên

Người dùng tự đăng nhập buyer `quannmth03121@fpt.edu.vn` và owner `qn98518@gmail.com` trong hai context Chrome độc lập. Đã xác minh email qua UI /profile, không xuất password/OTP/cookie/session/token. CUA/node_repl startup lỗi cwd 267; dùng installed Playwright/Chrome từ Node REPL riêng sau khi đã thử công cụ gốc. Không thao tác profile Chrome thường của người dùng.

### Tin nhắn/thông báo

- Hội thoại đúng `57e00bca-e847-499e-b5ed-cc2670f21994`, shop cũ `48658849-b450-4607-b1ab-34ed19976545`.
- Buyer gửi một tin `[UAT ENAB]`, seller phản hồi một tin `[UAT ENAB]`; đọc ở cả hai trình duyệt, buyer reload vẫn thấy đúng hai tin. POST seller 201 (649ms); UI xác nhận gửi 980ms, buyer focus/nhận 1.944ms. DB next_sequence=2, buyer_read_sequence=2, shop_read_sequence=2; hai notification nhận đều có read_at.
- Kiểm UI buyer gọi hội thoại khác `15a292be-09ff-43b3-9b72-2effaa6ade71`: API 404, 0 bubble riêng tư; quay lại đúng chat vẫn hoạt động. Không cấp quyền hoặc thu hồi role để test.
- Sai lệch thao tác QA: lúc đầu chọn một notification cũ (daa61c19-1973-4c03-a80e-d411dd12d27b), đã gửi 1 nội dung phản hồi UAT vào hội thoại cũ 15a292be... trước khi phát hiện chọn sai. Không phải lỗi POST/permission của app; không xóa/sửa lịch sử để che sai lệch. Sau đó chọn chính xác ID và chỉ gửi một lần vào chat UAT đúng. Assertion mới scope vào role=log thay vì tin cuối sidebar. Con số 1.060ms mở notice ban đầu không được dùng làm bằng chứng đúng chat mới.

### Checkout đã được duyệt riêng

Người dùng duyệt 84.200đ: 28.000 + 10.000 - 3.800 ENAB10 + 50.000 phí, hai đơn COD unpaid 50.200/34.000, đặt rồi hủy ngay, đóng shop UAT và giữ audit. Không dùng lại quyền EN-4.

- Script `scripts/uat-multi-shop.sql` **APPLIED ONCE**, không chạy lại. Shop `18f016db-c5d6-4dbc-8e46-d6b618c11812`, slug enab-uat-multi-shop, is_sample/uat_no_fulfilment rõ ràng. SKU `47ab1406-4f53-4b9d-911d-144536d8a2b4`, 10.000/tồn 2; không tạo claim hay role. SKU cũ Nazarbattu `3178a55e-6c41-4954-8312-d6bbec296768`, 28.000/tồn 10.
- Giỏ buyer trước UAT rỗng (`a604491e-7380-460d-96a6-7dd4b02845c0`). Thêm đúng mỗi SKU ×1 qua UI, áp ENAB10, form ghi UAT KHÔNG GIAO HÀNG/0000000000/địa chỉ kiểm thử. Báo giá đúng 84.200 trước nhấn xác nhận.
- Một POST `/commerce/checkouts` 201 (522ms), quote `b7d44351-1602-43d4-9625-73990137968a`. Tạo **EN-6** (`17fd8047-50c2-4264-bad4-f697293858a2`, 34.000) và **EN-7** (`8ddc79e5-7c37-4dc5-9199-e2085fb93a02`, 50.200). Reload lấy cùng kết quả, không thêm POST đặt đơn.
- Hủy cả hai ngay bằng UI với lý do UAT. DB xác nhận cancelled; reservation released; voucher_use 1.000/2.800 đều released; payment_count=0 cho cả hai (unpaid, không có succeeded giả). Stock/held cuối: SKU cũ 10/0, SKU mới 2/0. Giỏ rỗng như trước; không reset revision.
- Sau đối soát, đóng đúng shop UAT qua transaction có điều kiện UUID/slug/owner/sample_import + kiểm 2 đơn cancelled và không còn đơn chưa hủy. Giữ shop/SKU/quote/đơn/audit. Catalog public trở lại 6 SKU, SKU UAT không còn xuất hiện. EN-4 cũ không bị thay đổi.

## Hiệu năng: mẫu quan sát, không phải SLA/load test

| Hạng mục | Trước | Sau |
| --- | --- | --- |
| Inbox từ account, ready empty | 3.490ms | warm return có chat 110ms (RAM cache + revalidate; khác điều kiện cold) |
| auth/me thực | 1.273ms | 383–523ms |
| list threads thực | 1.741ms | 373ms |
| notifications thực | 2.045ms | 586ms |
| history thực | chưa có chat baseline | 422ms |
| server xác nhận gửi buyer | chưa đo | POST 503ms, UI 915ms |

Lần mở lạnh vẫn phụ thuộc network/Auth/server cold start. Poll 10s có thể khiến tin mới tới chậm đến chu kỳ kế tiếp khi cả hai tab đang mở; focus kích refresh ngay. Chưa đo p95 hoặc concurrency đủ mẫu; không hứa chịu tải từ vài request UAT. Nếu nhu cầu gần realtime tăng, đánh giá push/realtime theo quyền riêng; không mở schema/bỏ Auth để tối ưu.

## Kiểm thử đã chạy trong lượt này

- 15 test Auth/cache/BFF; 8 test config/pool/runtime-error; API/web TypeScript; Next production build; browser credential marker scan 28 assets: đạt.
- Cloud readonly transaction pooler: role/TLS/BEGIN READ ONLY/SET LOCAL/ROLLBACK isolation đạt. Full commerce/inbox service suites trên VERCEL=1 đạt, fixtures rollback; tách khỏi các UAT thật bên trên. Commerce suite tự chọn SKU stock>=3 nên không thay thế UAT hai shop stock2.
- Local inbox UI fixture: skeleton 1.063ms, first-message 2.548ms cold local, warm return 107ms, confirmed-send 263ms, notification navigation 143ms khi read bị delay 2s, mobile390/200% + 403 xóa cache, 0 pageerror. Auth/API mock, không phải số đo Production.
- Checkout UI fixture regression đạt: selected-only, cap nhiều shop, sai mã giữ input, fields, reprice/reconfirm, mất phản hồi/reload, COD unpaid, mobile/200%. Không gửi đơn cloud.
- Live cuối: home và các URL auth HTTP200 (chỉ shell, không chứng minh signup mail); health200 ok với region arn1; products200/6 SKU/không UAT; guest account/inbox/cart401; cross-origin POST có Bearer sai dạng test403 (không Bearer trả401 do gate Auth đứng trước); unrelated chat404/0 bubble; anti-frame DENY + frame-ancestors none; 0 browser pageerror, không có runtime errors/error-fatal logs trong cửa sổ 15 phút sau UAT.
- `git diff --check` đạt. Không thêm dependency hoặc đổi lockfile/schema/grants trong lượt này.

## Chưa hoàn tất / bước tiếp theo

- S02: Supabase security advisor vẫn đúng một WARN auth_leaked_password_protection disabled. Docs yêu cầu Pro trở lên; chưa đổi gói/tính phí hoặc Auth setting. Không tự xây dịch vụ tra password/browser thay thế.
- S03: audit gần nhất 0 critical/high, 6 moderate công cụ dev (esbuild/minimatch/glob). Cần nâng dependency cha tương thích có test; không ép major override để làm audit xanh. Chưa đổi lockfile.
- Seller Hub orders/fulfilment/thu COD và outbox worker vẫn cần nối server; UI Seller còn prototype local. Không coi các đơn COD unpaid là đã thu tiền. Xem kế hoạch `docs/phase1/seller-cod-next.md`; chưa nới DB guard hoặc cấp role backend cho owner.
- Mail signup/reset thật, hai buyer tranh SKU cuối qua hai browser, full workload/DR/pentest/WCAG, giỏ chia sẻ/appeal và online payment chưa được UAT/hoàn tất toàn bộ. Online là bước sau theo quyết định người dùng.
- Commit/push chỉ khi được giao. Agent sau giữ diff này, không checkout/reset về HEAD6a hoặc rerun fixture. UAT84.200 đã tiêu thụ phê duyệt; đơn mới cần phạm vi riêng.

## Bổ sung 20/12/2026 — phần Seller/COD local

User đã chọn thủ công/đối soát độc lập/chứng từ. Code local mới chuẩn bị theo docs/phase1/manual-fulfilment.md;41 regression,TS/build/scan28 và UI fixture đạt. Migration20261219193500_manual_fulfilment và reviewer grant30ngày chưa được áp dụng; không nhầm source hiện tại với snapshot4iz đã deploy. Startup source mới yêu cầu migration nên không deploy trước approval/apply/integration. Automatic approval từng gián đoạn vì credit workspace, đã kiểm truy cập lại và hoạt động; không bypass cơ chế. Phiên QA browser thật cũ không còn được giữ bởi tool sessions mới, không xuất session để khôi phục.
