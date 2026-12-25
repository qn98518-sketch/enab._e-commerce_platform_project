# Academy — trạng thái triển khai 25/12/2026

## Yêu cầu trực tiếp

Hoàn thiện phần khóa học theo HTML `enab_Academy_Community_UI_V1.0 (1).html` và Excel `enab_Danh_sach_chuc_nang_Academy_Community.xlsx`. User cung cấp nguồn video Google Drive folder `122Zl0MpJjM7XAbJ2MfGRuU_aXkxROp2o`, chốt tên hiển thị **Hệ thống enab**. Không suy yêu cầu này thành triển khai cả 158 chức năng Community hoặc mở Donate/đấu giá/video live.

Đã đọc đủ 64 dòng ACA (hàng9–72) và các ghi chú Shared liên quan. [TRACEABILITY](TRACEABILITY.md) ghi rõ phần có mã và phần còn thiếu; không tuyên bố đủ64 acceptance.

## Mã và kiến trúc

- `apps/web/features/academy`: giao diện thật thay bài mẫu và localStorage trong route Portals. Trang chủ/catalog, bộ lọc tự động, 12/trang, thông tin khóa/đơn vị, ghi danh, khóa của tôi, video Drive/native, bản chữ, tài liệu, ghi chú riêng, đánh dấu đã học, quiz/tự luận/kết quả, workshop/lịch/hủy đăng ký và yêu cầu hỗ trợ.
- Shell Marketplace/header/session/trợ năng dùng chung. Academy không còn bị gate bởi lỗi/tốc độ API sản phẩm. Component tải tách, skeleton/error/empty tách biệt. Không gửi write khi khách chưa đăng nhập. Tránh race lúc khôi phục phiên trước ghi danh.
- `apps/api/src/academy/learner.ts`: public DTO chỉ khóa đã công bố/outline, không media hoặc IDs tài khoản; nội dung học chỉ cho ghi danh đúng tài khoản. Notes có version/CAS và RLS own-only, không teacher/Admin đọc ghi chú cá nhân. Quiz chỉ nhận lựa chọn, server chấm bằng khóa đáp án riêng đã duyệt.
- `AcademyService`: tiếp tục creator/editor/submitter khác reviewer, khóa course→unit, công bố học liệu cùng course. Quiz key có phiên bản bất biến, không trộn đáp án vào snapshot công khai. SourceRef video bất biến khi sửa, chống nhập trùng.
- Instructors phân biệt cá nhân và đơn vị. Hệ thống enab là đơn vị đào tạo; account liên kết là chủ thể xuất bản nội bộ, không công bố accountId hay tạo đồng thuận cá nhân giả. Cá nhân vẫn cần thời hạn đồng thuận hợp lệ.
- Public endpoint `academy/public/catalog|courses/:id|workshops`; private `academy/mine|learn/:id|schedule|support`, state/quiz và hủy workshop. BFF allowlist hẹp, mọi write vẫn bearer + cross-origin guard. Không đổi env, Vercel protection hay quyền browser DB.

## Nguồn học liệu

Đọc metadata công khai bằng HTTP không dùng cookie/token. Bốn thư mục CB BUỔI1 (16), CB BUỔI2 (8), NC BUỔI1 (4), NC BUỔI2 (9): tổng37 video. Xác nhận preview video đầu HTTP200; chưa xác nhận toàn bộ video phát/có phụ đề. Không tải hàng loạt video về máy hoặc tự đổi quyền Drive.

`apps/api/scripts/import-academy-drive.ts` mặc định `--plan` không kết nối. `--run` nhập một đơn vị, hai khóa, bốn chương,37 bài, **chỉ nháp**, một transaction, sourceRef và khóa chống trùng. Không tự cấp role/duyệt/xuất bản. Giữ tên file nguồn, không suy diễn nội dung bài, thời lượng, kết quả hoặc chứng nhận. Thiếu transcript: resourceUrl chưa công bố; sourceUrl lưu link gốc để chuẩn bị. Chứng nhận tắt cho nguồn nhập này.

Đã nhập thành công **44 tài nguyên nháp** lúc `2026-12-25T09:16:34.553Z`: một đơn vị Hệ thống enab, hai khóa, bốn chương và37 bài. Biên nhận ở `tools/academy/import-receipt.json` (ngoài source, thư mục gốc project). Không chạy lại import để nghiệm thu; dùng `apps/api/scripts/academy-import-readonly.ts` để kiểm đếm mà không ghi dữ liệu.

User đã chốt cho mở video, ghi rõ chưa có bản chữ/phụ đề và bổ sung sau. Hợp đồng có `transcriptPending` riêng từng bài, mặc định false; API chỉ chấp nhận ngoại lệ rõ ràng cho video được hỗ trợ, không tạo transcript giả. Màn video và tab bản chữ có thông báo. Script `publish-academy-drive.ts` chỉ tác động44 tài nguyên thuộc nguồn37 video đã nhập, giữ submit–review độc lập–publish/audit; không tự cấp quyền nhân sự. Rehearsal rollback đã đạt lúc11:00:07UTC; đã COMMIT công bố đúng44 tài nguyên lúc **2026-12-25T11:13:51.838Z**. Kiểm đếm độc lập11:14:17UTC xác nhận44 published/37 link mở có cờ pending/44 sourceRef khác nhau,0 draft; biên nhận `tools/academy/publish-receipt.json` và `publish-verification.json`. Không chạy lại script công bố.

