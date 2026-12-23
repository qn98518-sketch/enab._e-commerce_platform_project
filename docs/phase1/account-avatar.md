# Ảnh đại diện tài khoản

**Trạng thái hiện hành 22/12/2026:** storage/avatar account tiếp tục theo migration đã applied; avatar chat đã phát hành bf9c070 và đang nằm trong application release c252e9b. Không chạy lại migration. Xem [snapshot](../handover/CURRENT_STATE.md) và [receipt chat](../handover/releases/2026-12-22-bf9c070/verification.md). Các trạng thái local/chưa push/deployment bên dưới là lịch sử từng lượt.

> **Đồng bộ Git sau phát hành:** Theo yêu cầu người dùng, commit chứa cập nhật này lưu mã avatar đang chạy trên Production `dpl_C4F8Mx47DBD5LuSzokBJVgbuTGWG` vào branch `codex/test-merge-minh-quan`. Đã đối chiếu toàn bộ 394 file với snapshot phát hành và Git index, chỉ cho phép chuẩn hóa xuống dòng của Git. Không sửa mã ứng dụng, chạy lại migration hoặc deploy lại khi đồng bộ. Manifest giữ nguyên base8a379f8/dirty của thời điểm deploy; các ghi chú “chưa commit/push” phía dưới là lịch sử trước bước đồng bộ này.

## Trạng thái

Mã avatar đã deploy Production tại https://enab-e-commerce-platform.vercel.app/profile, deployment **`dpl_C4F8Mx47DBD5LuSzokBJVgbuTGWG` READY arn1**. Base Git `8a379f8` trên branch `codex/test-merge-minh-quan`; **thay đổi avatar chưa commit/push**. Snapshot 394 file SHA256 `f7c0b25d6de2318db9662e2497671a7eaf87b844b4c466036e3e7f706f57e625`; không nhầm Git HEAD base với nội dung source dirty đã triển khai.

Migration **`20261220041011_account_avatar_storage.sql` APPLIED ONCE** trên Supabase `qkafgpdhtqqwduoyojcx`. File do CLI tạo ban đầu mang version `20261220035837`; sau connector apply, đã đổi tên cho khớp version remote history. Không áp dụng lại. User đã phê duyệt rõ bucket công khai, policies, helper và UPDATE riêng cột avatar_key sau khi automatic review yêu cầu xác nhận; lần áp dụng sau phê duyệt thành công.

Đã kiểm trực tiếp cấu hình bucket/policies/grants và chạy kiểm thử READ ONLY + ROLLBACK trên Supabase: own active session được phép; wrong owner/arbitrary path, missing/malformed session, wrong issuer và guest đều bị từ chối; authenticated chạy được helper trong policy mà không có USAGE enab. Security advisor không có finding mới (còn WARN leaked-password protection từ trước).

## Hành vi

- `/profile`: chọn JPG/PNG/WebP tối đa 2 MiB, xem trước ảnh, lưu, hủy chọn, xóa. Chọn ảnh chưa làm thay đổi avatar đã lưu. Nút lưu tên hiển thị độc lập với lưu ảnh; không xóa tên đang nhập khi lưu avatar.
- Header Marketplace/Business và thanh điều hướng mobile dùng chung một component. Chưa có ảnh, đăng xuất, đổi người dùng hoặc ảnh tải lỗi đều về icon UserRound cũ. Sau API thành công menu cập nhật ngay; tải lại lấy ảnh từ `/auth/me`.
- API kiểm actor từ auth guard hiện có; không nhận account ID, object key hoặc URL do browser chọn. `POST /account/avatar` strict JSON `{mimeType,dataBase64}`, `DELETE /account/avatar`. BFF vẫn kiểm Bearer/Origin/method/size/type.
- Kiểm canonical Base64, nội dung thực JPEG/PNG/WebP tĩnh, tối đa 2 MiB/12 triệu pixel; Sharp autorotate, cắt giữa thành tối đa 256×256 WebP, bỏ EXIF/ICC/XMP/IPTC, output tối đa 128 KiB. Tái sử dụng sanitizeImage; chế độ ảnh sản phẩm mặc định không thay đổi.
- Dùng trường `enab.account.avatar_key` sẵn có. Một object `account-avatars/<auth user UUID>/avatar.webp` cho mỗi người dùng, giới hạn dung lượng lưu; URL chứa timestamp mili-giây để đổi cache khi lưu lại. Không lưu ảnh/Base64 vào preferences hoặc localStorage.
- Storage và DB không có transaction phân tán. DB cập nhật dưới khóa account, upload/delete rồi COMMIT; Storage lỗi sẽ ROLLBACK DB. Nếu Storage đã thành công nhưng mất phản hồi/DB commit lỗi, ảnh cố định có thể đã đổi hoặc mất; UI dùng thông báo lỗi/ảnh dự phòng và cho thử lại. Đây là thao tác ảnh cá nhân, không được dùng cơ chế này cho tiền/đơn hàng.
- Response refresh account bắt đầu trước lần lưu avatar không được ghi đè avatar vừa xác nhận; owner ID khác không được cập nhật state.

## Cấu hình cloud cần được duyệt

