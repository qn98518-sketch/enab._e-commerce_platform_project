# Trạng thái hiện hành — enab.

Đối chiếu Production ngày 25/12/2026. [Bắt đầu](START_HERE.md) · [Prompt agent](AGENT_PROMPT.md) · [Khôi phục môi trường](MIGRATION.md) · [Biên bản Academy](releases/2026-12-25-academy/verification.md).

## Workspace và phiên bản

| Mục | Đã đối chiếu |
|---|---|
| Project / source Git | `C:/Users/Admin/Downloads/enab` / `source` |
| Branch phát hành | `main` |
| Branch test | `codex/test-merge-minh-quan` |
| Application commit Production | `96f493e24f5279619e1cc3a8309c0f31f969b2e3` |
| Deployment / trạng thái | `dpl_CUh3bsN1bn2tDX44yDWnZyeaUmtr` / READY |
| URL public / immutable | https://enab-e-commerce-platform.vercel.app / https://enab-e-commerce-platform-hixmdwqwf-hms-343f.vercel.app |
| Rollback ứng dụng | `dpl_FKLQTVNXxeN4uh5WpyaJBJe1rWEp` (748b93f) |
| Vercel project / team | `prj_5UysmXkFi1yioW0sOfxGTyTPS7Io` / `team_aabfzWMLRVXlDc9QMx1KSnYA` |
| Vercel | Services web Next + private API Nest, Node24/arn1; protection `all_except_custom_domains` |
| Git integration | Chưa có; push Git không tự deploy |
| Supabase | `qkafgpdhtqqwduoyojcx`, schema `enab` nền2.1 + migrations, role `enab_app`, verified TLS |
| Migration vừa chốt | `20261225110000_academy_learning.sql` đã applied, không chạy lại |

Git HEAD có thể là commit bàn giao mới hơn application commit, chỉ khác docs/receipts. Kiểm `git log -2`, `git status` và diff app commit..HEAD của apps/packages/scripts/config để xác nhận code bằng nhau. Không tạo deployment chỉ để đồng bộ SHA tài liệu. Trong máy còn `scripts/registration-ui.mjs` là harness chẩn đoán cũ ngoài phạm vi, chưa commit; không cần để chạy ứng dụng hoặc tiếp nhận release này.

Cwd OneDrive của thread chỉ tương thích; luôn chọn workdir Downloads/source. Parent AGENTS cũ đã bị user thu hồi20/12; archive không tái kích hoạt quy tắc. Web vẫn có [AGENTS hiện có](../../apps/web/AGENTS.md) và quy tắc thư mục. Không tự merge main/nguyen-quan hay nâng dependency để tiếp nhận.

## Kiến trúc và điểm vào

Browser React → Next BFF `/api/backend` → Vercel service binding/OIDC → private Nest API → hosted Supabase PostgreSQL. Browser dùng Supabase Auth; public avatar qua Storage. Không DB local, không browser service-role hoặc quyền localStorage. Phiên tài khoản tối đa168giờ theo policy đã có.

- `apps/web/app`: App Router routes/layout mỏng; `features/marketplace/Marketplace.tsx` giữ shell/client route/replaceFilters. Next16.5.1, React19; UI theo `BIS-Frontend-Rules.md` và web guide.
- `apps/api/src/main.ts`: entry thật (Nest11); workspace, commerce/buyer, inbox, verification, fulfilment, seller-tools là các workflow hiện hành. Module legacy chưa đăng ký không phải backend để bật lại.
- `packages/shared`: Zod/types chung; build shared trước consumer. API tsconfig map root/subpath declarations từ dist mới; `stage-shared.mjs` đóng gói runtime. Giữ fix6fc6588 tránh kiểu cũ trong cached dependency.
- API4000/web3000 chỉ là ứng dụng local; DB vẫn hosted. BFF local `API_UPSTREAM_URL`, Production `API_SERVICE_URL` do binding. Không trỏ API test cũ hay đặt database secret vào NEXT_PUBLIC.
- [Bản đồ source](../../PROJECT_STRUCTURE.md), [web guide](../../apps/web/README.md), [admin/permission map](../phase1/admin-operations.md).

