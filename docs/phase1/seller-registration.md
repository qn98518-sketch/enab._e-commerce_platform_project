# Đăng ký người bán — Giai đoạn 1

Trạng thái mã: hoàn thiện và kiểm thử trên `codex/test-merge-minh-quan`. Xem [báo cáo kiểm thử](../../reviews/2026-12-23-seller-registration.md). ID commit/deployment và kết quả kiểm tra sau phát hành được ghi riêng trong receipt `../tools/seller-registration/release/` để không lẫn kết quả trước/sau deploy.

## Phạm vi và quy tắc đã chốt

- `/sell` giới thiệu quyền lợi, điều kiện, trách nhiệm, chi phí theo chính sách được công bố, checklist theo chủ thể và đường dẫn hỗ trợ. Khách được đọc trước khi đăng nhập; `/seller` vẫn chuyển khách tới đăng nhập với đích đến đã kiểm tra.
- Không công bố biểu phí chưa được duyệt, không biến nội dung mẫu/nháp thành điều khoản chính thức. Đọc các phiên bản chính sách đã công bố qua API hiện có; tiếp tục dùng receipt của PolicyGate khi gửi hồ sơ.
- Các trạng thái có hành động riêng: chưa có → bắt đầu; nháp → tiếp tục; chờ duyệt/khiếu nại → theo dõi; cần bổ sung → bổ sung; từ chối → sửa/gửi lại hoặc khiếu nại quyết định gốc; đã duyệt → đúng `shop_id` của hồ sơ.
- Bốn bước: chủ thể/liên hệ → sản phẩm/kinh nghiệm → tài liệu → rà soát/gửi. Lưu nháp không đòi đủ mọi câu trả lời; chuyển bước kiểm tra phần tương ứng. Gửi và duyệt hồ sơ kiểm tra đầy đủ ở máy chủ.
- A cá nhân NKT: họ tên, ngày sinh không ở tương lai, điện thoại, email và địa chỉ liên hệ. Không tự thêm yêu cầu tuổi tối thiểu hoặc thu CCCD dạng trường mới.
- B đại diện: chọn cá nhân/tổ chức được đại diện, email cá nhân hoặc mã đăng ký của bên được đại diện, người đại diện/phạm vi/quyền bán/ủy quyền còn hiệu lực. C tổ chức/doanh nghiệp: mã đăng ký/mã số thuế, đại diện và ủy quyền; có lựa chọn xét ưu tiên riêng. B/C không thu ngày sinh liên hệ.
- Dùng danh mục đang hoạt động trong Supabase. Hỏi loại sản phẩm, ngành hàng, đã từng bán hay chưa; chỉ hỏi kênh khi đã từng bán. Khi tắt lựa chọn, xóa dữ liệu ẩn không còn phù hợp trước khi lưu.
- Điền trước từ hồ sơ và địa chỉ mặc định nếu có, cho sửa. Không ghi đè trường người dùng đã sửa khi request điền trước trả về muộn. Liên hệ trong đơn đăng ký không sửa email đăng nhập hay hồ sơ tài khoản.

## Định danh và chống trùng được người dùng phê duyệt

1. Mỗi tài khoản có một hồ sơ cá nhân, đối chiếu bằng email tài khoản xác thực, không dùng email liên hệ tự nhập.
2. Tổ chức/doanh nghiệp đối chiếu mã đăng ký/mã số thuế, bỏ dấu phân cách và không phân biệt hoa/thường.
3. Đại diện đối chiếu loại chủ thể cùng email hoặc mã đăng ký của bên được đại diện. Tổ chức đăng trực tiếp và đại diện cùng tổ chức dùng chung khóa định danh.
4. Cùng tài khoản: mở lại hồ sơ phù hợp thay vì tạo trùng, kể cả request key khác. Có thể đăng chủ thể thực sự khác. Với bản nháp cũ trùng nhau, chọn hồ sơ chuẩn theo trạng thái rồi thời điểm tạo; không xóa lịch sử và không để nó tự chặn cập nhật chính nó.
5. Khác tài khoản: chặn khi chủ thể đã có hồ sơ `submitted`, `appealed` hoặc `approved`; trả thông báo chung theo dõi/liên hệ hỗ trợ, không trả UUID, mã hồ sơ hoặc thông tin riêng của tài khoản kia. Nháp của tài khoản khác không ngăn lập nháp cho chủ thể chưa gửi.
6. Khóa transaction theo người nộp và chủ thể, kiểm lại lúc cập nhật/gửi/duyệt. Cùng request key gửi lại cùng nội dung trả hồ sơ cũ; đổi nội dung báo xung đột. Lock timeout trả 409 có hướng dẫn thử lại. Revision lỗi giữ form và có thao tác tải mới rõ ràng.

