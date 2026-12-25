# UAT Production Cường — kết quả hiện hành và lịch sử kiểm thử

> Trạng thái mới nhất: UAT hai tài khoản thật đã hoàn tất luồng ủy quyền nháp và ca tài chính0đ nộp/từ chối được duyệt. Bản sửa validation tiếng Việt/focus `cfc7b00` đã push/deploy Production và kiểm tra lại thành công. Shop UAT đã đóng/khôi phục; giữ đúng1kỳopen và1proofrejected, không ledger/payout. Các nhánh duyệt ghi sổ/ghi nhận đã chi chưa thuộc ca UAT này. Các checkpoint bên dưới là lịch sử; kết quả cuối ở mục chốt UAT0đ.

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

### Release focus tiếp theo

Bản sửa focus đã qua webcheck và webbuild; scan28browserassets PASS. Lần commit đầu không chạy vì automatic approval review báo workspace hết credits; không bypass, không có commit/push nào được thực hiện tại thời điểm lỗi. Sau khi user yêu cầu tiếp tục, retry đúng hành động đã thành công: commit/push11bd8810becc63de6dc74ce07213b3369ce72b5e lên branchtest. Tạo dpl_kN8wsDhKJEPzJ7T3cjBL3WmptxQz từ manifest468files, chỉ uploadSellerFinance.tsx mới; rollback dpl_HXHLm2kfihChq8uAGAoty7AnoaLf. Manifest riêng tại tools/cuong-production-uat/focus-release/source-manifest.json. Chưa chốt UAT focus bản mới trước khi kiểm tra trực tiếp.

### Production 11bd881 READY — còn chốt focus bằng phiên owner

- Deployment dpl_kN8wsDhKJEPzJ7T3cjBL3WmptxQz READY; immutable enab-e-commerce-platform-hmhw09kza-hms-343f.vercel.app. Hai alias chính đã xác nhận trỏ đúng deployment. Source code11bd8810becc63de6dc74ce07213b3369ce72b5e, digestc98636898922428b474b99a6ddd6482e5502703e1fd1295174b36a9f57a900c6.7HTTP smoke checks PASS/no-store như release trước.
- Phiên reviewer Chrome Guest vẫn đăng nhập và thấy đối soát, Xóa bộ lọc, chưa có chứng từ. Khi kết nối lại công cụ, inventory browser rỗng và báo `Local browser access is unavailable for this chat`; native Chrome vẫn dùng được. Chưa thể kiểm tra focus cuối trên owner IAB, không được ghi nhận là UAT focus PASS.
- Đã yêu cầu người dùng mở thêm cửa sổ Chrome thường/Edge bằng qn98518@gmail.com, giữ Chrome Guest reviewer. Không trích token/cookie, không điều khiển giao diện Codex để lách giới hạn browser. Đang chờ phiên owner native.
- Đồng thời ca chứng từ0đ trước đó vẫn chưa được trả lời phê duyệt cụ thể. Chưa tạm mở shopUAT hoặc tạo settlement/proof/ledger/payout. Lượt này chưa kiểm thử ghi nhận đã chi vì không có hồ sơ chi thực tế. Không gọi các smoke/build/unit hoặc fixture lịch sử là bằng chứng browser dương của toàn bộ tài chính.

### Chuẩn bị hai phiên native độc lập

Người dùng báo đã mở ownerChrome, inventory có Chrome459242 (reviewer cũ) và Chrome12782820 (cửa sổ mới). Đọc /profile ở cửa sổ mới xác nhận thực tế vẫn là quannmth03121@fpt.edu.vn, account92cb30de-fbad-4d9d-9a10-4e196f9ed98d; UIChromeGuest(2) cho thấy chung Guest profile. Không coi thông báo đã đăng nhập là bằng chứng đúng danh tính khi UI mâu thuẫn; không đổi role hay đăng xuất reviewer.

Đã mở Edge bằng API launch_app chính thức, chọn đúng window22413486/MSEdge từ inventory, mở trang signin enab có next=/seller?section=finance và điền sẵn email qn98518@gmail.com. Không nhập/đọc mật khẩu hoặc OTP. Đang chờ người dùng tự đăng nhập đúng Edge. CUA native handles trong phiên hiện tại: edgeOwnerApp22413486, reviewerApp459242; bindings có thể mất sau idle, phải lấy inventory mới nếu mất. Chưa chốt UATfocus11bd881; không có thay đổi mã nguồn/DB/cloud trong lượt chuẩn bị phiên này.


### Chốt UAT focus và hai vai trò thật trên Production 11bd881

