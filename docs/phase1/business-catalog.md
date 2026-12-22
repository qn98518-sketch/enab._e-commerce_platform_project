# Business catalog: nhu cầu, ngành hàng và phân trang

> Phát hành theo yêu cầu tiếp theo: commit chứa cập nhật này được dùng để push branch test và deploy Production. Trạng thái phát hành thực tế được ghi tại `C:/Users/Admin/Downloads/enab/tools/chat-avatar-business/release/verification.md`; các ghi chú local/chưa phát hành bên dưới mô tả lượt phát triển trước đó.

Cập nhật 22/12/2026. Bản sửa local trên branch `codex/test-merge-minh-quan`; chưa phát hành trong tác vụ này.

- `/business?view=catalog`: mặc định Tất cả; chỉ một nhu cầu active. Quà tặng / Văn phòng phẩm / Sự kiện & hội nghị / Thiết bị & vật tư / Hàng bán lại.
- Nhu cầu là `businessNeeds` (mảng enum tối đa 5 giá trị không trùng), độc lập ngành hàng Marketplace. Không suy đoán nhu cầu từ tên, mô tả, ngành hàng hay nhãn xác minh.
- Form sản phẩm Seller Hub cho phép chọn nhiều nhu cầu. Reuse `enab.listing.draft_data.businessNeeds`; dùng nguyên quy trình phiên bản, khóa lạc quan, gửi duyệt và reviewer độc lập hiện có. Reviewer thấy các nhóm trong hồ sơ gửi duyệt.
- Public `/products` chỉ đọc nhóm từ listing `approved`. Nháp mới không sửa nhóm công khai cũ. Không thêm bảng, migration, quyền, dữ liệu mẫu hay backfill.
- Trường mới optional để giữ tương thích payload/idempotency hash cũ. Public API trả mảng rỗng nếu dữ liệu cũ chưa có nhóm; client giữ nguyên mảng khi sửa trường khác.
- Dropdown ngành hàng dùng cùng taxonomy đang active và ánh xạ legacy Marketplace. Chọn nhánh bao gồm sản phẩm thuộc các nhánh con. Sửa ánh xạ legacy Quà tặng thành C07-01 (C07-03 là phụ kiện quà tặng).
- Nhu cầu AND ngành hàng AND shop có claim `verified` công khai còn hiệu lực; kết hợp thêm từ khóa nếu có. Không dùng cờ boolean `verified` làm chứng cứ. Claim phải đúng shop, cấp shop (skuId null), đúng thời hạn.
- Mỗi lần đổi một bộ lọc giữ các bộ lọc còn lại và về trang 1; không có nút Áp dụng. Nhấn lại tab active không bỏ chọn.
- Tối đa 12 sản phẩm/trang, desktop 4 cột; mobile 2 cột theo hệ thống CSS hiện hành. Count là tổng sau lọc; khoảng hiển thị và pager tính theo kết quả đó. Page clamp khi catalog được tải lại với ít kết quả hơn.
- Không có kết quả: hướng dẫn ngắn và nút Xóa bộ lọc; reset cả từ khóa, nhu cầu, ngành hàng, xác minh và trang.

## Dữ liệu thật và kiểm thử

Read-only runtime Supabase: 6 sản phẩm công khai, 0 sản phẩm có nhóm B2B. Chúng vẫn xuất hiện ở Tất cả; nhóm riêng sẽ trống cho đến khi chủ shop phân loại và reviewer duyệt. Không tự tạo hoặc công bố phân loại thay người bán.

- `pnpm --filter @enab/api test:business`: test bộ lọc, nhãn giả/hết hạn/sai shop/cấp SKU, đa nhóm, phân trang và mapping Marketplace.
- `pnpm --filter @enab/api test:business:readonly`: chỉ đọc bằng role runtime; kiểm tra truy vấn public catalog và avatar/list-history cho hai phía, không in dữ liệu riêng tư.
- `pnpm --filter @enab/api test:workspace:cloud`: integration luôn rollback; có assertion lưu nhóm, nháp mới giữ nhóm đang công khai, duyệt mới thay nhóm.
- Báo cáo UI và phạm vi xác minh: `reviews/2026-12-22-chat-avatar-business-catalog.md`.
