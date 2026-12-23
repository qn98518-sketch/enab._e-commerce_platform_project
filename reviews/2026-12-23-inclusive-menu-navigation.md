# Menu Mua sắm hòa nhập — điều hướng và disclosure

Trạng thái: hoàn tất kiểm thử trước phát hành trên `codex/test-merge-minh-quan`. Baseline trước phát hành `6fc6588 / dpl_7AZWYv9WDFMaZTr9GFziHhk95XaZ`; commit/deployment và kiểm tra Production được chốt tại `docs/handover/releases/2026-12-23-seller-application-menu/verification.md`.

- Tên menu là link `/inclusive` tới Khám phá giá trị hòa nhập; click/Enter điều hướng trực tiếp. Mũi tên là button riêng có aria-expanded/aria-controls, vùng nhấn48px.
- Mouse hover mở dropdown, rê từ menu xuống panel giữ mở; rời cảhai đóng ngay, kể cả nút còn focus. Nếu focus ở link vừa bị ẩn, trả về toggle.
- Mobile và màn hình rộng có cảm ứng: tap tên điều hướng, tap mũi tên chỉ đóng/mở; giữ bốn đường dẫn con hiện có.
- Tab giữ thứ tự native; ArrowDown từ tên/nút vào link đầu, Escape đóng và trả focus; blur ra ngoài/click ngoài/đổi route đóng. Sửa selector cũ `nav a` có thể khớp tên menu do nav cha, bằng ref tới đúng panel.
- CSS module giữ font/màu/bo góc của dự án, underline chung cho cụm, compact layout trong mobile menu sheet.

Kiểm tra cuối:

- `pnpm --filter web build`: đạt TypeScript, build và credential scan28 browser assets.
- Browser cô lập trên bản production build local3022:15/15 nhóm đạt, gồm hover/click/thoát vùng, focused toggle/link, keyboard/Escape, link con, title, mobile390/200% text và touchscreen rộng. Không pageerror/API write; fixture đúng public verification contract, chặn mọi cloud request.
- Axe WCAG2/2.1 A/AA cho cụm dropdown desktop đang mở:0 violations (không phải audit toàn site).
- Đã xem ảnh desktop dropdown mở và mobile menu mở trực tiếp; không tràn ngang tại1440/1280/1024 và mobile390.
- `git diff --check`: đạt. Harness/ảnh/result ở `C:/Users/Admin/Downloads/enab/tools/inclusive-menu/`, ngoài Git; failure.png nếu còn là chẩn đoán cũ.

Không sửa API/DB/Auth/env. Hai file nguồn: `apps/web/features/marketplace/InclusiveMenu.tsx` và `inclusive-menu.module.css`. Các docs/harness từ trước ngoài phạm vi được giữ nguyên.
