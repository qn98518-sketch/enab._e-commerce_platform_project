# Academy — migration đã áp dụng

Supabase đích: `qkafgpdhtqqwduoyojcx`, schema `enab`.

Người dùng xác nhận: “Cho phép áp dụng migration Academy mới và kiểm thử kỹ trên Supabase. Cho mở video, ghi rõ chưa có bản chữ/phụ đề và bổ sung sau; có lỗi thì sửa luôn giúp tôi.”

## Migration

- File `supabase/migrations/20261225110000_academy_learning.sql`.
- SHA256 `6030e8e7fa1b0fe26b5b398b06293da5f2ee5106c594aa714f212292ac3c4f82`.
- Đã áp qua SQL Editor bằng gói `tools/academy/apply-learning.sql`, một transaction có guard version/history; quan sát kết quả **ACADEMY_LEARNING_APPLIED**.
- Trước đó schema/RLS/quyền đã qua preflight rollback. Không chạy lại migration hoặc sáu Admin migrations trước đó.
- Hai bảng learning state/quiz key có RLS, hàm chấm quiz hẹp và index sourceRef. Không cấp role nhân sự, quyền browser, hoặc đổi bảo vệ API.

## Kiểm thử runtime

`apps/api/scripts/academy-learning-cloud.test.ts --run` đạt6 nhóm, biên nhận `tools/academy/cloud-result.json`, lúc **2026-12-25T10:45:30.189Z**. Kết nối thật bằng role `enab_app`, dùng dịch vụ API và RLS; toàn bộ fixture trong outer transaction **ROLLBACK**.

1. Soạn–duyệt độc lập–xuất bản; outline public/người chưa ghi danh không lộ media hoặc danh tính nội bộ.
2. Notes/resume riêng tư, retry ghi một lần, chống stale overwrite/cross-account; Admin không đọc ghi chú của người khác, learner không đọc quiz key.
3. Chấm điểm máy chủ bằng key đã duyệt, retry không nhân submission, từ chối đổi đáp án/lấy ghi danh người khác; tiến độ và điều kiện chứng nhận đúng.
4. Workshop đầy đưa waitlist, link phòng chỉ cho đăng ký confirmed; chặn hủy của người khác và xóa link sau tự hủy.
5. Yêu cầu hỗ trợ retry một lần; danh sách cá nhân không lộ phiếu của tài khoản khác.
6. Kiểm tài nguyên UAT không còn sau rollback; notes/submissions/certificates/audit cũng rollback cùng transaction.

Đây không phải UAT bằng JWT thật trong trình duyệt. Nguồn37 video là dữ liệu nội dung thật được user yêu cầu, không nằm trong bộ fixture rollback; việc công bố có receipt riêng. Xem [VERIFICATION](VERIFICATION.md).

## Công bố nguồn được chấp thuận

Lượt rehearsal rollback đạt lúc11:00:07UTC; COMMIT nguồn thật lúc **2026-12-25T11:13:51.838Z**. Tổng44 published (2 khóa,4 chương,37 bài và1 đơn vị),37 link mở có `transcriptPending=true`, không transcript giả, chứng nhận nguồn tắt. Có reviewer độc lập và lịch sử theo quyết định rõ của chủ dự án, không cấp role mới. READ ONLY đối chiếu11:14:17UTC và HTTP/web khách dữ liệu thật sau đó đạt. Receipt `tools/academy/publish-receipt.json`, `publish-verification.json`, `http-published-result.json`, `guest-runtime-result.json`.

Ứng dụng đã lên [Production](../handover/releases/2026-12-25-academy/verification.md) sau khi công bố học liệu. Không cần nhập lại dữ liệu khi đổi branch.
