# Trạng thái hiện hành — enab.

> **Hồ sơ bán hàng mới — local23/12:** UI/API mã SEL-YYYYMM-XXXXXX + metadata/badge/chặn pending trùng đã qua28 workspace/47 hosted rollback/16 UI groups và build. Chưa commit/push/deploy; app Production vẫn6fc6588. Migration `20261223165137_seller_application_identity.sql` đã apply Supabase, cấp code6 hồ sơ cũ giữ timestamp/revision/UUID. Đọc docs/phase1/seller-registration.md và reviews/2026-12-23-seller-application-identity.md. Menu inclusive click/hover/touch trước đó cũng còn local.

> **Chi tiết sản phẩm đã phát hành 23/12:** Commit tính năng `dc86c45`, commit cuối/GitHub/Production `6fc6588a3ca375bf6875b85555c93a40280a773f`; deployment `dpl_7AZWYv9WDFMaZTr9GFziHhk95XaZ` READY. Cả web/API đã deploy,37/37 HTTP và10/10 Chrome guest checks đạt; đã xem desktop/mobile. API build cache contract đã được sửa qua declaration mới;15 UI groups/8 logic+19 verification+13 buyer trước phát hành đạt. Không migration/env/grant/protection/ghiDB mới. Rollback `dpl_DPQsZSSffgCUn34zwrhpk2sCUhmz`. Receipt: `C:/Users/Admin/Downloads/enab/tools/product-detail/release/verification.md`. Các snapshot local/chưa deploy cũ bên dưới là lịch sử.

> **Đăng ký người bán đã phát hành 23/12:** Commit/GitHub/Production `890cd7be9c4375d600bc7f02c12d6fde69b6493d`, deployment `dpl_DPQsZSSffgCUn34zwrhpk2sCUhmz` READY. 31/31 HTTP checks và5 browser guest checks đạt. Không migration/env/grant/protection mới; rollback `dpl_6L66c63qGZEvZB96vSKR9UoVUspv`. Receipt: `C:/Users/Admin/Downloads/enab/tools/seller-registration/release/verification.md`. Đọc [seller registration](../phase1/seller-registration.md). Các snapshot cũ bên dưới là lịch sử; chỉ còn docs/harness cũ ngoài phạm vi đang local.

> **Phát hành 23/12/2026:** Phần địa chỉ nhận hàng/sổ địa chỉ đã commit, push và deploy: **e270161 / dpl_6L66c63qGZEvZB96vSKR9UoVUspv**, 24/24 HTTP checks và browser guest đạt. Bản này không cần migration; giữ nguyên cấu hình/quyền/bảo vệ. Receipt ở `C:/Users/Admin/Downloads/enab/tools/checkout-address/release/`. Vụ đăng ký đã đóng theo xác nhận của user: nhập sai thông tin đăng nhập. Các docs bàn giao và harness đăng ký còn local chưa commit, không nằm trong release này. Các đoạn snapshot ngày 22/12 bên dưới giữ giá trị lịch sử trừ bảng trạng thái hiện hành đã cập nhật.

Cập nhật tài liệu: **22/12/2026 15:19 UTC**. Đây là điểm tham chiếu hiện hành; tài liệu lưu trong [history](history/README.md) và các mốc local/chưa deploy ở báo cáo cũ chỉ là lịch sử. Lượt này chỉ sửa docs, không đổi mã ứng dụng, quyền, database hoặc triển khai.

## 1. Workspace, Git và Production

