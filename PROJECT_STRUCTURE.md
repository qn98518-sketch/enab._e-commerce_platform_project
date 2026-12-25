# Cấu trúc project hiện hành

Bắt đầu từ [CURRENT_STATE](docs/handover/CURRENT_STATE.md). Đây là pnpm monorepo trong Downloads/enab/source; application entrypoint thật là apps/api/src/main.ts. Các module legacy không được main đăng ký không phải backend đang phục vụ Production.

| Đường dẫn | Trách nhiệm |
|---|---|
| [apps/web](apps/web/README.md) | Next App Router routes mỏng, UI theo features |
| [marketplace](apps/web/features/marketplace) | Shell, điều hướng client/replaceFilters, public catalog wiring |
| [account](apps/web/features/account) | Auth screens, BuyerPurchases/filters, hồ sơ/avatar, account settings |
| [seller](apps/web/features/seller) | SellerEntry/Auth next, SellerHub shell/shop chooser/overview |
| [workspace](apps/web/features/workspace) | Đăng ký bán/nháp/shop, support/help/policies, finance/delegation và UI chọn lọc Lâm/Cường |
| [business](apps/web/features/business) | Business catalog/needs/filters/pager và supplier directory |
| [business/quotes](apps/web/features/business/quotes) | RFQ/follow-up còn local demoStore; không nhầm với catalog thật |
| [Academy web](apps/web/features/academy) | Trang học, danh mục, ghi danh, bài học và tiến độ |
| [Academy API](apps/api/src/academy) | Đề cương công khai, phân quyền học viên, ghi chú và chấm bài |
| [Hợp đồng Academy](packages/shared/academy-contracts.ts) | Schema kiểm tra dữ liệu dùng chung |
| [Tài liệu Academy](docs/academy/IMPLEMENTATION.md) | Học liệu, kiến trúc, đối chiếu yêu cầu và bằng chứng kiểm thử |
| [portals](apps/web/features/portals) | Inbox/notifications thật và các portal/legacy UI; /admin gốc là placeholder |
| [verification](apps/web/features/verification) | Public claims/directories/reports, VerificationReview thật |
| [checkout](apps/web/features/checkout) | Cart/COD/checkout/shared cart và auth boundary |
| [fulfilment web](apps/web/features/fulfilment) | Seller order flow, manual evidence/reviewer UI |
| [apps/api/src/main.ts](apps/api/src/main.ts) | Entry/auth/runtime readiness và đăng ký controller thật |
| [API workspace](apps/api/src/workspace) | Capabilities và application/listing/shop/content/support/library |
| [API seller-tools](apps/api/src/seller-tools) | Delegation, parcels, finance, expenses, promotions, reviews |
| [API buyer](apps/api/src/buyer.ts) | Buyer orders, after-sales, reviews, ownership checks |
| [API commerce](apps/api/src/commerce.ts) | Server pricing/quote/COD/voucher/stock/idempotency |
| [API inbox](apps/api/src/inbox.ts) | Authorized conversations/messages/notices, peer avatar DTO |
| [API fulfilment](apps/api/src/fulfilment.ts) | Order operations, manual delivery/COD review |
| [packages/shared](packages/shared) | Browser-safe Zod contracts/types, including businessNeeds |
| [supabase/migrations](supabase/migrations) | Migration history cho hosted Supabase, đối chiếu trước khi thay đổi |
| [enab_GD1_v2.1](enab_GD1_v2.1) | SQL schema nền/session/auth và reference schema docs |
| [database/phase1](database/phase1/README.md) | Contract/reference/historical handoff, không phải DB local thứ hai |
| [docs/phase1](docs/phase1) | Quyết định, behavior, limits và evidence theo workflow |
| [docs/handover](docs/handover/START_HERE.md) | Snapshot hiện hành, prompt, receipts đã lọc, lịch sử parent docs |
| [reviews](reviews) | Báo cáo có ngày; phân biệt snapshot cũ với nghiệm thu hiện tại |
| [scripts](scripts) | Checks/tooling; đọc rõ phạm vi/side effects trước khi chạy |

Parent `Downloads/enab` còn NEXT_AGENT/HANDOVER/MIGRATION/AGENTS/PLUGINS_MANIFEST và tools; các file đó ở ngoài Git source. Agent clone GitHub dùng canonical docs/handover và receipt trong repo. Không sửa code ở thư mục tương thích OneDrive.

Hướng dẫn web có AGENTS riêng yêu cầu đọc docs Next đã cài trước khi sửa; không tổ chức lại folder/URL hoặc bật legacy entrypoint chỉ để tiếp nhận tài liệu.

### Đăng ký người bán

- `packages/shared/seller-registration.ts`: draft/submit contract, câu hỏi A/B/C, chuẩn hóa và khóa định danh chủ thể.
- `apps/web/features/workspace/SellerRegistration.tsx`, `SellerRegistrationInfo.tsx`: wizard, checklist, CTA theo trạng thái; tích hợp Seller Hub hiện hành.
- `apps/api/scripts/seller-registration.test.ts`, `seller-registration-cloud.test.ts`: hồi quy và integration luôn rollback.
- `scripts/seller-registration-ui.mjs`: browser QA cô lập; ảnh/kết quả ngoài Git ở `../tools/seller-registration/`.
- `docs/phase1/seller-registration.md`: quy tắc, mã SEL và chống trùng; migration `20261223165137_seller_application_identity.sql` đã applied, không chạy lại.
- `SellerApplicationSummary.tsx`: metadata/code/ngày/nhãn dùng chung owner và reviewer; không hiện UUID/revision trong metadata chính.
- `InclusiveMenu.tsx`/CSS module: link tên `/inclusive` riêng button mũi tên; hover/leave/touch/keyboard.
- [Biên bản phát hành Academy](docs/handover/releases/2026-12-25-academy/verification.md) và [hướng dẫn bàn giao](docs/handover/START_HERE.md).
