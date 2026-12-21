# UAT Production Cường — đang chờ khôi phục công cụ browser

Thời điểm checkpoint: 2026-12-21T12:05:41.176600+00:00

Yêu cầu: hai tài khoản thật, ưu tiên nháp và tài chính. Đã đọc trạng thái DB/roles, chưa tạo dữ liệu UAT hoặc thao tác browser trong lượt này. Browser Use và Computer Use đều lỗi khởi động os267; đường dẫn OneDrive cũ không tồn tại, checkout Downloads hợp lệ. Đã hỏi người dùng chuyển thư mục tác vụ. Kế hoạch tại docs/phase1/cuong-production-uat-plan.md.

Không thay thế bằng browser fixture, không đọc token, không kết luận đã đăng nhập thật. Không tác động2đơn pending hiện có. Không có chứng từ/nơi nhận/kỳ/ledger/payout thật để duyệt chi; cần chốt dữ liệu UAT hoặc hồ sơ thật trước phần ghi sổ.

Sau khi người dùng báo đã chuyển thư mục: đã gọi lại Browser Use, reset rồi khởi tạo lại; reset Node REPL/Computer Use rồi khởi tạo lại. Cả hai vẫn lỗi os267. Metadata trực tiếp từ list_projects/list_threads xác nhận task 01a27909-8614-7ff2-be3c-f2f54342e08f và project enab. vẫn có cwd/rootPath là C:/Users/Admin/OneDrive/Tài liệu/ChatGPT/enab; chưa thấy project Downloads trong inventory. Cần thêm thư mục Downloads/enab/source vào sidebar và chuyển chính cuộc trò chuyện này sang đó, rồi mở lại. Chưa có browser state hay authenticated UAT, không sửa code/deploy hoặc thay đổi dữ liệu Production.

Checkpoint khôi phục đường dẫn: người dùng đã đổi Local project settings; list_projects hiện trỏ C:/Users/Admin/Downloads, nhưng list_threads của chat hiện tại vẫn lưu cwd OneDrive đã mất. Đã reset/retry Browser Use (os267) và thử move_thread_to_project cùng project; metadata cwd vẫn không đổi. Đã trình người dùng lựa chọn tạo đúng một thư mục rỗng tại cwd cũ để helper khởi động (không sao chép/link project), hoặc bàn giao sang chat mới. Chưa có quyết định tại checkpoint này; chưa tạo thư mục cũ, chưa chạy browser thật hay thay đổi Production.

Checkpoint sau chấp thuận mới: đã tạo đúng thư mục rỗng C:/Users/Admin/OneDrive/Tài liệu/ChatGPT/enab theo yêu cầu người dùng, không copy hoặc link project. Kiểm tra Get-ChildItem -Force tại đó không có mục nào. Source vẫn C:/Users/Admin/Downloads/enab/source. Sau reset Browser Use, lỗi os267 đổi thành kernel exited/code1; stderr `windows sandbox failed: CreateProcessWithLogonW failed: 3`. Node REPL sau reset cũng lỗi giống hệt; exec_command mặc định sandbox cùng lỗi CreateProcessWithLogonW3, còn exec chẩn đoán chỉ đọc qua escalation chạy được. Cả CWD cũ, visualizations root và thư mục Temp đều tồn tại, node24.16 được tìm thấy. Đã xem `codex sandbox --help`, không chạy uninstall, không đổi quyền/settings bảo mật, không gọi helper nội bộ trực tiếp. Cần người dùng thoát hẳn/mở lại Codex để khởi tạo lại runtime, sau đó thử getState bằng công cụ chính thức. Chưa có browser inventory/phiên đăng nhập, không đọc cookie/token, không tạo dữ liệu UAT hoặc deploy. Chỉ cập nhật tài liệu checkpoint.