| Mục | Giá trị đã đối chiếu |
|---|---|
| Thư mục dự án trên máy | `C:/Users/Admin/Downloads/enab` |
| Git repository / nơi code | `C:/Users/Admin/Downloads/enab/source` |
| Branch test đang làm | `codex/test-merge-minh-quan` |
| HEAD ứng dụng và origin | `e270161deb366d7953b8d0376a72213b67b77829` |
| Repository | `https://github.com/qn98518-sketch/enab._e-commerce_platform_project` |
| Production | https://enab-e-commerce-platform.vercel.app |
| Deployment hiện hành | `dpl_6L66c63qGZEvZB96vSKR9UoVUspv` — READY |
| URL bất biến | https://enab-e-commerce-platform-56ninpugv-hms-343f.vercel.app |
| Rollback ứng dụng trước đó | `dpl_JAHyx9oLwwSLypNF5cT9dtfwm26M` |
| Vercel project / team | `prj_5UysmXkFi1yioW0sOfxGTyTPS7Io` / `team_aabfzWMLRVXlDc9QMx1KSnYA` |
| Vercel | Services: web Next.js + API NestJS riêng, Node 24, vùng arn1 |
| Bảo vệ deployment | `all_except_custom_domains`; giữ private API và service binding/OIDC |
| Git integration Vercel | Chưa có; push Git không tự tạo deployment |
| Supabase | `qkafgpdhtqqwduoyojcx`, schema nghiệp vụ `enab` 2.1, runtime role `enab_app`, TLS xác minh |

GitHub SHA và alias Production được kiểm tra lại chỉ đọc trong lượt docs này. Health/catalog trả 200, có **6 sản phẩm / 1 gian hàng công khai / 0 sản phẩm gắn nhu cầu B2B** lúc 15:19:47 UTC. Không truy vấn lại các grant hoặc dữ liệu riêng của người dùng. Trước khi sửa docs, Git sạch; sau lượt này chỉ có tài liệu đang chờ commit, mã ứng dụng vẫn đúng release trên.

Codex có thể vẫn mở cwd tương thích OneDrive `C:/Users/Admin/OneDrive/Tài liệu/ChatGPT/enab`. Đây không phải source thật. Dùng `workdir` Downloads rõ ràng; không chuyển project về OneDrive hoặc clone đè. Khả năng chạy công cụ/phân quyền workspace của agent mới phải kiểm tra lại, không suy ra từ phiên cũ.

## 2. Thứ tự đọc để tiếp nhận

1. [START_HERE](START_HERE.md), tài liệu này và [AGENT_PROMPT](AGENT_PROMPT.md).
2. [Bản đồ quản trị](../phase1/admin-operations.md), [README](../../README.md), [cấu trúc](../../PROJECT_STRUCTURE.md), [web guide](../../apps/web/README.md).
3. Chỉ đọc docs nghiệp vụ liên quan: [Business](../phase1/business-catalog.md), [đơn mua](../phase1/buyer-orders.md), [avatar](../phase1/account-avatar.md), [inbox](../phase1/inbox.md), [checkout](../phase1/checkout.md), [giỏ chia sẻ](../phase1/shared-cart.md).
4. Bằng chứng release [c252e9b](releases/2026-12-22-c252e9b/verification.md), [bf9c070](releases/2026-12-22-bf9c070/verification.md) và các báo cáo cuối 22/12 trong `reviews/`.
5. Khi cần lịch sử: [HANDOVER trước cập nhật](history/HANDOVER.pre-2026-12-22.md), rồi các docs tích hợp [Lâm](../phase1/vu-lam-integration.md), [Cường](../phase1/cuong-integration.md), [COD thủ công](../phase1/manual-fulfilment.md).

Không cần nạp toàn bộ lịch sử 80 KB hoặc manifest công cụ vào mỗi lượt. Chỉ mở theo phạm vi công việc.

## 3. Kiến trúc và mã nguồn

```mermaid
flowchart LR
  B[Browser React] --> W[Next.js web / BFF]
  B --> A[Supabase Auth]
  W -->|service binding + OIDC| N[NestJS private API]
  N -->|enab_app + verified TLS| D[Supabase PostgreSQL / enab]
  B -->|public approved avatar URL| S[Supabase Storage]
```

