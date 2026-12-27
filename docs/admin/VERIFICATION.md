# Admin runtime verification — 25/12/2026

[Biên bản áp migration và quyền](DATABASE_APPLIED.md). Supabase `qkafgpdhtqqwduoyojcx`; các test nghiệp vụ dưới đây dùng đúng role runtime `enab_app`, không dùng owner để giả quyền người dùng.

## Kết quả

- Admin unit/BFF: 58/58 ca đạt, có hai ca mới về chứng nhận đã cấp/đã thu hồi.
- API build và TypeScript check đạt sau sửa chứng nhận. Web không đổi trong lượt áp DB này; kết quả build/QA fixture trước đó nằm ở IMPLEMENTATION.md.
- 71 projection `LIMIT 0` runtime đạt, không còn bảng chờ migration; không suy từ bước này ra RLS dữ liệu đúng hoàn toàn.
- `admin-domain-cloud.test.ts --run`: 9 nhóm đạt lúc 2026-12-25T08:10:41.895Z.
- `admin-b2b-cloud.test.ts --run`: 3 nhóm đạt lúc 2026-12-25T08:06:07.235Z.
- Mọi dữ liệu nghiệp vụ thử nằm trong outer transaction ROLLBACK. Truy vấn sau rollback xác nhận không còn ID fixture. Không tạo account, thêm role ngoài phê duyệt, giả payout verified, bật provider hoặc lưu chính sách/ngưỡng thử.

## Phạm vi đã kiểm trên DB thật

- Actual enab_app connection and approved domain roles verified
- Category draft/attributes, stale revision, cycle and unauthorized writes checked
- CMS create/replay/independent review/publication/immutability/hide and preview isolation checked
- Story consent requires its subject, withdrawal revokes repeat consents and immediately removes public visibility
- Academy independently approves and atomically publishes lessons; ordinary enrollment/progress and certificate eligibility/replay checked
- Workshop capacity counts other learners despite RLS and does not require resource UPDATE permission
- Community public-parent comments work without UPDATE; private resolved requests stay isolated and video start remains disabled
- B2B thresholds remain draft until independent review; policy permissions checked without activating an operational policy
- All test content, learning resources, categories and community records are absent after ROLLBACK
- Shop owner cannot review own Gates; four independent Gates and stale revisions checked; draft policy blocks Pilot
- Pilot remains blocked without a real verified payout account even after policy review and four Gates
- All B2B fixtures absent after outer rollback; no roles/accounts/bank details created

## Lỗi và điều chỉnh

Academy cấp chứng nhận với request key mới bị unique conflict vì chỉ kiểm idempotency theo key, chưa đọc chứng nhận đã cấp theo enrollment. Đã giữ khóa enrollment, trả bản issued hiện có, không ghi/audit lại; bản revoked trả conflict để đi quy trình cấp lại riêng. Test thật đã qua cả lần cấp đầu, lần gửi lại mới và hoàn thành học liệu; unit negative xác nhận không tự cấp lại bản thu hồi.

Course và các unit đã duyệt được công bố trong một transaction dưới khóa course → unit; khóa cây danh mục trước đổi parent tránh hai lệnh tạo vòng. Các sửa này không đòi schema hoặc mở thêm quyền.

Harness Community ban đầu gọi approve cho phiếu mentor_request; workflow đúng là assign → resolve. Đã sửa harness theo workflow, kiểm chặn approve sai trạng thái và giữ riêng tư phiếu đã resolve. Không sửa production workflow để chiều theo test sai.

## Giới hạn — chưa nghiệm thu

- Hai báo cáo có skip B2B khác nhau: report tổng hợp chưa bao phủ Gate; report B2B riêng đã kiểm Gate/policy/prerequisite. Phần vẫn thiếu là nhánh dương tính Pilot/Offer/RFQ/quote/order/hold/cancel do shop QA chưa có payout account verified thật.
- Chưa test concurrency nhiều kết nối, job expiry đã cài lịch, browser Auth/JWT hai tài khoản thật hoặc toàn bộ portal user mới.
- Còn 47 màn planned và các thao tác ghi chưa nối ở nhiều màn read-only; xem TRACEABILITY.md. Không coi các con số test/screen là 214 acceptance đạt.
- Không commit/push/deploy application Admin trong lượt này. Quyền mới chỉ có năm miền đã duyệt, hết hạn 01/01/2027 14:58 giờ Việt Nam. Không tự gia hạn.

## Tiếp tục

1. Hoàn tất các mục planned theo TRACEABILITY, ưu tiên workflow có tác động quyền/tiền và luồng nguồn; không đổi status chung để giả hoàn thành.
2. Chuẩn bị UAT browser với hai tài khoản QA và build local hiện tại; chỉ dùng phiên user tự đăng nhập.
3. Nhánh B2B thương mại cần thông tin nhận tiền thật và quy trình xác minh độc lập, hoặc môi trường test được duyệt riêng. Không tự ghi verified_at để vượt điều kiện.
4. Chỉ deploy khi có yêu cầu phát hành; trước đó kiểm các thay đổi có sẵn của commit 748b93f và CSS Seller Hub, không ghi đè/đưa file chẩn đoán ngoài phạm vi vào commit.
