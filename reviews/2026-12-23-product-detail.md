# Chi tiết sản phẩm — đổi bố cục và hoàn thiện tương tác

Trạng thái: hoàn tất kiểm thử trước phát hành trên `codex/test-merge-minh-quan`. Baseline trước phát hành: `890cd7b / dpl_DPQsZSSffgCUn34zwrhpk2sCUhmz`. Receipt của đợt phát hành và kiểm tra Production nằm ở `../tools/product-detail/release/verification.md` ngoài repo. Không migration, grant, thay Auth hoặc ghi dữ liệu nghiệp vụ trong lượt UI này.

## Phạm vi đã thực hiện

| Yêu cầu | Kết quả |
|---|---|
| Hai cột45/55 | Grid sau padding/gap, thu về một cột mobile; ảnh vuông contain không cắt sản phẩm |
| Gallery và công cụ ảnh | Thumbnails từ ảnh thật, modal zoom100–300%, thu nhỏ/vừa khung/chuyển ảnh, xử lý lỗi ảnh/thử lại; favorite API hiện có, native share/clipboard/manual fallback |
| Thông tin và CTA | Tên → đánh giá → giá → tồn → phân loại → số lượng; mã SKU chuyển xuống tab Thông số; nút56px và chặn quantity ngoài tồn/giới hạn999 từ checkout contract |
| Khu gian hàng riêng | Logo đã công bố/fallback icon, tên, nhãn đúng phạm vi, link store và chat đúng shop/product |
| Bốn tab | Mô tả, thông số, vận chuyển/đổi trả, thông tin xác minh; ARIA/keyboard và nút tìm hiểu cuộn/focus đúng tab |
| Nhãn | Đọc public claims, lọc đúng shop/SKU/date; không nhận booleans làm bằng chứng; màu PWD tím/verified xanh/inclusive vàng; giữ tương phản trong card |
| Đánh giá | API thật, trạng thái loading/error/retry/empty, sao/trung bình/lọc/phản hồi/xem thêm5, loại review saiSKU; không bịa tên/điểm/đơn hàng |
| Đề xuất | Ưu tiên còn hàng/cùng ngành, loại draft/stopped/future/current family, gộp biến thể; ảnh vuông/card đều/nút cuối thẻ, grid reflow theo cỡ chữ |

Mã ở ProductDetail/CSS module/model; MarketplaceViews chỉ re-export. Public DTO/query tách sang `apps/api/src/catalog-presentation.ts`; shared contract dùng optional fields tương thích dữ liệu cũ. Chỉ query listing approved/images của phiên bản đó và các trường profile đã duyệt, không trả nguyên draft_data/evidence/private contact. Thuộc tính import/tỷ giá không được coi là thông số; nguồn HTTPS cho dữ liệu mẫu nằm ở accordion tham chiếu, không dùng làm nhãn xuất xứ.

## Kết quả kiểm tra đã chạy

- `pnpm check`: đạt trong quá trình tích hợp; build web cuối kiểm lại TypeScript.
- `pnpm --filter @enab/api build`: đạt, đóng gói shared mới thành công.
- `pnpm --filter @enab/api test:product-detail`:8/8 đạt, gồm4 public DTO/media và4 model/claim/quantity/recommendation; có biên999 và chống nhãn thừa kế SKU.
- `pnpm --filter @enab/api test:verification`:19/19 đạt.
- `pnpm --filter @enab/api test:buyer`:13/13 đạt.
- `catalog-detail-readonly.ts`: hosted Supabase transaction READ ONLY đạt;6 sản phẩm, chưa có thông số thật sau khi lọc metadata nhập mẫu, chưa có gallery nhiều ảnh hoặc logo shop; made công khai0. Không ghi fixture vào database.
- `node scripts/product-detail-ui.mjs`: **15/15 nhóm đạt** trên production build local3022, bao gồm khôi phục focus dialog, gallery/zoom/share, tabs/keyboard, nguồn tham chiếu, số lượng, guest/signed-in fixture giỏ/mua ngay, favorite API, variant claim isolation, review retry/filter/more, ảnh lỗi/thử lại, trạng thái rỗng/hết hàng, mobile390/320 và chữ200%. Không có pageerror/request ngoài mock. Audit axe WCAG2/2.1 A/AA trong các khu thay đổi và recommendations có nhãn hợp lệ: **0 violations**.
- Build web cuối đạt TypeScript và credential-marker scan28 browser assets. Build API cuối sau tách nguồn/thông số đạt. Đã xem trực tiếp ảnh desktop/mobile cuối; dialog focus, tương phản badge và hàng nút mua đã được xác nhận.

Các ảnh và JSON cuối nằm ngoài Git tại `C:/Users/Admin/Downloads/enab/tools/product-detail/`. `failure.png` nếu còn là ảnh chẩn đoán cũ, không dùng làm kết quả cuối.

## Lỗi phát hiện và đã sửa khi QA

- Đóng native dialog bằng Escape không trả focus vì React unmount trước native close: Sheet dùng chung lưu/khôi phục opener còn trong DOM với preventScroll.
- Nhóm sao review thiếu role cho aria-label: gắn role img cho nhóm biểu tượng và giữ SVG trang trí aria-hidden.
- Giới hạn số lượng UI khác contract khi tồn lớn: dùng quantitySchema và maxValue; chặn1000 dù tồn2000, cho999.
- Nhãn nằm trong `.info a` có nguy cơ bị màu link ghi đè: khai báo màu chữ badge đủ specificity, audit thêm recommendation có claim hợp lệ.
- Link tìm hiểu chỉ đổi tab dưới màn hình: bổ sung scroll và chuyển focus.

- Metadata thực tế chỉ có source/price/rate/import flags: lọc khỏi bảng thông số, cho phép custom spec đã được danh mục định nghĩa, nguồn tham chiếu tách riêng và chỉ chấp nhận HTTPS không có thông tin xác thực trong URL.

## Giới hạn và phát hành

Browser QA dùng Auth/API synthetic và chặn Supabase browser; không chứng minh một lần mua/đánh giá thật trên Production cho giao diện mới. Backend query được kiểm tra riêng trên hosted DB ở chế độ chỉ đọc. Audit axe chỉ bao phủ các khu thay đổi, không phải chứng nhận WCAG toàn site hoặc load test.

Catalog hiện mỗi sản phẩm chỉ có một ảnh, shop chưa có logo công khai; UI hiển thị đúng dữ liệu và fallback thay vì tạo ảnh/nhãn/đánh giá giả. Có thể đọc ảnh phụ và logo khi dữ liệu đã được công bố. Không tự mở rộng Seller upload nhiều ảnh trong lượt này.

Phát hành đúng các file tính năng/test/docs, giữ docs/harness cũ ngoài phạm vi; deploy cả web/API cùng snapshot vì public DTO/query mới nằm ở API. Không cần apply migration/grant/seed. Nếu chỉ deploy web, giao diện fallback vẫn dùng được nhưng metadata mới sẽ chưa đủ.

## Hiệu chỉnh build Vercel

Lần phát hành đầu `dc86c45 / dpl_6qPNqvQPtmVXaXgixm5fx1cacicd` bị chặn ở TypeScript của script read-only: API resolve root `@enab/shared` từ bản copy cũ trong dependency cache; web đã build được, Production cũ vẫn phục vụ. Shared build nay xuất cả root index declaration và API tsconfig ánh xạ root package tới declaration vừa build trong workspace, tương tự các subpath contract hiện có. Không nới type/loại kiểm tra hoặc sửa môi trường/bảo vệ. Receipt phát hành ghi commit sửa và kết quả cuối.
