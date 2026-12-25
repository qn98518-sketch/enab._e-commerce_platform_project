# UAT checkout bằng phiên đăng nhập thật — 19/12/2026

## Kết quả

Đã hoàn tất luồng trình duyệt thật → web test Vercel → BFF OIDC → API test được bảo vệ → Supabase trên bản `905a7b4acc741343384ecfdb95cfcd3d240f7987`. Không thay source ứng dụng hoặc redeploy trong lượt UAT này.

- Web: https://enab-test-hms-343f.vercel.app — deployment `dpl_BkNwNY2eKxxv2PKyS7jWGH9erbbG`.
- API: project enab-api-test, deployment `dpl_3oRL7nZ6yxkV5NQCUydt6bzYMAKS`.
- Native CUA/node_repl vẫn lỗi khởi tạo tiến trình. Đã dùng Playwright/Chrome cài sẵn trong một cửa sổ kiểm thử riêng, backend thật, không mock/route interception.
- Người dùng tự đăng nhập tài khoản kiểm thử đã chọn trong cửa sổ riêng. Không đọc/xuất cookies, localStorage Auth, access/refresh token, password hoặc OTP. Không thay Auth/protection/TLS để kiểm thử.
- Người dùng duyệt riêng việc tạo và hủy một đơn COD UAT 50.200đ, giữ lịch sử đơn đã hủy. Toàn bộ thao tác nghiệp vụ thực hiện bằng UI; SQL chỉ đọc để đối chiếu.

## Ca đã chạy trực tiếp

| Luồng | Kết quả |
| --- | --- |
| Đăng nhập thật và mở giỏ | Auth/me, cart qua BFF trả 200; cart ID khớp tài khoản kiểm thử được chọn. Giỏ ban đầu trống được ghi nhận trước khi sửa. |
| Thêm/gộp SKU | Thêm móc khóa hai lần thành một dòng số lượng 2; thêm dây buộc tóc thành dòng khác. Sửa số lượng lưu server, reload giữ đúng số lượng/lựa chọn. |
| Mã sai | UAT_INVALID bị server trả 400, hiện lỗi, giữ nguyên các dòng và số lượng. |
| ENAB10/trần giảm | Giỏ 10 × 28.000 + 2 × 37.000 = 354.000đ: giảm đúng 30.000đ, tổng gồm phí 349.000đ. Mã nhập chữ thường được chuẩn hóa. |
| Chỉ mua dòng chọn | Bỏ chọn dây buộc tóc, giảm móc khóa về 1: tiền hàng 28.000, giảm 2.800, phí 25.000, tổng 50.200đ. Reload vẫn giữ dòng dây buộc tóc số lượng 2 ở trạng thái chưa chọn. |
| Form/rà soát | Trường tên trống bị chặn và chỉ rõ lỗi. Dùng tên/địa chỉ/điện thoại dữ liệu kiểm thử, không thay địa chỉ tài khoản. Quay về chỉnh sửa giữ nội dung. Chọn giao nhanh tăng phí/tổng 15.000đ, sau đó quay về tiêu chuẩn và rà soát lại. |
| Responsive thật | Màn rà soát thật không tràn ở 390px/chữ 100% và 200%, 320px/chữ 100%. Viewport/font được đặt lại sau kiểm tra. |
| Xác nhận COD | Tạo đúng một đơn EN-4 giá 50.200đ, paymentStatus unpaid. Có một POST checkouts. Supabase: một dòng móc khóa ×1, held tăng 0→1, voucher_use held, chưa có payment. |
| Reload/kết quả/lịch sử | Reload GET lại cùng checkout/order ID; không gửi POST tạo đơn thêm. Lịch sử hiển thị đúng đơn pending. Dòng chưa chọn vẫn còn trong giỏ. |
| Lượt ENAB10 | Khi đơn còn pending, thử ENAB10 cho dòng còn lại bị từ chối bởi giới hạn 1 lượt/account. |
| Hủy và giải phóng | Hủy qua UI bằng lý do UAT đã duyệt. Reload hiện Đã hủy. DB: reservation released, voucher_use released, held về 0, stock vẫn 10; không có payment hoặc shipment. |
| Dùng lại voucher/khôi phục giỏ | Sau hủy, ENAB10 áp dụng lại được cho dây buộc tóc ×2: giảm 7.400, tổng 91.600đ. Xóa đúng dòng UAT còn lại, giỏ trở lại trống như trước. Revision giữ tính tăng, không reset DB. |

## Bản ghi đối chiếu và dữ liệu còn lại

- Đơn **EN-4**, ID `5d6717d4-326d-45a9-990f-9c30beaedd42`.
- Checkout ID `ab047965-2582-4807-b11a-40c8e47752d6`.
- Kết thúc kiểm tra chức năng: **2026-12-19 10:42:45 UTC**.
- Status cuối `cancelled`, total 50.200, discount 2.800, method cod, payment records 0, shipments 0, orders cho checkout này 1, cart lines 0.
- Hai SKU mẫu được dùng đều stock 10, held 0 sau kiểm tra, khớp trước kiểm tra. Đơn đã hủy và báo giá/lịch sử được giữ để audit theo phê duyệt; không xóa chứng cứ để ép số đơn về 0.
- Runtime logs error/fatal của đúng hai deployment không có nhóm trong cửa sổ 10 phút đã đọc sau UAT. Không ghi nhận pageerror từ runner. Các phản hồi 400 mã sai/voucher hết lượt là kết quả mong đợi.

## Giới hạn còn phân biệt

Giới hạn **chưa UAT phiên đăng nhập thật** ở HANDOVER mục 15 đã được giải quyết bằng quy trình trên. CUA native chưa được sửa ở cấp môi trường; không cần phụ thuộc công cụ đó để hoàn thành lượt này.

UAT này dùng một shop mẫu hiện có. Không tạo shop/nhãn xác minh thật để bổ sung dữ liệu; nhiều shop trên DB thật, nhiều buyer mua món cuối có commit, fulfillment/carrier, thu COD/online và toàn bộ SRS/WCAG vẫn là các phạm vi kiểm thử riêng. Các test shared/UI nhiều shop và Supabase rollback/stock lock ở báo cáo trước giữ nguyên ý nghĩa của chúng.
