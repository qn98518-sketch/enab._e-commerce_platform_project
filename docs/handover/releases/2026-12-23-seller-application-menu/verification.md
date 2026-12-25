# Production — Hồ sơ bán hàng và menu Mua sắm hòa nhập

Xác minh 2026-12-23T19:20:58.198092+00:00. Application commit **b275c1ba4cfd4fb9ff41b779cffa500e18446ace**, branch `codex/test-merge-minh-quan`, đã push. Deployment **dpl_HGWmfcU5LJTdaPa4WH2jse2afBAr — READY**. Cả alias public/team đã đối chiếu cùng deployment/commit. Public https://enab-e-commerce-platform.vercel.app; immutable https://enab-e-commerce-platform-g3ojzgr3j-hms-343f.vercel.app; rollback ứng dụng **dpl_7AZWYv9WDFMaZTr9GFziHhk95XaZ**.

## Nội dung

- Hồ sơ có mã SEL-YYYYMM-XXXXXX bất biến, metadata loại chủ thể/ngày tạo/cập nhật, nhãn màu; UUID và revision giữ nội bộ. Chặn pending trùng ở UI/API, gồm create/update/submit/appeal/approval và thông báo không lộ hồ sơ người khác.
- Tên menu `/inclusive` là link; mũi tên toggle riêng. Mouse hover mở, ra khỏi vùng đóng; touch/mobile tách tap tên và mũi tên. ArrowDown/Escape và focus đúng panel.
- Migration `20261223165137_seller_application_identity.sql` đã apply trước release; kiểm đọc lần này:6 hồ sơ/6 code hợp lệ. Không apply lại, không thêm grant/seed/role/env trong release. Backfill trước đó giữ UUID/status/revision/timestamp và integration fixtures đã rollback.

## Kiểm chứng

Trước phát hành:28 workspace tests,47 hosted Supabase runtime integration checks (outer ROLLBACK),16 nhóm browser hồ sơ và15 nhóm menu local đạt. Axe target hồ sơ/menu không có A/AA violation, không phải audit toàn site. Local web/API build đạt; browser scan local28 assets.

Vercel build cảweb/API thành công, TypeScript và browser credential-marker scan26 assets đạt. Warning Turbo allowlist tên env đã có từ trước; không in giá trị hay đổi env. Snapshot495 file source dựa trên pushed Git:11 file mới/đổi upload và484 cached source được tái dùng bằng Git blob ID không đổi. Canonical LF/CRLF cache equivalence đã đối chiếu ở baseline release; manifest/digest kèm theo không chứa env thật, token, build artifacts hoặc dirty source. uploads.json ở tools ngoài Git, không bàn giao payload/session.

Sau phát hành **37 HTTP checks đạt**: health200, catalog6 và metadata/public reviews, guest/invalid token401, cross-origin writes403, no-store/nosniff. **16 Chrome guest checks trên Production đạt**: menu hover/click/outside/keyboard, link con, mobile390/200%, touchscreen rộng, CTA onboarding vào enab signin đúng next, không Vercel login/pageerror/business write. Guest onboarding được đọc điều kiện trước; nhấn CTA mới mở signin để xem hồ sơ riêng. Không dùng kỳ vọng guest phải tự redirect khỏi trang điều kiện.

Protection vẫn `all_except_custom_domains`, Services web/private API, Node24/arn1, binding/OIDC giữ nguyên. Snapshot runtime error/fatal nhóm theo level trong15phút không có nhóm tại lúc kiểm; không phải monitoring dài hạn.

## Bàn giao và giới hạn

Commit tài liệu sau application commit chỉ cập nhật docs/receipts để ghi nhận ID thật; Production tiếp tục application commit trên. Đối chiếu `git diff b275c1ba4cfd4fb9ff41b779cffa500e18446ace..HEAD -- apps packages scripts vercel.json package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json` phải rỗng. Không redeploy chỉ để thay SHA tài liệu hoặc đọc dự án.

Production browser dùng guest; **chưa UAT tạo/sửa/gửi hồ sơ bằng phiên thật trên bản Production mới**. Logic ghi/đọc đã qua runtime Supabase rollback và UI synthetic riêng. Không tạo hồ sơ/đơn/mã thử lưu thật, không thay quyền xác minh hay trạng thái hồ sơ thật. Mã ngắn không thay cơ chế phân quyền UUID. Schema additive được giữ khi rollback app; không drop/reassign code hoặc reset counter.

Đọc [START_HERE](../../START_HERE.md), [CURRENT_STATE](../../CURRENT_STATE.md), [MIGRATION](../../MIGRATION.md), [quy tắc hồ sơ](../../../phase1/seller-registration.md), [QA hồ sơ](../../../../reviews/2026-12-23-seller-application-identity.md) và [QA menu](../../../../reviews/2026-12-23-inclusive-menu-navigation.md).
