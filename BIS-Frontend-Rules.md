# enab. | Quy tắc thiết kế frontend

Tổng hợp từ `BIS.zip` cho thiết kế, lập trình và kiểm thử giao diện web, mobile và PWA. Các mã nguồn trong ngoặc dẫn tới tên tài liệu và số trang ở mục 10.

**Cách áp dụng.** Ưu tiên quy tắc riêng của thành phần trong đúng phạm vi của nó. Ví dụ, chữ trên nút Amber dùng Deep Ink, còn nhãn Inclusive dùng Charcoal. Các con số ghi “mục tiêu”, “đề xuất” hoặc “mẫu” cần kiểm tra trên giao diện thực tế. Mục 9 là checklist tổng hợp, không bổ sung tiêu chuẩn mới.

| Cần thiết kế | Xem mục |
|---|---|
| Nút, liên kết, trường nhập, thông báo | 1–3 |
| Trang danh mục, thẻ sản phẩm, ưu đãi, banner | 4–5 |
| Điều hướng, Seller Hub, Academy, Community, B2B | 3 và 6 |
| Nhãn xác minh, quyền công khai, đánh giá | 7 |
| Logo, tiêu đề dịch vụ, favicon, app icon | 8 |
| Kiểm tra trước phát hành và tra tệp gốc | 9–10 |

## 1. Màu sắc và trạng thái

*Nguồn C, tr. 1–6. Dùng sRGB cho tài sản hiển thị trên màn hình.*

### 1.1. Màu nền, chữ và điều khiển

| Tên | HEX | Cách dùng |
|---|---|---|
| Digital Teal | `#00574F` | Thương hiệu, nút hành động chính (CTA) mặc định |
| Teal Hover | `#004840` | Khi trỏ vào CTA chính |
| Teal Pressed | `#003B35` | Khi nhấn CTA chính |
| Opportunity Amber | `#FFB82E` | Điểm nhấn, ưu đãi đã xác minh, focus trên Teal tối |
| Pure White | `#FFFFFF` | Nền chính, chữ đảo màu trên nền tối |
| Deep Ink | `#102C2A` | Chữ chính và chữ trên nền Amber |
| Muted Ink | `#536864` | Chữ phụ, chữ của điều khiển vô hiệu trên Soft Canvas |
| Aqua Surface | `#E5F5F3` | Nền thương hiệu nhẹ |
| Soft Canvas | `#F5F8F7` | Nền phụ, không gian làm việc |
| Soft Divider | `#D8E5E1` | Đường phân cách trang trí, chỉ 1.30:1 trên trắng |
| Control Border | `#6D8580` | Viền cần thiết để nhận ra ô nhập trên nền sáng |

### 1.2. Phản hồi hệ thống

Luôn kết hợp màu với nội dung chữ và biểu tượng phù hợp. Giữ màu cảnh báo và lỗi cho đúng chức năng. Không thay Warning bằng Amber thương hiệu. Mục 7 quy định riêng màu điểm đánh giá và xác minh.

| Trạng thái | Chữ / biểu tượng | Nền | Tương phản | Ví dụ |
|---|---|---|---|---|
| Success | `#17613D` | `#E5F5EB` | 6.61:1 | Đã xác nhận đơn |
| Warning | `#9A5800` | `#FFF2D7` | 5.02:1 | Cần người dùng xử lý |
| Error | `#B42318` | `#FEECEB` | 5.76:1 | Thanh toán thất bại |
| Information | `#175CD3` | `#EAF1FF` | 5.28:1 | Cập nhật giao hàng |

### 1.3. Ma trận tương phản

BIS tham chiếu WCAG 2.2 AA. Chữ thường cần ít nhất **4.5:1**, chữ lớn và các thành phần phi văn bản có ý nghĩa thuộc phạm vi áp dụng cần **3:1**. Dùng tỷ lệ chưa làm tròn khi xét đạt. Ngoại lệ tương phản chữ của logo không áp dụng cho chữ chức năng.

| Màu phía trước | Nền theo thứ tự | Tỷ lệ tương ứng | Ứng dụng |
|---|---|---|---|
| White | Teal / Hover / Pressed | 8.48 / 10.49 / 12.52 | Chữ CTA chính |
| Amber | Teal / Pressed | 4.91 / 7.24 | Điểm nhấn, focus trên nền tối |
| Deep Ink | Amber / White / Soft Canvas | 8.58 / 14.83 / 13.88 | CTA nhấn mạnh, nội dung |
| Teal | Aqua | 7.55 | Chữ thương hiệu |
| Muted Ink | White / Aqua / Soft Canvas | 5.95 / 5.29 / 5.56 | Chữ phụ |
| Information | White / Soft Canvas / Aqua | 5.99 / 5.60 / 5.33 | Link, focus |
| Control Border | White / Soft Canvas / Aqua | 3.95 / 3.70 / 3.51 | Đạt cho viền, thiếu cho chữ thường |
| Amber | White | 1.73 | Chỉ trang trí hoặc artwork thương hiệu |

