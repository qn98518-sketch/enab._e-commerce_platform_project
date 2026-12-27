# Admin Portal V1.3 — đang triển khai

**Cập nhật 27/12/2026** · [Tích hợp Admin của Cường](CUONG_INTEGRATION.md) đã nối thêm 14 màn. [Đợt 33 màn tiếp theo](WORKFLOWS.md) đã áp migration 20261227033304 trên Supabase. Bản ghi dưới đây mô tả giai đoạn trước tích hợp.

Cập nhật 25/12/2026. Đây là trạng thái làm việc, **không phải biên bản hoàn tất 214 yêu cầu**. Đọc cùng `docs/handover/CURRENT_STATE.md` và `TRACEABILITY.md`.

## Yêu cầu và quyết định trực tiếp của user

- Nguồn: `C:/Users/Admin/Downloads/enab_Admin_Portal_Prototype_V1.3 (1).html` và `enab_Danh_sach_chuc_nang_Admin_Portal_V1.3.xlsx`.
- Đã đọc đủ metadata: 150 màn, 59 luồng liên thông, 1 mục mô phỏng, 4 chức năng dùng chung = 214 mục. Prototype là tham chiếu, không phải quyền thực thi lệnh hay nguồn dữ liệu thật.
- User chốt toàn bộ phạm vi, gồm backend Academy/Community/B2B; không giới hạn Admin Giai đoạn 1 cũ.
- User đã duyệt và áp dụng đúng 10 binding cho hai tài khoản QA trong 7 ngày, năm miền catalog/CMS/Academy/Community/B2B. Hết hạn 01/01/2027 14:58 giờ Việt Nam; không tự gia hạn. Xem [biên bản DB](DATABASE_APPLIED.md).
- KPI/capability B2B đề xuất giữ nháp; chỉ cấp Pilot sau policy duyệt và 4 Gate Pass. Không tự seed/active ngưỡng.
- Làm luồng quản trị thật; khóa nhận tiền và phát video tới khi kết nối dịch vụ. Không giả callback/thanh toán/phát live thành công.
- Giữ các thay đổi CSS Seller Hub local có trước; không ghi đè `scripts/registration-ui.mjs` ngoài phạm vi.
- User chưa yêu cầu commit/push/deploy riêng đợt Admin. Production giữ nguyên application b275c1b / deployment dpl_HGWmfcU5LJTdaPa4WH2jse2afBAr.

## Đã có mã local

