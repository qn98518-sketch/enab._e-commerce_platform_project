# enab. Marketplace và Seller Hub — Giai đoạn 1

**[Chạy thử Admin Portal sau khi clone hoặc merge](docs/admin/khoi-dong-nhanh.vi.md)** · Bật Docker Desktop, chạy `pnpm install --frozen-lockfile` rồi `pnpm admin:demo`. Không cần cài PostgreSQL hoặc tạo tệp môi trường cho bản demo.

**Bàn giao dự án** · [Bắt đầu](docs/handover/START_HERE.md) → [Trạng thái](docs/handover/CURRENT_STATE.md) → [Khôi phục môi trường](docs/handover/MIGRATION.md). Nhánh phát hành `main`, nhánh phát triển tích hợp `codex/test-merge-minh-quan`.

## Kiến trúc và cấu trúc

Next.js16.5.1/React19, NestJS11, PostgreSQL schema enab2.1 trên Supabase, Supabase Auth/Storage. Browser gọi Next BFF `/api/backend`; Vercel Services binding/OIDC nối private Nest API. API dùng role enab_app với TLS xác minh. Không có fallback DB local.

[Cấu trúc dự án](PROJECT_STRUCTURE.md), [web guide](apps/web/README.md), [quy tắc giao diện](BIS-Frontend-Rules.md), [bản đồ admin](docs/phase1/admin-operations.md).

## Chạy local

Node24 (đã đọc24.16.0), pnpm12.25.1. Env điền trực tiếp vào file ignored theo ví dụ, không commit hoặc ghi giá trị credentials vào tài liệu:

- `apps/api/.env`: SUPABASE_URL/SUPABASE_PUBLISHABLE_KEY, DATABASE_URL của runtime role cùng project Auth, DATABASE_CA khi cần và WEB_ORIGIN.
- `apps/web/.env.local`: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, NEXT_PUBLIC_API_BASE. Browser API dùng `/api/backend` khi qua BFF; xem file ví dụ/cấu hình trước khi thay.
- BFF local có thể dùng API_UPSTREAM_URL=http://127.0.0.1:4000. Production dùng API_SERVICE_URL từ private service binding, không gán lại host API test cũ.
- Không đặt DB password/service-role hoặc khóa mã hóa vào NEXT_PUBLIC. NEXT_PUBLIC thay đổi cần build lại.

```powershell
pnpm install --frozen-lockfile
pnpm dev:api
# Terminal khác, trong cùng source repo
pnpm dev
```

Mặc định API4000/web3000. Chỉ chạy app trên localhost; database vẫn hosted Supabase project `qkafgpdhtqqwduoyojcx`. Connector từ chối DB local/private host, sai project, query override và tắt TLS. Các cổng3300/4100 trong báo cáo cũ chỉ là lịch sử QA tách phiên.

## Các luồng đã nối thật

- Tài khoản Supabase, phiên tối đa168giờ, hồ sơ/avatar/địa chỉ/preferences và dữ liệu chính chủ.
- Catalog, claim theo chủ thể/SKU, consent, bằng chứng riêng và xét duyệt theo nhiệm vụ/quyền.
- Giỏ/checkout COD nhiều shop, ENAB10 theo server, snapshot giá/tồn/voucher, idempotency và giữ tồn.
- Giỏ chia sẻ; inbox/thông báo qua API/Supabase; avatar trong danh sách/header chat.
- Đơn mua, tracking, hủy/hậu mãi/đánh giá; hạn đổi trả7/khiếu nại7/đánh giá30ngày.
- Seller Hub/đăng ký bán/nháp/gian hàng, ủy quyền nháp, vận hành/chứng từ giao hàng-COD và tài chính thủ công theo quyền, reviewer độc lập.
- Business catalog: nhu cầu đa nhóm độc lập ngành hàng, AND verified filters, sản phẩm12/trang4×3; nhà cung cấp12/trang3×4.
- Các màn support/content/policy/review/finance/fulfilment quản trị thật riêng lẻ; `/admin` gốc chưa là dashboard tổng hợp.

Đừng hiểu danh sách này là fullSRS đã nghiệm thu. **RFQ/báo giá** ở `features/business/quotes` vẫn demoStore/enab-rfqs-v1; không coi nó là giao dịch Supabase. Online payment/payout tự động, tích hợp đối tác, nội dung chính sách chính thức và các phạm vi khác cần đọc docs riêng; không tạo kết quả thành công giả. 6 SKU public hiện chưa được gắn businessNeeds, nên nhóm B2B riêng có thể trống.

## Database và migrations

Nền trong enab_GD1_v2.1, migration bổ sung ở supabase/migrations. API readiness kiểm schema/hàm/cột cần thiết. App không tự migrate/seed cloud. Không chạy lại install/reset/seed/provisioning hoặc áp migration đã applied để tiếp nhận dự án. database/phase1 và các module legacy là đối chiếu lịch sử, không phải DB thứ hai cần cài.

## Kiểm tra theo thay đổi

```powershell
pnpm --filter web build
pnpm --filter @enab/api build
pnpm --filter @enab/api test:business
pnpm --filter @enab/api test:buyer
pnpm --filter @enab/api test:inbox
pnpm --filter @enab/api test:avatar
pnpm --filter @enab/api test:workspace
```

Chọn test theo phạm vi, không chạy tất cả chỉ để đọc docs. Web build có TypeScript và quét credential markers trong browser assets. Test cloud phải đọc script và xác định side effects/rollback trước; tên cloud không mặc nhiên chỉ đọc. `test:business:readonly` là check runtime chỉ đọc hiện có. Không giả lập email/localStorage role thay Auth thật.

## Release và bàn giao

[Academy trên Production](https://enab-e-commerce-platform.vercel.app/academy) chạy bản `96f493e`. Xem [kiến trúc và học liệu](docs/academy/IMPLEMENTATION.md), [kết quả kiểm thử](docs/handover/releases/2026-12-25-academy/verification.md) và [các yêu cầu còn lại](docs/academy/TRACEABILITY.md).

Vercel chưa nối Git tự động. Push tài liệu lên GitHub không thay đổi ứng dụng đang chạy. Giữ cấu hình bảo vệ và kết nối nội bộ giữa web và API.

Parent docs/tools nằm ngoài Git repo source. Bản bàn giao canonical trong docs/handover được chuyển cùng Git; tools/env ở parent không theo clone. Không chuyển secrets, browser sessions hoặc toàn bộ .codex giữa tài khoản.
