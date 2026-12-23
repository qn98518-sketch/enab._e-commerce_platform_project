# Bắt đầu bàn giao enab.

**Release mới nhất: Hồ sơ bán hàng + menu Mua sắm hòa nhập —23/12/2026.** App `b275c1ba4cfd4fb9ff41b779cffa500e18446ace`, deployment `dpl_HGWmfcU5LJTdaPa4WH2jse2afBAr` READY, public https://enab-e-commerce-platform.vercel.app. Commit Git mới hơn có thể chỉ là docs; [CURRENT_STATE](CURRENT_STATE.md) giải thích kiểm đồng bộ source.

1. Mở `C:/Users/Admin/Downloads/enab/source`, branch `codex/test-merge-minh-quan`. Cwd OneDrive không phải source thật.
2. Đọc [CURRENT_STATE](CURRENT_STATE.md) → [receipt](releases/2026-12-23-seller-application-menu/verification.md) → docs nghiệp vụ đang sửa; không nạp toàn bộ history.
3. Kiểm `git status --short`, `git log -2`, branch và origin; giữ file ngoài phạm vi. Harness signup chẩn đoán `scripts/registration-ui.mjs` có thể còn untracked, không phải lỗi/việc chờ.
4. Sửa web: đọc `apps/web/AGENTS.md`, docs Next trong node_modules và [web guide](../../apps/web/README.md); chức năng ở features, route mỏng, CSS theo tính năng. Parent AGENTS cũ bị thu hồi, không phục hồi.
5. Đọc [MIGRATION](MIGRATION.md) và phần current của [manifest](PLUGINS_MANIFEST.json) để kiểm tools/deps/OAuth. Không copy credentials hoặc giả định tool/tab ID từ phiên cũ.
6. Migration mã hồ sơ đã apply, không chạy lại. Database chỉ hosted Supabase, không restore DB local/demo Auth. Không seed/grant/replay UAT/deploy chỉ để tiếp nhận.
7. Các kiểm tra trước/sau release và giới hạn UAT có phiên thật nằm trong receipt. Không có approval/feature đang chờ của hai phần vừa xong; làm tiếp yêu cầu mới của user.

[Prompt dán cho agent mới](AGENT_PROMPT.md) · [Source map](../../PROJECT_STRUCTURE.md) · [Admin map](../phase1/admin-operations.md).