Không dùng chữ trắng trên nút Amber, chữ Amber trên trắng hoặc viền Amber đơn độc để nhận biết điều khiển trên trắng. Tách vòng focus khỏi điều khiển bằng khoảng hở và kiểm tra tương phản với mọi màu liền kề.

### 1.4. Tỷ trọng màu tham khảo

Loại ảnh sản phẩm khỏi phép tính. Hai tỷ lệ Amber đầu được suy ra từ phần còn lại của thanh màu trên trang 6. Đây là định hướng bố cục linh hoạt.

| Ngữ cảnh | Nền trung tính | Teal | Amber |
|---|---:|---:|---:|
| Marketplace / Buyer App | 70% | 23% | 7% |
| Seller Hub / B2B | 82% | 15% | 3% |
| Chiến dịch thương mại | 25% | 55% | 20% |
| Academy / Community | 65% | 25% | 10% |

## 2. Kiểu chữ và dữ liệu thương mại

*Nguồn C, tr. 7–10. Quy cách riêng của nhãn xác minh và logo ở mục 7–8.*

Dùng **Be Vietnam Pro** thống nhất trên sản phẩm, chiến dịch và truyền thông. Nạp các độ đậm thật 400, 500, 600, 700, 800. Tránh giả đậm, ép hẹp chữ thân bài và viết hoa cả đoạn. Căn trái nội dung. Noto Sans xuất hiện trong bản xem trước. Cần cài hoặc nạp Be Vietnam Pro riêng và kiểm tra lại độ rộng dòng với font thật.

| Kiểu | Desktop | Mobile | Chiều cao dòng | Độ đậm | Dùng cho |
|---|---:|---:|---:|---:|---|
| Display | 56px | 36px | 120% | 800 | Hero chiến dịch |
| H1 | 40px | 28px | 125% | 700 | Tiêu đề trang |
| H2 | 32px | 24px | 130% | 700 | Tiêu đề phần |
| H3 | 24px | 20px | 140% | 600 | Mục con |
| H4 | 20px | 18px | 140% | 600 | Tiêu đề thẻ |
| Body large | 18px | 18px | 155% | 400 | Giới thiệu, hướng dẫn |
| Body | 16px | 16px | 150% | 400 | Đọc, thông tin sản phẩm |
| UI label | 14px | 14px | 145% | 500 | Nhãn form, nút |
| Caption | 12px | 12px | 150% | 400 | Chỉ siêu dữ liệu |

- Trên web dùng `rem`. Với cỡ gốc 16px, Body là `1rem`, H1 desktop là `2.5rem`, H1 mobile là `1.75rem`. Không khóa chiều cao khối chữ.
- Trong bố cục thương mại, nhãn cần nhấn mạnh dùng semibold 600, giá dùng bold 700. Giữ nhãn UI thông thường theo bảng. Không dùng Caption cho số tiền hay thông tin giao dịch quan trọng.
- Hỗ trợ tiếng Việt đầy đủ dấu và tiếng Anh. Định dạng tiền, giá và ngày theo ngôn ngữ, vùng. Ưu tiên chữ số rộng bằng nhau (`tabular-nums`), nếu thiếu thì căn phải cột số.
- Cho phép phóng chữ 200% và tự xuống dòng. Kiểm tra khi người dùng đặt giãn dòng 1.5 lần cỡ chữ, khoảng cách đoạn 2 lần, giãn ký tự `0.12em` và giãn từ `0.16em`. Không cắt, đè hoặc làm mất nội dung.

## 3. Điều khiển, điều hướng và khả năng tiếp cận

*Nguồn C, tr. 3–5, 8–10 · E, tr. 12–13 · T, tr. 7–8 · G0, tr. 6, 11.*

- **Form và liên kết.** Giữ nhãn trường luôn nhìn thấy. Gạch chân liên kết văn bản. Dùng Control Border khi viền giúp nhận biết ô nhập. Tách rõ giá trị, đơn vị và hành động.
- **Bàn phím.** Luôn thấy focus. Dùng Information trên nền sáng, Amber trên Teal tối. Mẫu HTML dùng `:focus-visible` với viền 3px và khoảng hở 4px. Đây là thông số minh họa.
- **Điều hướng.** Giữ tên, biểu tượng chức năng và nhãn chữ nhất quán. Đánh dấu mục hiện tại bằng gạch chân hoặc hình dạng, đồng thời khai báo trạng thái để công nghệ hỗ trợ nhận biết, ví dụ `aria-current="page"`. Không chỉ đổi màu hoặc thêm chấm.
- **Vùng tương tác.** Hướng tới 48px cho điều khiển chính và 48 × 48px cho nhãn xác minh tương tác. Tách vùng bấm khỏi chiều cao nhìn thấy của nhãn. Đây là mục tiêu nội bộ của BIS.
- **Nội dung thay thế.** Mô tả ảnh có thông tin qua `alt`, cung cấp chú thích khi cần. Đánh dấu ảnh trang trí để trình đọc màn hình bỏ qua. Dùng nhãn chữ cho hành động lạ. Không phụ thuộc riêng vào màu, chuyển động hoặc thao tác rê chuột.
- **Chuyển khu vực.** Giữ nhận diện chung. Đặt liên kết Academy, Community và Assisted Commerce theo ngữ cảnh Marketplace hoặc Seller Hub. Chuyển động là tùy chọn, phải có phương án tĩnh.