- Người dùng tự đăng nhập Edge owner. Đọc /profile xác nhận qn98518@gmail.com/account e51f31a6-983c-476e-9c4c-d1fec5129b85; Chrome Guest reviewer là quannmth03121@fpt.edu.vn/account92cb30de-fbad-4d9d-9a10-4e196f9ed98d. Hai phiên độc lập; không lấy credential/token/cookie.
- Ca focus thực tế: form Lập kỳ đối soát, bắt đầu20/12/2026, kết thúc trước19/12/2026. Đối chiếu cả hai ngày trong native AX trước khi bấm Mở kỳ. Hệ thống báo Dữ liệu không hợp lệ, giữ nguyên ngày và nội dung; ảnh màn hình cho thấy focus xanh trở về ô Ngày bắt đầu của chính form này, không nhảy sang form chứng từ. PASS trên bản Production mới; không tạo kỳ.
- Lần kiểm tra quyền cuối: Edge owner mở /admin?section=finance nhận Bạn không có quyền đối soát tài chính. Chrome reviewer cùng URL hiển thị Đối soát tài chính độc lập và dữ liệu thật. PASS.
- Đọc bổ sung bằng owner: Chi phí riêng tải xong hiển thị chưa có chi phí, nói rõ không thay sổ chính thức; Thống kê không có giao dịch phù hợp và nói rõ chỉ tính completed/thu đủ tiền; ưu đãi shop chỉ có6SKU đúng shop, không hiện ENAB10 nền tảng như mã riêng của shop; phản hồi đánh giá có trạng thái rỗng; mẫu trả lời nói rõ chỉ điền composer, không tự gửi. Không tạo chi phí/voucher/reply/template hoặc gửi tin. Đây là smoke đọc, không phải UAT ghi đủ mọi nhánh.
- Đối chiếu Supabase sau test: cả3grant đều revoked; product742436fa-3041-4c72-86d7-05f6ab59200b vẫn draft/published_atNULL; shop UAT18f016db-c5d6-4dbc-8e46-d6b618c11812 vẫn closed, published_at gốc giữ nguyên. settlement0/manual_finance_proof0/ledger_entry0/payout0; vẫn2đơn pending. Không cấp/gia hạn role, không đổi auth/protection/env.
- Phát hiện thêm lỗi CSS trực tiếp: tab Tài chính đang chọn và các nút chính khi hover bị selector hover nền xanh nhạt ưu tiên hơn selector nền xanh đậm, chữ trắng mất tương phản. Đang sửa selector hover của nhóm nút chính/tab được chọn để giữ nền xanh đậm; không đổi điều hướng/nghiệp vụ.
- Đã nhắc lại lựa chọn UAT chứng từ0đ bằng câu hỏi riêng: chưa có trả lời tại checkpoint này. Không coi xác nhận đăng nhập là duyệt ghi hồ sơ tài chính. Nhánh duyệt/ghi sổ/đã chi chưa có UAT browser dương và không được tuyên bố đã hoàn tất.


### Bản sửa tương phản hover

Đã thêm selector hover riêng cho tab aria-pressed=true, nút submit và nút chính dialog trong phạm vi cuong-tools: nền#00473f/chữ trắng; nút phụ vẫn hover xanh nhạt. Giữ outline bàn phím. Web production build (bao gồm TypeScript) PASS,28browserassets credential-marker scan PASS. Không thêm unit test lặp lại selector cho thay đổi CSS nhỏ; cần kiểm tra native UI sau deploy. Chưa có thay đổi API/DB/role/env.


### Chốt phát hành và kiểm tra bản hover — 21/12/2026 15:09 UTC