Sau restart: Browser Use vẫn lỗi kernel Windows sandbox CreateProcessWithLogonW3. Đã tìm tài liệu chính thức learn.chatgpt.com/docs/windows/windows-sandbox và báo cáo openai/codex#69384 trùng triệu chứng. Đã chạy đúng phép thử một lệnh: codex -c windows.sandbox=mxc sandbox --include-managed-config --permission-profile :workspace -- cmd.exe /d /c echo MXC_OK, workdir source. Kết quả MXC_OK, exit0; Windows build26300. Cấu hình chỉ đọc hiện windows.sandbox=elevated, chưa thấy prefer_mxc được đặt. Đã hỏi chấp thuận chỉ bật features.prefer_mxc=true, giữ elevated fallback và managed permissions, không full access. Chưa sửa config tại checkpoint này. Không có browser inventory/UAT hay thay đổi Production.

## UAT đăng nhập thật đã chạy — 21/12/2026, từ 20:56 giờ Việt Nam

- Khôi phục công cụ thành công sau khi người dùng duyệt bật `features.prefer_mxc=true` trong cấu hình Codex; giữ `windows.sandbox=elevated` làm fallback. Không lưu/sao chép cấu hình hay thông tin xác thực vào repo. Thư mục OneDrive cũ chỉ là thư mục rỗng tương thích; source luôn ở Downloads/enab/source.
- Hai phiên thật độc lập, xác nhận bằng /profile: IAB qn98518@gmail.com (owner), Chrome Guest quannmth03121@fpt.edu.vn (helper/reviewer). Không đọc cookie/token/storage phiên thật. Không thao tác Google Sheets hoặc app khác.
- Tạo 1 nháp riêng `UAT CUONG 20261221 — KHÔNG ĐĂNG BÁN`, product742436fa-3041-4c72-86d7-05f6ab59200b, listing e4ee2ef4-5432-4ad7-aace-6fa29533c76f. Giá dự kiến10000, tồn0, không ảnh/submit/publish, không thay6SKU công khai hoặc2đơn pending.
- View grant8dc14024-4a7d-4d18-8927-42ad9efb792a: đúng recipient nhận; chỉ xem, trường disabled/không nút lưu; hết quyền đúng accepted_at+1ngày. Owner thu hồi, tải nháp tiếp bị từ chối.
- Edit grantda4d1bdc-33f9-48d8-ac6d-0e6680082cda: nhận trước24h, accepted_at+7ngày; helper sửa mô tả và lưu, revision3→4. Nhật ký ghi đúng actor/time/before/after. Không có nút submit/publish hoặc tài liệu nguồn gốc riêng trong editor helper.
- Tab owner cũ thử autosave revision3: server chặn, hiện hai bản để so sánh; chọn dùng bản máy chủ giữ mô tả helper. Owner rà revision mới thành công; DB kiểm lại revision6, assistance_revision=reviewed_revision=1, statusdraft. Nhận xét ban đầu về nút rà soát chưa phản hồi không phải lỗi quyền: thao tác đổi bước có autosave, sau khi bước lưu xong endpoint owner-review và DTO cập nhật đúng.
- Trong lúc helper đang giữ nội dung chưa lưu, owner thu hồi. Lần PATCH tiếp bị từ chối, textarea vẫn giữ nguyên nội dung cục bộ; DB không có đoạn `UAT CHƯA LƯU SAU THU HỒI`. Hai grant kết thúc revoked, không cấp role.
- Finance: owner xem dashboard0đ, reviewer thấy khu vực độc lập; owner mở /admin?section=finance bị từ chối đúng. Chưa có đơn completed/thu đủ tiền, payout destination, ledger, settlement, payout hoặc proof tài chính.

### Lỗi tái hiện và bản sửa đang chuẩn bị phát hành

1. Tại owner /seller?section=finance nhập từ2027-01-01 đến trước2026-12-20. API từ chối đúng nhưng UI xóa cả ô ngày (`dateControlCount=0`), hiện `Dữ liệu không hợp lệ` cùng `Đang tải` mãi; không thể sửa bộ lọc. Đã sửa giữ các bộ lọc ngoài phần phụ thuộc data, validate bằng hợp đồng sellerPeriod, có Xóa bộ lọc, tách loading/error, giữ form và snapshot trong cùng scope, bỏ phản hồi cũ/khác actor-shop-query, khóa nút ghi khi dữ liệu đang tải/lỗi. Scope đổi thì xóa snapshot ngay khi render.
2. Sau helper lưu thành công rồi lưu bị thu hồi, UI còn thông báo thành công cũ bên cạnh lỗi mới. Đã sửa xóa notice cũ khi bắt đầu mutation; áp dụng tương tự finance.

