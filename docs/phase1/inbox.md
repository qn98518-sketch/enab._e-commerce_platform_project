> **Cập nhật20/12/2026:** Production5c đã có Seller/COD thủ công và outbox in-app cho event mới. Xem manual-fulfilment.md và báo cáo release20/12; các dòng “chưa nối Seller/outbox” bên dưới là trạng thái lịch sử. Source mới đã UAT đọc bằng hai account thật; tài chính manual kiểm rollback, không commit tiền mẫu.

**Cập nhật hiện hành 22/12/2026:** inbox API/Supabase thật tiếp tục dùng; list/header chat có peer avatar từ bf9c070, hiện nằm trong release c252e9b. Không khôi phục hội thoại dummy/local. Xem [snapshot](../handover/CURRENT_STATE.md) và [receipt](../handover/releases/2026-12-22-bf9c070/verification.md).

# Tin nhắn và thông báo lưu Supabase

Phạm vi: hai màn `/messages` và `/messages?tab=notifications`. Không còn dùng `chatInitial`, `notices`, `enab-inbox-v1` hoặc localStorage để lưu nội dung/trạng thái đọc. Không import các hội thoại cũ trên thiết bị vì chúng là dữ liệu giả.

Luồng: browser → same-origin BFF `/api/backend/inbox/*` → NestJS (Supabase Auth + hạn phiên hiện hành) → PostgreSQL Supabase schema `enab`. Không mở schema riêng tư cho anon/authenticated. Không thêm DB local hoặc Socket.IO server tồn tại lâu trên Vercel. UI cập nhật mỗi 10 giây khi tab hiển thị và khi quay lại cửa sổ; gửi/đọc xong tải lại ngay.

Trạng thái cloud: migration `20261218184315_enab_inbox_features` đã áp dụng và kiểm thử service/database thật đạt, fixtures rollback hoàn toàn. Trạng thái phát hành phải đối chiếu commit/deployment và báo cáo kiểm thử sau deploy. Các bước migration dưới đây dùng cho môi trường mới hoặc đối chiếu, không phải yêu cầu chạy lại trên project hiện hữu.

## Migration trước khi phát hành

1. Kiểm tra đúng project `qkafgpdhtqqwduoyojcx`, sao lưu theo quy trình vận hành, xem SQL `enab_GD1_v2.1/inbox_features.sql`.
2. Chạy file bằng schema owner qua Supabase SQL Editor/connector, hoặc `pnpm --filter @enab/api db:inbox` nếu DATABASE_ADMIN_URL đã được nhập an toàn. Không dùng runtime role để tự cấp quyền. Không đưa credential vào chat/Git/log.
3. File bổ sung cột thứ tự/đọc và index vào ba bảng hiện có; backfill giữ nội dung tin cũ, không seed. Cấp SELECT/INSERT và UPDATE đúng cột cho role server `enab_app`; không cấp quyền browser. Không thay Auth, SMTP, Vercel protection hoặc dữ liệu catalog.
4. Chạy `pnpm --filter @enab/api test:inbox`. Kiểm thử cloud có chủ đích: `tsx scripts/inbox-cloud.test.ts` từ apps/api. Script dùng business accounts đang có, fixtures trong một transaction luôn ROLLBACK, không tạo Auth account hay gửi thư, không commit tin kiểm thử tới người dùng. Nếu không có buyer độc lập hoặc tài khoản thứ ba thì báo đúng giới hạn, không tạo demo để lấp.
5. Build API và web, chạy browser security scan. Deploy API test trước, web test sau chỉ khi được giao deploy. Kiểm alias/commit, BFF hoạt động và API trực tiếp vẫn được bảo vệ. Không promote frontend production ngầm.

Rollback ứng dụng: quay lại deployment cũ; giữ schema bổ sung để tránh mất lịch sử mới. Không DROP cột hoặc xóa message/notification để rollback. Migration là additive, không được chạy toàn bộ installer 2.1 thay cho extension này.

## Quyền và bảo toàn dữ liệu

