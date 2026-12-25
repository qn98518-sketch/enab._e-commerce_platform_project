# Hồ sơ bán hàng — mã nghiệp vụ và chống trùng

Trạng thái: hoàn tất kiểm thử trước phát hành trên `codex/test-merge-minh-quan`. Baseline trước phát hành `6fc6588 / dpl_7AZWYv9WDFMaZTr9GFziHhk95XaZ`. Migration `20261223165137_seller_application_identity.sql` đã áp dụng hosted; file được tạo bằng CLI rồi đồng bộ version thực của connector. Commit/deployment và kiểm tra Production xem `docs/handover/releases/2026-12-23-seller-application-menu/verification.md`.

## Đã thực hiện

- Code SEL-YYYYMM-XXXXXX do database cấp một lần, timezone Việt Nam, bộ đếm tháng sáu số và unique constraint. Cấm sửa code/UUID/created_at ở trigger, client không gửi các field hệ thống. Giữ nguyên UUID, FK và ACL nội bộ.
- Backfill6 hồ sơ hiện có theo tháng/ngày tạo; không đổi revision/status/timestamp. Snapshot trước/sau và sau test rollback khớp, counter còn tháng202612/value6, không lưu fixture.
- DTO có code/created_at/updated_at. Summary dùng chung ở danh sách owner và reviewer, có loại chủ thể và nhãn6 trạng thái riêng; không hiện UUID/revision trong metadata chính. Dữ liệu lịch sử/revision vẫn phục vụ audit và kiểm cạnh tranh.
- UI ngăn tạo chủ thể của chính mình đang chờ/appealed trước khi ghi và mở đúng hồ sơ; chủ thể định danh khác vẫn đăng được. API chặn cả pending/appealed/approved của tài khoản khác bằng thông báo không lộ UUID/code/người nộp. Đã khóa bổ sung đường appeal tránh mở lại bản trùng.

## Bằng chứng kiểm thử cuối

- `pnpm --filter @enab/api test:workspace`: **28/28 đạt**. Bao gồm DTO/immutable metadata, strict client fields, canonical subject, pending-cross-account privacy, appeal conflict và hồi quy quyền/nghiệp vụ khác.
- `pnpm --filter @enab/api test:seller-registration:cloud`: **47 checks đạt**, runtime `enab_app` trên hosted Supabase, tất cả fixture/file/thông báo/đơn vị bán thử trong outer ROLLBACK. Kiểm giữ code/ngày tạo qua draft-update-submit-needs_info-update-resubmit-rejected-update-resubmit-approved; key khác cùng chủ thể mở lại; tổ chức khác tạo được; pending cross-account và đại diện cùng tổ chức bị chặn; cạnh tranh giữa hai connection bị khóa. Test trực tiếp sửa code/UUID/created_at bị23514, role API không SELECT/UPDATE counter và không EXECUTE hàm cấp mã.
- `node scripts/seller-registration-ui.mjs` với base local3022 và output tools/seller-application-identity: **16 nhóm đạt**; Auth/API synthetic, chặn cloud. Có metadata/mã không UUID/revision,6 badge có màu khác nhau, UI pending-block và giữ khả năng chọn chủ thể khác; hồi quy prefill/validation/conditional questions/reload/conflict/evidence/tracking/correct-shop CTA; mobile390/320 và chữ200% không tràn ngang. Không pageerror/request ngoài mock.
- Axe WCAG2/2.1 A/AA trong các thẻ hồ sơ6 trạng thái:0 violations. Đã xem trực tiếp ảnh desktop/mobile, không phải audit toàn website.
- Build web/API đạt; web TypeScript và credential-marker scan28 browser assets đạt. `git diff --check` đạt.
- Advisor sau migration: INFO RLS-no-policy trên counter cố ý deny-all (không exposed/grant và test runtime quyền âm tính); warning Auth leaked-password-protection đã có trước. Không mở thêm dữ liệu/role hoặc thay Auth trong lượt này.

Artifacts ở `C:/Users/Admin/Downloads/enab/tools/seller-application-identity/` ngoài Git. UI test không thay cho UAT có đăng nhập thật trên Production mới; giới hạn và kết quả sau phát hành được ghi trong receipt riêng. Không tạo dữ liệu demo lưu thật hoặc thay trạng thái hồ sơ thật.
