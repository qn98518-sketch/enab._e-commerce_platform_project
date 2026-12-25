# Phát hành tích hợp chọn lọc Cuog — 2026-12-21

Production: https://enab-e-commerce-platform.vercel.app

- Commit ứng dụng: `769aa570ad100778fcbe3094cdec0e452616e450`, đã push `codex/test-merge-minh-quan`. Core `de470e7`, chỉnh bộ chọn shop `1906c22`, chỉnh quay lại lời mời sau đăng nhập `769aa57`.
- Deployment `dpl_EF1H2CFVGerNmGZzfLSGxsd3LN6i` READY, arn1; cả alias chính và enab-e-commerce-platform-hms-343f.vercel.app cùng deployment.
- Snapshot 468 file lấy từ Git, không .env/cache, SHA256 `ffd6852bb3d7ba77edbafb5cd04fa4179328d5b3b77d4cc1d9c2b3217869cc8f`.
- Receipt/manifest/ảnh/HTTP/browser: `tools/cuong-integration/production/` ở root bàn giao. Commit báo cáo tiếp theo chỉ sửa tài liệu; đối chiếu runtime bằng git-source-parity.json.

Nguồn đúng `Cuog@a86ba39b2424ed2de3b893e7913fc1b89b98af5b`; 28 FR + 9 NFR của Cường theo DOCX SHA256 `a9d8c7f7570b96b4efc1e494ece4b40d690360ed16d20a09720034996b5317ca`. Không merge nguyên nhánh, không lấy header/homepage/global UI hoặc local-seller token panel. Ma trận: [cuong-integration](../docs/phase1/cuong-integration.md).

## Kết quả

Ủy quyền nháp/email đã xác minh/24h/1-7-30 ngày, review đúng revision và chặn tự duyệt; đơn bán/tìm lọc/hạn xử lý/nhiều kiện/giao lại/hoàn kho có chứng từ; COD tách giao hàng; tài chính thực và sổ bù append-only/đối soát/chi thủ công độc lập; chi phí riêng/thống kê/voucher shop/phản hồi đánh giá/mẫu tin nhắn. Dùng lại support/inbox/after-sales hiện có.

Đã áp dụng đúng 6 migration Supabase 20261221063207, 063733, 064733, 065110, 070342, 071312; chỉ 2 bảng chứng từ riêng tư mới. Quyền finance.review riêng cho quannmth03121@fpt.edu.vn theo user duyệt, grantor qn98518@gmail.com; hết hạn 2027-01-20 06:37:44 UTC, không admin/không tự gia hạn. Không thay Auth/SMTP/PAYOUT_DATA_KEY/Vercel protection/service topology, không kết nối DB local.

## Bằng chứng kiểm tra

- API/web Production build; scan 28 browser assets.
- 123 unit/API/BFF hồi quy; 14 tập trung Seller Tools/readiness; 4 redirect unit, gồm từ chối domain ngoài/query trùng/ID sai.
- Supabase role enab_app: 41 seller-tools + 41 parcel/COD/return + 39 workspace hồi quy; fixture luôn ROLLBACK. Parcel lượt cuối dùng đúng shop UAT đóng và không công bố ra transaction khác.
- 10 nhóm UI fixture local, gồm guest đăng nhập qua provider mock local rồi quay lại đúng lời mời, thu hồi chặn tab cũ, retry giữ nội dung/key, đơn giản không mất nháp, reflow320/640/chữ200%; 0 pageerror.
- 15 HTTP API local thật.
- 22 HTTP Production anonymous + 7 nhóm browser Production không mock; API riêng trả401 JSON/no-store, không chuyển đăng nhập Vercel; catalog6, policy sample không công khai; 0 pageerror.
- Vercel runtime errors: không có cluster trong cửa sổ10 phút kiểm tra sau deploy. Không tuyên bố không còn mọi lỗ hổng hoặc chứng nhận WCAG.

Sau rollback có6SKU/5đơn lịch sử, UATclosed/tồn2/held0 và0grant/proof/payout thử. Kiểm tra cuối **2026-12-21 11:40 UTC**:6SKU,7đơn tổng; bảng grant/financeproof/shipmentproof/payout vẫn0, UATclosed/tồn2/held0. Không xóa hoặc sửa dữ liệu phát sinh ngoài transaction test. PostgreSQL sequence có thể có khoảng trống do rollback.

## Lỗi đã sửa trong tích hợp

Payload retry khác nội dung; quyền helper mở rộng/self-review; owner-review đúng phiên bản; ảnh helper/tài liệu nguồn gốc; quota gửi lại chứng từ; truy vấn SKU view; timestamp shipment_event; correlation policy tệp hỗ trợ; modal hiện khi chưa mở; toggle đơn giản chậm; chi tiết đơn stale; input tài chính phải gõ UUID; AuthForm không giữ lời mời sau sign-in. Bản cuối có unit, browser và build tương ứng.

## Phạm vi còn phụ thuộc vận hành

SEL-09.03 và SEL-05.06 chưa mở booking vì chưa có đối tác/địa bàn/slot/phí thật; không dùng nhà cung cấp mẫu. Tài chính chỉ ghi nhận chứng từ chi, không thực hiện chuyển tiền ngân hàng và không áp phí3%/5% mẫu. COD thu đủ toàn đơn; giao một phần rồi thất bại cần chứng từ nhận lại đủ kiện trước khi hủy toàn đơn. Hoàn tiền theo dòng tiếp tục qua after-sales, tách giao dịch hoàn thực tế.

Chưa UAT browser đăng nhập thật trên Production cho các màn mới; kiểm tra quyền nghiệp vụ đã dùng hai danh tính thực trong test rollback API/database. Leaked Password Protection Disabled là cảnh báo Supabase cũ; tham khảo [hướng dẫn](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection), không thay gói/cấu hình ngoài phạm vi.

Rollback bản Auth gần nhất: `dpl_EhWsa5GsQTK6DtcxEbFpnvx6E4hr` (giữ API/schema Cuong). Baseline trước Cuong: `dpl_8fZRaZHEGRqd3kpzCUz9nmStHdtq`; đọc kế hoạch drain nháp/proof pending trong tài liệu trước khi quay về UI cũ. Không drop lịch sử hay vô hiệu guard review.

Đối chiếu nguồn có xét Git EOL trên Windows: 464/468 file khớp byte với git archive; 4 file cập nhật bổ sung dùng LF khớp raw Git blob, trong khi archive xuất CRLF. Chỉ khác xuống dòng, không khác nội dung; manifest giữ SHA của đúng byte đã upload. git-source-parity.json ghi rõ bốn file và cách kiểm tra, không yêu cầu deploy lại vì đổi EOL.