- `apps/web`: Next.js **16.5.1**, React 19; App Router routes mỏng tại `app/`, phần lớn client routing ở `features/marketplace/Marketplace.tsx`.
- `apps/api/src/main.ts`: entrypoint thật, NestJS 11. `commerce`, `buyer`, `inbox`, `verification`, `workspace`, `seller-tools`, `fulfilment` là các workflow đang đăng ký. Không lấy module legacy/public-schema chưa được main đăng ký làm backend hiện hành.
- `packages/shared`: contract Zod/types chung. Sửa contract thì build shared trước consumer; API deploy cần stage shared theo script hiện có.
- `supabase/migrations`: lịch sử migration đã dùng. SQL schema nền trong `enab_GD1_v2.1`; migration cloud bổ sung mới hơn nền. Không chạy install/reset/seed hoặc lặp provisioning để khôi phục môi trường.
- BFF thực ở `apps/web/app/api/backend/[...path]/route.ts`; browser dùng `/api/backend`. `API_SERVICE_URL` do Vercel binding private service cấp, fallback local `API_UPSTREAM_URL` chỉ dùng API ứng dụng trên máy.
- Database luôn hosted Supabase cùng project Auth; policy connector từ chối DB local, host/project sai, TLS bị tắt hoặc runtime owner/admin. Chạy web/API ở localhost không đồng nghĩa dùng database local.
- Toolchain đã đọc trực tiếp: Node **24.16.0**, pnpm **12.25.1**, Git **2.53.0.windows.1**. Không tự upgrade dependency trong lượt tiếp nhận.

## 4. Các thay đổi gần nhất đã phát hành

| Commit | Nội dung | Bằng chứng |
|---|---|---|
| `1e71601` | Seller Hub bố cục mới, chọn gian hàng cá nhân/doanh nghiệp đã có quyền, scoped overview/đơn/tài chính | [UAT có đăng nhập](../../reviews/2026-12-22-seller-hub-authenticated-uat.md) |
| `bf9c070` | Avatar chat; nhu cầu B2B đa nhóm tách ngành hàng, AND filters, catalog 12/trang | [Release](releases/2026-12-22-bf9c070/verification.md) |
| `c252e9b` | Nhà cung cấp 12/trang; đơn mua tự lọc; guest Seller vào signin và giữ next; commit toàn bộ báo cáo cũ đã rà soát | [Release hiện hành](releases/2026-12-22-c252e9b/verification.md) |

### Seller Hub và đăng nhập

`/seller` lấy gian hàng/quyền từ API. Loại cá nhân/doanh nghiệp là loại hồ sơ của gian hàng, không phải dropdown tự đổi quyền tài khoản. Chỉ chọn gian hàng đã được cấp quyền quản lý.

Guest bấm Kênh người bán: kiểm tra session đã lưu bằng `syncAccount` trước. Nếu không có session, `window.location.replace` sang `/account?view=signin&reason=workspace&next=%2Fseller`. Dùng URL thật để form khởi tạo đúng next. Người đã đăng nhập vào Hub theo capabilities hiện hành. Lỗi upstream có Thử lại; không tự biến lỗi mạng thành guest. Luồng helper incoming giữ riêng.

`account-return.ts` allowlist `/seller`/overview và shopId UUID; duplicate/unknown/external destination vẫn bị chặn. Đăng ký/Đăng nhập giữ next. Không có bước đăng nhập tài khoản Vercel cho người dùng enab.

### Đơn mua

`BuyerOrderFilters` bỏ nút Tìm đơn. Chọn status tự áp dụng, giữ mã đang nhập và bỏ offset (về trang đầu). Mã đơn dùng Enter. Marketplace truyền `replaceFilters`, không reload toàn document khi lọc. API vẫn scope theo actor Supabase; sửa giá danh mục không đổi giá snapshot đơn cũ.

### Business