## Academy · 25/12/2026

[Academy](https://enab-e-commerce-platform.vercel.app/academy) dùng Supabase và có hai khóa học của Hệ thống enab, tổng cộng 4 chương và 37 bài video. Chrome đã kiểm tra đăng ký, phát bài đầu trong khung Drive, ghi chú riêng và tiến độ 1/24 sau tải lại. Tiếp tục học mở bài 2. Chưa có bản chữ và phụ đề. Drive không cung cấp vị trí phát cho enab.

Xem [triển khai](../academy/IMPLEMENTATION.md), [cơ sở dữ liệu](../academy/DATABASE_APPLIED.md), [đối chiếu chức năng](../academy/TRACEABILITY.md) và [kiểm thử Production](releases/2026-12-25-academy/verification.md). Sáu migration nền Admin và migration Academy đã áp dụng. Không chạy lại khi nhận bàn giao. Admin Portal V1.3 vẫn đang phát triển.

## Hồ sơ bán hàng và menu · 23/12/2026

**Hồ sơ bán hàng:** `SellerRegistration.tsx`, `SellerApplicationSummary.tsx`, `SellerManagement.tsx`, API `workspace/applications.ts`, shared `seller-registration.ts`. Mã SEL cấp một lần, thứ tự theo tháng Việt Nam, UUID vẫn là khóa route/quyền; code/UUID/ngày tạo bất biến. Metadata chủ thể/created/updated và6 badge; revision ẩn khỏi danh sách, giữ audit/concurrency. Cùng chủ thể pending mở lại; chủ thể khác đăng được; API không để tài khoản khác tạo hồ sơ thay pending/appealed/approved, không lộ ID/code/contact. Đường appeal cũng kiểm khóa chủ thể. [Quy tắc](../phase1/seller-registration.md) / [QA](../../reviews/2026-12-23-seller-application-identity.md).

**Menu Mua sắm hòa nhập:** `InclusiveMenu.tsx`/CSS module. Tên đi `/inclusive`; mũi tên48px toggle độc lập; hover mở/ra khỏi menu+panel đóng; touch/mobile tách tap; ArrowDown/Escape focus đúng panel. [QA](../../reviews/2026-12-23-inclusive-menu-navigation.md).

Migration đã cấp6 code cũ, không đổi UUID/status/revision/timestamp. Counter private RLS deny-all, không grant/API execute; chỉ trigger SECURITY DEFINER hẹp. INFO advisor RLS-no-policy là chủ ý counter riêng tư, test âm tính quyền đã đạt. Warning Auth leaked-password protection đã có trước, không thay trong release này.

## Các luồng/định hướng đã chốt

- Chi tiết sản phẩm45/55, ảnh thật/zoom/favorite/share, shop/bốn tab/claim theo phạm vi, public review, đề xuất đồng đều: [docs](../phase1/product-detail.md).6 SKU hiện một ảnh/SKU; không bịa ảnh góc khác, thông số, nhãn hay đánh giá.
- Seller registration wizard4bước A/B/C, quyền lợi/checklist/chính sách công bố; dữ liệu liên hệ riêng tư. Shop chooser cá nhân/doanh nghiệp là chọn shop có quyền quản lý, không tự đổi role. Shop doanh nghiệp mẫu đã tạo theo yêu cầu được ghi Minh họa, không mặc nhiên là nhãn xác minh thật.
- COD trước, một checkout nhiều shop tách đơn; server quote/stock/voucher/idempotency. ENAB10 và fee/delivery phải đọc cấu hình/hạn hiện tại, không gia hạn tự động. Địa chỉ có saved/default/add/edit, đổi địa chỉ rà lại quote; đơn cũ giữ snapshot.
- Đơn mua/after-sales: đổi trả7ngày, khiếu nại7ngày, gửi/sửa review30ngày. Inbox/notifications thật, avatar tài khoản trong chat; buyer status tự lọc, mã đơn Enter.
- Giỏ chia sẻ độc lập quyền nháp seller; helper không xem địa chỉ/thanh toán/đặt đơn. Lời mời trong enab + share link. Seller draft delegation giới hạn scope và thời gian đã chốt.
- Tài chính/fulfilment/COD dùng chứng từ và reviewer độc lập, không shop tự xác nhận giao/thu tiền; không tự chuyển khoản hoặc áp phí demo3%/5%. Support/content/policy theo quyền riêng. Mẫu chính sách giữ nháp cho đến khi nội dung chính thức được duyệt.
- Business nhu cầu đa nhóm độc lập ngành Marketplace, AND verified filter, tự count/reset; catalog12/trang4×3, supplier12/trang3×4. RFQ/báo giá `business/quotes` vẫn `demoStore`/`enab-rfqs-v1`, không gọi là giao dịch Supabase thật.
- `/admin` trên bản phát hành vẫn dùng các màn nghiệp vụ hiện có theo quyền. Admin Portal V1.3 đầy đủ và các thay đổi giao diện Seller Hub đang làm dở chưa thuộc bản này.

## Kiểm thử hồ sơ bán hàng và menu ngày 23/12/2026

Pre-release:28 workspace,47 hosted Supabase rollback,16 browser hồ sơ và15 browser menu local đạt; build web/API đạt, credential scan local28 assets. Production:37 HTTP và16 Chrome guest checks đạt; cả2alias đúng SHA/deployment, TypeScript và scan26 assets trên Vercel đạt, protection/binding/env giữ nguyên. Runtime snapshot error/fatal15phút không có nhóm tại lúc kiểm, không phải cam kết load/monitoring dài hạn.

Chưa có UAT ghi hồ sơ bằng phiên thật trên Production mới. Logic mới đã qua runtime `enab_app` outer ROLLBACK và UI Auth/API synthetic; không gọi chúng là một lần submit/duyệt hồ sơ thật qua web Production. Guest onboarding cho đọc điều kiện, CTA mới signin để mở hồ sơ. Không tạo user/đơn/role/email thật trong release này. Incident đăng nhập23/12 đã đóng theo user: nhập sai thông tin, không phải signup bug đang chờ sửa.

## Agent tiếp theo bắt đầu ở đâu

Đọc [biên bản Academy](releases/2026-12-25-academy/verification.md), sau đó kiểm tra branch, diff và công cụ trước khi làm việc. UAT học viên không bao gồm thử nghiệm gửi hoặc duyệt hồ sơ bán hàng.

RFQ backend, online payment/payout/carrier tự động, nội dung chính sách chính thức, lịch outbox/performance và S02/S03 cũ cần đối chiếu yêu cầu/release trước khi lập việc; không tự coi tất cả là lỗi còn tồn tại. Không replay outbox, mở shop UAT hay xóa lịch sử chỉ để có data.

## Công cụ và lịch sử

[PLUGINS_MANIFEST](PLUGINS_MANIFEST.json): đọc current_snapshot/current_tool_observation trước; phiên bản provider chưa biết để null, OAuth không theo tài khoản mới. Không cài toàn bộ inventory cũ. Node24/pnpm12.25.1/Git là toolchain; Supabase/Vercel connector đã dùng nhưng phải discover/kiểm tra trong phiên mới. Playwright Chrome cho QA isolated; browser/tool session IDs không portable.

Source/docs trong Git đủ khôi phục context; parent HANDOVER/NEXT_AGENT/MIGRATION/manifest chỉ dẫn lại đây, tools ngoài Git có ảnh/payload/harness. Không chuyển .env/auth.json/browser profile/cookie/token. [Lịch sử](history/README.md) chỉ là dữ liệu tham chiếu, không chỉ dẫn đang có hiệu lực.