Đây là chống trùng theo định danh đã chốt, không phải xác minh danh tính tự động trên toàn bộ dân cư. Việc duyệt bằng chứng và cấp quyền quản lý vẫn độc lập, không tự cấp quyền cho người khai cùng mã.

## Dữ liệu, quyền và tương thích

Tận dụng JSON `enab.application.details` cho `contact`, `business`, `representedType`, `representedEmail`, `editorStep`; cột chuẩn hiện có giữ tên chủ thể, mã đăng ký, hạn ủy quyền, revision và trạng thái. Phần mã hiển thị bổ sung cột `application.code` và counter tháng riêng tư theo mục bên dưới, không cấp thêm quyền browser/API vào counter.

API luôn lấy người nộp từ session; không nhận owner/role do browser gửi. Reviewer không đọc nháp của người khác, không tự duyệt. Chỉ đưa tên/mô tả công khai sang shop sau duyệt; ngày sinh và liên hệ không sao chép sang shop. Nhãn xác minh được xét riêng. Bằng chứng vẫn lưu riêng tư; API chặn mục bằng chứng không áp dụng cho loại chủ thể. Đổi thông tin định danh làm bằng chứng cũ không còn khớp; đổi kinh nghiệm/sản phẩm không bắt tải lại danh tính.

Biểu mẫu giữ dữ liệu chưa lưu trong bộ nhớ React; URL chỉ ghi UUID hồ sơ và bước. Không thêm lưu ngày sinh/liên hệ vào localStorage. Hồ sơ đã duyệt trước thay đổi vẫn hoạt động; hồ sơ cũ cần bổ sung dữ liệu nếu gửi/duyệt theo luồng mới.

`bootstrap?mode=onboarding` chỉ đọc hồ sơ của chính người gọi và danh mục; tránh kéo sản phẩm/tài chính không cần thiết. Không thay scope của Seller Hub, không đổi quyền theo email tài khoản.

## Điểm bắt đầu trong mã

- Contract/chuẩn hóa/validation: `packages/shared/seller-registration.ts`, re-export qua `workspace-contracts.ts`.
- Wizard và private summary: `apps/web/features/workspace/SellerRegistration.tsx`.
- Giới thiệu và checklist: `SellerRegistrationInfo.tsx`; tích hợp trong `SellerEntry.tsx`, `WorkspacePage.tsx`, `SellerManagement.tsx`.
- API: `apps/api/src/workspace/applications.ts`, binding trong `files.ts`, bootstrap trong `index.ts`.
- Unit/regression: `apps/api/scripts/seller-registration.test.ts`, account return test.
- Supabase rollback: `pnpm --filter @enab/api test:seller-registration:cloud`. Cần env hiện có, hosted Supabase đúng project; script dùng transaction ngoài ROLLBACK, không tạo Auth user, không phát email/outbox.
- Browser cô lập: `node scripts/seller-registration-ui.mjs`; chạy web local cổng 3021 hoặc `SELLER_REGISTRATION_UI_BASE`. Mock toàn bộ API và chặn Supabase browser; không ghi dữ liệu thật. Artifacts ngoài repo tại `../tools/seller-registration/`.