- Catalog: 12 sản phẩm/trang, desktop **4 cột × 3 hàng**.
- Nhà cung cấp: 12 thẻ nhà cung cấp/trang, desktop **3 cột × 4 hàng**, page sau lọc; nhiều sản phẩm của cùng nhà cung cấp không tạo nhiều thẻ.
- `businessNeeds`: gift/office/event/equipment/wholesale, đa lựa chọn, độc lập ngành hàng Marketplace; gắn trong form nháp Seller và chỉ công khai từ listing approved. Không thêm bảng/migration cho tính năng này.
- Nhu cầu AND ngành hàng AND claim shop verified còn hiệu lực, giữ các lựa chọn còn lại, tự count/reset trang. Empty có nút xóa lọc. Không dùng boolean demo để suy ra đã xác minh.
- Cả 6 SKU hiện chưa được phân nhóm B2B: All vẫn có hàng, tab riêng có thể trống. Không tự backfill hoặc cấp nhãn thật cho dữ liệu mẫu.
- **RFQ/báo giá chưa đồng nghĩa backend thật**: `features/business/quotes/Quotes.tsx` vẫn dùng `demoStore`, key `enab-rfqs-v1`. Không coi nút Hỏi giá hoặc catalog thật là bằng chứng RFQ đã lưu Supabase; đây là phần cần lập phạm vi riêng nếu user yêu cầu nối thật.

### Avatar và inbox

Avatar account đã có upload/remove; `account-avatars` là bucket public được user duyệt trước, WebP tối đa 128 KiB/object, upload đầu vào tối đa 2 MiB. Không đổi visibility/policy hoặc gán avatar_key bằng URL tùy ý.

Conversation DTO trả avatar URL công khai đã dựng/kiểm trên server, không trả raw identity. Seller xem avatar buyer; buyer xem avatar tài khoản chủ shop đại diện shop, không lấy ảnh nhân viên trả lời ngẫu nhiên. List/header ảnh tròn 44×44, fallback chữ cái khi không có/lỗi tải. Inbox/notifications đang dùng API/Supabase thật, không phải các hội thoại dummy trong UI cũ.

## 5. Quyết định nghiệp vụ tiếp tục giữ

- Auth: Supabase, xác thực email; phiên tối đa **168 giờ / 7 ngày** theo server. Không thêm demo login, role theo email/localStorage hoặc service-role trong browser.
- Một checkout nhiều shop → nhiều đơn cùng nhóm checkout; tính giá/tồn/voucher trên server, giữ idempotency và rollback khi lỗi. COD trước; không báo thanh toán online thành công giả khi chưa có cổng.
- ENAB10 là voucher thật đã được user duyệt cấu hình; hạn/lượt/ngân sách phụ thuộc dữ liệu server, không seed/gia hạn hoặc giả định luôn còn hiệu lực.
- Đổi/trả **7 ngày**, khiếu nại **7 ngày**, gửi/sửa đánh giá **30 ngày**; theo mốc và điều kiện server. Chỉ chủ đơn xem dữ liệu riêng.
- Giỏ chia sẻ: mời 24 giờ, quyền hỗ trợ tối đa 30 ngày từ lúc mời theo quy tắc đã chốt; helper không xem địa chỉ/thanh toán/lịch sử hoặc tự đặt đơn. Chủ giỏ duyệt đúng version, checkout đóng lượt hỗ trợ.
- Ủy quyền nháp riêng với giỏ: lời mời 24 giờ, quyền xem/sửa 1/7/30 ngày từ khi nhận; helper không submit/publish/xem tài chính.
- Xét duyệt độc lập: chủ shop/người nộp không tự duyệt; vận hành giao hàng/thu COD, đối soát/chi trả thủ công cần chứng từ và reviewer độc lập; không tự chuyển tiền/ngụy tạo phí 3%/5%.
- 7 chính sách mẫu của Lâm giữ DRAFT cho đến khi user duyệt nội dung thật; không ép khách đồng ý mẫu hoặc ghi nhận consent giả.
- Phạm vi Giai đoạn 1 theo SRS/FR/NFR đã chốt; tích hợp Lâm/Cường là chọn lọc chức năng, giữ UI chung/không merge lại nguyên branch demo.

## 6. Quản trị hiện có

Có chức năng quản trị thật phân tán theo nghiệp vụ; **chưa có Admin Dashboard thống nhất**. `/admin` hoặc `/admin?section=login` chỉ là card thông báo yêu cầu quyền/Đăng nhập. Các nhánh finance/fulfilment/verify và workspace routes được nối API thật. Xem [admin-operations](../phase1/admin-operations.md) cho route, permission và file cần sửa.

