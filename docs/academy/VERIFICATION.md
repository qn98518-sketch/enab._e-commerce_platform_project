# Academy — kiểm chứng ngày25/12/2026

## Database và dữ liệu thật

- Đích duy nhất: Supabase `qkafgpdhtqqwduoyojcx`, role API `enab_app`, TLS được kiểm chứng; không DB local.
- Migration `20261225110000_academy_learning.sql` đã áp theo xác nhận user sau preflight rollback. Quan sát marker **ACADEMY_LEARNING_APPLIED**; SHA256 `6030e8e7fa1b0fe26b5b398b06293da5f2ee5106c594aa714f212292ac3c4f82`. [Biên bản](DATABASE_APPLIED.md). Không replay.
- **6 nhóm kiểm thử Supabase runtime đạt**, toàn bộ fixture rollback: quyền outline/ghi danh, own notes/RLS/CAS, quiz server-grade/replay/progress/certificate, workshop/private join/cancel, hỗ trợ và kiểm hoàn nguyên. `tools/academy/cloud-result.json`, lúc2026-12-25T10:45:30.189Z.
- Rehearsal mở nguồn37 video đã rollback đạt lúc11:00:07UTC; công bố thật **COMMIT lúc2026-12-25T11:13:51.838Z**. `tools/academy/publish-rollback.json` / `publish-receipt.json`.
- Truy vấn READ ONLY độc lập lúc11:14:17UTC xác nhận **44 tài nguyên published,0 draft:1 đơn vị,2 khóa,4 chương,37 bài;37 link video đã mở với cờ transcriptPending,44 sourceRef khác nhau**. `tools/academy/publish-verification.json`. Khóa cơ bản24 bài, nâng cao13 bài. Đơn vị hiển thị **Hệ thống enab**. Chứng nhận hai khóa nguồn tắt.
- Công bố giữ quy trình submit→review độc lập→publish và lịch sử; lý do ghi rõ quyết định của chủ dự án cho mở khi chưa có bản chữ/phụ đề, không coi là kiểm định chuyên môn37 video. Không cấp role mới hoặc quyền DB cho browser.

## Kiểm thử trước phát hành trên bản làm việc có cả Admin

- **70/70 unit/BFF** đạt: `academy-learner.test.ts`, `admin-portal.test.ts`, `admin-proxy.test.ts`. Cờ chờ bản chữ phải được chọn rõ cho video được hỗ trợ; không mặc nhiên bỏ điều kiện transcript của bài khác.
- **14/14 nhóm Chrome UI fixture** đạt đạt lại lúc11:17:46UTC: guest/filter/paging/error/empty, enroll, player URL, pending notice ở video/tab bản chữ, notes dirty/reload, quiz, responsive320…1440/chữ200%, targeted axe A-AA, support, Admin quiz. `tools/academy/qa-result.json`.
- **5 nhóm HTTP thật sau công bố đạt** lúc11:14:20UTC: public DTO/validate/search/workshop, private routes từ chối thiếu hoặc sai bearer, đúng2 khóa/37 bài/4 chương không lộ media/keys cho người chưa ghi danh. `tools/academy/http-published-result.json`.
- **5 nhóm web khách thật đạt lại** lúc11:17:36UTC: bản build→BFF→Nest→Supabase, hai khóa xuất hiện, đơn vị và cảnh báo đúng, không overflow, CTA mobile nằm trước chương trình dài và có cảnh báo cạnh nút, nút tham gia đưa về đăng nhập và không gửi mutation. `tools/academy/guest-runtime-result.json`; không API/Auth fixture hoặc JWT thật trong bộ này.
- `pnpm check`, build web/API/shared đạt. Sau tinh chỉnh CTA mobile cuối đã build web/TypeScript lại đạt và credential scan37 assets đạt;14 nhóm UI fixture +5 nhóm web khách dữ liệu thật đạt lại. Đã dừng riêng web QA3026/API QA4026 do tác vụ tạo.

## Video và UX

- Video đầu `1Ufz45hFyk3ECGYCYGJ-EqDeJn0H_I0GA` phát thật trên Chrome thường và cửa sổ ẩn danh không có tài khoản Google, đã thấy thời gian chạy/duration2:45. Không tải video, không đổi sharing hoặc volume. Cửa sổ ẩn danh do tác vụ tạo đã đóng; Supabase SQL Editor giữ nguyên.
- Kiểm thử trực tiếp trên Production sau đó đã xác nhận phát video đầu trong khung nhúng. 36 video còn lại chưa được thử phát từng bài. Cảnh báo đang hiển thị là “Video hiện chưa có bản chữ/phụ đề. Hệ thống enab sẽ bổ sung sau.”
- Ca Admin quiz còn lỗi là selector harness nhập nhầm tiêu đề thay vì body; đã sửa `textarea[name="body"]` và kiểm lại đạt.
- Kiểm ảnh dữ liệu thật phát hiện CTA mobile nằm sau24 bài: đã đưa khối tham gia lên trước chương trình trên màn nhỏ, kèm cảnh báo trước nút; đã kiểm thứ tự hiển thị và điều hướng thật đạt lại.

## Phạm vi và giới hạn

[Biên bản Production](../handover/releases/2026-12-25-academy/verification.md) ghi nhận bản phát hành độc lập `96f493e` đạt 16 kiểm thử Academy, 61 kiểm thử hồi quy và 5 nhóm HTTP Production. Chrome đã xác nhận ghi danh, phát video, lưu ghi chú, giữ tiến độ 1/24 sau tải lại và tiếp tục sang bài 2. Các bộ kiểm thử trước phát hành có phạm vi giao nhau, không cộng dồn số ca. Xem [đối chiếu yêu cầu](TRACEABILITY.md).

Artifacts `tools/academy` nằm ở `C:/Users/Admin/Downloads/enab/tools/academy`, ngoài Git source. Không lưu thông tin xác thực trong tài liệu.