- Buyer chỉ xem/gửi trong hội thoại của mình. Chủ shop và nhân viên có `inbox.reply` còn hiệu lực trên đúng shop được dùng hộp thư chung của shop. Admin/catalog reviewer không mặc nhiên được đọc chat.
- Không nhận buyerId/senderId/recipientId từ form. UUID, nội dung tối đa 1.200 ký tự, phân trang và read cursor được validate server bằng Zod strict.
- Mã clientKey duy nhất theo người gửi: cùng mã/cùng nội dung trả kết quả cũ; đổi nội dung/phòng với cùng mã trả 409. Tin nhắn + thông báo ghi cùng transaction; lỗi bất kỳ phải rollback. Giới hạn 30 tin/phút/tài khoản.
- Thứ tự tin được cấp trong lock của hội thoại, không dựa vào giờ thiết bị. Mốc đọc chỉ tiến lên và không vượt sequence hiện có. Hộp thư shop dùng mốc đọc chung của nhóm hỗ trợ; thông báo vẫn thuộc từng tài khoản.
- Thông báo mới chỉ phát sinh từ sự kiện thật. Tin nhắn tạo in-app notification cho bên nhận hợp lệ, tôn trọng tùy chọn `messages/in_app`. Không giả tạo thông báo đơn hàng/Academy để lấp danh sách; các nghiệp vụ chưa có backend phát sự kiện sẽ chưa tạo thông báo.
- Không gửi email tin nhắn trong phiên bản này; phần tùy chọn chỉ có in-app cho messages. Bốn tùy chọn orders/marketing hiện hữu vẫn tương thích.
- 401 yêu cầu đăng nhập lại; 403/404 bỏ nội dung không còn được truy cập; 503 giữ draft cho cùng danh tính và cho thử lại. Đổi tài khoản unmount toàn bộ state tin nhắn. Không cache private response/service worker; snapshot UI chỉ ở RAM của tab, theo account, tối đa 20 mục/30s, xóa khi đổi phiên và revalidate với API.

## API

Tất cả endpoint cần Bearer token thật, no-store; BFF chỉ allowlist method/path cụ thể.

| Method/path sau `/inbox` | Mục đích |
| --- | --- |
| GET /conversations?limit=50&offset=0 | Hội thoại theo quyền, tên thật, tin cuối và số chưa đọc |
| POST /conversations | Mở/lấy lại hội thoại theo shopId, skuId/orderId tùy chọn và đã kiểm scope |
| GET /conversations/:id/messages?before=sequence | Lịch sử 50 tin, cursor để tải tin cũ |
| POST /conversations/:id/messages | Gửi body/clientKey, chống trùng |
| PATCH /conversations/:id/read | Đọc qua throughSequence trong snapshot đã tải |
| GET /notifications?limit=50&offset=0 | Danh sách cá nhân + tổng chưa đọc + snapshot through |
| PATCH /notifications/:id/read | Đọc một thông báo của mình |
| PATCH /notifications/read | Đọc tất cả đến through; không đọc hộ tài khoản khác |

## UAT

Kiểm hai tài khoản thật do người dùng chọn: buyer mở từ sản phẩm đúng shop, gửi, tải lại/trình duyệt khác vẫn thấy, seller/nhân viên được quyền trả lời, cập nhật chưa đọc, đọc một/tất cả, tắt thông báo, tab ẩn/quay lại, mạng chậm/lỗi/thử gửi lại, nội dung XSS hiển thị dạng chữ, mobile/keyboard/zoom 200%. Dùng tài khoản thứ ba kiểm IDOR conversation/notification và thu hồi quyền support khi đang mở. Không coi mock/unit tests là chứng minh đã pass cloud UAT.

## Production UAT và UX 19/12/2026

Hai context thật trên domain chính thức đã gửi/nhận/reload đúng chat 57e00bca-e847-499e-b5ed-cc2670f21994, 2 tin UAT, hai read cursor=2, notification read_at có cả hai. Truy cập chat khác trả404/0 bubble. Xem báo cáo Production UX để biết sai lệch chọn nhầm notification cũ trong thao tác QA, không xóa lịch sử.

Inbox defer catalog không liên quan, gộp auth check đồng thời, skeleton, abort request cũ, backoff 10–60s/pause hidden; hiển thị sau POST đã commit và chuyển notice trước mark-read. Warm return thực110ms; auth/me383–523ms, threads373ms, history422ms là mẫu quan sát, không SLA/load test. Polling vẫn có thể mất tới chu kỳ10s để nhận tin mới khi không đổi focus. Runtime arn1 + Transaction Pooler6543; xem báo cáo để rollback an toàn.