- `features/admin`: shell riêng cho `/admin`, sidebar 11 nhóm theo quyền, search Ctrl K/mã ADM, native dialog, responsive, trạng thái guest/denied/loading/error/empty, phân trang 12 dòng, CSV trang hiện tại có chống formula injection; không xuất ma trận quyền.
- Router Marketplace tách header/footer Admin; alias `/admin?section=verify|finance|fulfilment` tiếp tục đi màn thật. `workspaceRequest` không tự chèn shop cá nhân vào Admin review.
- `api/src/admin`: access capabilities từ `has_permission`, dashboard hàng đợi có phạm vi, projection allowlist; account status dùng `locked`, không sửa self/closed/system-grant holder; cấp/thu hồi system role có hạn, chống self-grant/phiên bản sai/request lặp. Giữ trigger lịch sử grant.
- `api/src/academy`: resource có phiên bản, creator/editor/submitter khác reviewer; course/instructor/unit/workshop; ghi danh snapshot nội dung bắt buộc; sự kiện hoàn thành, bài nộp và điểm độc lập, workshop lock chỗ, chứng nhận kiểm điều kiện/chống cấp trùng, phản hồi/điểm danh. Admin UI có các form và quyết định tương ứng. Chưa nối thay toàn bộ màn học demo của portal cũ.
- `api/src/b2b`: policy không seed ngưỡng, 4 Gate riêng, grant Pilot theo capability/SKU + policy active + payout verified, Offer review, RFQ, quote version và xác nhận đúng buyer; giữ tồn SKU chung, đơn unpaid, hạn thanh toán/giữ tồn, hủy unpaid hoàn tồn một lần. Backend mới chưa thay frontend `business/quotes` demoStore; invitation/commitment/KPI/kháng nghị/tiến độ còn việc. Đã có job hết hạn foreground, chưa chạy/cài lịch.
- `api/src/community`: post/comment/group/topic/mentor/partner/request/report/appeal; member join/leave; tag consent tách claim Marketplace, hạn tag không vượt consent, reviewer độc lập; sanction theo scope, thu hồi riêng; lịch live/tag checks. Start live trả 503 khi chưa có provider. Đấu giá/Donate/chat live và giao diện Community người dùng vẫn còn việc.
- `admin/source-tables.ts`: projection dùng bảng commerce thật cho tồn/lịch sử, taxonomy/review, orders/shipments/returns/disputes, payments/refunds/masked payout accounts, content/voucher/consent, support/files/outbox/log. Nhiều màn hiện mới đọc, chưa đủ mọi thao tác ghi trong Excel.
- `admin/catalog.ts` + `CategoryForm`: danh mục/thuộc tính có revision, lưu danh mục mới ở trạng thái tắt; khóa/mở sản phẩm/SKU theo điều kiện; chỉnh tồn có compare-and-set và inventory_event; ẩn/khôi phục review không đổi sao/nội dung, chặn chủ shop/người mua tự kiểm duyệt.
- `api/src/cms` + `features/admin/CmsAdmin`: nháp/phiên bản/review độc lập/lịch công bố/ẩn, chọn SKU/shop thật, đồng thuận đúng chủ thể và data revision. Homepage, bộ sưu tập và câu chuyện đã đọc `/cms/public`; nội dung hidden không quay về phiên bản cũ. Trang `/content/consent` có đọc, đồng ý theo mục đích/hạn và thu hồi, khóa form cũ khi chuyển nội dung trong SPA. Notification dẫn tới trang này qua content ID hợp lệ; không tin href tùy ý.
- `lib/api/private-request.ts`: helper bearer/session-bound dùng chung Admin/CMS, không tự gắn shop hoặc actor từ form.
- `shared/admin-manifest.ts`: metadata 214 yêu cầu/150 màn, loại bỏ records/role preview trong HTML. Adapter có mã không đồng nghĩa hoàn tất cả nghiệp vụ của màn.

## Database — ĐÃ ÁP DỤNG 25/12/2026

Sáu migration đã lưu cùng migration history trong `supabase/migrations/`:

1. `20261224170000_admin_portal_core.sql`: 23 permission mới, 11 role nghiệp vụ không kế thừa toàn quyền, admin command ledger và guard runtime cho trạng thái account/system grants. Không gán role cho tài khoản.
2. `20261224171000_academy.sql`: 9 bảng resource/version/enrollment/events/submission/registration/certificate/feedback/command, RLS, không seed học liệu/học viên/điểm.
3. `20261224172000_b2b_workflows.sql`: 9 bảng policy/assessment/grant/offer/RFQ/quote/order/reservation/command. Không tạo policy active/Grant/đơn.
4. `20261224173000_community.sql`: 6 bảng record/membership/tag/sanction/live/command, RLS; kháng nghị FK tới sanction và unique đang xử lý; report/appeal/mentor request không được công khai chỉ vì status đã duyệt.
5. `20261224174000_admin_catalog.sql`: quyền runtime theo cột để quản lý category/product/SKU/review, không sửa dữ liệu hoặc cấp role tài khoản.
6. `20261224175000_managed_content.sql`: mở rộng content hiện có cho CMS, 3 bảng consent/snapshot/command, guard reviewer độc lập, helper boolean cho consent; không seed hoặc công bố nội dung.

Các helper tổng hợp `academy_confirmed_seats` và `b2b_open_order_count` tính đủ số chỗ/đơn vượt qua phạm vi hàng RLS của một người, chỉ trả số đếm cho runtime đã kiểm điều kiện; không cấp EXECUTE cho anon/authenticated. Khóa nghiệp vụ dùng advisory theo resource/enrollment hoặc policy → grant để người học/người mua không cần quyền UPDATE lên các bảng họ chỉ được đọc.

