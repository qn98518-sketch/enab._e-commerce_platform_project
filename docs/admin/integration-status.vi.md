# Admin tích hợp trên Cuog

## R00 — nền aa61644

Truy cập /admin bằng tài khoản có quyền. Dùng /admin?section=taxonomy hoặc /admin?section=reviews để đối chiếu phản hồi của BA. /admin/portal#orders chuyển sang /admin?section=orders trong bản phát hành. Riêng máy chủ phát triển ở cổng 4310 và bản demo ở 4320 giữ luồng thử bằng mã. Không gửi mã thử đến Supabase.

Đã lấy các phần Admin và phụ thuộc trực tiếp từ main, gồm các hợp đồng dùng chung, quyền, kênh B2B, CMS, Academy, Community, giao diện duyệt Seller, điều hướng và proxy. Không áp dụng toàn bộ bản phát hành vào Cuog. Phải kiểm tra lại xung đột khi ghép với main. Không chạy migration trên Supabase. Các ghi chú phát hành và kiểm thử đám mây của nhóm trong thư mục này mô tả bản gốc.

Tab Tích hợp trong [ma trận](outputs/R00-aa61644/Admin-integrated.xlsx) dùng mã ADM để ghép TRACEABILITY.md. Ba tab cũ giữ kết quả demo. Không dùng 57 chênh lệch của demo làm số lỗi của bản tích hợp. Bản tích hợp có 150 màn, trong đó 8 màn thử, 1 trang tra cứu 59 luồng kèm đồng hồ. Tra cứu được luồng chưa chứng minh giao nhận từ đầu đến cuối.

Đã kiểm tra bản tích hợp bằng test:admin, test:admin:postgres với PGlite 0.3.14 tách khỏi dự án, TypeScript, build web và admin-cuong-ui.mjs dùng Edge với API và phiên giả. Không dùng tài khoản thật. Nghiệm thu theo quyền, RLS và nghiệp vụ thật vẫn chờ kiểm tra.

## Bàn giao R15

Đã tích hợp main `aa61644` vào Cuog trên nền `07465cb`. Đã xử lý 18 xung đột, giữ Marketplace từ main và các thay đổi quản trị đã kiểm tra từ Cuog. Không cần lặp lại thao tác chọn tệp của lần ghép thử.

### Kiểm tra trước khi nhận nhánh

1. Chạy `git fetch origin` rồi `git merge-base --is-ancestor origin/main origin/Cuog`. Trong PowerShell, `$LASTEXITCODE` bằng 0 nghĩa là Cuog đã chứa toàn bộ lịch sử main hiện tại.
2. Nếu đúng, mở pull request từ Cuog vào main và kiểm tra kết quả CI theo quy trình nhóm. Nếu main có thêm commit, chạy `git merge-tree --write-tree origin/main origin/Cuog` để kiểm tra lại xung đột trước khi nhận.
3. Các kết quả ghép thử ở cuối tài liệu và trong ma trận là bằng chứng của đợt R15 trước khi tích hợp. Không dùng các mã commit cũ để ghi đè tệp mới.

### Giới hạn nghiệm thu

- R02–08 kiểm tra trình bày quy tắc danh mục, ẩn Màn liên quan, quyền, so sánh hồ sơ, sửa danh mục, B2B, thời hạn và chênh lệch thanh toán. Kiểm tra lại dữ liệu thực theo từng vai trò.
- R09 xem trước văn bản nháp và ảnh đã lưu. Kiểm tra bản công khai theo lịch và từng kênh riêng.
- R10 chặn khóa đội còn lịch ở phía nhân viên. Người dùng không cần quyền đọc hồ sơ đội. Cần thử hai giao dịch tranh suất cuối trên PostgreSQL.
- R11–13 kiểm tra ngưỡng điểm, phiên bản quyền Community và số chủ thể trong báo cáo mới sau khi rút đồng thuận. Báo cáo cũ là ảnh chụp tại thời điểm tổng hợp.
- R14 có 59 hướng dẫn tra cứu. Cần đối chiếu từng luồng ở cả nguồn và đích, kể cả lỗi và thử lại. Nhật ký kiểm tra cục bộ không thay thế xác nhận của BA.
- Cả 214 mã vẫn chờ UAT. Khi nghiệm thu ghi vai trò, dữ liệu thử, bước thực hiện, kết quả, bằng chứng và mã commit. Không ghi token, khóa hoặc thông tin cá nhân vào ma trận.

### Kết quả chạy cục bộ

| Kiểm tra | Cuog 9b70e0b | Bản ghép thử |
|---|---|---|
| test:admin | 84/84 | 84/84 |
| TypeScript API và web | Đạt | Đạt |
| Build web và rà soát dấu hiệu lộ khóa | 49 tệp trình duyệt | 77 tệp trình duyệt |
| Edge, phiên và API giả lập | 44/44 | 44/44 |
| admin:demo:test, PostgreSQL 17 dùng một lần | 11 nhóm, 162 màn | 11 nhóm, 162 màn |
| test:admin:postgres, PGlite | Đạt | Chưa chạy riêng |

Các con số 162 màn demo, 150 màn tích hợp và 214 yêu cầu có phạm vi khác nhau. Không cộng các số này để báo cáo tiến độ.
