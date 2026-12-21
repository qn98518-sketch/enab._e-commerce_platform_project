# UAT Cường bằng hai tài khoản thật trên Production

## Kết quả hiện hành — 21/12/2026

Đã UAT hai danh tính thật độc lập; ủy quyền xem/sửa, conflict phiên bản và thu hồi giữa phiên đạt. Đã sửa/deploy lỗi phục hồi bộ lọc tài chính và notice cũ, rồi sửa focus form; focus11bd881 đã được kiểm tra thật trong Edge owner. Báo cáo và giới hạn chi tiết: `reviews/2026-12-21-cuong-production-uat.md`. Bản sửa hover code316102d đã push branchtest, deploy READY và kiểm tra trực tiếp thành công; receipt ở cuối báo cáo UAT. Ca nộp/tải/từ chối chứng từ0đ đã được người dùng duyệt và hoàn tất bằng hai tài khoản thật; codecfc7b00 sửa message/focus đã push/deploy và UAT lại đạt. Shop UAT đã đóng/khôi phục, giữ1kỳopen và1proofrejected, ledger/payout0. Đọc mục chốtUAT0đ trong báo cáo. Không tự lặp lại ca hoặc tạo hồ sơ mới; nhánh duyệt ghi sổ/ghi nhận đã chi chưa UAT browser dương. Các đoạn tiếp nhận bên dưới là lịch sử.

## Trạng thái tiếp nhận (lịch sử)

Yêu cầu người dùng: UAT hai tài khoản thật, ưu tiên ủy quyền nháp và đối soát tài chính; sửa lỗi và deploy lại nếu có. Chưa chạy browser thật trong lượt này: Browser Use getState thất bại2lần (có reset), node_repl/Computer Use Initialize thất bại cùng lỗi `failed to start helper: The directory name is invalid. (os error267)`. CWD của tác vụ vẫn là `C:/Users/Admin/OneDrive/Tài liệu/ChatGPT/enab` đã không tồn tại. Checkout hợp lệ tại `C:/Users/Admin/Downloads/enab/source`. Đã hỏi người dùng chuyển tác vụ sang thư mục hợp lệ. Không tạo lại OneDrive, không tự mở task mới, không trích xuất cookie/token hoặc thay thế phiên thật bằng fixture.

## Baseline đã đọc — 2026-12-21 12:03 UTC

- Production trước UAT: `dpl_EF1H2CFVGerNmGZzfLSGxsd3LN6i`, code769aa57; Git test reportb752445.
- Chủ shop: `qn98518@gmail.com`, active/verified, không finance.review/listing.review.
- Helper/reviewer: `quannmth03121@fpt.edu.vn`, active/verified, có finance.review/listing.review. Quyền finance.review đã được duyệt30ngày, không tự gia hạn.
- Shop mẫu đang active; shop UAT cũ `Gian hàng UAT — KHÔNG GIAO HÀNG` đang closed. Không tự tác động2đơn pending đang có;5đơn hủy lịch sử giữ nguyên.
- Không settlement/ledger/payout/proof tài chính, không payout_account và không draft_grant. Vì vậy chưa có chứng từ giao dịch thật để duyệt ghi nhận đã chi.

## Chuẩn bị phiên browser

1. Khôi phục Browser Use sau khi người dùng chuyển thư mục tác vụ; lấy inventory mới, chỉ chọn đúng tab/cửa sổ enab. Không điều khiển cửa sổ khác hoặc giả định trạng thái đăng nhập từ lịch sử.
2. Xác nhận tài khoản qua trang tài khoản mỗi phiên, không đọc storage/cookie/token. Nếu cần đăng nhập/reauth, để người dùng tự nhập mật khẩu/OTP bằng takeover được công cụ hỗ trợ.
3. Hai phiên độc lập: chủ shop và helper/reviewer. Lưu bằng chứng UI, thời gian, kết quả mong đợi/thực tế, ID tài nguyên UAT; không lưu thông tin xác thực.

## A. Ủy quyền nháp — phạm vi UAT chính

- Tạo1nháp mới tên bắt đầu `UAT CUONG` có timestamp, không sửa sản phẩm đang bán, không submit/publish.
- View invite1ngày gửi đúng email reviewer; kiểm tra tóm tắt nháp/email/quyền/thời hạn, nhận trong24h, hạn quyền từ thời điểm nhận. Không tự nhận bằng tài khoản chủ shop.
- Người nhận phải xác minh; nhận lời mời lặp không đổi deadline. Xem đúng nháp, không thấy tài liệu nguồn gốc/KYC, đơn hoặc tài chính nhờ grant. Các quyền hệ thống có sẵn của reviewer được kiểm tra riêng.
- Thu hồi view invite, sau đó edit invite7ngày cho cùng nháp. Helper đổi tên/mô tả/giá dự kiến, lưu; reload giữ dữ liệu, journal có đúng actor/time/changes; không ảnh hưởng SKU công khai.
- Chủ shop mở phiên bản cũ: phải xử lý conflict/refresh; gửi duyệt bị chặn đến khi chủ shop rà đúng revision. Chỉ kiểm tra nút/guard, không thực sự gửi duyệt sản phẩm UAT ra queue công khai.
- Helper đang mở editor, chủ shop thu hồi; lần lưu tiếp theo phải bị từ chối và giữ nội dung chưa lưu. Không lách bằng request actor/role do client khai.
- Thử nhiều lần gửi/nút nhanh/reload trong phạm vi cùng lời mời; không gửi email nghiệp vụ, không tạo tài khoản hoặc cấp role mới. Hết test giữ lịch sử grant revoked và nháp có nhãnUAT, không publish.