1. Bucket **public** `account-avatars`, `allowed_mime_types=['image/webp']`, tối đa 131072 byte/object. Bất kỳ ai có liên kết ảnh đều xem được; không công khai email/hồ sơ/account table. UI ghi rõ chọn ảnh đồng ý hiển thị công khai. Xóa/đổi ảnh không thu hồi tức thì các bản đã được CDN/browser cache hoặc người khác lưu.
2. Bốn policies Storage cho authenticated SELECT/INSERT/UPDATE/DELETE chỉ đúng object cố định của auth.uid. UPDATE có USING và WITH CHECK. Không cho ghi object của người khác hoặc tạo tùy ý nhiều object.
3. Helper `enab.avatar_object_writable(text)` SECURITY DEFINER, search_path=pg_catalog cố định, không dynamic SQL: chỉ trả boolean cho đường dẫn của chính auth.uid, identity còn hoạt động, account active và auth.sessions còn trong hạn 168 giờ. Cần definer vì browser không có quyền đọc enab/auth; chỉ GRANT EXECUTE cho authenticated để policy dùng, không GRANT USAGE schema enab hoặc quyền đọc dữ liệu. PUBLIC/anon/enab_app không có EXECUTE helper.
4. Runtime `enab_app` thêm riêng UPDATE cột avatar_key. Không thêm admin/reviewer role, service_role key, broad table write hoặc quyền browser vào enab.
5. Dùng publishable key + JWT hiện tại của chính người dùng để gọi Storage; không thêm secret. RLS còn áp dụng khi người dùng gọi trực tiếp Storage API. Các giới hạn bucket/path/session vẫn áp dụng; xử lý chuyển đổi/loại metadata là bảo đảm của đường API upload của ứng dụng.

## Kiểm thử

`pnpm --filter @enab/api test:avatar`; regression Auth/session/pool và web `session.test.ts`; `pnpm build`; `node scripts/avatar-ui.mjs` với loopback bundle 3023. Browser test giả lập Auth/API/Storage, không phải UAT cloud. Đã kiểm cấu hình thật, helper/RLS bằng READ ONLY transaction và upload/replace/download/public-read/delete bằng SDK trong phiên QA hiện có; không xuất token, không gán ảnh vào hồ sơ thật. UAT hồ sơ/menu/API bằng phiên thật sau deploy đã đạt (8 case, report Production riêng). Không tạo hay xuất session/token/cookie để làm UAT.

Nếu connector trả migration version khác CLI tạo, xác nhận history rồi đổi tên file local khớp một lần; không áp dụng migration lần nữa. Rollback app vẫn tương thích vì account cũ không cần avatar; không xóa bucket/ảnh hoặc thu hồi quyền tự động.

## Kết quả xác minh hiện tại

- Build workspace 3/3 đạt; build web cuối sau sửa race đạt; scan 28 browser assets không có credential markers.
- 16 kiểm thử API/BFF/Auth/session/pool đạt, gồm 5 test avatar/proxy; không cộng các lượt chạy lại thành test mới.
- 9 luồng UI fixture đạt; mobile 390px/200%, không pageerror. `reviews/2026-12-20-avatar-ui.json`.
- 8 kiểm tra Storage SDK bằng phiên QA thật đạt; ảnh test 32px tạo rồi xóa, profileWrites=0/tokenExported=false. `reviews/2026-12-20-avatar-storage-qa.json`. Bucket còn 0 object; account.avatar_key vẫn chưa gán cho tài khoản nào.
- Đã deploy ứng dụng và UAT đầu-cuối avatar trên Production bằng hai phiên thật: POST201/lưu/avatar menu/reload/mobile, tài khoản thứ hai độc lập, DELETE200/xóa/reload. Ảnh thử đã xóa; avatar_key của tài khoản trở về null, không sửa tên/email. Timestamp cập nhật và audit avatar.update/avatar.remove được giữ đúng lịch sử. Mã avatar chưa commit/push.

- HTTP live9/9 đúng, health200/arn1/catalog6, guest avatar401, outsideOrigin403, invalidBearer401. Không có error/fatal runtime log trong cửa sổ10phút sau QA. Snapshot và receipt ở `tools/production-account-avatar/` (root bàn giao); bản manifest commit-able trong source/reviews.


## Mở rộng avatar hội thoại — 22/12/2026 (local, chưa phát hành)

- `Conversation.avatarUrl` optional, dùng tại danh sách hội thoại và header chat cho buyer lẫn Seller Hub.
- Phía shop xem avatar buyer; phía buyer xem avatar tài khoản chủ shop đại diện gian hàng. Không dùng avatar của nhân viên ngẫu nhiên trong các tin trả lời chung phía shop.
- URL được dựng trên server bằng helper avatar hiện có, kiểm canonical object + Supabase issuer. Tài khoản peer đã đóng/khóa không có avatar. Không trả raw auth_subject, avatar_key hoặc buyer_id trong DTO.
- Ảnh 44×44, cắt cover hình tròn, no-referrer; chưa có ảnh / ảnh lỗi dùng chữ cái tên người đối thoại. Dùng chung AvatarImage để cập nhật src mới không bị mắc ở fallback cũ.
- Không thay storage bucket/policies, auth, session hoặc protection; không cần migration. Query vẫn kiểm buyer/inbox.reply và shop active trước khi tạo DTO.
- Đã kiểm readonly bằng enab_app trên hai phía hội thoại (1 avatar đã cấu hình), unit/proxy và component browser với ảnh có/không/lỗi. Chưa kiểm màn chat đăng nhập của bản mới bằng phiên browser local; không sao chép token/cookie từ Production để vượt bước đăng nhập.
