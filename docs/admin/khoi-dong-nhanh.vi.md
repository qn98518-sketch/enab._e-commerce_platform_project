# Chạy Admin Portal sau khi clone hoặc merge

Mỗi máy tự chạy một bản demo riêng. PostgreSQL, cấu trúc bảng, dữ liệu giả lập, mã đăng nhập, API và giao diện đều được khởi động bằng một lệnh. Không cần xin tệp `.env`, bản sao dữ liệu, mật khẩu của Cường hoặc tài khoản Supabase.

## 1. Lấy mã nguồn

**Trưởng nhóm** có thể merge nhánh `Cuog` qua pull request vào nhánh tích hợp của nhóm. Sau khi merge, lấy phiên bản mới của nhánh đó rồi mở thư mục gốc chứa `package.json`. Không cần chuyển về `Cuog`. Khi xử lý xung đột, giữ các lệnh `admin:demo*`, thư mục `apps/api/operations`, cấu hình TypeScript liên quan, giao diện `apps/web/app/admin/portal`, gói `packages/shared` và các tệp SQL trong `archive/cuog-api/shared/sql`. Dù nằm trong archive, các tệp SQL này vẫn được dùng để dựng bản demo.

**Thành viên muốn thử trước khi merge** có thể dùng PowerShell trong thư mục cha trống và chạy

```powershell
git clone --branch Cuog https://github.com/qn98518-sketch/enab._e-commerce_platform_project.git
Set-Location enab._e-commerce_platform_project
```

## 2. Chuẩn bị một lần

Cài Node.js 24, pnpm 12.25.1 và Docker Desktop ở chế độ Linux containers. Mở Docker Desktop và chờ Docker Engine sẵn sàng. Nếu thiếu pnpm, chạy `npm install --global pnpm@12.25.1` rồi mở lại PowerShell. Lần đầu cần Internet để tải các gói và ảnh `postgres:17-alpine`.

```powershell
node --version
pnpm --version
docker info
pnpm install --frozen-lockfile
```

Sau khi cập nhật mã nguồn, chạy lại lệnh install nếu tệp khóa hoặc phụ thuộc thay đổi. Không cần chạy migration, seed hay Docker Compose thủ công.

## 3. Mỗi lần mở Admin

Từ thư mục gốc, trong **một cửa sổ** PowerShell, chạy

```powershell
pnpm admin:demo
```

1. Chờ dòng **Temporary database ready** cùng 11 mã. Lần đầu có thể mất vài phút. Giữ cửa sổ lệnh mở.
2. Mở **[Admin Portal trên máy này](http://127.0.0.1:4320/admin/portal)**. Dùng đúng `127.0.0.1` và cổng 4320.
3. Sao chép riêng mã ở dòng `verification`, dán vào **Mã truy cập** và chọn **Đăng nhập**. Kiểm tra **Tổng quan vận hành** và thanh điều hướng.
4. Mở [Hồ sơ Seller](http://127.0.0.1:4320/admin/portal#seller-app), tìm **UAT Seller** và chọn **Chi tiết**. Để thử duyệt, chọn **Duyệt**, chọn **Đạt**, nhập lý do và xác nhận. Tải lại và kiểm tra [cửa hàng](http://127.0.0.1:4320/admin/portal#stores).
5. Đăng xuất, mở lại [trang đầu](http://127.0.0.1:4320/admin/portal) và đăng nhập bằng mã `system`. Mở [Nhân sự quản trị](http://127.0.0.1:4320/admin/portal#staff). Vai trò này quản lý nhân sự và phân quyền. Dùng `catalog` để quản lý sản phẩm hoặc `support` để tìm **UAT Support** trong [phiếu hỗ trợ](http://127.0.0.1:4320/admin/portal#tickets).

Mã chỉ dùng trên máy đang chạy và thay đổi theo mỗi lần khởi động. Phiên đăng nhập kéo dài một giờ. Không gửi ảnh chụp mã cho người khác. Xem [hướng dẫn nghiệp vụ](ban-giao.vi.md), [quyền theo vai trò](permissions.md) và [danh mục màn hình](screens.md). Với hướng dẫn cũ dùng cổng 4310, giữ nguyên phần sau dấu # và đổi cổng thành 4320.

## 4. Dừng hoặc bắt đầu lại

**Nhấn Enter trong cửa sổ chạy demo sau khi đã thấy các mã.** Chờ lệnh kết thúc. Toàn bộ dữ liệu của lần thử bị xóa. Chạy lại `pnpm admin:demo` để có bộ dữ liệu mới. Ảnh PostgreSQL vẫn được Docker lưu để lần sau không phải tải lại.

Mỗi lần chạy tạo một container `enab-admin-demo-…` với mật khẩu ngẫu nhiên và dữ liệu tạm trong bộ nhớ. PostgreSQL dùng cổng ngẫu nhiên trên loopback, NestJS dùng 4323 và Next.js dùng 4320. Chế độ này không sao chép hoặc sửa `enab_local`. Các máy không đồng bộ với nhau. Một số bảng như đơn hàng hoặc thanh toán có thể trống. Không dùng bản demo làm hệ thống thật hoặc nhập thông tin cá nhân.

## 5. Kiểm tra sau khi merge

Dừng demo trước. Chạy từng lệnh từ thư mục gốc. Mỗi lệnh tự tạo và thu dọn môi trường riêng.

```powershell
pnpm admin:demo:test
pnpm admin:demo:browser
```

- Lệnh đầu kiểm tra API, nghiệp vụ và ranh giới quyền của 11 nhóm.
- Lệnh sau cần Microsoft Edge. Kiểm tra kết quả 150 màn hình và các lần kiểm tra axe. Đây là kiểm thử tự động với dữ liệu mẫu. BA vẫn cần đối chiếu giao diện và các nghiệp vụ thực tế.

## Khi gặp lỗi

| Dấu hiệu | Cách xử lý |
| --- | --- |
| Không tìm thấy lệnh admin:demo | Xem `git status -sb` và kiểm tra đang ở thư mục gốc của phiên bản đã nhận thay đổi. |
| Docker không kết nối hoặc không kéo được ảnh | Mở Docker Desktop, kiểm tra `docker info` và thử `docker pull postgres:17-alpine`. |
| EADDRINUSE hoặc Next.js báo lock | Đóng phiên demo cũ hoặc dừng Next.js đang chạy trong cùng thư mục. Không dừng database dự án. |
| Không đăng nhập được | Dùng đúng URL cổng 4320 và mã của lần chạy hiện tại. Kiểm tra vai trò trước khi mở liên kết nghiệp vụ. |
| Máy tắt đột ngột khi chạy | Dùng `docker ps --filter "name=enab-admin-demo-"` và đối chiếu đúng tên container mà lệnh demo đã in. Nếu còn chạy, dùng `docker stop TEN_CONTAINER_DEMO` với đúng tên đó. Không dùng lệnh xóa toàn bộ volume. |
