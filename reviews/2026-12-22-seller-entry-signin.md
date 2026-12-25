# Seller Hub entry sign-in — 22/12/2026 (local)

**Update bàn giao:** đã phát hành c252e9b; Production logged-in homepage→Seller Hub đã kiểm. Guest signin/next/Back đã kiểm local; chưa nhập mật khẩu mới hoặc đăng xuất Production để kiểm guest trong release. [Receipt](../docs/handover/releases/2026-12-22-c252e9b/verification.md). Các note chưa deploy dưới đây là lịch sử.

> Phát hành toàn bộ thay đổi theo yêu cầu mới: commit chứa bản sửa phân trang Nhà cung cấp, tự lọc đơn mua và đăng nhập Seller Hub được push branch test và dùng để deploy Production. Trạng thái thực tế ghi tại `C:/Users/Admin/Downloads/enab/tools/business-suppliers-buyer-seller/release/verification.md`. Các dòng local/chưa commit/deploy bên dưới là lịch sử kiểm thử trước phát hành.

Yêu cầu: click Kênh người bán ở homepage mở màn đăng nhập cho khách chưa đăng nhập.

- Guest vào /seller được kiểm tra phiên Supabase đang lưu bằng syncAccount trước khi chuyển trang. Nếu khôi phục được tài khoản, listener hiện có mở Seller Hub và kiểm quyền capabilities; không đưa qua form đăng nhập.
- Nếu không có phiên, location.replace mở /account?view=signin&reason=workspace&next=%2Fseller. Thay thế entry /seller để Back về homepage; dùng URL thật để AuthForm nhận đúng tham số trước khi khởi tạo. Kiểm tra ban đầu với thay route client đã cho thấy form đổi nhưng URL vẫn /seller và mất next, nên đã đổi sang location.replace và kiểm tra lại.
- Lỗi kiểm tra phiên hiển thị Thử lại, không tự diễn giải lỗi upstream thành guest. Luồng helper incoming hiện có giữ nguyên. Không thay token, quyền hoặc API guard.
- accountReturnTo thêm /seller và section=overview (có thể kèm shopId UUID). Vẫn reject duplicate query, unknown section/params, invalid shopId và external redirects. Destination không hợp lệ quay lại gốc /seller, không chuyển sang host ngoài.
- Browser local guest thật: top navigation và footer đều mở form email/password đúng URL next=/seller. Đăng ký giữ next; link quay lại Đăng nhập giữ next. Browser Back về homepage. Không nhập credentials, tạo tài khoản hay ghi dữ liệu. Console không lỗi.
- 8 focused tests PASS: account-return, shopping-return, session lifecycle và sellerHubModel; bổ sung test return root/overview/shopId và từ chối redirect/section/id/query giả.
- Chưa UAT nhập mật khẩu thực trên bản local mới. Luồng sign-in hiện có gọi go(next) sau syncAccount; destination /seller đã được allowlist kiểm thử.
- Giữ các bản sửa local trước đó: phân trang Nhà cung cấp và tự lọc đơn mua. Chưa commit/push/deploy trong tác vụ này.

Final web build + TypeScript PASS; quét 28 browser assets PASS. git diff --check PASS. Không còn thay đổi generated next-env sau build.