- Code `316102d1eed08a10441c7325f06eec07a7094aef` đã commit/push branch `codex/test-merge-minh-quan`; deployment `dpl_EDKSX5dXDmTQk7ZLMDQ4ovxUD9c6` READY. Immutable `enab-e-commerce-platform-35e0hh26j-hms-343f.vercel.app`; cả hai alias `enab-e-commerce-platform.vercel.app` và `enab-e-commerce-platform-hms-343f.vercel.app` trỏ đúng deployment mới.
- Kiểm lại project/team/Services/Node24/protection trước phát hành; không Gitlink, vì vậy đã deploy qua authenticated Vercel MCP. Upload đúng một CSS mới, giữ manifest468files từ bản kiểm chứng trước. Digest manifest mới `799e5adf012bb3969886a2a808f323699d8f8f4bf479679cc0ac5dd19a85454f`; không gọi đây là git archive byte-exact vì baseline cache có chuẩn hóa EOL lịch sử. Report/docs không thuộc manifest runtime. Rollback `dpl_kN8wsDhKJEPzJ7T3cjBL3WmptxQz`.
- Bảy HTTP smoke PASS: health200/no-store, signin/seller200 không VercelLogin, finance guest/bearer giả401, cross-origin POST không bearer401/có bearer giả403. Cả7có nosniff/no-store. Artifact không chứa credential tại `../tools/cuong-production-uat/hover-release/http-result.json`, manifest cùng thư mục.
- Native Edge owner reload bản mới: click Chi phí riêng, rê chuột vẫn ở chính tab được chọn; screenshot nền xanh đậm/chữ trắng đọc rõ (lỗi cũ nền nhạt/chữ trắng đã hết). Tab sang Thống kê vẫn có viền focus rõ, trang chi phí tải xong đúng. Tương phản màu khai báo trắng/#00473f khoảng10.64:1, trước trắng/#e5f5f3 khoảng1.12:1; đây không phải chứng nhận WCAG toàn app.
- Chrome reviewer reload toolbar sau phát hành, hiển thị Đối soát tài chính độc lập và Cập nhật22:08:58 21/12/2026. Kết thúc Edge ở tài chính chủ shop, Chrome ở tài chính reviewer. Không đăng xuất hoặc đổi role.
- UAT dương về nộp/từ chối chứng từ0đ còn chờ người dùng chọn; chưa mở shop hoặc tạo hồ sơ. Kiểm tra nơi nhận/chốt kỳ/ghi nhận đã chi qua browser chưa hoàn tất do chưa có hồ sơ hợp lệ được chọn. Không suy rộng các kết quả trên thành toàn bộ chức năng Cường/SRS đã UAT hết.

Vercel get_runtime_errors cửa sổ10phút sau phát hành trả No runtime errors found. Đây chỉ là quan sát trong cửa sổ được chọn, không thay cho kiểm toán bảo mật hoặc kiểm thử mọi nhánh.


### UAT chứng từ0đ được duyệt và đang chạy

Người dùng đã cho phép cụ thể UAT0đ và đóng lại shop. Đã xác nhận lại /profile: ownerEdge e51f... và reviewerChrome92cb..., đúng hai email đã chốt. Baseline trước: shopUATclosed/published_at2026-12-19T18:53:23.25151Z, settlement0/proof0/ledger0/payout0,2đơn pending, reviewer còn finance.review. Đã lưu snapshot hoàn nguyên ngoài source tại tools/cuong-production-uat/finance-zero-uat/baseline.json.

Tạm active đúng shop18f016db-c5d6-4dbc-8e46-d6b618c11812/published_atNULL bằng SQL có điều kiện baseline; catalog0, không đủ điều kiện sampleGroups (không inclusion_preview). Chủ shop qua UI tạo đúng1kỳ73ea0a88-b8cc-4c48-9549-75a7db962d6c từ19/12 đến trước20/12/2026, open/tổng0đ. Qua UI nộp đúng1proof44e7f0c8-1213-4555-baa2-c23f1dd94907, kindsettlement/amount0/referenceUAT-CUONG-FINANCE-0-20261221. PDF1230bytes ghi rõ UAT ONLY/NOT A RECEIPT/NOT A BANK TRANSFER; không chứa thông tin ngân hàng. Owner thấy Chờ duyệt, không có nút quyết định. Reviewer chọn đúngshop, tải file qua UI riêng tư thành công; file tải khớp byte-for-byte với fixture. Không đọc credential hoặc gửi API giả lập danh tính.

Ca reviewer nhập lý doUA bị chặn; DB vẫnsubmitted/reviewed_bynull, không ledger/payout. Phát hiện lỗi UX: Zod hiện thông báo tiếng Anh; đang sửa message hợp đồng thành tiếng Việt và focus trường đầu tiên bị lỗi, xóa notice cũ ở nhánh validation. Chưa ghi quyết định từ chối; giữ đúng1hồ sơ này để kiểm tra sau deploy, không tạo thêm chứng từ. Sau hoàn tất phải đóng/khôi phục shop.

Bản sửa validation đã qua9seller-tools/BFF tests và web production build/TypeScript; scan28browserassets PASS. Đang phát hành để kiểm tra lại trên cùng proof UAT duy nhất trước quyết định từ chối. Không đổi schema/quyền/runtimeconfig.


### Chốt UAT0đ — PASS và đã hoàn nguyên shop, 21/12/2026 15:28 UTC

