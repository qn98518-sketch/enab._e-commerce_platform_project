# Bàn giao Admin Portal V1.3

**Máy mới hoặc vừa merge?** Dùng [hướng dẫn chạy nhanh](khoi-dong-nhanh.vi.md) với `pnpm admin:demo`. Chế độ này tự tạo PostgreSQL, chỉ cần một cửa sổ lệnh và chạy ở cổng **4320**. Bỏ qua phần chuẩn bị máy và hai cửa sổ PowerShell bên dưới. Khi dùng bảng nghiệp vụ, thay cổng 4310 trong các liên kết bằng 4320 hoặc dùng Ctrl+K trong trang demo.

Phần cài đặt dưới đây dành cho người đã có dữ liệu dự án và muốn thử trên bản sao của `enab_local`.

## Vào trang quản trị

Nếu hai dịch vụ đã chạy **trên máy của bạn**, mở [Admin Portal](http://127.0.0.1:4310/admin/portal). Địa chỉ này luôn trỏ về máy đang mở trình duyệt. Gửi đường dẫn cho đồng nghiệp không giúp họ truy cập máy của bạn. Khi trình diễn từ xa, hãy chia sẻ cửa sổ trình duyệt và giữ kín cửa sổ chứa mã.

1. Trong PowerShell chạy `pnpm admin:manual`, tìm dòng `system` để quản lý nhân sự hoặc `verification` để duyệt hồ sơ Seller. Chỉ sao chép giá trị mã bên cạnh tên vai trò.
2. Dán vào **Mã truy cập** và chọn **Đăng nhập**. Trước khi đăng nhập, thanh **Không gian làm việc** phải ẩn. Nếu nhập sai, thông báo nằm giữa ô nhập và nút đăng nhập, rồi biến mất khi sửa mã.
3. Tại **Tổng quan vận hành**, nhấn **Ctrl+K** để tìm màn hình. Trên điện thoại, dùng nút menu. Chọn **Chi tiết** để xem hồ sơ. Khi xử lý, kiểm tra đối tượng, trạng thái đích và lý do trước khi chọn **Xác nhận thao tác**.
4. Chọn **AD / Đăng xuất** để đổi vai trò. Phiên có thời hạn một giờ. Khi hết hạn, đăng nhập lại bằng mã của lần chạy hiện tại. Nếu còn đường dẫn của vai trò cũ, mở lại địa chỉ đầu trang không kèm phần sau dấu #.

Đây là môi trường kiểm thử nội bộ. Cổng 4311 chạy bản HTML tham chiếu Admin-00. Đường dẫn `/admin` của marketplace cũng là một giao diện riêng. Dùng đúng địa chỉ **127.0.0.1:4310/admin/portal** để nghiệm thu.

## Chuẩn bị máy Windows

**Máy mới** cần Git, Docker Desktop, Node.js 24 theo môi trường đã kiểm thử, pnpm 12.25.1 và bộ dữ liệu PostgreSQL cục bộ đã chuẩn bị. Trong thư mục cha dành cho bản sao mới, chạy

```powershell
git clone --branch Cuog https://github.com/qn98518-sketch/enab._e-commerce_platform_project.git
Set-Location enab._e-commerce_platform_project
node --version
pnpm --version
pnpm install --frozen-lockfile
```

Nếu đã có dự án, mở thư mục gốc chứa `package.json` và kiểm tra `git status -sb`. Giữ lại thay đổi đang làm trước khi chuyển nhánh. Nếu thiếu pnpm, dùng `npm install --global pnpm@12.25.1`, mở lại PowerShell và kiểm tra phiên bản.

**Điều kiện dữ liệu.** Git không chứa volume Docker hay mật khẩu. Nhờ người phụ trách CSDL chuẩn bị bản dữ liệu thử nghiệm đã ẩn thông tin riêng tư, có dữ liệu mẫu và hai schema `enab`, `cuog`. Công cụ hiện dùng container `enab-cuong-postgres-1`, database `enab_local`, user `enab_owner`, cổng máy chủ `55432`. Đặt `PG_PASSWORD` tương ứng trong `apps/api/.env` trên máy riêng. Giữ các biến khác đang có. Không gửi tệp này qua Git hoặc nhóm chat. Không reset database, chạy seed lại hoặc trỏ vào Supabase dùng chung.

### PowerShell 1 · frontend

Mở Docker Desktop. Từ thư mục gốc, chạy

```powershell
docker start enab-cuong-postgres-1
docker port enab-cuong-postgres-1 5432
docker exec enab-cuong-postgres-1 pg_isready -U enab_owner -d enab_local
docker exec enab-cuong-postgres-1 psql -U enab_owner -d enab_local -c "SELECT to_regnamespace('enab'), to_regnamespace('cuog');"
pnpm admin:web
```

Kiểm tra cổng 55432, thông báo **accepting connections**, hai tên schema và **Ready**. Nếu thiếu container hoặc schema, dừng tại bước đó và kiểm tra bộ dữ liệu với người phụ trách. Hai schema hiện diện chưa đảm bảo đủ dữ liệu cho mọi kịch bản.

### PowerShell 2 · API và dữ liệu tạm

Mở cửa sổ thứ hai tại cùng thư mục gốc và chạy

```powershell
pnpm admin:manual
```

Chờ 11 mã theo vai trò. Dịch vụ NestJS chạy trên cổng 4313 và thao tác trên bản sao `ops_test_…` của `enab_local` có thêm dữ liệu UAT. Giữ cả hai cửa sổ mở. **Nhấn Enter trong cửa sổ 2 sẽ kết thúc phiên và xóa bản sao**, kể cả nhân sự, lịch sử và dữ liệu vừa tạo trong lần thử. Mỗi lần chạy mới cấp bộ mã khác.

## Chọn vai trò và luồng trình diễn

Mở liên kết sau khi đăng nhập đúng vai trò. Mỗi dòng là một kịch bản mẫu. Xem [danh mục 150 màn hình](screens.md) để tra trạng thái và [ma trận 11 vai trò](permissions.md) để tra quyền xem, sửa và thực hiện thao tác. `system` quản trị hệ thống và không mặc nhiên có quyền của các phòng ban khác.

| Vai trò | Điểm bắt đầu | Thao tác và kết quả cần quan sát |
| --- | --- | --- |
| system | [Nhân sự](http://127.0.0.1:4310/admin/portal#staff) | Tạo nhân sự, cấp quyền, khóa và kiểm tra nhật ký theo hướng dẫn bên dưới. |
| verification | [Hồ sơ Seller](http://127.0.0.1:4310/admin/portal#seller-app) | Tìm UAT Seller, chọn Duyệt, chọn Đạt và nhập lý do. Kiểm tra cửa hàng tại #stores. Chỉ duyệt một lần trên mỗi bản sao. |
| catalog | [Danh mục](http://127.0.0.1:4310/admin/portal#taxonomy) | Kích hoạt danh mục, tạo sản phẩm và SKU cho cửa hàng đang hoạt động. Kiểm tra điều chỉnh tồn tại #stock-history. |
| content | [Banner](http://127.0.0.1:4310/admin/portal#banners) | Tạo, trình duyệt, duyệt, xuất bản rồi ẩn. Đối chiếu #cms-versions. |
| operations | [Đơn hàng](http://127.0.0.1:4310/admin/portal#orders) | So sánh chi tiết và #order-timeline. Thao tác phụ thuộc trạng thái đơn và bằng chứng liên quan. |
| support | [Yêu cầu hỗ trợ](http://127.0.0.1:4310/admin/portal#tickets) | Tìm UAT Support, phân công, trả lời và đối chiếu #support-messages. |
| finance | [Thanh toán](http://127.0.0.1:4310/admin/portal#payments) | Kiểm tra đối soát tại #reconcile và thông tin che bớt tại #bank-accounts. Không có giao dịch ngân hàng thật. |
| b2b | [Đăng ký B2B](http://127.0.0.1:4310/admin/portal#b2b-app) | Tìm UAT Bulk. Với cửa hàng đủ điều kiện, cấp Pilot và kiểm tra #b2b-grants. |
| academy | [Khóa học](http://127.0.0.1:4310/admin/portal#courses) | Tạo, trình duyệt, duyệt, xuất bản và tải lại để xác nhận trạng thái. |
| moderator | [Bài viết](http://127.0.0.1:4310/admin/portal#posts) | Duyệt, ẩn và khôi phục UAT Post. Kiểm tra #moderation-history. |
| impact | [Đồng thuận](http://127.0.0.1:4310/admin/portal#consents) | Đối chiếu người thụ hưởng và đồng thuận. Tạo báo cáo thử tại #impact-report bằng dữ liệu giả. |

## Admin-02 · kiểm tra cấp và thu hồi quyền

Dùng cửa sổ A thông thường và cửa sổ B InPrivate hoặc một hồ sơ trình duyệt khác. Hai tab thông thường dùng chung cookie. Với các đường dẫn bắt đầu bằng #, thay phần sau `/admin/portal` trên thanh địa chỉ.

| Bước | Thực hiện | Kết quả mong đợi |
| --- | --- | --- |
| 01–03 | A đăng nhập bằng `system`, tải lại, mở #roles và #permissions. | Phiên vẫn hoạt động. Xem được vai trò và ma trận quyền. |
| 04–05 | Xem #sessions, đăng xuất, đăng nhập lại và mở #access-log. | Xem được phiên và sự kiện đăng nhập, đăng xuất. Không lộ mã truy cập. |
| 06 | Tại #staff, chọn **+ Tạo mới**. Nhập tên UAT Cuong, vai trò `catalog`, phạm vi `catalog` và lý do thử nghiệm. Ghi lại ID. | Sau khi tải lại, nhân sự ở trạng thái **Chờ duyệt**, chưa được cấp mã. |
| 07 | Tại #role-assignments, mở đúng ID, chọn **Cấp quyền theo nhiệm vụ**. Thử để trống lý do rồi nhập lý do và xác nhận. | Lần đầu bị chặn. Lần sau chuyển sang **Đang hoạt động**. Sao chép mã riêng trước khi đóng hộp thoại vì mã chỉ hiển thị một lần. |
| 08–09 | B đăng nhập bằng mã vừa cấp. Mở #products, sau đó thử #staff, #roles, #seller-app và #audit. | Xem được sản phẩm. Bốn màn hình còn lại báo **Không có quyền truy cập** và không hiển thị dữ liệu được bảo vệ. |
| 10–11 | A tạm khóa đúng nhân sự thử tại #staff và nhập lý do. B nhấn F5 rồi thử lại mã nhân sự. | Tài khoản chuyển sang **Tạm khóa**. B mất phiên và không đăng nhập lại được. |
| 12 | A mở #audit, đối chiếu ID và thao tác tạo, cấp quyền, khóa. | Có lịch sử xử lý nghiệp vụ, tách biệt với #access-log. |
| 13 | Khi không có người khác dùng bản sao, A tạm khóa vai trò `catalog` ở #roles. B thử mã `catalog` gốc trong PowerShell 2. A **kích hoạt lại vai trò** rồi B thử lại. | Mã gốc bị từ chối khi vai trò bị khóa và dùng được sau khi kích hoạt. Không dùng mã của nhân sự đã khóa cho bước này. |

## Kiểm thử, giới hạn và bàn giao lỗi

**Tình trạng nghiệm thu khi bàn giao** — Admin-01 đã được người phụ trách kiểm tra thủ công. Admin-02 mới kiểm tra một phần. Chưa xác nhận hoàn tất thủ công Admin-03 đến Admin-10. Các kết quả mong đợi trong tài liệu là tiêu chí cần kiểm tra. Dùng [kịch bản theo giai đoạn](manual-testing.md) để tiếp tục.

Để chạy lại kiểm thử tự động, lưu bằng chứng đã che dữ liệu nhạy cảm, nhấn Enter ở PowerShell 2 và chờ dịch vụ thoát. Giữ frontend chạy. Trong cửa sổ 2, chạy lần lượt

```powershell
pnpm admin:test
pnpm admin:browser
```

Đối chiếu kết quả cho 11 vai trò, 3 lần kiểm tra axe và 150 màn hình trên Edge. Bộ kiểm thử trình duyệt kiểm tra điều hướng, tiêu đề, tải và hiển thị dữ liệu cùng một số thao tác. Vẫn cần nghiệm thu bằng mắt và kiểm tra nghiệp vụ theo từng luồng. Khi xong, dùng Ctrl+C ở cửa sổ 1. Giữ nguyên volume Docker.

| Hiện tượng | Cách xử lý |
| --- | --- |
| Không nhận lệnh pnpm | Kiểm tra phiên bản Node và pnpm trong PowerShell mới, xem phần chuẩn bị máy. |
| Frontend báo thiếu @enab/shared/academy | Dừng frontend và chạy lại `pnpm admin:web` từ thư mục gốc để biên dịch gói dùng chung. |
| Không đăng nhập được hoặc 401 | Kiểm tra cửa sổ 2, mã hiện tại, tài khoản bị khóa và thời hạn phiên. Nếu chưa có phiên, yêu cầu workspace ban đầu có thể trả 401. |
| Cổng 4313 bận | Kiểm tra phiên thủ công đang chạy. Không chạy bộ kiểm thử tự động đồng thời với phiên này. |
| Không có quyền hoặc 403 | Kiểm tra vai trò và đường dẫn. Đổi vai trò bằng đăng xuất rồi đăng nhập lại. |
| Lưu thất bại với 409 | Dữ liệu có thể đã đổi ở tab khác. Tải lại và xem trạng thái mới trước khi quyết định tiếp. |
| Bảng trống | Kiểm tra bộ lọc, dữ liệu mẫu và sự kiện đầu vào. Một số màn hình cần dữ liệu từ kênh khác. |

Khi báo lỗi, ghi mã bài thử, commit từ `git rev-parse --short HEAD`, vai trò, đường dẫn, ID dữ liệu thử, các bước, kết quả mong đợi và thực tế. Che mã, cookie và thông tin cá nhân trong ảnh. Không đưa tệp môi trường vào báo cáo.

## Ghi chú cho lập trình viên

[Giao diện Next.js](../../apps/web/app/admin/portal/page.tsx) dùng proxy phát triển trên máy cục bộ và cookie HttpOnly. [API NestJS](../../apps/api/operations/server.ts) kiểm tra phiên, quyền và điều kiện chuyển trạng thái. Dữ liệu nằm trong PostgreSQL với các schema enab, cuog và admin_ops. [Công cụ dựng bản sao và kiểm thử API](../../apps/api/operations/check.mjs) và [kiểm thử trình duyệt](../../apps/api/operations/browser.mjs) mô tả các kịch bản có thể chạy lại.

Mã phát từ PowerShell chỉ dành cho phát triển cục bộ. Chưa có SSO sản xuất, triển khai công khai hoặc kết nối thanh toán thật. Một số thao tác ghi trực tiếp vào bảng nghiệp vụ, một số lưu quyết định xét duyệt hoặc trạng thái nội bộ. Sự kiện bên ngoài và xác nhận từ nhà cung cấp cần tích hợp riêng.
