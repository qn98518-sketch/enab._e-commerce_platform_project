# Bắt đầu bàn giao enab.

> **Đang triển khai Admin V1.3 (25/12/2026):** đã áp sáu migration và mười binding QA bảy ngày theo phê duyệt. Mã Admin vẫn local, chưa commit/deploy và chưa hoàn tất 214 mục. Đọc [CURRENT_STATE](CURRENT_STATE.md), [IMPLEMENTATION](../admin/IMPLEMENTATION.md), [biên bản DB](../admin/DATABASE_APPLIED.md) trước; không chạy lại provisioning/migration hoặc tự gia hạn quyền.

**Academy đã lên [Production](https://enab-e-commerce-platform.vercel.app/academy) ngày 25/12/2026.** Vercel chạy mã `96f493e`. Bản trên `main` kèm tài liệu bàn giao. Xem [kết quả kiểm tra với tài khoản thật](releases/2026-12-25-academy/verification.md).

1. Mở `C:/Users/Admin/Downloads/enab/source`, branch `codex/test-merge-minh-quan`. Cwd OneDrive không phải source thật.
2. Đọc [trạng thái](CURRENT_STATE.md) → [biên bản Academy](releases/2026-12-25-academy/verification.md) → [đối chiếu yêu cầu](../academy/TRACEABILITY.md).
3. Kiểm `git status --short`, `git log -2`, branch và origin; giữ file ngoài phạm vi. Harness signup chẩn đoán `scripts/registration-ui.mjs` có thể còn untracked, không phải lỗi/việc chờ.
4. Sửa web: đọc `apps/web/AGENTS.md`, docs Next trong node_modules và [web guide](../../apps/web/README.md); chức năng ở features, route mỏng, CSS theo tính năng. Parent AGENTS cũ bị thu hồi, không phục hồi.
5. Đọc [MIGRATION](MIGRATION.md) và phần current của [manifest](PLUGINS_MANIFEST.json) để kiểm tools/deps/OAuth. Không copy credentials hoặc giả định tool/tab ID từ phiên cũ.
6. Migration mã hồ sơ đã apply, không chạy lại. Database chỉ hosted Supabase, không restore DB local/demo Auth. Không seed/grant/replay UAT/deploy chỉ để tiếp nhận.
7. Đã có dữ liệu Academy thật. Không cần chạy lại migration, nhập hoặc công bố video. Ưu tiên bổ sung bản chữ và phụ đề khi có nguồn được duyệt.

[Prompt dán cho agent mới](AGENT_PROMPT.md) · [Source map](../../PROJECT_STRUCTURE.md) · [Admin map](../phase1/admin-operations.md).