Kiểm tra trước deploy: web TypeScriptcheck PASS;9seller-tools contract/BFF tests PASS; web production build PASS; kiểm tra 28 browser assets không phát hiện credential marker. Chưa gọi các kiểm tra này là UAT bản sửa Production. Ca chứng từ tài chính0đ trên shopUAT đang chờ người dùng phê duyệt cụ thể; chưa reopen shop hoặc ghi hồ sơ tài chính.

### Release bản sửa UAT

Webcheck PASS;9seller-tools/BFF tests PASS; webbuild PASS và browser asset credential-marker scan28files PASS. Đã commit/push `faf2ddbc354827956bd1363c92ba868ac7605e7d` lên codex/test-merge-minh-quan. Project Vercel được kiểm lại đúng prj_5UysmXkFi1yioW0sOfxGTyTPS7Io/team_aabfzWMLRVXlDc9QMx1KSnYA, frameworkservices, node24, protectionall_except_custom_domains, không Gitlink. Đã xác nhận alias cũ vẫn dpl_EF1H2CFVGerNmGZzfLSGxsd3LN6i trước phát hành; tạo dpl_HXHLm2kfihChq8uAGAoty7AnoaLf bằng manifest468files, chỉ upload2component đổi, giữsourcefile cache từ bản đã kiểm chứng. Không đổi env/Services/protection/Auth/SMTP/DB/role. Manifest tại tools/cuong-production-uat/release/source-manifest.json ngoài git source. Đang đợi READY và UAT lại bản sửa; chưa kết luận phát hành đã đạt kiểm tra.


### UAT sau deploy faf2ddb

- dpl_HXHLm2kfihChq8uAGAoty7AnoaLf READY; cả hai alias trỏ đúng deployment.7HTTP checks PASS: health200/no-store, signin/seller200 không Vercel Login, guest/invalid bearer401, cross-origin có bearer giả đúng cú pháp403. Ca cross-origin không bearer trả401 là thứ tự guard, không phải lỗi ứng dụng.
- Owner session thật trên bản mới: nhập from2027-01-01/to2026-12-20 hiện lỗi khoảng ngày rõ, dateControlCount1 (không mất ô ngày), loadingfalse, nút ghi disabled; nội dung form gửi chứng từ giữ nguyên. Xóa bộ lọc: ngày trống, nút ghi bật lại sau tải, nội dung form vẫn giữ. Reviewer Chrome reload thực nút toolbar cũng thấy UI Xóa bộ lọc mới.
- Mở kỳ với ngày đảo ngược bị từ chối và giữ ngày/nội dung; không tạo kỳ. Tái hiện thêm lỗi focus: activeElement lại thuộc form Gửi chứng từ, placeholderEN-123, dù người dùng gửi form Lập kỳ. Bản sửa tiếp theo chỉ đưa focus về form thực sự vừa submit; không đổi validation/rule/DB.
- Hồi quy helper bằng grant43e92cba-3380-4957-aab8-ca38630ea036 (cùng một nhápUAT, edit7ngày): đúng reviewer nhận, sửa mô tả và lưu revision6→7; thu hồi khi giữ nội dung chưa lưu; lần lưu sau từ chối. UI đã sửa có forbiddenVisible=true, oldSuccessStillVisible=false, unsavedTextRetained=true. Owner tải bản server và rà đúng revision thành công. Grant thứ3 cũng revoked; nháp chưa submit/publish.
- Ca tài chính0đ vẫn đang chờ trả lời phê duyệt; chưa reopen shop, không kỳ/proof/ledger/payout mới. Không ghi nhận chi tiền giả.
