# Admin tích hợp trên Cuog

## R00 — nền aa61644

Truy cập /admin bằng tài khoản có quyền. Dùng /admin?section=taxonomy hoặc /admin?section=reviews để đối chiếu phản hồi của BA. /admin/portal#orders chuyển sang /admin?section=orders trong bản phát hành. Riêng máy chủ phát triển ở cổng 4310 và bản demo ở 4320 giữ luồng thử bằng mã. Không gửi mã thử đến Supabase.

Đã lấy các phần Admin và phụ thuộc trực tiếp từ main, gồm các hợp đồng dùng chung, quyền, kênh B2B, CMS, Academy, Community, giao diện duyệt Seller, điều hướng và proxy. Không áp dụng toàn bộ bản phát hành vào Cuog. Phải kiểm tra lại xung đột khi ghép với main. Không chạy migration trên Supabase. Các ghi chú phát hành và kiểm thử đám mây của nhóm trong thư mục này mô tả bản gốc.

Tab Tích hợp trong [ma trận](outputs/R00-aa61644/Admin-integrated.xlsx) dùng mã ADM để ghép TRACEABILITY.md. Ba tab cũ giữ kết quả demo. Không dùng 57 chênh lệch của demo làm số lỗi của bản tích hợp. Bản tích hợp có 150 màn, trong đó 8 màn thử, 1 trang tra cứu 59 luồng kèm đồng hồ. Tra cứu được luồng chưa chứng minh giao nhận từ đầu đến cuối.

Đã kiểm tra bản tích hợp bằng test:admin, test:admin:postgres với PGlite 0.3.14 tách khỏi dự án, TypeScript, build web và admin-cuong-ui.mjs dùng Edge với API và phiên giả. Không dùng tài khoản thật. Nghiệm thu theo quyền, RLS và nghiệp vụ thật vẫn chờ kiểm tra.
