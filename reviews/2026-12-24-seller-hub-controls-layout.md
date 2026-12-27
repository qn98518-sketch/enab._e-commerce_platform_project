# Seller Hub — bố cục điều khiển và responsive

Ngày: 24/12/2026. Trạng thái: local, chưa commit/push/deploy. Phạm vi yêu cầu: tối ưu CSS cho nút, dropdown và phân bố nội dung Seller Hub.

## Thay đổi

- `apps/web/features/seller/SellerHub.tsx`: đặt class container của Hub lên vùng nội dung từng phân hệ.
- `apps/web/features/seller/seller-hub.module.css`: container queries theo chiều rộng thực tế, chia đều tab; căn hàng bộ lọc và CTA; thông tin sản phẩm trái/nút phải ở desktop, xếp dọc trên mobile. Nút tối thiểu 48px, chữ dài xuống dòng; select native có chevron thương hiệu, hỗ trợ forced colors. Header mobile căn cụm action phải. Popup chọn shop chia cột tìm kiếm/loại chủ thể, tên dài xuống dòng, header/footer sticky để luôn tiếp cận Đóng.
- `apps/web/features/workspace/SellerManagement.tsx`: class bố cục thẻ sản phẩm.
- `apps/web/features/workspace/SellerFinance.tsx`: class cho thống kê và biểu mẫu; năm thống kê chia đều desktop, 3+2 ở vùng hẹp, một cột mobile.
- `apps/web/features/workspace/SellerDelegations.tsx`: class biểu mẫu; các form tối đa 960px và căn giữa, hai cột khi đủ chỗ, trường nội dung dài trải ngang.

Style workspace mới chỉ có hiệu lực trong container Seller Hub; không đổi handler, validation, route, nghiệp vụ, API, quyền hoặc database. Giữ nguyên ngôn ngữ thiết kế teal/mint/trắng, focus và dropdown native.

## Kiểm chứng

`pnpm --filter web build` hoàn tất exit 0: TypeScript đạt, quét 29 browser assets không phát hiện credential markers. `git diff --check` được kiểm trước bàn giao.

Playwright/axe chạy trên production build local `127.0.0.1:3022`, 14 nhóm đạt lúc `2026-12-24T16:43:00.917Z`:

1. Hàng tìm kiếm/trạng thái/tạo sản phẩm thẳng hàng desktop.
2. Nội dung và action thẻ sản phẩm phân bố hai phía.
3. Tìm kiếm và lọc trạng thái giữ hành vi.
4. Responsive 1440/1280/1024/768/390/320px: không tràn ngang; nút đủ chiều cao.
5. Mobile chữ 200% dùng được.
6. Các bước editor sản phẩm đổi đúng panel.
7. Bộ lọc tài chính và nút xóa cùng hàng desktop.
8. Năm chỉ số tài chính chia 5 hoặc 3+2/mobile đúng kích thước vùng chứa.
9. Sáu tab tài chính chia đều và đổi panel.
10. Dropdown ủy quyền còn native; form căn giữa.
11. Dropdown kỳ báo cáo tổng quan hoạt động.
12. Popup chọn shop: lọc chủ thể, tên dài, action mobile, Escape; nút Đóng nằm trong viewport.
13. Targeted axe WCAG 2/2.1 A/AA cho toolbar/thẻ sản phẩm: không có vi phạm.
14. Không có page error, API bất ngờ hoặc thao tác ghi.

Auth/API đều fixture synthetic, request ghi bị chặn, Supabase bị chặn. Không đăng nhập thật, không tạo dữ liệu hoặc thay đổi Production. Kết quả này kiểm bố cục và hành vi UI trong phạm vi nêu trên; không phải kiểm thử toàn bộ nghiệp vụ/Seller Hub hoặc toàn bộ WCAG.

Harness/ảnh/result ngoài Git: `C:/Users/Admin/Downloads/enab/tools/seller-hub-controls/` (`qa.mjs`, `result.json`, ảnh products/finance/delegation/chooser). Đã xem ảnh desktop và mobile; bản cuối đã xem lại products-mobile và chooser-mobile.

## Tiếp tục

Production vẫn app `b275c1ba4cfd4fb9ff41b779cffa500e18446ace`, deployment `dpl_HGWmfcU5LJTdaPa4WH2jse2afBAr`. Chưa có yêu cầu phát hành CSS này. Khi user yêu cầu commit/deploy, kiểm lại diff trên branch test, loại harness đăng ký cũ `scripts/registration-ui.mjs` khỏi commit, rồi dùng quy trình release hiện hành. Không cần migration hoặc cấp quyền mới cho thay đổi này.