User gần nhất chỉ hỏi hiện có admin chưa rồi yêu cầu cập nhật tài liệu bàn giao; **chưa yêu cầu xây Admin Hub, tạo tài khoản admin hoặc cấp thêm quyền**.

## 7. Bằng chứng và giới hạn kiểm thử

Release c252e9b: 16/16 HTTP checks; preflight theo các bước triển khai có 26 test liên quan (Business 5 + buyer/proxy 13 + return/session/Seller 8), web/API tương ứng và browser credential scan 28 assets. Không diễn giải là chạy toàn bộ SRS/penetration/load/WCAG đầy đủ.

Production browser có session thật: đơn mua từ 3 đơn → shipping 0 → cancelled 3; EN-0 + Enter ra empty; reload giữ q/status; clear về 3. Nhà cung cấp hiện 1, đúng count/range/3 cột; filter/clear đúng. Homepage Seller với người đã đăng nhập mở scoped overview, console không lỗi. Runtime error/fatal không có nhóm trong cửa sổ 15 phút sau release — chỉ là quan sát hữu hạn tại lúc đó.

- Guest Seller đã kiểm browser local trước release, **chưa đăng xuất session Production để UAT lại guest**; không nhập mật khẩu mới trong release cuối.
- 25 nhà cung cấp/50 sản phẩm và 25 sản phẩm phân trang chỉ là QA local tạm, đã xóa trước build; không có fixture mới trên Production.
- Ảnh peer thật trong chat đã kiểm URL qua runtime hai actor và component local; Production account đã mở inbox có 3 peer chưa gắn avatar nên dùng initials đúng. Không suy diễn ảnh peer thật đã hiện trong account đó.
- RFQ còn local; chính sách mẫu còn nháp; online payment/chi trả tự động/carrier tích hợp, scheduler outbox, performance/load và toàn bộ Admin end-to-end cần đánh giá riêng theo yêu cầu mới.
- S02/S03 và TODO trong báo cáo cũ phải đối chiếu code/release gần nhất trước khi gọi là lỗi đang tồn tại. Không chạy lại UAT đặt đơn/cấp role theo phê duyệt cũ.

## 8. Việc đang dở và bước tiếp theo

Không còn feature code dở, approval đang chờ hoặc migration đang chờ từ ba bản sửa vừa phát hành. Lượt hiện tại chỉ cập nhật bàn giao, chưa commit/push docs này và không cần redeploy app.

Agent tiếp theo đọc snapshot, kiểm tra Git/tool connection rồi nhận yêu cầu mới. Nếu user muốn Admin Hub, bắt đầu bằng bản đồ quyền/màn hiện có và phạm vi thống nhất; không tự xây thêm user/role manager hay cấp admin dựa trên câu hỏi về trạng thái.

Trước mọi tác vụ có ghi dữ liệu thật, dùng trạng thái live và phạm vi ủy quyền hiện hành. Các shop/đơn/invite UAT đã hoàn nguyên có lịch sử riêng; không mở lại, xóa lịch sử hoặc replay outbox chỉ để có data.

## 9. Công cụ và tài liệu nằm ngoài Git

Parent `NEXT_AGENT.md`, `HANDOVER.md`, `MIGRATION.md`, `AGENTS.md`, `PLUGINS_MANIFEST.json` nằm ở Downloads/enab, ngoài Git repo source. Chúng sẽ còn trên máy/cùng workspace; agent chỉ clone GitHub cần dùng docs/handover trong repo sau khi các docs này được commit theo yêu cầu.

`tools/` ngoài repo có receipts và helper cũ; hồ sơ quan trọng của hai release cuối đã sao vào `docs/handover/releases/`. Không cần/cấm chuyển bằng việc sao chép cookies, browser profiles, token cache, auth.json, .env hoặc uploads/session dumps. Tool availability/OAuth thuộc từng tài khoản: discovery lại, user xác thực trực tiếp khi cần.

Manifest có bản sao trong repo: [PLUGINS_MANIFEST.json](PLUGINS_MANIFEST.json). Đọc phần current_snapshot/current_tool_observation trước; không nạp toàn bộ inventory lịch sử nếu không cần.