## 4. Bố cục responsive, ảnh và ưu đãi

*Nguồn G, tr. 1–11, 14–15 · G0, tr. 3–5 · JSON và CSS tại mục 10.*

### 4.1. Chọn bố cục theo nhiệm vụ

Một khối quảng bá có một thông điệp trọng tâm, một hình chính và một CTA chính. Tách thương hiệu/thông điệp, sản phẩm/media, giá trị/điều kiện và hành động thành các phần có thể sắp xếp lại. Giữ vùng đọc yên tĩnh. Chỉ dùng một điểm nhấn Amber nổi bật ngoài các họa tiết lặp.

| Chế độ | Thứ tự ưu tiên | Tệp mẫu trong `06_Compositions/` và kích thước px |
|---|---|---|
| Product Stage | Một sản phẩm hoặc danh mục. Media chiếm khoảng 50–65% bản rộng | `Stage_Wide` 1440×600, `Stage_Square` 1080×1080, `Stage_Story` 1080×1920 |
| Editorial Collection | Khám phá bộ sưu tập, ảnh chiếm ưu thế, một CTA chính | `Editorial_Collection` 1080×1350, `Category_Discovery` 1440×720 |
| Value Spotlight | Tối đa một ưu đãi đã xác minh, tách giá, điều kiện và hành động | `Value_Spotlight` 1080×1080 |
| Business Editorial | Ít trang trí, ưu tiên thông tin mua sắm và người bán với tư cách chủ kinh doanh độc lập | `Business_Editorial` 1440×810, `Seller_Editorial` 1080×1350 |

**Lưới khởi điểm** cho bố cục bán lẻ rộng là 12 cột, lề ngoài 4%. Bản gọn dùng 4 cột, lề 6%. Dàn lại từng tỷ lệ, kiểm tra vùng an toàn và lớp phủ nền tảng ở từng vị trí. Không cắt một ảnh tổng cho mọi màn hình. Kích thước tệp mẫu không xác định breakpoint CSS.

### 4.2. Hình ảnh và nội dung

1. Ảnh niêm yết chính phải thể hiện toàn bộ sản phẩm, đúng màu tự nhiên, trên nền sạch trung tính. Không dùng mặt nạ trang trí, logo đè ảnh hoặc chữ ưu đãi.
2. Ảnh chi tiết diễn tả kích thước, chất liệu, cách sử dụng và tính năng thật. Giữ hình dáng sản phẩm, khuôn mặt và ngữ cảnh cần thiết khi cắt ảnh.
3. Chỉ dùng khung trang trí cho ảnh chiến dịch phụ. Circular Window nhấn chủ thể, Capsule Window hợp cảnh rộng, Open Curve Window tạo khung mở. Thay nội dung mẫu bên trong `clipPath` của SVG.
4. Dùng ảnh có quyền sử dụng và sự đồng ý khi kể chuyện người bán. Tránh hình ảnh khơi gợi thương hại, tuyên bố tác động thiếu chứng cứ hoặc hứa hẹn thu nhập. Thay toàn bộ hình và dữ liệu minh họa trước khi đăng.
5. Hiển thị nội dung quan trọng bằng chữ thật trong UI. Không để thông tin chỉ tồn tại trong ảnh. Ưu tiên sản phẩm, giá, thông số và hành động mua trước thông tin tác động xã hội.

### 4.3. Giá và khuyến mại

Hiển thị giá hiện tại. Chỉ hiển thị giá tham chiếu và mức tiết kiệm đã kiểm chứng. Nêu rõ đối tượng, sản phẩm áp dụng, thời hạn và điều kiện chính. Giữ giá, voucher và đồ họa khuyến mại tách khỏi xác minh. Dùng Amber trên Teal hoặc Deep Ink trên Amber.

Không dùng đồng hồ đếm ngược giả, khan hiếm vô căn cứ, giảm giá gây hiểu lầm, phí ẩn, ép tương tác hoặc bắt chơi trò chơi để tiếp tục.

## 5. Đồ họa, biểu tượng và chuyển động

*Nguồn G, tr. 4, 7, 12–15 · G0, tr. 2–7, 9–11 · graphic_tokens.json, graphic_tokens.css, motion_preview.html.*

### 5.1. Hình học và họa tiết

Trên bản vẽ SVG 240 đơn vị, co giãn đồng tỷ lệ, giữ chấm tròn và đầu nét bo tròn. Các hình hỗ trợ nội dung, không thay logo.