## B. Tài chính — tách phép kiểm tra không ghi sổ và ghi sổ

Có thể thực hiện trước khi có chứng từ giao dịch thật:

- Chủ shop đọc dashboard/period/currency/as-of và các trạng thái rỗng; không nhầm doanh thu với đã chi. Không phí mẫu3%/5%.
- Reviewer mở khu vực đối soát thật; chủ shop không mở được quyền review chỉ nhờ biết URL.
- Kiểm tra form ngày/kỳ/amount/loại chứng từ và liên kết phạm vi shop, stale revision/retry; giữ các trường khi lỗi. Không nhập token bằng console.
- Kiểm tra thông tin nơi nhận chỉ masked; không dùng số ngân hàng thật nếu người dùng chưa chọn và tự reauth.

Kịch bản nộp/từ chối có thể chuẩn bị sau khi thống nhất dữ liệu cụ thể:

- Dùng shop UAT cũ cô lập: tạm active nhưng `published_at=NULL`, bảo đảm không xuất hiện catalog/shop công khai; ghi lại giá trị ban đầu và đóng/khôi phục khi xong.
- Tạo1kỳ mở không chồng lấn trong shopUAT, tối đa1đề nghị bút toán thử có chứng từ ghi rõ `UAT — KHÔNG PHẢI BIÊN NHẬN/CHUYỂN TIỀN`, sau đó reviewer từ chối với lý doUAT. Không thêm dòng ledger, không tạo/đánh dấu payout succeeded. Giữ hồ sơ rejected phục vụ đối chiếu, không xóa sổ tài chính.
- Chứng từ và mã tài nguyên, ngày kỳ, số tiền đề nghị phải được chốt cụ thể trước khi chạy. Không tái sử dụng phê duyệt84.200đ của lần UAT checkout cũ cho nghiệp vụ tài chính này.

Để UAT dương đến duyệt nơi nhận/chốt kỳ/ghi nhận đã chi qua browser, cần một trong hai cơ sở được người dùng duyệt rõ: hồ sơ giao dịch thật phù hợp, hoặc kế hoạch dữ liệu tài chínhUAT hoàn toàn cô lập, được đánh dấu và không coi là chuyển tiền thật. Không tự tạo biên nhận ngân hàng giả hoặc xác nhận đã nhận tiền khi không có căn cứ. Các nhánh ghi sổ dương đã được kiểm tra API/database hai danh tính trong transaction luôn rollback ở lượt tích hợp trước; không gọi đó là UAT browser thật.

## C. Hồi quy các chức năng khác

- Đơn: tìm mã/trạng thái/ngày, chi tiết đúng shop, hạn xử lý; chỉ đọc các đơn thật hiện có. Không xác nhận/bàn giao/hủy2đơn pending của người dùng.
- Chi phí riêng: nếu cần thêm thử, chọn giá trị/nhãnUAT và phạm vi cụ thể; không ảnh hưởng ledger.
- Voucher: nháp riêng mãUAT, giữ tắt, không đổi ENAB10 hoặc mã đã công bố; cần SKU hợp lệ của shop.
- Phản hồi đánh giá: không thay đánh giá thật của khách để thử. Dùng dữ liệu thử hợp lệ nếu có, nếu không ghi trạng thái chưa có dữ liệu.
- Mẫu trả lời: chỉ điền vào composer, không gửi tin đến khách thật. Nếu tạo mẫuUAT, tên rõ và giữ nhật ký.
- Keyboard/focus/modal/mobile/zoom200%, loading/error/empty/forbidden và tốc độ chuyển trang.

## Khi gặp lỗi

Lưu bước tái hiện và kỳ vọng/thực tế trước sửa. Sửa tối thiểu, kiểm thử liên quan, commit/push branch test, deploy đúng project Services hiện tại; không đổi Auth/SMTP/protection/role/DB schema nếu chưa cần và chưa có kế hoạch cụ thể. Đối chiếu alias và code snapshot cuối. Không cam kết đã UAT nếu công cụ browser chưa truy cập được phiên thật.