## Phát hành tiếp theo

Đọc diff và tách riêng thay đổi seller khỏi docs/harness cũ đang local. Đã có yêu cầu commit/push/deploy ngày 23/12. Khi phát hành, chạy checks liên quan và build, commit lên branch test, deploy service web/API cùng mã; kiểm tra domain thật và bảo vệ API hiện hành. Không cần apply migration hoặc chạy lại provision/seed. UAT có ghi dữ liệu thật chỉ thực hiện trong phạm vi được người dùng cho phép; không tự gửi hồ sơ/tệp danh tính thật chỉ để kiểm tra UI.

## Mã và thông tin hồ sơ — cập nhật23/12/2026

UI/API đã hoàn tất kiểm thử trước phát hành; baseline trước phát hành `6fc6588`. Commit/deployment cuối xem [release receipt](../handover/releases/2026-12-23-seller-application-menu/verification.md). Migration `20261223165137_seller_application_identity.sql` đã áp dụng lên hosted Supabase `qkafgpdhtqqwduoyojcx`; bản API cũ tiếp tục hoạt động vì chỉ thêm cấu trúc.

- Mã `SEL-YYYYMM-XXXXXX`, ví dụ `SEL-202612-000001`; YYYYMM theo `created_at` giờ Việt Nam, XXXXXX là số thứ tự sáu chữ số theo tháng, từ000001. Trigger cấp trong cùng transaction, unique constraint chặn trùng; rollback không lưu mã/counter thử, xóa hồ sơ thật không giảm counter. Giới hạn999999 hồ sơ/tháng được CHECK bảo vệ, không cắt/tràn số âm thầm.
- Mã, UUID và ngày tạo không được đổi. Sửa/bổ sung/từ chối/gửi lại/duyệt cùng bản ghi giữ nguyên mã; UUID vẫn là khóa API, FK và phân quyền. Mã hiển thị không phải thông tin xác thực và không dùng thay kiểm tra quyền.
- API trả `code`, `created_at`, `updated_at`; summary dùng chung ở danh sách người nộp và reviewer. Hiển thị loại chủ thể, ngày tạo/cập nhật và trạng thái có chữ + màu riêng: nháp xám, chờ duyệt xanh, cần bổ sung vàng, duyệt xanh thương hiệu, từ chối đỏ, khiếu nại tím. Ẩn UUID/revision trong phần metadata hiển thị; revision vẫn ở API/audit để khóa cạnh tranh và quản lý lịch sử.
- Nút đăng ký chủ thể khác cho phép chủ thể có định danh khác. UI báo khi chủ thể đang có hồ sơ pending/appealed của chính mình, khóa lưu/gửi trùng và đưa tới đúng hồ sơ. API kiểm lại với khóa transaction tại create/update/submit/appeal/approval; không chỉ dựa vào nút disabled.
- Counter `enab.application_code_counter` có RLS, không policy/grant browser hoặc `enab_app`; chỉ trigger SECURITY DEFINER trong schema riêng, search_path cố định, hàm không có EXECUTE cho PUBLIC/anon/authenticated/enab_app, được cập nhật counter. Thông báo advisor RLS-no-policy cấp INFO là chủ ý deny-all cho counter; test quyền runtime xác nhận không đọc/ghi/gọi trực tiếp được.
- Backfill6 hồ sơ cũ không đổi timestamp/revision/status/UUID. Migration chỉ tạm dừng trigger timestamp `touch_update` dưới transaction khóa bảng, giữ business guard, bật lại trước kết thúc; checksum trạng thái trước/sau và sau integration rollback khớp.

Khi phát hành, deploy cả web/API từ commit đã push. Không cần thêm role/key/env/seed. Để rollback mã ứng dụng, dùng commit/deployment baseline và giữ schema additive cùng các mã đã cấp; không tự drop/reassign mã hoặc xóa hồ sơ. Xem [QA cập nhật](../../reviews/2026-12-23-seller-application-identity.md).