| Hình | Thông số gốc | Cách dùng | Họa tiết lặp 240×240 |
|---|---|---|---|
| Opportunity Dot | Đường kính 144 | Neo mắt vào một chủ thể | Dot Field |
| Capsule | 192×96, bán kính 48 | Chứa thông tin ngắn | Capsule Rhythm |
| Open Curve | Bán kính 84, nét 36 | Tạo khung mở quanh chủ thể chọn lọc | Open Curve Repeat |
| The Rise | Góc 27.2°, nét 48 | Dẫn hướng đọc hoặc chuyển động | Rise Rhythm |

Đặt họa tiết ở lề, nền phụ hoặc vùng biên tập. Tránh đặt sau giá, điều khiển, chữ nhỏ, văn bản dày hoặc sát logo. Minh họa Learn, Connect, Earn dùng vật thể, hình phẳng bo tròn, một điểm Amber và câu chuyện đơn giản. Ưu tiên ảnh thật khi bán hàng.

### 5.2. Biểu tượng chức năng

SVG dùng `viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, độ dày 1.75, đầu và góc nối `round`. Màu mặc định Digital Teal. Bảo đảm biểu tượng thiết yếu đạt 3:1 với màu kề bên. Không dùng chấm Amber trang trí làm trạng thái, thông báo hoặc dấu xác minh.

Bộ `04_Icons/` gồm 16 tệp SVG có tên gốc sau.

| Nhóm | Tên tệp bỏ đuôi |
|---|---|
| Mua bán và giao nhận | `shopping-bag`, `store`, `cart`, `wallet`, `package`, `delivery` |
| Học tập và kết nối | `book-open`, `community`, `message`, `support` |
| Tiện ích và phản hồi | `search`, `settings`, `check-circle`, `info`, `warning`, `close-circle` |

### 5.3. Chuyển động

| Hiệu ứng | Thời lượng | Mục đích |
|---|---:|---|
| Opportunity Reveal | 720ms | Phóng chấm để mở hero hoặc khối nội dung |
| Expanding Access | 900ms | Mở các vòng đồng tâm từ điểm cố định để diễn tả kết nối |
| Commerce Journey | 800ms | Di chuyển chấm qua ba khối biên tập |

Dùng hiệu ứng đã duyệt, chạy một lần, không nhấp nháy hay lặp trang trí vô hạn. Luôn có bản tĩnh tương đương. Demo mặc định tĩnh, cho phép phát lại hoặc trở về bản tĩnh. Token chung dùng `cubic-bezier(.2,.7,.2,1)`. CSS demo dùng riêng `ease-out` cho Expand và `ease-in-out` cho Journey.

Đoạn CSS dưới đây giữ nguyên tên và giá trị từ `08_Implementation/graphic_tokens.css`. Áp lớp giảm chuyển động vào phần tử trang trí thực sự chạy hiệu ứng.

```css
:root {
  --enab-icon-stroke: 1.75;
  --enab-motion-reveal: 720ms;
  --enab-motion-expand: 900ms;
  --enab-motion-journey: 800ms;
  --enab-motion-ease: cubic-bezier(.2,.7,.2,1);
  --retail-margin-wide: 4%;
  --retail-margin-compact: 6%;
  --retail-grid-wide: 12;
  --retail-grid-compact: 4;
  --retail-stage-media-min: 50%;
  --retail-stage-media-max: 65%;
}
@media (prefers-reduced-motion: reduce) {
  .enab-decorative-motion {
    animation: none !important;
    transition: none !important;
  }
}
```

## 6. Quy tắc theo khu vực sản phẩm

*Nguồn E, tr. 1–14, 16 và năm mẫu SVG tại thư mục BIS.*

Duy trì một thương hiệu **enab.** với ba khu vực ngang hàng Marketplace, Academy và Community. Seller Hub và Business trực thuộc Marketplace. Dùng tên đầy đủ có tiền tố `enab.` khi giới thiệu dịch vụ, dùng tên ngắn trong điều hướng. Giữ dấu chấm của thương hiệu. Mỗi khu vực có tên và biểu tượng chức năng đi kèm màu. Các màu gợi nhận diện không thay màu trạng thái.

| Nhãn công khai | Nền / chữ | Tỷ lệ | Ưu tiên giao diện |
|---|---|---:|---|
| Marketplace · Earn | Teal / White | 8.48:1 | Khám phá sản phẩm, bộ sưu tập và ưu đãi có căn cứ |
| Academy · Learn | Aqua / Teal | 7.55:1 | Thẻ bài học theo nhiệm vụ, nhãn dễ đọc, điều khiển media dễ tiếp cận |
| Community · Connect | Amber / Deep Ink | 8.58:1 | Câu hỏi, cố vấn, hội thảo và tài nguyên đồng đẳng |
| Seller Hub · Manage | Soft Canvas / Deep Ink | 13.88:1 | Quản lý sản phẩm, đơn hàng, khoản chi trả và trợ giúp. Hành động màu Teal |
| Business · Procurement | Soft Canvas / Deep Ink | 13.88:1 | Nhà cung cấp, số lượng, địa điểm, ngày và yêu cầu báo giá. Hành động màu Teal |

- **Academy** dùng Business Editorial cho thẻ bài học. Học thương mại điện tử cơ bản trực tuyến miễn phí cho người bán được chấp nhận. Tránh điều kiện tiên quyết thừa và chuỗi khóa học bắt buộc. Người bán có kinh nghiệm có thể bán mà chưa hoàn thành mọi học phần.
- **Community** dùng Editorial Collection. Giữ nhãn nhất quán, bảo vệ riêng tư và có kiểm duyệt. Phạm vi truy cập của người mua chưa chốt. Dùng bảng Teal đỡ logo trên nền Amber.
- **Seller Hub** dùng các khối tác vụ trung tính. Phân biệt doanh số gộp, thu nhập ròng và khoản chi trả. Mẫu có tạo sản phẩm, quản lý đơn, thiết lập trợ năng và yêu cầu hỗ trợ. Hỗ trợ tùy chọn, theo quyền được cấp, giữ người bán làm chủ và không yêu cầu chia sẻ mật khẩu.
- **Business** là tên B2B đề xuất. Request for Quotation (RFQ) là hành động. Mẫu form có số lượng dự kiến, thành phố/tỉnh giao hàng và ngày mong muốn. Nêu rõ giá, khả năng cung ứng và thời gian cần người bán xác nhận.
- **Phạm vi triển khai.** Assisted Commerce và xác minh là chức năng xuyên hệ thống. Không tạo logo độc lập. Giai đoạn 1 chỉ hiển thị tính năng có sẵn đã kiểm thử ở cả ba khu vực. Giai đoạn 2 tái dùng nhận diện khi mở rộng, giữ điều kiện và quyền lợi ưu tiên người khuyết tật. Giai đoạn 3 bản địa hóa tên mô tả và nội dung, giữ logo gốc, rà soát ngôn ngữ, thị trường và pháp lý.

## 7. Xác minh, nhãn công khai và đánh giá

*Nguồn T, tr. 2–13, gồm các bảng minh họa tr. 9–11. T0, tr. 9–12 bổ sung chi tiết vị trí và quyền công khai.*

Tách ba loại thông tin gồm **danh tính và quyền bán**, **thông tin hòa nhập được xác minh**, **hiệu quả dịch vụ dựa trên giao dịch**. Màu không biểu thị cấp chất lượng. Tư cách bán, trạng thái hòa nhập và quyền lợi ưu tiên là các quyết định riêng.

### 7.1. Tên, phạm vi và giới hạn

Giữ tên chính thức trong hồ sơ và trang chi tiết. Chỉ dùng tên ngắn khi ngữ cảnh mua sắm rõ ràng. Giải thích ngay lần đầu nhìn thấy và trong chi tiết rằng **PWD = persons with disabilities (người khuyết tật)**. Dùng chữ có nghĩa kèm biểu tượng. Tên truy cập bao gồm cả chữ hiển thị và tên đầy đủ.

| Tên chính thức | Nhãn ngắn | Điều kiện và phạm vi | Không được suy diễn |
|---|---|---|---|
| Verified Seller | Verified | Đã xác minh danh tính, quyền bán và quyền đại diện nếu có | Bảo đảm chất lượng, giao hàng hoặc tác động |
| Verified Inclusive Business | Inclusive | Doanh nghiệp có ít nhất một xác minh quyền sở hữu hoặc lợi ích cấp doanh nghiệp còn hiệu lực và được phép công khai | Chứng nhận nhà nước hoặc chứng nhận mọi sản phẩm |
| Disability-owned | PWD-owned | Người bán/doanh nghiệp có hồ sơ sở hữu hoặc kiểm soát thực tế và thẩm quyền hiện hành, xác minh riêng tư | Mọi sản phẩm đều do người khuyết tật làm |
| Disability-made | PWD-made | Có tham gia sản xuất và truy xuất được đúng sản phẩm, SKU hoặc lô | Hàng chỉ mua lại để bán cũng đủ điều kiện, hoặc cả doanh nghiệp được gắn Inclusive |
| Disability-benefiting | PWD benefit | Doanh nghiệp/hoạt động cụ thể có cơ chế, phân bổ, giải ngân hoặc bằng chứng lợi ích thực tế | Mỗi đơn có mức quyên góp hay tác động cố định |

### 7.2. Màu và kích thước nhãn V1.2

| Loại | Chữ / nền | Tương phản |
|---|---|---:|
| Verified | White `#FFFFFF` / Royal Blue `#1746D1` | 7.41:1 |
| Inclusive | Charcoal `#202124` / Amber `#FFB82E` | 9.31:1 |
| Ba nhãn PWD | White `#FFFFFF` / Electric Purple `#7137B8` | 7.14:1 |
| Đơn sắc | Đen `#000000` / trắng `#FFFFFF` | 21:1 |
| Điểm đánh giá | `#9A5800` / `#FFF2D7` | 5.02:1 |

