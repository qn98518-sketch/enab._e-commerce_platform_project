# Bàn giao giao diện Seller Hub và Marketplace

Nhánh `ui/seller-hub-marketplace` cập nhật giao diện trên nền `main` tại `2d0f708`. Bản demo dùng dữ liệu mẫu trên trình duyệt. Có thể thử các luồng bên dưới mà không cần tài khoản thật.

## Chạy bản demo

Dùng Node.js 24 và pnpm 12.25.1 theo [hướng dẫn cài đặt](README.md). Từ thư mục gốc của dự án, chạy lần lượt các lệnh sau.

```sh
git fetch origin
git switch ui/seller-hub-marketplace
pnpm install --frozen-lockfile
pnpm dev
```

Nếu cổng 3000 đang bận, dùng địa chỉ do terminal hiển thị. Mở cửa sổ riêng tư để thử từ đầu với tùy chọn mặc định.

## Marketplace

Mở [trang chủ](http://localhost:3000/). Bản cập nhật giữ nhận diện hiện tại và đưa các thao tác trợ năng thường dùng ra ngay phía trên banner.

| Vị trí | Thao tác và kết quả mong đợi |
| --- | --- |
| Thanh **Trợ năng** | Dùng nút − và + để đổi cỡ chữ qua các mức 100%, 125%, 150% và 200%. Bật **Tương phản cao** để xem chữ và đường viền đậm hơn. |
| **Tùy chỉnh** | Bật **Giãn chữ, giãn dòng và mở rộng thẻ sản phẩm**. Mở [danh sách sản phẩm](http://localhost:3000/products) để xem thay đổi về bố cục. Tải lại trang để kiểm tra lựa chọn đã lưu. |
| **Đặt lại mặc định** | Đưa cỡ chữ về 100% và tắt các tùy chọn trợ năng trong bảng. Chọn **Hoàn tất** để đóng bảng. |
| Banner **Từ đôi tay người thợ** | Banner tự chuyển ảnh sau mỗi 5 giây, tạm dừng khi rê chuột hoặc đặt tiêu điểm vào banner. Khi bật giảm chuyển động trên thiết bị hoặc trong mục trợ năng, ảnh không tự chuyển. Có thể dùng nút điều hướng, phím mũi tên hoặc vuốt để đổi ảnh. **Xem sản phẩm** mở danh sách sản phẩm có người khuyết tật tham gia sản xuất. |
| Ba lối vào dưới banner | Mỗi thẻ có biểu tượng và mô tả cho sản phẩm hòa nhập, câu chuyện người làm nghề hoặc mua hàng doanh nghiệp. |
| Thẻ sản phẩm | Thẻ rộng hơn khoảng 5–7 px ở bố cục nhiều cột mặc định. Tên sản phẩm và giá tăng 2 px ở cỡ chữ 100%. Nút yêu thích có vùng bấm lớn hơn. Trình đọc màn hình có thể đọc tên sản phẩm cùng nút **Mua ngay** để phân biệt các nút trên cùng trang. |

## Chi tiết sản phẩm

- [Túi xách Nhà Mây](http://localhost:3000/product/1) minh họa bố cục ảnh 45% và thông tin 55% trên màn hình rộng. Trên điện thoại, ảnh nằm phía trên thông tin mua hàng. Chọn ảnh thu nhỏ để xem toàn cảnh hoặc cận cảnh, rồi mở **Phóng to ảnh** và thử các mức 100–300%. Mỗi mã hàng hiện có một ảnh gốc. Ảnh đại diện gian hàng dùng chữ cái đầu của tên.
- [Tai nghe có phân loại](http://localhost:3000/product/29) có thêm ảnh của từng màu. Chọn màu để chuyển sang đúng mã hàng. Màu đen hết hàng nên cả hai nút mua đều bị khóa. Với màu kem, thử chọn số lượng 2 và kiểm tra số lượng khi vào giỏ hoặc thanh toán.
- Bốn tab gồm **Mô tả sản phẩm**, **Thông số sản phẩm**, **Vận chuyển & đổi trả** và **Thông tin xác minh**. Dùng phím mũi tên trái/phải để đổi tab. Mã sản phẩm nằm trong phần thông số.
- Nhãn **NKT sản xuất** áp dụng theo từng mã hàng. Nhãn **NKT làm chủ** và **Vì NKT** cần có gian hàng đã xác minh và hồ sơ tương ứng. So sánh [Nhà Mây](http://localhost:3000/product/1) với [Góc Sống](http://localhost:3000/product/2). Kiểm tra **Xem gian hàng** và **Nhắn tin** trong khối thông tin người bán.
- Đánh giá từ đơn hàng được lưu trên thiết bị. Khi chưa có đánh giá trên thiết bị, điểm mẫu của danh mục được ghi rõ là minh họa nếu có. Phần đề xuất ưu tiên cùng danh mục, bỏ qua hàng hết và các màu khác của cùng sản phẩm.

## Seller Hub

Mở [Seller Hub](http://localhost:3000/seller) và chọn **Mở tài khoản mẫu Nhà Mây**. Nếu đã đăng nhập bằng tài khoản mẫu này, trang tổng quan sẽ hiện ngay.

- Giao diện quản lý bám theo mẫu `enab_Seller_Hub_UI_V1.3.html`. Thanh bên nhóm các chức năng theo công việc. Trên điện thoại, chọn **Menu** để mở điều hướng.
- Trang tổng quan hiển thị lời chào, việc cần xử lý, bốn chỉ số và biểu đồ giá trị tối đa bảy đơn gần nhất. Biểu đồ gồm mọi trạng thái đơn. Chỉ số **Giá trị đơn hoàn tất** chỉ tính đơn đã hoàn tất.
- Chọn **Xử lý đơn hàng**, **Sản phẩm** hoặc **Xem gian hàng** để kiểm tra các luồng hiện có. Nút **Trợ năng** trên thanh đầu trang mở cùng bảng tùy chỉnh với Marketplace.
- Khách chưa đăng nhập vẫn thấy trang giới thiệu và đăng ký. Tìm kiếm toàn Seller Hub, lọc báo cáo theo kỳ, đánh giá và trang vận chuyển riêng trong mẫu chưa được triển khai ở đợt này.

## Kiểm tra và phạm vi

Bản dựng production và kiểm tra TypeScript đã đạt. Đã thử bố cục từ 320 đến 1440 px, kể cả cỡ chữ 200%. Kiểm tra tự động bằng axe trên trang chủ, danh sách sản phẩm và tổng quan Nhà Mây không phát hiện lỗi trong các quy tắc đã chạy. Vẫn cần thử với người dùng khuyết tật và trình đọc màn hình thực tế trước khi kết luận về khả năng tiếp cận.

Khi rà soát, hãy thử dùng Tab, Shift+Tab và Enter để đổi cỡ chữ, mở bảng trợ năng và chọn sản phẩm. Kiểm tra xem có thể nhận ra vị trí con trỏ bàn phím và đọc hết nội dung trên màn hình hẹp hay không.

## Mã nguồn

- [Marketplace và tùy chọn trợ năng](apps/web/features/marketplace/Marketplace.tsx), [thẻ khám phá](apps/web/features/discovery/Discovery.tsx), [CSS chung](apps/web/styles/styles.css)
- [Điểm vào Seller Hub](apps/web/features/seller/SellerEntry.tsx), [trang quản lý](apps/web/features/seller/Seller.tsx), [CSS Seller Hub](apps/web/features/seller/seller.css)
