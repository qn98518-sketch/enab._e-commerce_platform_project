# Admin tích hợp trên Cuog

## R00 — nền aa61644

Truy cập /admin bằng tài khoản có quyền. Dùng /admin?section=taxonomy hoặc /admin?section=reviews để đối chiếu phản hồi của BA. /admin/portal#orders chuyển sang /admin?section=orders trong bản phát hành. Riêng máy chủ phát triển ở cổng 4310 và bản demo ở 4320 giữ luồng thử bằng mã. Không gửi mã thử đến Supabase.

Đã lấy các phần Admin và phụ thuộc trực tiếp từ main, gồm các hợp đồng dùng chung, quyền, kênh B2B, CMS, Academy, Community, giao diện duyệt Seller, điều hướng và proxy. Không áp dụng toàn bộ bản phát hành vào Cuog. Phải kiểm tra lại xung đột khi ghép với main. Không chạy migration trên Supabase. Các ghi chú phát hành và kiểm thử đám mây của nhóm trong thư mục này mô tả bản gốc.

Tab Tích hợp trong [ma trận](outputs/R00-aa61644/Admin-integrated.xlsx) dùng mã ADM để ghép TRACEABILITY.md. Ba tab cũ giữ kết quả demo. Không dùng 57 chênh lệch của demo làm số lỗi của bản tích hợp. Bản tích hợp có 150 màn, trong đó 8 màn thử, 1 trang tra cứu 59 luồng kèm đồng hồ. Tra cứu được luồng chưa chứng minh giao nhận từ đầu đến cuối.

Đã kiểm tra bản tích hợp bằng test:admin, test:admin:postgres với PGlite 0.3.14 tách khỏi dự án, TypeScript, build web và admin-cuong-ui.mjs dùng Edge với API và phiên giả. Không dùng tài khoản thật. Nghiệm thu theo quyền, RLS và nghiệp vụ thật vẫn chờ kiểm tra.

## Bàn giao R15

Đã thử ghép main `aa61644` với Cuog `9b70e0b` trong worktree tách biệt. Không cập nhật main. R15 bổ sung tài liệu, ma trận và dọn khoảng trắng CSS. Nếu một nhánh thay đổi tiếp, cần so sánh lại từng tệp. Không dùng chiến lược chọn một phía cho toàn bộ dự án.

### Cách lặp lại cho trưởng nhóm

1. Chạy `git fetch origin` và kiểm tra `git log -1 --oneline origin/main`. Tạo nhánh thử bằng `git worktree add -b review-admin ../review-admin origin/main`, sau đó `cd ../review-admin`.
2. Chạy `git merge --no-commit --no-ff origin/Cuog`. Dùng `git diff --name-only --diff-filter=U` để xem xung đột. Với hai phiên bản trên có 18 tệp.
3. Giữ Marketplace của main bằng `git restore --source=HEAD --staged --worktree -- apps/web/features/marketplace/Marketplace.tsx`. Tệp này chứa thay đổi của nhóm ngoài Admin.
4. Đã dùng các bản Cuog sau khi đối chiếu với main. Chỉ áp dụng danh sách này khi nội dung hai nhánh còn khớp bản thử.

```powershell
git restore --source=MERGE_HEAD --staged --worktree -- apps/api/package.json apps/api/scripts/admin-portal.test.ts apps/api/scripts/admin-workflows-postgres.cjs
git restore --source=MERGE_HEAD --staged --worktree -- apps/api/src/admin/operations.ts apps/api/src/admin/service.ts apps/api/src/admin/source-tables.ts apps/api/src/admin/tables.ts apps/api/src/admin/workflow-rules.ts apps/api/src/admin/workflow-tables.ts
git restore --source=MERGE_HEAD --staged --worktree -- apps/web/app/admin/portal/page.tsx apps/web/features/admin/AdminPortal.tsx apps/web/features/admin/CategoryForm.tsx apps/web/features/admin/CmsAdmin.tsx apps/web/features/admin/Practice.tsx apps/web/features/admin/admin.module.css apps/web/features/workspace/SellerManagement.tsx scripts/admin-cuong-ui.mjs
git diff --name-only --diff-filter=U
git diff --cached --check
git diff --cached --stat
```

5. Hai lệnh kiểm tra đầu không được báo xung đột hoặc lỗi khoảng trắng. Kiểm tra cả các tệp tự ghép vì Cuog còn chứa bộ demo và công việc backend cũ. Chạy `pnpm install --frozen-lockfile`, `pnpm --filter @enab/api test:admin`, `pnpm exec tsc -p apps/api --noEmit`, `pnpm exec tsc -p apps/web --noEmit` và `pnpm --filter web build` với cấu hình web thử. Để hủy lần ghép thử chưa commit, chạy `git merge --abort` trong worktree thử.

### Giới hạn nghiệm thu

- R02–08 kiểm tra trình bày quy tắc danh mục, ẩn Màn liên quan, quyền, so sánh hồ sơ, sửa danh mục, B2B, thời hạn và chênh lệch thanh toán. Kiểm tra lại dữ liệu thực theo từng vai trò.
- R09 xem trước văn bản nháp và ảnh đã lưu. Kiểm tra bản công khai theo lịch và từng kênh riêng.
- R10 chặn khóa đội còn lịch ở phía nhân viên. Người dùng không cần quyền đọc hồ sơ đội. Cần thử hai giao dịch tranh suất cuối trên PostgreSQL.
- R11–13 kiểm tra ngưỡng điểm, phiên bản quyền Community và số chủ thể trong báo cáo mới sau khi rút đồng thuận. Báo cáo cũ là ảnh chụp tại thời điểm tổng hợp.
- R14 có 59 hướng dẫn tra cứu. Cần đối chiếu từng luồng ở cả nguồn và đích, kể cả lỗi và thử lại. Nhật ký kiểm tra cục bộ không thay thế xác nhận của BA.
- Cả 214 mã vẫn chờ UAT. Khi nghiệm thu ghi vai trò, dữ liệu thử, bước thực hiện, kết quả, bằng chứng và mã commit. Không ghi token, khóa hoặc thông tin cá nhân vào ma trận.

### Kết quả chạy cục bộ

| Kiểm tra | Cuog 9b70e0b | Bản ghép thử |
|---|---|---|
| test:admin | 84/84 | 84/84 |
| TypeScript API và web | Đạt | Đạt |
| Build web và rà soát dấu hiệu lộ khóa | 49 tệp trình duyệt | 77 tệp trình duyệt |
| Edge, phiên và API giả lập | 44/44 | 44/44 |
| admin:demo:test, PostgreSQL 17 dùng một lần | 11 nhóm, 162 màn | 11 nhóm, 162 màn |
| test:admin:postgres, PGlite | Đạt | Chưa chạy riêng |

Các con số 162 màn demo, 150 màn tích hợp và 214 yêu cầu có phạm vi khác nhau. Không cộng các số này để báo cáo tiến độ.
