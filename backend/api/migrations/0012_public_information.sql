-- Fictional examples only. Existing approved client/demo content takes precedence.
INSERT INTO policy_versions (id,policy_key,title,body,version,owner,effective_at,status)
SELECT 'example-'||k,k,t,b,'mau-1','enab. thử nghiệm','2026-12-16 00:00:00+07','approved'
FROM (VALUES
('purchase','Điều kiện mua hàng','Đăng nhập để đặt hàng. Kiểm tra mẫu sản phẩm, số lượng còn bán, địa chỉ và phương thức nhận hàng. Tổng phải trả bằng tiền hàng trừ ưu đãi cộng phí giao. Trước khi đồng ý, bạn có thể quay lại giỏ để sửa. Sau khi đặt, mở Đơn hàng để xem mã đơn và chính sách đã áp dụng. Không thu tiền thật.'),
('shipping','Vận chuyển','Phục vụ các tỉnh, thành tại Việt Nam. Giao tiêu chuẩn mất 3–5 ngày làm việc, phí cố định 25.000 đ mỗi đơn. Giao nhanh mất 1–2 ngày làm việc, phí 40.000 đ mỗi đơn. Nếu giao thất bại, chọn đơn và gửi yêu cầu cho bộ phận hỗ trợ giao hàng để kiểm tra địa chỉ hoặc hẹn lại.'),
('returns','Đổi trả và hoàn tiền','Trong 7 ngày từ khi nhận, bạn có thể yêu cầu đổi hoặc trả hàng lỗi, hư hỏng hoặc giao sai. Giữ hàng và bao bì, gửi mã đơn, mô tả và ảnh hoặc PDF qua hỗ trợ. Shop chịu phí trả nếu lỗi được xác nhận. Trường hợp đổi ý không thuộc phạm vi mẫu. Hoàn theo phương thức ban đầu trong 5 ngày làm việc sau khi duyệt. Với tiền mặt, bộ phận hỗ trợ xác nhận kênh hoàn riêng. Không nhập thông tin ngân hàng.'),
('protection','Bảo vệ người mua','Báo cáo hàng sai mô tả hoặc chưa nhận được bằng cách chọn đơn và gửi mô tả kèm bằng chứng. Nếu chưa thống nhất với shop, gửi tranh chấp để bộ phận hỗ trợ xem xét. Giữ mã phiếu, vào Yêu cầu hỗ trợ để bổ sung tài liệu và theo dõi kết quả qua lịch sử trạng thái và thông báo.'),
('terms','Điều khoản sử dụng','Chỉ dùng tài khoản và dữ liệu giả lập. Không gửi thông tin thanh toán thật hay tài liệu cá nhân. Xem hết các mục rồi chọn Tiếp tục để đồng ý. Hệ thống ghi tài khoản, phiên bản và thời điểm. Nếu từ chối, đơn chưa được đặt và bạn vẫn có thể xem sản phẩm.'),
('privacy','Quyền riêng tư','Tài khoản, lịch sử xem, lựa chọn ưu đãi, mã đơn, tin nhắn và tệp hỗ trợ dùng để cá nhân hóa, xử lý đơn và trả lời yêu cầu. Shop nhận nội dung trao đổi, nhóm hỗ trợ nhận phiếu và tệp đính kèm. Chính sách mẫu dự kiến lưu lịch sử xem 30 ngày, phiếu và đơn 90 ngày. Dữ liệu thử khác được giữ đến khi đặt lại môi trường. Có thể xóa lịch sử trong tài khoản hoặc gửi phiếu yêu cầu chỉnh sửa hay xóa dữ liệu. Không gửi giấy tờ thật.'),
('accessibility','Tuyên bố trợ năng','Mục tiêu thiết kế là WCAG 2.2 mức AA. Kiểm tra mẫu ngày 16/12/2026 gồm bàn phím và kiểm tra tự động trên màn hình nhỏ. Chưa kiểm tra toàn bộ với trình đọc màn hình hoặc các tệp PDF do người dùng tải lên. Gửi báo cáo bằng văn bản, nêu trang, thao tác và rào cản để nhóm hỗ trợ phản hồi qua phiếu.')
) AS examples(k,t,b)
WHERE NOT EXISTS (SELECT 1 FROM policy_versions WHERE policy_key=k AND status='approved' AND effective_at<=now())
ON CONFLICT DO NOTHING;
CREATE TABLE demo_view_history (
 user_id text NOT NULL, product_id text NOT NULL, viewed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(user_id,product_id)
);
CREATE TABLE demo_vouchers (
 code text PRIMARY KEY, percent integer NOT NULL CHECK(percent BETWEEN 1 AND 100),
 minimum bigint NOT NULL CHECK(minimum>=0), cap bigint NOT NULL CHECK(cap>0),
 starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL CHECK(ends_at>starts_at)
);
CREATE TABLE demo_voucher_uses (
 user_id text NOT NULL, code text NOT NULL REFERENCES demo_vouchers(code),
 order_id text NOT NULL, used_at timestamptz NOT NULL DEFAULT now(),
 lines jsonb NOT NULL, discount bigint NOT NULL,
 PRIMARY KEY(user_id,code), UNIQUE(user_id,order_id)
);
INSERT INTO demo_vouchers VALUES
('ENAB10',10,100000,30000,now()-interval '1 day',now()+interval '30 days'),
('ENAB20',20,500000,80000,now()-interval '1 day',now()+interval '14 days'),
('TRIED5',5,0,10000,now()-interval '7 days',now()+interval '7 days'),
('PAST15',15,0,20000,now()-interval '14 days',now()-interval '1 day');
INSERT INTO demo_voucher_uses(user_id,code,order_id,lines,discount) VALUES ('demo-buyer','TRIED5','EN-00000000','[]',5000);