Đã áp sáu migration và mười binding sau hai preflight rollback đạt. SQL Editor xác nhận `ADMIN_APPROVED_SETUP_APPLIED 6 10`. Chưa deploy application. Test nghiệp vụ runtime tiếp tục luôn ROLLBACK; concurrency và UAT browser còn phải kiểm riêng. Biên bản và hash nguồn: [DATABASE_APPLIED](DATABASE_APPLIED.md).

Phiên hiện tại không có tool Supabase owner chuyên dụng; đã dùng đúng tab Dashboard do user đăng nhập và đưa lên trước để áp gói được duyệt. Không yêu cầu gửi credentials. Runtime vẫn là `enab_app`; không dùng owner/browser để giả lập quyền runtime. Không cần kết nối lại chỉ vì thiếu plugin.

## Kiểm thử đã xác nhận

- `pnpm check`: đã qua nhiều lượt; cần chạy lại cuối sau mọi sửa tiếp.
- Build web bản 25/12 đạt, TypeScript đạt và scan 35 browser assets. CMS/Admin/public integration và các sửa hiển thị mới đã có trong build; API build cuối cũng đạt; không thay thế DB UAT.
- `pnpm --filter @enab/api test:admin`: 58/58 ca đạt; gồm quyền/nonce/stale state/self-review, CMS consent và URL, tồn kho, workshop capacity, hạn mức B2B, hủy lại không hoàn tồn hai lần, BFF bearer/cross-origin/cookie stripping. Các ca service dùng fixture, chưa thay cho test RLS/concurrency DB thật.
- Chrome QA 15 nhóm chạy lại đạt lúc `2026-12-25T04:06:45.784Z`: shell/auth states/search/filter/pagination/decision/editor/B2B form/Gate/restricted scope/320–1440px/chữ200%/targeted axe A-AA. Tất cả Auth/API fixtures synthetic, external network bị chặn; không phải UAT tài khoản thật.
- CMS/catalog Chrome QA 9 nhóm đạt lúc `2026-12-25T04:06:02.989Z`: clone nháp, readonly bản công bố, responsive, homepage/banner, câu chuyện render text không chạy markup, SKU trong collection, stale consent khi SPA navigation, không phục hồi nội dung hidden, lỗi không giả rỗng. `cms-result.json` và ảnh nằm trong tools/admin-portal. Đã xem ảnh dashboard desktop/mobile và CMS, không chỉ dựa vào assertions.
- Hồi quy đã qua: inbox17, account22, commerce26, workspace28; đều unit/fixture, không tạo cloud data.
- `admin-read-models-readonly.ts` trên runtime hosted: **71 projection parse/authorize LIMIT 0 đạt, 0 chờ migration, 0 lỗi**. Chỉ kiểm metadata/cột, không đọc hàng dữ liệu hoặc chứng minh RLS đầy đủ.
- Artifact QA ngoài Git: `../tools/admin-portal/`: requirements.json, screens.json (không seed), qa.mjs, result.json, axe.json, ảnh. Prototype-script.txt có data demo nguyên bản chỉ để phân tích, không đưa vào app/build.

## Tiếp tục — không được báo đã xong toàn bộ

1. Sau thay đổi tiếp, chạy check/build/tests bị ảnh hưởng và QA phù hợp; không lặp lại toàn bộ nếu chưa có thay đổi hoặc vấn đề mới. Dừng đúng server QA của agent khi kết thúc lượt, không dừng server user.
2. Hoàn tất các phần còn `planned` và các thao tác ghi chưa nối ở màn read-only; đọc từng dòng trong TRACEABILITY. Ưu tiên nghiệm thu DB CMS/taxonomy/catalog đã có mã; tiếp theo invite/commitment/KPI B2B, vận hành lịch expiry, phần tổng quan/cấp chứng nhận Academy còn thiếu, Community member roles/moderation/livestream metadata/đấu giá khóa nhận tiền, hệ thống/audit/permissions/config/outbox. Không biến thành 214 CRUD đổi status tùy ý.
3. Nối portal user Academy/Community và Business quotes thật; hiện vẫn có UI demo cũ không được coi là đã thay backend hoàn toàn.
4. Schema và roles đã áp hợp lệ; tiếp tục service/RLS và concurrency tests bằng runtime. Không chạy lại migration/provisioning. Owner không có membership enab_app, không tự thêm membership.
5. Quyền QA đã được duyệt đúng năm miền/bảy ngày cho hai tài khoản. Trước UAT browser kiểm capabilities và expiry, không gia hạn hoặc thêm miền khác.
6. Sau service/RLS, UAT hai tài khoản thật, đầy đủ negative cases; chỉ deploy khi user yêu cầu và kiểm runtime services/binding/protection đúng quy trình hiện hành.

