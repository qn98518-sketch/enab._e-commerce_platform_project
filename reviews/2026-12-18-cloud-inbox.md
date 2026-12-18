# Tin nhắn / thông báo Supabase — trạng thái triển khai

Source: branch `codex/test-merge-minh-quan`, base commit `3ccf8d33d226efafc18c216e52e5eba39084b40f`. Báo cáo ghi nhận kết quả phát triển/kiểm thử trước bước commit, push và triển khai bản inbox; không phải bằng chứng đã deploy. Worktree cũ và hai báo cáo untracked của nó được giữ nguyên.

## Đã làm trong source

- Thay toàn bộ Inbox mẫu trong Portals bằng feature `Inbox.tsx` và API client. Không có fallback hội thoại/thông báo mẫu, không import lịch sử demo vào DB, không lưu nội dung/trạng thái đọc ở localStorage.
- Thêm contract Zod dùng chung và 8 endpoint cần Auth, đăng ký controller trong runtime hiện hành và BFF allowlist. Giữ nguyên Supabase Auth, giới hạn phiên và OIDC/protection.
- Buyer chỉ truy cập hội thoại của mình; chủ shop hoặc support có inbox.reply còn hiệu lực trên đúng shop được trả lời. Shop khác, role admin/catalog reviewer, sender/recipient từ browser không được mặc nhiên tin cậy.
- Gửi idempotent theo actor/clientKey; thay body/phòng với cùng key trả 409. Lock thứ tự tin và giới hạn 30 tin/phút/tài khoản. Message và notification cùng transaction.
- Lưu mốc đọc theo buyer/hộp thư shop và thông báo cá nhân. Đọc theo snapshot sequence, không nuốt tin mới đến sau. Danh sách phân trang, giữ draft khi dịch vụ lỗi, bỏ dữ liệu khi phiên/quyền thay đổi.
- In-app notification chỉ sinh từ tin thật, tuân thủ tùy chọn messages/in_app mới. Không tạo sự kiện đơn hàng/Academy giả. Không triển khai email tin nhắn hoặc worker mới.
- Tương thích Vercel serverless bằng polling 10 giây khi tab hiển thị và refresh khi focus. Không quảng bá là WebSocket/Supabase Realtime push.
- Khôi phục env local bị Git ignore từ cấu hình cloud sẵn có; API local vẫn nối Supabase, không có DB local. Không sao chép credential vào báo cáo hay tài liệu.

## Bằng chứng đã chạy

- Cài dependency theo lockfile bằng pnpm 12.25.1; không đổi pnpm-lock.yaml, không thêm dependency.
- Shared build, API typecheck/build, web typecheck và Next production build đạt.
- Browser bundle security scan: 28 assets đạt.
- 9 test API/contract/transaction inbox + 1 test BFF gồm 8 guest routes đạt; 7 test hồi quy Auth/session đạt. Đây là unit/contract tests, không thay thế cloud UAT.
- UI kiểm bằng browser headless mới, mock toàn bộ Auth/backend: guest gate; hai trạng thái trống; xóa lịch sử demo cũ; gửi lỗi giữ draft; retry giữ clientKey; gửi thành công tải từ API; mobile 390px; quay lại danh sách; zoom chữ 200%; không lỗi JavaScript. Không dùng session/cookie thật của Chrome và không gửi tin tới Supabase trong test UI.
- Kiểm tra trước migration: đúng ba bảng conversation/message/notification hiện hữu; thiếu sequence/read cursor và quyền runtime. DATABASE_ADMIN_URL không cấu hình; dùng connector Supabase để quản trị, không bổ sung credential admin vào local.
- Kiểm tra cloud readonly sau phục hồi env đạt: Auth/business readiness, runtime role hạn chế, schema riêng tư, email/stock không được sửa ngoài quyền. Đã sửa cách serialize CA trong env local để giữ nguyên chứng chỉ; TLS verification vẫn bật.
- Ban đầu connector Supabase chưa có trong phiên. Sau khi người dùng kết nối lại, đã dùng connector chính thức để áp dụng migration; không chạy SQL qua Chrome dashboard.
- Migration cloud `20261218184315_enab_inbox_features` áp dụng thành công trên project `qkafgpdhtqqwduoyojcx`. Runtime có SELECT/INSERT và UPDATE đúng cột; anon/authenticated vẫn không có quyền trên ba bảng.
- Kiểm thử **cloud thật bằng runtime role**, không mock DB, đạt: mở/lấy lại và danh sách hội thoại; lịch sử/cursor; gửi/phản hồi của chủ shop; retry idempotent; key khác nội dung bị từ chối; đọc hội thoại; thông báo cá nhân/đọc một/đọc tất cả; tắt messages/in_app; tin đến sau mốc đọc vẫn chưa đọc; tài khoản thứ ba không được đọc/gửi/đọc thông báo người khác. Mọi dữ liệu test luôn ROLLBACK; kiểm đếm sau test vẫn conversation=0, message=0, notification=0.
- Security advisor sau migration không có cảnh báo mới; còn cảnh báo trước đó về leaked-password protection đang tắt. Không đổi Auth settings hoặc gói dịch vụ trong công việc này.

## Trạng thái hiện tại / chưa nghiệm thu

**Đã áp dụng** `enab_GD1_v2.1/inbox_features.sql` lên Supabase bằng connector sau khi người dùng kết nối lại. Yêu cầu xác nhận riêng cho thao tác dashboard cũ không còn là bước cần thực hiện: không dùng UI để cấp quyền và không coi thời gian chờ là đồng ý.

`test:inbox:cloud` đã đạt với service code và Supabase thật; browser tests dùng mock network tách biệt. Chưa UAT hai tài khoản thật xuyên browser → Auth → BFF → API mới. Bản test Vercel vẫn là deployment trước thay đổi này; không ghi đã phát hành. Các thông báo đơn hàng/Academy chỉ xuất hiện sau khi nghiệp vụ thật phát sự kiện; các phần prototype đó chưa được nối DB trong thay đổi này.

## Bước tiếp theo khi được giao

1. Giữ source diff, đọc `docs/phase1/inbox.md`; không chạy lại installer/seed hoặc cấp thêm role cho người dùng. Migration đã có trong cloud history.
2. Nếu được giao chạy lại test cloud, dùng `pnpm --filter @enab/api test:inbox:cloud`; script giữ outer transaction luôn ROLLBACK, không tạo Auth account hoặc commit tin tới người dùng.
3. UAT hai tài khoản thật do người dùng chọn; kiểm thêm nhân viên support có quyền/thu hồi quyền, browser refresh và Auth/BFF thực. Mật khẩu/OTP do người dùng nhập; không lấy token/cookie từ Chrome.
4. Nếu người dùng yêu cầu, commit/push branch test và triển khai API/web test đúng thứ tự; kiểm alias, BFF, protection, không tự promote main/frontend production.