- Bản sửa `cfc7b0049f1fddeba3f900417a27e58527662b48`: message `financeDecision.reason` tối thiểu3ký tự được Việt hóa; khi validation fail xóa notice cũ và focus theo tên trường lỗi trong chính form quyết định. Không đổi quyền/nghiệp vụ tiền/schema.9seller-tools/BFF tests PASS; web production build/TypeScript và credential-marker scan28assets PASS.
- Đã commit/push lên codex/test-merge-minh-quan, deploy qua Vercel MCP đúng project/team/Services/Node24, giữ protectionall_except_custom_domains và env/bindings hiện có. Deployment `dpl_C27qqUHwgiG3nRNcsFhttLNZoRWu` READY, immutable `enab-e-commerce-platform-mvz3eao86-hms-343f.vercel.app`; hai alias Production đều xác nhận trỏ đúng. Rollback `dpl_EDKSX5dXDmTQk7ZLMDQ4ovxUD9c6`. Manifest468files chỉ thay2sourcefiles; digestd658107a89f7dd83fb70727d18b5329d61fbb6e2dc00fbe864355ef83464f9d6. Giữ lưu ý EOL baseline/cache như release trước, không tuyên bố gitarchivebyte-exact.
- Reviewer Chrome reload bằng toolbar, chọn lại đúng shopUAT và proof44e7f0c8-1213-4555-baa2-c23f1dd94907. Nhập lý doUA: UI báo `Nhập căn cứ quyết định ít nhất 3 ký tự.`, không còn thông báo tiếng Anh, giữUA. Screenshot xác nhận viền focus ở textarea Căn cứ quyết định. Ca invalid không ghi quyết định.
- Reviewer chọn mặc định Từ chối / yêu cầu nộp lại, ghi lý do `TỪ CHỐI UAT 0đ: tệp minh họa kiểm thử, không phải chứng từ giao dịch hoặc chuyển tiền thực. Kết thúc ca nộp/từ chối đã được người dùng phê duyệt; không ghi sổ và không chi trả.` UI xác nhận Đã ghi quyết định, hồ sơ hiện Chốt kỳ · Từ chối, lý do xuất hiện và nút quyết định biến mất.
- Owner Edge reload thật bằng toolbar và chọn lại shopUAT: thấy đúng hồ sơ0đ/Từ chối/cùng lý do sau tải lại; không có nút Đối chiếu và quyết định. Đây là xác nhận UI hai tài khoản thật, không thay bằng fixture hoặc SQL giả actor.
- Đã hoàn nguyên shop18f016db-c5d6-4dbc-8e46-d6b618c11812 về closed, published_at nguyên bản2026-12-19T18:53:23.25151Z bằng UPDATE có điều kiện baseline. CatalogUAT0. Không xóa lịch sử, không đụng profile hoặc SKU/tồn.
- DB cuối: đúng1settlement73ea0a88-b8cc-4c48-9549-75a7db962d6c/open/approved_bynull/approved_atnull; đúng1manual_finance_proof44e7f0c8-1213-4555-baa2-c23f1dd94907/rejected/kindsettlement/amount0. submitted_bye51f31a6-983c-476e-9c4c-d1fec5129b85 lúc15:18:47.399257Z, reviewed_by92cb30de-fbad-4d9d-9a10-4e196f9ed98d lúc15:26:38.167244Z. Audit có đúng1submitted củaowner và1rejected củareviewer. Ledger0, payout0; vẫn2đơn pending. Kỳopen được giữ làm lịch sửUAT, không phải kỳ đã duyệt hoặc đã chi.
- Tám HTTP smoke PASS sau deploy, gồm guest tải đúngfileproof trả401/JSON/no-store, không lộ PDF. Các ca health/signin/seller/guest/bearer giả/cross-origin giữ đúng200/401/403, nosniff/no-store. Vercel runtime errors trong10phút kiểm tra không có lỗi được ghi nhận; không suy rộng thành kiểm toán bảo mật đầy đủ.
- Artifact ngoài source: tools/cuong-production-uat/finance-zero-uat/baseline.json (restored=true), restore-shop.sql, PDFfixture và reviewer-download.pdf (khớp byte-for-byte), release/source-manifest.json và http-result.json. Không chứa mật khẩu/token hoặc cấu hình bí mật. Không chạy lại ca này hoặc tự mở shop/tạo chứng từ mới từ sự chấp thuận đã sử dụng xong.
- Phạm vi đã hoàn thành: nộp/tải/từ chối và phản hồi, validation/focus, dữ liệu lưu lại đúngactor, không ghi sổ/chi. Chưa UAT browser dương về duyệt chứng từ giao dịch thật, duyệt nơi nhận, chốt kỳ cóledger hoặc ghi nhận đã chi; không tạo chứng từ ngân hàng giả để lấp các nhánh đó.
