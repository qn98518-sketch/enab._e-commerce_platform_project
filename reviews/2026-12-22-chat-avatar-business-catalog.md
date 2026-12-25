# Chat avatar + Business catalog — 22/12/2026

**Update bàn giao:** phần avatar/catalog đã phát hành bf9c070; app hiện hành c252e9b bổ sung suppliers paging và các sửa khác. [Snapshot](../docs/handover/CURRENT_STATE.md), [receipt avatar/catalog](../docs/handover/releases/2026-12-22-bf9c070/verification.md). Giữ đúng giới hạn ảnh peer Production ở receipt; nội dung local/chưa deploy dưới đây là lịch sử.

> Phát hành theo yêu cầu tiếp theo: commit chứa cập nhật này được dùng để push branch test và deploy Production. Trạng thái phát hành thực tế được ghi tại `C:/Users/Admin/Downloads/enab/tools/chat-avatar-business/release/verification.md`; các ghi chú local/chưa phát hành bên dưới mô tả lượt phát triển trước đó.

Base: `1e716018f33b01f8e931bc2612571a917b24a705`, branch `codex/test-merge-minh-quan`. Đây là bản sửa local, chưa commit/push/deploy trong tác vụ này. Production vẫn là release Seller Hub trước đó.

## Thay đổi

Avatar peer trong conversation list/header; ảnh tròn và initials fallback. Không lộ các trường định danh DB. Business nhu cầu đa nhóm độc lập ngành hàng; bộ lọc AND với verified shop còn hiệu lực; count tự cập nhật; 12/trang, reset/clamp; clear/empty; tab nền xanh active. Form seller và màn review hiển thị nhóm B2B trong luồng phê duyệt sẵn có.

## Kết quả đã chạy

- 5 unit Business PASS: explicit/multi-need, AND filters, foreign/expired/SKU/boolean verification rejection, 12/12/1 boundaries, gift taxonomy mapping.
- 28 unit/proxy inbox/avatar/workspace PASS: guest/cross-origin/IDOR, message idempotency, public avatar URL binding and DTO isolation, optional B2B contract validation, uploads and account auth regression.
- Supabase runtime read-only PASS: 6 public products, 0 tagged, 1 configured avatar; list/history cả buyer và owner, 1 conversation avatar returned; không lộ raw identity fields.
- Supabase workspace integration PASS, 43 reported checks, fixturesRolledBack=true. Bao gồm tag persistence và published-tag isolation trước/sau độc lập duyệt. Không dữ liệu thử nào commit.
- API TypeScript/build và Next web build + browser credential scan: xem dòng xác minh cuối bên dưới.

## UI browser

Dữ liệu Supabase thật: mặc định 6 thẻ, desktop 4 cột; 3 bộ lọc giữ nhau, đúng empty, clear về 6.

Để có >12 thẻ mà không ghi DB, đã tạo màn QA local tạm dùng chính Business và AvatarImage, 25 sản phẩm tổng hợp. Màn tạm đã được xóa trước final build; không đưa vào Production.

- Mặc định 25 tổng / 12 thẻ / 4 cột × 3 hàng.
- Trang 2: 13–24; trang cuối: 25–25 / 1 thẻ / Next disabled.
- Đổi need trên trang cuối → 1–12/20; đổi category trên trang 2 → 1–10/10; bật verified trên trang 2 → 1–12/20.
- Gift + Thủ công + verified → 10; đổi Office giữ hai điều kiện còn lại → 0; tắt verified → 2. Clear reset toàn bộ.
- Chính xác 1 active tab; href sản phẩm/báo giá giữ cấu trúc cũ. Không kiểm thử gửi yêu cầu báo giá trong tác vụ này.
- Mobile 375×812: document width 360 ≤ 375, 2 cột, select/pager vừa khung; viewport override đã reset.
- Avatar có ảnh / null / lỗi tải: IMG / fallback B / fallback C, cả ba 44×44. Browser error log rỗng ở cuối lượt kiểm tra.

## Giới hạn thực tế

- Chưa UAT phiên browser đăng nhập local mới trong hội thoại; avatar API đã kiểm với hai actor thật và component đã kiểm riêng. Không chuyển session từ Production.
- 6 SKU đang công khai chưa phân nhóm B2B. Cần người bán gắn nhóm và reviewer duyệt qua luồng thật nếu muốn nhóm riêng có kết quả. Không tự gán nhãn hoặc ghi data Production thay user.
- Không lưu đơn/tin/thông báo mới, sửa role, áp migration hoặc thay cấu hình Production; dữ liệu tích hợp chỉ ghi trong transaction luôn rollback. Các file audit/untracked có trước được giữ nguyên.


## Xác minh cuối

- API: `tsc -p tsconfig.build.json` + `stage-shared.mjs` PASS.
- Web: `pnpm --filter web build` PASS; kiểm tra 28 browser assets không có credential markers; route manifest không chứa `qa-business-check`; generated next-env đã trở về cấu hình production, không có diff.
- HTTP trên bản build cuối: Business 200; BFF products 200, 6/6 có `businessNeeds` array; guest BFF inbox 401.
- Read-only runtime lặp lại với assertion `current_user = enab_app`: PASS, hai phía list/history, các số đếm giữ nguyên.
- `git diff --check` PASS. Không thêm dependencies. Local web/API đang chạy tại localhost:3000/4000; mọi kết nối DB vẫn trỏ Supabase, không DB local.
- Hành vi authenticated chat trên browser local chưa UAT trọn màn, theo giới hạn đã nêu. Không commit/push/deploy trong tác vụ này.