Dùng **Be Vietnam Pro 600** và chữ thật trong component. Đơn vị bảng là px. Chiều cao là mục tiêu tối thiểu, cho phép nở rộng, tăng chiều cao và xuống dòng khi phóng chữ.

| Cỡ | Cao | Chữ | Icon | Đệm ngang mỗi bên | Khoảng icon–chữ | Bo góc | Vị trí |
|---|---:|---:|---:|---:|---:|---:|---|
| Large | 32 | 14 | 20 | 8 | 6 | 5 | Tên đầy đủ trong B2B, chi tiết xác minh |
| Standard | 24 | 12 | 14 | 6 | 4 | 4 | Tên ngắn ở gian hàng, hồ sơ |
| Compact | 20 | 12 | 12 | 5 | 3 | 3 | Tên ngắn ở dòng sản phẩm, người bán |

Dùng `<button>` khi mở chi tiết. Giữ nhãn nhỏ nhưng hướng đến vùng bấm 48 × 48px, có focus rõ, dùng được bằng bàn phím và cảm ứng. Không bắt buộc hover. Kiểm tra cả nền sáng, tối và đơn sắc. Không dùng riêng ranh giới nền Amber trên trắng để báo khả năng bấm.

### 7.3. Đặt đúng đối tượng

| Vị trí | Hiển thị |
|---|---|
| Thẻ sản phẩm | Tối đa **một** nhãn phù hợp. Verified nằm trên dòng người bán, tránh chồng lên ảnh. Giữ giá, đánh giá và hành động mua dễ thấy |
| Chi tiết sản phẩm | PWD-made cạnh thông tin đúng SKU. Verified đi với tên người bán. Inclusive đi với hồ sơ cửa hàng |
| Gian hàng | Tách Verified và Inclusive khỏi các thông tin cấp doanh nghiệp như PWD-owned, PWD benefit. Có đường mở chi tiết và vùng đánh giá riêng |
| Hồ sơ B2B | Dùng tên đầy đủ, cung cấp tóm tắt bằng chứng phù hợp. Kiểm tra báo giá, năng lực, hóa đơn, giao hàng và điều khoản riêng |
| Chi tiết công khai | Hiện tên đầy đủ, ý nghĩa, đối tượng, ngày kiểm tra, tóm tắt xác minh, giới hạn và cách báo sai. Không ngụ ý bên thứ ba đã thẩm định, bảo chứng an toàn hay chất lượng |
| Seller Hub riêng tư | Tách trạng thái danh tính, doanh nghiệp, sản phẩm và đồng ý công khai. Giải thích nhãn xuất hiện ở đâu, cho phép chọn và rút từng nội dung hòa nhập đủ điều kiện |