## Migration mới — ĐÃ ÁP DỤNG

`supabase/migrations/20261225110000_academy_learning.sql`: unique index sourceRef; hai bảng `academy_learning_state` (ghi chú/vị trí theo enrollment/unit, RLS chỉ người học) và `academy_quiz_key` (đáp án theo phiên bản, chỉ quản trị Academy). Hàm `academy_grade_quiz` SECURITY DEFINER hẹp: active learner/own enrollment/course+unit published/đúng revision, không nhận actor/score từ browser, không trả đáp án. Browser anon/authenticated không có SELECT/EXECUTE; enab_app chỉ quyền cần thiết. Không thêm quyền nhân sự, tài khoản, phí hay phương thức thanh toán.

`scripts/academy-migration-plan.mjs` chỉ sinh `tools/academy/schema-rollback.sql` và `apply-learning.sql`, có guard migration history. Owner preflight đã chạy trên SQL Editor đúng project và trả `ACADEMY_LEARNING_SCHEMA_ROLLBACK_OK`, `state_rolled_back=true`, `keys_rolled_back=true`. User đã phê duyệt và gói apply đã trả **ACADEMY_LEARNING_APPLIED**. Xem [biên bản áp dụng](DATABASE_APPLIED.md). Không nâng quyền enab_app hoặc đọc credentials để vòng qua. Sáu migration Admin đã áp trước đó không được chạy lại.

`apps/api/scripts/academy-learning-cloud.test.ts --run`: đã chuẩn bị kiểm nguồn, quiz/private RLS, notes retry/stale/cross-account, API DTO, progress/certificate trong outer ROLLBACK. Đã chạy đạt6 nhóm, tất cả fixtures rollback sạch; có thêm workshop/private join/cancel và support/retry. Mặc định --plan không mở kết nối.

## Kiểm chứng hiện tại

- **70/70 unit/BFF** đạt: Academy learner, Admin workflow và proxy public/private. Kiểm thêm giảng viên cá nhân cần đồng thuận, đơn vị không dùng thời hạn đồng thuận cá nhân giả.
- **14/14 nhóm Chrome QA cô lập** đạt lại lúc `2026-12-25T11:17:46.190Z`: khách/catalog/filter, auth/enroll, notes reload/dirty guard, hoàn thành bài giữ bài hiện tại, quiz, hỗ trợ, Admin biên soạn quiz; responsive320…1440/chữ200%, targeted axe A-AA đạt. Auth/API synthetic, external network chặn, **không phải UAT đăng nhập Supabase thật**; video nguồn đầu đã thử phát riêng bằng Chrome trên Drive.
- Ca QA Admin còn lỗi đã sửa selector trong harness: điền đúng `textarea[name="body"]`; trước đó harness điền nhầm tiêu đề nên form thiếu nội dung, không phải lỗi API lưu câu hỏi.
- `pnpm check` và `pnpm build` (web/API/shared) đạt; credential scan **37 browser assets** đạt. Server QA riêng3026 và API QA4026 đã dừng, không dừng server khác của người dùng.
- Supabase owner **schema/RLS/privilege preflight rollback đạt**. Test nghiệp vụ `enab_app` notes/quiz/workshop/support đã **đạt6 nhóm và rollback sạch**. HTTP API QA nối Supabase sau công bố đạt5 nhóm đọc public/validate/chặn guest và đúng2 khóa/4 chương/37 bài. Web build→BFF→Nest→Supabase thật đã đạt5 nhóm khách sau sửa CTA mobile, không API fixture/JWT thật. Đã đưa khối tham gia lên trước chương trình dài và giữ cảnh báo cạnh nút, kiểm lại đạt lúc11:17:36UTC. Chưa phải UAT JWT thật trong trình duyệt.

## Tiếp theo

1. Migration, công bố nguồn và kiểm lại UX mobile đã hoàn tất. Không chạy lại migration/import/provisioning; bước phát hành mã phải đối chiếu toàn bộ diff local Admin/Academy/Seller Hub trước commit/deploy theo yêu cầu mới.
2. Bổ sung bản chữ/phụ đề thật sau; Admin bỏ cờ pending khi có nội dung hợp lệ và đưa qua xét duyệt lại. Không chuyển trạng thái “đã có bản chữ” khi chưa có dữ liệu.
3. UAT trình duyệt bằng phiên thật/iframe video và các nhánh workshop/mentor có dữ liệu thật; kiểm thử hiện tại không dùng JWT thật.
4. Chưa commit/push/deploy mã đợt Academy. Quyết định mở video chỉ công bố dữ liệu nguồn đã chốt; không suy rằng application Production đã thay đổi. Các mục chưa xong khác trong64 ACA vẫn theo TRACEABILITY.