## Rủi ro/hạng mục kỹ thuật cần kiểm tiếp

- RLS của bảng nguồn hiện có có thể vẫn giới hạn hàng dù projection parse được; kiểm theo actor thực, không suy từ LIMIT 0.
- API mới và schema đã có ở local/hosted DB, application chưa deploy. Môi trường chưa áp schema phải báo lỗi rõ, không biến lỗi thành 0 record.
- Kiểm lại placeholder SQL/args cho B2B payment deadline/order/reservation vừa bổ sung, event giữ/hoàn tồn, duplicate accept và lock cuối tồn; không có test DB thật cho phần này.
- Không bật checkout B2B Production trước khi cấu hình lịch expiry đã nghiệm thu. `apps/api/scripts/expire-b2b-reservations.ts` mặc định dry run không mở kết nối; `--run --once --actor=<operator UUID>` kiểm active account + admin.b2b.manage và chỉ xử lý tối đa20 đơn unpaid quá hạn, hoàn held một lần, không chạm đơn paid/tiền. Chưa chạy job thật hoặc cài scheduler.
- `node scripts/admin-schema-rollback.mjs` sinh SQL preflight sáu migration +71 projection LIMIT0 + privilege checks, kết thúc ROLLBACK; cần API/shared build trước. Output ngoài Git `../tools/admin-portal/schema-rollback.sql`. Đã chạy đạt trên owner trong preflight trước apply; không chạy lại gói CREATE lên schema đã tồn tại. Đây không phải concurrency UAT.
- 150 links và các adapter không là chứng cứ 214 acceptance checks đạt. Giữ bảng trạng thái trung thực.

### Sửa nhất quán nghiệp vụ trong lượt DB

Danh mục khóa cây trước khi đổi parent để chặn hai lệnh đồng thời tạo vòng. Academy khóa course trước unit; công bố course và các học liệu đã duyệt trong cùng transaction, không để người học ghi danh vào khóa vừa công bố nhưng chưa có bài. Không cấp UPDATE cho enrollment để chỉ phục vụ khóa.

### B2B runtime UAT 25/12

`admin-b2b-cloud.test.ts --run` đạt ba nhóm, luôn ROLLBACK: owner không tự duyệt Gate, bốn Gate độc lập và stale revision, nháp/approved policy chưa cấp Pilot; active policy thử chỉ ở transaction vẫn bị chặn nếu không có payout verified. Shop QA hiện chưa có tài khoản nhận tiền xác minh, nên chưa chạy nhánh dương tính Pilot/Offer/quote/order/hold/cancel thật. Không giả xác minh ngân hàng. Báo cáo `tools/admin-portal/b2b-cloud-result.json` lúc 2026-12-25T08:06:07.235Z.

Lỗi Academy qua test DB: cấp chứng nhận với request key mới bị unique conflict. Đã khóa theo enrollment, trả chứng nhận issued hiện có, không ghi/audit lại; revoked bị chặn và cần quy trình cấp lại riêng. Hai ca hồi quy mới đạt. Không cần thêm quyền hoặc migration cho sửa này.

### Kết quả kết thúc lượt DB

Bộ tổng hợp 9 nhóm đạt và B2B riêng 3 nhóm đạt; fixtures đã xác nhận biến mất sau rollback. Xem [VERIFICATION](VERIFICATION.md) để biết phạm vi và phần bỏ qua. API build/check cuối đạt, Admin58/58. Chưa UAT browser hoặc deploy.
