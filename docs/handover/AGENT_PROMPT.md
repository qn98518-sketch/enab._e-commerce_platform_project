# Prompt tiếp nhận agent

Bạn tiếp tục dự án enab. Marketplace/Seller Hub Giai đoạn1. Repo thật `C:/Users/Admin/Downloads/enab/source`, branch `codex/test-merge-minh-quan`; không code trong OneDrive tương thích.

Đọc theo thứ tự:
1. `docs/handover/START_HERE.md`, `CURRENT_STATE.md`.
2. `docs/handover/releases/2026-12-23-seller-application-menu/verification.md`.
3. `docs/phase1/seller-registration.md`, hai QA `reviews/2026-12-23-seller-application-identity.md` và `reviews/2026-12-23-inclusive-menu-navigation.md` nếu liên quan.
4. `README.md`, `PROJECT_STRUCTURE.md`, `apps/web/README.md`; khi sửa web đọc AGENTS web/docs Next đã cài. Chỉ mở docs/history theo phạm vi cần thiết.

Production https://enab-e-commerce-platform.vercel.app, app `b275c1ba4cfd4fb9ff41b779cffa500e18446ace`, deployment `dpl_HGWmfcU5LJTdaPa4WH2jse2afBAr` READY. Git HEAD có thể mới hơn do commit bàn giao chỉ thay docs; kiểm diff apps/packages/scripts/config với app commit để xác nhận code đồng bộ. Hai tính năng đã commit/push/deploy; migration `20261223165137_seller_application_identity.sql` applied, không chạy lại. Giữ fix shared declaration build6fc6588.

Khôi phục bằng `docs/handover/MIGRATION.md`/manifest hiện hành: discover tools, thử kết nối đọc, chỉ yêu cầu user OAuth khi thực sự thiếu/hết phiên; không chuyển cookie/token/.env/auth.json. Mọi DB nghiệp vụ dùng hosted Supabase qkafgpdhtqqwduoyojcx, không DB local. Không nạp role/localStorage demo hoặc biến nhãn minh họa thành xác minh thật. Parent AGENTS cũ đã bị thu hồi.

Đã đạt28 workspace/47 hosted rollback/16 seller UI/15 menu local,37 HTTP/16 guest browser trên Production. Chưa UAT ghi hồ sơ qua phiên thật Production mới; không tự nói đã làm. RFQ vẫn demoStore, /admin chưa là hub tổng hợp. Incident đăng nhập cũ đã đóng do nhập sai thông tin. Không có approval đang chờ; không replay outbox/grant/seed/tạo đơn theo phê duyệt lịch sử.

Sau khi đọc, kiểm Git diff và availability của công cụ, báo ngắn trạng thái đã nắm rồi tiếp tục đúng yêu cầu mới nhất của user. Không redeploy/chỉnh DB chỉ để tiếp nhận tài liệu.