### 7.4. Điều kiện hiển thị và vòng đời

1. Khi đăng ký, giải thích phạm vi và chỉ yêu cầu bằng chứng cần thiết. Khi rà soát, kiểm tra đúng loại thông tin. Khi duyệt, lưu đối tượng, phạm vi, người duyệt, ngày và bằng chứng.
2. **Chỉ hiển thị nhãn công khai khi đã duyệt, còn hiệu lực, đúng đối tượng và có sự đồng ý nếu cần.** Công khai thông tin hòa nhập là tự nguyện. Không hiển thị nhãn hoạt động cho hồ sơ chờ duyệt, hết hạn, tạm đình chỉ, bị thu hồi hoặc đã rút đồng ý.
3. Theo dõi thay đổi, thời hạn và rủi ro. Khi xử lý, ẩn, kiểm tra lại hoặc thu hồi, nêu lý do và cung cấp cách khiếu nại. Rút đồng ý công khai chỉ làm ẩn nội dung liên quan, không tự động hủy tư cách bán hay quyền lợi.
4. Giữ kín hồ sơ khuyết tật, bằng chứng cá nhân và quyền lợi riêng. Giới hạn truy cập, lưu trữ và tiết lộ theo mục đích cần thiết. Không bán, tự cấp, sao chép dấu của nền tảng khác hoặc tạo chứng nhận giả.
5. Chỉ hiển thị điểm, số đánh giá hợp lệ, độ tin cậy khi thực hiện đơn, tỷ lệ hoàn thành, phản hồi và giải quyết tranh chấp khi đủ dữ liệu giao dịch. Không dùng tổng lượng bán làm thước đo chất lượng. Bản này chưa duyệt huy hiệu thành tích hoặc cửa hàng chính hãng.

## 8. Logo, tên dịch vụ và biểu tượng ứng dụng

*Nguồn L, tr. 1–11 và README gói logo · E, tr. 3–6, 14–16 · C, tr. 10.*

### 8.1. Chọn đúng phiên bản

