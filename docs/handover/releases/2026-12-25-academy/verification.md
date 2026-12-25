# Academy trên Production · 25/12/2026

[Trang học](https://enab-e-commerce-platform.vercel.app/academy) · [Biên bản kiểm thử](production-verification.json) · [Đối chiếu yêu cầu](../../../academy/TRACEABILITY.md)

| Hạng mục | Đã xác nhận |
| --- | --- |
| Mã ứng dụng | `96f493e24f5279619e1cc3a8309c0f31f969b2e3` từ `codex/test-merge-minh-quan` |
| Vercel | [Deployment Production](https://vercel.com/hms-343f/enab-e-commerce-platform/CUh3bsN1bn2tDX44yDWnZyeaUmtr) `dpl_CUh3bsN1bn2tDX44yDWnZyeaUmtr` READY, cả hai tên miền đã trỏ đúng bản |
| Bản ứng dụng liền trước | `748b93f` trên `dpl_FKLQTVNXxeN4uh5WpyaJBJe1rWEp`. Khôi phục bản ứng dụng không hoàn tác dữ liệu Supabase. |
| Dữ liệu | Hệ thống enab, 2 khóa, 4 chương, 37 bài video. Khóa cơ bản có 24 bài, nâng cao có 13 bài. |
| Phạm vi | Giao diện học viên, API và hợp đồng dữ liệu Academy. Admin Portal V1.3 đầy đủ và các thay đổi giao diện Seller Hub đang làm dở nằm ngoài bản phát hành. |

## Các bước đã kiểm tra trên Chrome

1. Đăng nhập tài khoản kiểm thử enab, mở Academy và chọn **Khóa học cơ bản**. Trang chi tiết hiển thị đơn vị đào tạo, chương trình và cảnh báo thiếu phụ đề.
2. Chọn **Tham gia khóa học** một lần. Trang học mở bài `CB B1 - 1` với tiến độ 0%. Video Google Drive nhúng đã phát, thời lượng hiển thị 2 phút 45 giây.
3. Lưu một ghi chú riêng rồi chọn **Đánh dấu đã học**. Nút chuyển thành **Đã hoàn thành** và bị vô hiệu hóa.
4. Tải lại trang. Tiến độ vẫn là 1/24 bài bắt buộc (4%). Mở lại bài 1 từ mục lục và kiểm tra ghi chú vẫn còn.
5. Trong [Khóa học của tôi](https://enab-e-commerce-platform.vercel.app/academy?view=my), khóa cơ bản xuất hiện một lần. **Tiếp tục học** mở bài `CB B1 - 2`.

Tài khoản kiểm thử giữ một lượt ghi danh, một ghi chú riêng và một bài hoàn thành. Khi kiểm tra lại bằng cùng tài khoản, bắt đầu từ **Khóa học của tôi**.

## Kiểm thử và giới hạn

- Bản phát hành đã qua 16 kiểm thử Academy và proxy, 61 kiểm thử hồi quy, build 3 gói và quét 31 tài nguyên trình duyệt.
- Cả 5 nhóm HTTP trên Production đạt. Danh mục và đề cương công khai không trả URL video, đáp án hoặc định danh tài khoản. API riêng từ chối yêu cầu thiếu xác thực. Xem [kết quả Supabase và kiểm thử trước phát hành](../../../academy/VERIFICATION.md).
- Đã kiểm đếm đủ 37 bài qua API và thử phát bài đầu trong trình duyệt. Chưa kiểm tra phát từng video còn lại. enab lưu bài đã hoàn thành và ghi chú. Khung Drive không cung cấp thời điểm phát để tiếp tục theo giây.
- Bản chữ và phụ đề còn thiếu. Hai khóa này chưa cấp chứng nhận. Không chạy lại [migration, nhập hoặc công bố](../../../academy/DATABASE_APPLIED.md) để kiểm thử lại.
