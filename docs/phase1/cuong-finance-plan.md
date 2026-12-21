# Kế hoạch tài chính thủ công Cường

Đã APPLIED 2026-12-21; tham chiếu cuong-integration.md và migration20261221063733. Không dùng các route /local/finance, mock payout hoặc operator flag từ Cuog.

- Người bán: chỉ finance.read, expense.manage/voucher.shop/reply theo quyền có sẵn. Chi phí tự nhập tách ledger chính thức. Không được sửa, xóa hoặc tự duyệt ledger/payout/đích nhận.
- Người xét độc lập: finance.review. User đã duyệt quannmth03121@fpt.edu.vn, grantor qn98518@gmail.com, 30 ngày, hết hạn 2027-01-20 06:37:44 UTC; SQL cụ thể scripts/provision-cuong-finance-reviewer.sql. Đã cấp đúng finance.review, không admin, không tự gia hạn.
- Tạo kỳ từ đơn completed và payment succeeded, chống trùng source_key. Hàng hóa, giảm giá theo bên tài trợ, phí chứng minh được và hoàn tiền thực tách dòng; không tự áp3%/5%. Phí giao thu hộ hiển thị riêng, không coi là doanh thu hàng hóa hoặc tự phân bổ khi chưa có căn cứ.
- Kỳ [starts_on,ends_on) theo ngày Việt Nam, chỉ chốt kỳ đã kết thúc. Dòng chính thức giữ nguyên; sai lệch có hồ sơ tham chiếu dòng gốc và chứng từ. Điều chỉnh được duyệt thêm dòng bù vào kỳ mở, không sửa kỳ đã chốt.
- Chứng từ riêng, theo request key, reference, amount, thời điểm, người nộp và reviewer. Bốn loại: xác minh đích nhận, dòng phí/điều chỉnh, xác nhận kỳ, ghi nhận khoản chi. Reviewer không được là chủ shop hoặc người nộp. Không tin cờ local/headers/role do browser khai.
- Chỉ tạo bản ghi chi pending cho kỳ approved và destination đã xác minh, số tiền khớp net và unique settlement. Không gọi API ngân hàng. Chưa rõ kết quả giữ pending/tra soát, không tạo khoản mới. Chứng từ nhận tiền được duyệt độc lập mới ghi succeeded/paid một lần; không đồng nghĩa app đã thực hiện chuyển tiền.
- Đích nhận lưu mã hóa từ phần Lâm, đọc luôn masked. Reviewer đối chiếu chứng từ với số tài khoản nhập lại trong bước xác minh; backend so khớp transient, không ghi full number vào audit hoặc response. Không thay/ghi đè PAYOUT_DATA_KEY.
- Dữ liệu thật hiện không có kỳ/ledger/payout. Không seed giao dịch, tài khoản, mẫu phí hoặc chứng từ giả vào Production. Integration fixtures phải rollback.

Đã kiểm tra bằng transaction ROLLBACK enab_app: chặn tự duyệt/sai số tài khoản, bút toán bù, chốt đúng net và chi lặp. Kết quả deploy ứng dụng tách riêng trong báo cáo phát hành.
