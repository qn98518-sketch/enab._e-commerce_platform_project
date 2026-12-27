# Prompt tiếp nhận agent

> **Đang triển khai Admin V1.3 (25/12/2026):** đã áp sáu migration và mười binding QA bảy ngày theo phê duyệt. Mã Admin vẫn local, chưa commit/deploy và chưa hoàn tất 214 mục. Đọc [CURRENT_STATE](CURRENT_STATE.md), [IMPLEMENTATION](../admin/IMPLEMENTATION.md), [biên bản DB](../admin/DATABASE_APPLIED.md) trước; không chạy lại provisioning/migration hoặc tự gia hạn quyền.

Bạn tiếp tục dự án enab. tại `C:/Users/Admin/Downloads/enab/source`. Đối chiếu bản phát hành trên `main` và nhánh tích hợp `codex/test-merge-minh-quan`. Kiểm tra nhánh và thay đổi cục bộ trước khi sửa.

Đọc theo thứ tự:
1. `docs/handover/START_HERE.md`, `CURRENT_STATE.md`.
2. `docs/handover/releases/2026-12-25-academy/verification.md` và `docs/academy/TRACEABILITY.md`.
3. `docs/phase1/seller-registration.md`, hai QA `reviews/2026-12-23-seller-application-identity.md` và `reviews/2026-12-23-inclusive-menu-navigation.md` nếu liên quan.
4. `README.md`, `PROJECT_STRUCTURE.md`, `apps/web/README.md`; khi sửa web đọc AGENTS web/docs Next đã cài. Chỉ mở docs/history theo phạm vi cần thiết.

[Production](https://enab-e-commerce-platform.vercel.app/academy) chạy `96f493e` trên deployment `dpl_CUh3bsN1bn2tDX44yDWnZyeaUmtr`. So sánh mã ứng dụng với HEAD trước khi kết luận cần deploy. Migration Academy đã áp dụng, 37 bài đã công bố. Không chạy lại import hoặc cấp quyền khi tiếp nhận.

Khôi phục bằng `docs/handover/MIGRATION.md`/manifest hiện hành: discover tools, thử kết nối đọc, chỉ yêu cầu user OAuth khi thực sự thiếu/hết phiên; không chuyển cookie/token/.env/auth.json. Mọi DB nghiệp vụ dùng hosted Supabase qkafgpdhtqqwduoyojcx, không DB local. Không nạp role/localStorage demo hoặc biến nhãn minh họa thành xác minh thật. Parent AGENTS cũ đã bị thu hồi.

Đã kiểm tra ghi danh khóa cơ bản, xem bài đầu, lưu ghi chú, giữ 1/24 bài sau tải lại và tiếp tục sang bài 2 bằng tài khoản thật. Drive chưa hỗ trợ khôi phục theo giây. Bản chữ, phụ đề và kiểm thử từng video còn lại vẫn chờ. Admin Portal V1.3 đang phát triển. RFQ vẫn dùng demoStore trên bản này.

Sau khi đọc, kiểm Git diff và availability của công cụ, báo ngắn trạng thái đã nắm rồi tiếp tục đúng yêu cầu mới nhất của user. Không redeploy/chỉnh DB chỉ để tiếp nhận tài liệu.