- Dùng artwork gốc cho chữ **enab.** (wordmark) và biểu tượng **The Essential e.** (brandmark). Trên nền sáng dùng bản chính Teal + Amber. Trên Teal dùng bản đảo trắng + Amber. Có biến thể đơn sắc đen/trắng, nền trong suốt và dạng ô vuông.
- Trên vùng Amber, đặt bản đảo trên bảng Teal để giữ chấm nhận diện. Không đặt chấm Amber trực tiếp trên Amber. Hai màu cũ `#246D5F` và `#FEC34A` chỉ dùng lưu trữ.
- Không kéo méo, xoay, cắt, sửa chấm, thay kiểu chữ, thêm viền, bóng hoặc gradient, đặt logo thiếu tương phản hoặc chen nội dung sát logo.
- D là đường kính chấm nhận diện theo kích thước logo đang hiển thị. Chừa tối thiểu **1D** bên ngoài phần nhìn thấy của cả cụm chữ, biểu tượng độc lập hoặc ô logo. Đường phân cách và tên dịch vụ nằm trong cụm. Đồng thương hiệu cách tối thiểu **2D** và tôn trọng hướng dẫn đối tác. Icon ứng dụng theo vùng an toàn nền tảng.

### 8.2. Ngưỡng hiển thị khuyến nghị

Đo chiều rộng phần artwork của wordmark, bỏ khoảng trắng. Các ngưỡng cụm tên dịch vụ là đề xuất cần kiểm tra với font và thiết bị thực.

| Thành phần | Mức tối thiểu | Cách dùng |
|---|---:|---|
| Wordmark | 96px | Tên thương hiệu đầy đủ |
| Brandmark độc lập | 24px | Vị trí hẹp |
| Favicon | 16px | Biểu tượng tab |
| Logo kèm tagline | 240px | Mẫu tagline còn chờ cập nhật |
| Cụm dịch vụ ngang | 280px | Header, tài liệu. Tên dịch vụ Be Vietnam Pro 600, 43 đơn vị trên khung rộng 780 |
| Cụm dịch vụ xếp tầng | 200px | Vùng biên tập gọn. Tên dịch vụ Be Vietnam Pro 600, 42 đơn vị trên khung rộng 460 |

Dưới ngưỡng cụm dịch vụ, dùng brandmark chung kèm nhãn khu vực đọc được. Điều hướng dùng nhãn khu vực. Giữ quan hệ giữa logo, đường phân cách và tên trong cả năm nhóm.

**Đối chiếu hình học khi kiểm tra asset.** Wordmark gốc có phần nhìn thấy 1300×377px, D = 95px, khoảng cách hộp bao e–n, n–a, a–b, b–chấm lần lượt 18, 17, 22, 4px. Brandmark trên khung 1024×1024px có biểu tượng 739×679px, chấm SVG 193.48px. Trên lưới 12 đơn vị, biểu tượng khoảng 8.66×7.96, chấm 2.27. Dùng số đo để đối chiếu, không dựng lại logo bằng CSS.

**Tagline và đồng thương hiệu.** Mẫu “Enough to Enable Every Ability.” dùng DejaVu Sans tạm thời. Tài liệu kiểu chữ chỉ định Be Vietnam Pro 500 cho lần cập nhật artwork. Logo đối tác trong mẫu chỉ là chỗ giữ chỗ.

### 8.3. Tài sản nền tảng

| Nền tảng | Quy cách |
|---|---|
| Web | `favicon.svg`, `favicon.ico` 16/32/48px, PNG 16/24/32/48/64/96/128/180/192/256/512px |
| Apple Touch / PWA | `apple-touch-icon.png` 180px, `pwa-192.png`, `pwa-512.png` |
| iOS | Lớp trước và nền 1024×1024px, bản ghép mặc định, phủ kín hình vuông, để hệ thống áp mặt nạ. Chưa xác nhận Dark và Tinted |
| Android | Lớp adaptive 108dp, vùng an toàn tròn đường kính 66dp, bán kính nội dung tối đa 32dp trong bán kính an toàn 33dp. Có lớp đơn sắc và năm mật độ |

## 9. Checklist trước khi phát hành

- [ ] Kiểm tra lần lượt mặc định, hover, pressed, disabled, focus và phản hồi thành công, cảnh báo, lỗi, thông tin. Viền ô nhập và biểu tượng thiết yếu đạt tương phản với màu thực tế.
- [ ] Thử bàn phím, cảm ứng và trình đọc màn hình. Kiểm tra nhãn trường, link, trạng thái điều hướng, tên truy cập của nút, mô tả ảnh và vùng bấm.
- [ ] Kiểm tra tiếng Việt đủ dấu, tiếng Anh, số tiền dài, ngày, cột số, màn hình nhỏ, chữ 200% và các tùy chỉnh khoảng cách ở mục 2 bằng Be Vietnam Pro thật.
- [ ] Tắt chuyển động trong hệ điều hành. Xác nhận nội dung vẫn đầy đủ, không cần chờ animation, không có hiệu ứng lặp hoặc nhấp nháy.
- [ ] Kiểm tra bố cục rộng, gọn và các tỷ lệ ảnh. Xác nhận logo đúng biến thể, đủ khoảng trống, ảnh chính nguyên vẹn, không che giá hay CTA.
- [ ] Thay dữ liệu mẫu, xác nhận quyền dùng ảnh, giá, điều kiện, phí, tồn kho và tuyên bố tác động. Không giới thiệu tính năng dự kiến như đã hoạt động.
- [ ] Thử thay SKU, đổi người bán, hồ sơ chờ duyệt, hết hạn, đình chỉ, thu hồi và rút đồng ý. Không để nhãn cũ xuất hiện sai đối tượng. Không lộ bằng chứng riêng.
- [ ] Kiểm tra người dùng hiểu PWD, nhận diện đúng nhãn và không hiểu nhầm thành bảo đảm chất lượng. Xác nhận quy trình xét duyệt, bảo mật, quyền riêng tư và khiếu nại trước khi triển khai.
- [ ] Kiểm thử trên thiết bị thật và đánh giá khả năng nhận diện, ảnh hưởng đến chuyển đổi. Tỷ lệ tương phản tính sẵn chỉ kiểm tra một phần khả năng tiếp cận.

