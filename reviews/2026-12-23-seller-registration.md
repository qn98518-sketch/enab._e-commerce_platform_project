# Hoàn thiện đăng ký người bán theo chủ thể

Mã đã hoàn thành và qua QA local trên `codex/test-merge-minh-quan`. User đã yêu cầu commit/push/deploy ngày 23/12. Baseline trước phát hành: `e270161deb366d7953b8d0376a72213b67b77829`, deployment `dpl_6L66c63qGZEvZB96vSKR9UoVUspv`. Receipt với ID và kiểm tra sau deploy nằm tại `../tools/seller-registration/release/`. Không tạo migration, bảng, grant hoặc nội dung chính sách chính thức.

## Đối chiếu ảnh yêu cầu

| Yêu cầu | Kết quả thực hiện | Kiểm chứng |
|---|---|---|
| Điều kiện, quyền lợi, trách nhiệm, phí/chính sách và checklist | `/sell` cho khách đọc trước login; nội dung A/B/C, chính sách công bố có phiên bản, link hỗ trợ. Không tự công bố mức phí hoặc chính sách mẫu. Thu gọn phần giới thiệu khi đang khai để dễ dùng trên mobile | Guest browser; không có request tạo hồ sơ/ticket tự động |
| Điều hướng theo trạng thái | Draft tiếp tục; pending/appealed theo dõi; needs_info bổ sung; rejected sửa/gửi lại hoặc khiếu nại gốc; approved mở đúng shop. Có CTA đăng chủ thể khác | Unit CTA + browser draft/pending/needs_info/approved + Supabase shop routing |
| Khảo sát phân nhánh thật | Bốn bước, câu hỏi A/B/C riêng, lưu nháp/editorStep/revision và mở lại từ URL chứa UUID/bước. Backend chuẩn hóa dữ liệu ẩn | Contract tests + browser chuyển B → C trên cùng draft và reload |
| Cá nhân/liên hệ | Họ tên, DOB, điện thoại, email, địa chỉ; prefill từ account/default address; cho sửa; validate khi chuyển bước và gửi API. B/C không thu DOB | Validation tests, browser prefill/required DOB, Supabase private persistence |
| Sản phẩm/kinh nghiệm | Lấy ngành đang active từ Supabase; chọn nhiều ngành; hỏi kênh chỉ khi đã từng bán; xóa dữ liệu ẩn khi bỏ lựa chọn | Unit + browser save/reload/hide/show |
| Chống trùng và race | Quy tắc định danh được user chốt; actor/subject transaction locks, retry key, revision, generic foreign-approved conflict, mở lại hồ sơ cùng tài khoản | Unit + Supabase hai connection tranh lock, repeated request/new key, nhiều tổ chức |

Quy tắc chi tiết và điểm sửa mã nằm trong [seller-registration.md](../docs/phase1/seller-registration.md).

## Kết quả kiểm thử cuối

- `pnpm --filter @enab/api test:workspace`: **25/25 đạt**, gồm 12 test seller-registration mới và các hồi quy scope/proxy/workspace sẵn có.
- `pnpm --filter @enab/api exec tsx --tsconfig ../web/tsconfig.json --test ../web/lib/auth/account-return.test.ts`: **3/3 đạt**.
- `pnpm --filter @enab/api check`: đạt.
- `pnpm --filter web build`: đạt TypeScript/production build; kiểm **28 browser assets** theo credential marker scanner hiện có.
- `pnpm --filter @enab/api test:seller-registration:cloud`: **20 kiểm tra đạt** trên hosted Supabase `qkafgpdhtqqwduoyojcx`. Test bằng runtime và hai connection, outer transaction **ROLLBACK**; kiểm fixture không còn lưu. Không tạo Auth user, không gửi email/outbox hay giữ shop/grant thử.
- `node scripts/seller-registration-ui.mjs`: **13 nhóm kiểm tra đạt** trên production build local cổng3021; Auth/API giả lập cô lập; chặn browser Supabase và không forward API writes. Không có pageerror hoặc request API chưa mock. Kiểm viewport desktop1440, mobile390/320 và tăng cỡ chữ root200%, không thấy tràn ngang.
- Đã xem trực tiếp ảnh desktop review và mobile form cuối. Phần giới thiệu đã thu gọn khi khai hồ sơ, các control không chồng lấn.

Artifacts ngoài repo: `C:/Users/Admin/Downloads/enab/tools/seller-registration/` gồm `ui-result.json`, `cloud-result.json`, `desktop-review.png`, `mobile-form.png`. `failure.png` nếu còn là ảnh chẩn đoán từ lượt harness trước, không phải kết quả cuối. Receipt cloud được ghi lại từ output đã quan sát, không chứa credential.

## Các lỗi đã xử lý trong lượt này

- Tranh advisory lock từng thành503 chung: chuyển riêng lock-timeout thành409 có hướng dẫn giữ nội dung/thử lại; xác nhận bằng hai connection thật.
- Bản nháp chuẩn có thể bị bản nháp trùng lịch sử chặn ngược: canonical ordering gồm chính hồ sơ đang sửa; không xóa lịch sử.
- Chặn tài liệu authority/priority không thuộc chủ thể/đề nghị ngay tại API; UI chỉ hiển thị loại phù hợp.
- Form giữ dữ liệu khi503 hoặc409; người dùng tự chọn tải bản mới thay vì tự ghi đè nội dung đang gõ.
- Thông tin định danh mới nằm trong binding của bằng chứng, trong khi câu trả lời kinh nghiệm/sản phẩm không làm mất hiệu lực bằng chứng danh tính.
- Tách bootstrap onboarding khỏi sản phẩm/tài chính và reviewer workspace; giữ quyền truy cập và kiểm tra reviewer độc lập.
- Giới thiệu dài đẩy form xuống sâu trên mobile: chuyển thành phần mở rộng khi đã bắt đầu/mở lại hồ sơ.

## Giới hạn và phát hành

Chưa UAT gửi hồ sơ/bằng chứng thật có đăng nhập trên domain Production trong bộ QA tính năng này; user chưa yêu cầu tạo hồ sơ/bằng chứng thật để kiểm thử. Kiểm tra sau phát hành được ghi tách riêng trong release receipt. Browser QA là dữ liệu synthetic; Supabase test là transaction rollback, không phải một lần đăng ký bán thực tế đã lưu. Không chứng nhận audit bảo mật toàn hệ thống, WCAG đầy đủ, tải cao hoặc SMTP từ các kiểm thử này.

Không chạy lại broad `workspace-cloud.test.ts` trong lượt này; fixture của suite đó đã được bổ sung dữ liệu/authority để tương thích quy tắc submit mới. Focused cloud suite20 kiểm tra là bằng chứng DB đã chạy.

Các docs/harness bàn giao và điều tra Auth cũ đã có thay đổi local trước lượt này, được giữ nguyên. Không khẳng định toàn bộ working tree chỉ gồm tính năng seller. Quy trình commit/push/deploy đã được user yêu cầu: rà diff, chọn đúng phạm vi, build/release web+API cùng revision; không cần migration/grant. Chưa bật thêm bảo vệ hay tắt bảo vệ dịch vụ nào trong lượt này.
