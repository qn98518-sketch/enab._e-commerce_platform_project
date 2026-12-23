# Chi tiết sản phẩm — bố cục và dữ liệu công khai

Phần cập nhật thuộc branch `codex/test-merge-minh-quan`, đã hoàn tất kiểm thử trước phát hành. Commit/deployment và kết quả kiểm tra Production được ghi tại `../tools/product-detail/release/verification.md` ngoài repo. Không cần migration/grant mới.

## Giao diện và hành vi

- Hero desktop chia45% gallery /55% thông tin sau khi trừ padding/gap; mobile xếp một cột. Ảnh chính vuông, contain để không cắt sản phẩm. Thumbnails dùng ảnh thực đã công khai, không sinh ảnh hay giả ảnh góc chụp khác nếu chỉ có một ảnh.
- Gallery có modal native dialog, phóng100–300%, thu nhỏ, vừa khung, chuyển ảnh, cuộn khi phóng và đóng bằng Escape. Tận dụng `Sheet` hiện có để giữ focus/trap của native dialog; sửa việc trả focus về opener khi React unmount.
- Yêu thích dùng luồng API hiện có; chia sẻ ưu tiên native share, sau đó clipboard, cuối cùng hiển thị trường link để sao chép thủ công. Hủy native share không bật hộp lỗi. Link chỉ chứa URL canonical `/product/:id`.
- Thứ tự mua: tên, đánh giá công khai, giá, tình trạng tồn, nhãn đúngSKU, phân loại, số lượng, thông tin giao/đổi trả, hai CTA. Số lượng yêu cầu số nguyên dương trong tồn hiện tại và tối đa999/SKU theo checkout contract; chưa tải, ngừng bán, ngừng kinh doanh hoặc hết tồn đều chặn CTA. Luồng Auth/giỏ/báo giá/COD vẫn do các service hiện có thực hiện.
- Mã sản phẩm nằm trong tab Thông số, ưu tiên `sku.code` thật. Chọn phân loại chuyển đúng SKU và reset trạng thái quantity/gallery/tab theo sản phẩm.
- Khu gian hàng riêng: logo đã công bố hoặc Store icon, tên, nhãn cấp chủ thể, link xem shop và nhắn tin kèm đúngshop/SKU.
- Bốn tab: mô tả, thông số, vận chuyển/đổi trả, xác minh. Tab dùng ARIA, roving tabindex, ArrowLeft/Right/Home/End. Không bịa thông số, thời gian giao hay chính sách chưa được công bố.
- Nhãn NKT sản xuất theo đúngSKU; owned/benefit/verified/inclusive theo đúngshop và `skuId=null`; tất cả phải còn hiệu lực theo public claim. Bỏ qua boolean `made/verified` nếu không có claim phù hợp. Theo dõi hạn hiệu lực và refresh catalog hiện có. Màu PWD tím, verified xanh dương, inclusive vàng theo BIS.
- Đánh giá từ API public-review hiện có, chỉ đơn đã nhận/hoàn tất và visibility public. Không hiện tên/địa chỉ người mua. Có trung bình, bộ lọc sao, phản hồi shop, xem thêm5 đánh giá/lần, lỗi/thử lại/rỗng. Tối đa100 review gần nhất; phần summary ghi rõ khi đạt cap.
- Sản phẩm đề xuất loại bản nháp/ngừng bán/ngừng kinh doanh/tương lai/cùng family, ưu tiên còn hàng và cùng ngành; gộp biến thể. Thẻ giữ ảnh vuông, chiều cao đồng đều và nút mua cuối thẻ. Không cắt tên để ép chiều cao khi phóng chữ.

## Dữ liệu và mã

`apps/api/src/catalog-presentation.ts` là query/DTO công khai, được gọi từ controller `/products` trong main. Gallery chỉ đọc `listing_image` của listing approved hiện hành; thông số từ các thuộc tính thông dụng hoặc được danh mục định nghĩa trong `listing.attributes` approved; bỏ metadata import/tỷ giá. `origin` được ghi là thông tin nguồn gốc, không suy diễn quốc gia. Nguồn tham chiếu mẫu HTTPS được tách sang accordion mô tả. Chỉ trả từng trường đã chọn, không trả toàn bộ draft_data, evidence_ref, pending_profile hay liên hệ riêng. Metadata shop/logo/chính sách đọc từ profile đã duyệt. `reviewCount/rating` dùng cùng điều kiện đơn delivered/completed và public như endpoint review.

`packages/shared/index.ts` thêm các trường optional tương thích catalog cũ: `images`, `code`, `specifications`, `origin`, `shopLogo`, `shippingPolicy`, `returnPolicy`, `isSample`, `reviewCount`, `referenceSource`.

UI ở `features/marketplace/ProductDetail.tsx`, CSS module và helper `product-detail-model.ts`; MarketplaceViews re-export Detail để giữ route/import. `PublicBuyerReviews.tsx`/CSS module được dùng chung cho trang sản phẩm và gian hàng. `Cards` vẫn dùng callback mua/yêu thích hiện có.

## Kiểm tra

- `pnpm --filter @enab/api test:product-detail`: public DTO, URL ảnh, phạm vi claim, gallery, quantity và đề xuất.
- `pnpm --filter @enab/api exec tsx scripts/catalog-detail-readonly.ts`: hosted Supabase READ ONLY, kiểm query/contract và không ghi dữ liệu.
- `node scripts/product-detail-ui.mjs`: browser cô lập; mock Auth/API, chặn browser Supabase, không tạo đơn/ghiProduction. Web local mặc định3022; có thể đặt PRODUCT_DETAIL_UI_BASE.
- Hồi quy verification/buyer và build web/API. Kết quả cuối trong `reviews/2026-12-23-product-detail.md`; artifacts ở `../tools/product-detail/` ngoài repo.

Supabase hiện có6 sản phẩm, mỗi sản phẩm một ảnh; các attributes hiện là metadata nhập mẫu, chưa có thông số chất liệu/kích thước được công bố và chưa có logo shop công khai và không có claim made công khai. Chức năng hỗ trợ nhiều ảnh/logo/nhãn khi dữ liệu đủ điều kiện; UI không tự tạo các dữ liệu đó.