## 10. Nguồn và giới hạn áp dụng

Đường dẫn tính từ `BIS/` sau khi giải nén. Đã đối chiếu hai ZIP con, tài liệu PDF, các mẫu SVG/PNG, tệp triển khai, README và dữ liệu QA. Thư mục Graphic Language V1.1 và bản trong ZIP con trùng nội dung. Hai PDF Master Logo V1.2 có cùng nội dung chữ. Không đếm các bản sao thành quy tắc mới.

| Mã | Đường dẫn | Nội dung ưu tiên |
|---|---|---|
| L | `enab_Master_Logo_System_V1.2.pdf` | Logo, khoảng trống, kích thước, app icon |
| C | `enab_Color_Typography_System_V1.0.pdf` | Màu, tương phản, kiểu chữ |
| G | `enab_Graphic_Language_System_V1.1.pdf` | Bố cục bán lẻ, ảnh, chuyển động |
| G0 | `enab_Graphic_Language_System_V1.1/09_Guidelines/enab_Graphic_Language_System_V1.0.pdf` | Hình học, icon, khung, minh họa, motion được kế thừa |
| E | `enab_Ecosystem_Visual_Identity_V1.0.pdf` | Tên, điều hướng, nguyên tắc riêng từng khu vực |
| T | `enab_Trust_Verification_Identity_V1.2.pdf` | Nhãn xác minh hiện hành, kích thước, màu, quyền công khai |
| T0 | `enab_Trust_Verification_Identity_V1.1.pdf` | Chi tiết nghiệp vụ còn phù hợp với V1.2 |

### Tra cứu tệp triển khai

- Trong `enab_Graphic_Language_System_V1.1/`, xem `01_Primitives/`, `02_Patterns/`, `03_Photo_Frames/`, `04_Icons/`, `05_Illustrations/`, `06_Compositions/`, `07_Motion/motion_preview.html`, `08_Implementation/graphic_tokens.json`, `08_Implementation/graphic_tokens.css`, `08_Implementation/QA.json`, `09_Approved_Logo_References/` và `README.md`.
- Giải nén `enab_Master_Logo_System_V1.2.zip`. Trong thư mục cùng tên có `00_Approved_Originals/`, `01_Wordmark/`, `02_Brandmark/`, `03_Lockups/`, `04_Construction_QA/QA_metrics.json`, `05_App_Icons/Web/`, `06_Guidelines/`, `README.md` và `CHANGELOG_V1.2.md`. Ưu tiên `Wordmark_Primary_Transparent.svg` hoặc `Wordmark_Reverse_OnTeal.svg` theo nền.
- Năm mẫu trang tại thư mục gốc là `Marketplace.svg`, `Academy.svg`, `Community.svg`, `Seller_Hub.svg` và `Business.svg`. Các tệp cùng tên có hậu tố `_Horizontal_primary.svg` hoặc `.png` tương ứng là cụm logo ngang. Bản vẽ trang 1200×720 chỉ minh họa bố cục.

### Quyết định khi các nguồn khác nhau

- Dùng tám mẫu G V1.1 thay ba bố cục trong `06_Compositions/V1.0_Archive/`. Giữ tài sản nền tảng của G0 theo README. Quy định ảnh niêm yết chính của G V1.1 giới hạn phạm vi dùng khung của G0.
- Dùng Royal Blue cho Verified và Purple cho ba nhãn PWD theo T V1.2. Loại bỏ kiểu Verified nền than và nhãn phạm vi viền trung tính của T0. Dùng ba cỡ mới thay cho một cỡ tham chiếu duy nhất.
- PDF mô tả nhiều tệp bàn giao hơn số có trong ZIP. Không thấy bộ font, thư viện huy hiệu rời, bộ token riêng cho màu/chữ và xác minh, hoặc đủ biến thể logo dịch vụ xếp tầng. Các bảng tương ứng ở đây được tổng hợp từ PDF.
- BIS chưa quy định breakpoint cụ thể, thang khoảng cách chung, bo góc chung cho mọi nút/thẻ, bóng đổ toàn hệ thống hoặc luồng checkout hoàn chỉnh. Không suy rộng các giá trị trong demo thành chuẩn chung. Việc kiểm thử thiết bị, trợ năng và hiệu quả thương mại vẫn cần thực hiện trên sản phẩm.
