# Web folder structure

Start in the folder for the feature you are changing. The URL structure is independent of the feature folders.

| Folder | What belongs here |
| --- | --- |
| [app](app) | Next.js layout, page entry and product API route |
| [features/academy](features/academy) | Academy thật: danh mục/ghi danh, học video Drive hoặc file, ghi chú/tiến độ/bài tập riêng, workshop và yêu cầu hỗ trợ; không lưu học tập bằng demoStore. |
| [features/admin](features/admin) | Admin Portal tại `/admin`, hỗ trợ liên kết `/admin/portal#orders` của Cường. Điều hướng, biểu mẫu duyệt và báo cáo theo quyền. Xem [tích hợp và kiểm thử](../../docs/admin/CUONG_INTEGRATION.md). |
| [features/cms](features/cms) | Public managed-content feed và trang đồng thuận theo đúng chủ thể/nội dung/phiên bản; không dùng role preview hoặc seed nội dung. |
| [features/marketplace](features/marketplace) | Marketplace shell, homepage, navigation, listing/product views and shared EmptyState presentation for public discovery lists |
| [features/catalog](features/catalog) | Catalog gateway, shops, ranking and category helpers. Sample products, taxonomy and specifications live in [data](features/catalog/data). |
| [features/discovery](features/discovery) | Stories, collections and shopping needs. Production-mode CMS reads managed banners/stories/collections from API; legacy story references and offline samples live in [data](features/discovery/data). |
| [features/verification](features/verification) | Public labels, directories, reports, seller claims, scoped review/assignment and accessible field errors |
| [features/account](features/account) | Account entry screens, accessible auth forms and validation, buyer profile/avatar editor, shared account menu avatar, history and account settings |
| [features/checkout](features/checkout) | Server-quoted COD checkout, saved/default delivery addresses with order-only or address-book edits, shared cart and legacy checkout reference |
| [features/seller](features/seller) | Seller Hub shell, server-backed shop chooser, real-data overview, entry/access state and legacy workspace |
| [features/workspace](features/workspace) | Selectively adapted vu-lam screens: seller registration/drafts/shop profile, support tickets, library, managed help/policies; uses real enab workspace API and scoped styles; Cuog selective seller-tools workflows add draft delegation, parcel evidence, manual finance, expenses, shop vouchers and review replies |
| [features/business](features/business) | Business catalog with explicit multi-valued B2B needs, Marketplace industry + verified-shop filters, 12-item pagination and guide. Quotation requests and follow-up live in [quotes](features/business/quotes). |
| [features/portals](features/portals) | Portal routing, shared portal UI, authenticated Supabase inbox/notifications via API (public peer avatars with initials fallback), and extensions |
| [features/information](features/information) | Information and policy pages |
| [lib/api](lib/api) | Request bearer/session-bound dùng chung Admin/CMS, timeout và kiểm actor trước/sau phản hồi. |
| [lib/auth](lib/auth) | Supabase session lifecycle, expiry and recovery form state |
| [lib/api-origin.mjs](lib/api-origin.mjs) | Validate HTTPS backend URLs or the exact same-origin /api/backend route |
| [lib/backend](lib/backend) | Allowlisted server proxy, server-only upstream and Vercel OIDC; never forward browser cookies or protection headers |
| [lib/storage](lib/storage) | Browser storage and demo session cleanup |
| [styles](styles) | Global styles and shared design rules |
| [public](public) | Public images, icons, offline page and service worker |

## Tải trang và chuyển động

- [routeResources.ts](features/marketplace/routeResources.ts) phân loại các trang cần danh mục. Tải trước khi trỏ chuột hoặc đặt tiêu điểm chỉ lấy mã giao diện. Trang cần dữ liệu riêng vẫn kiểm tra phiên ở thời điểm mở.
- [useSectionMotion.ts](features/marketplace/useSectionMotion.ts) điều khiển hiệu ứng khi chuyển màn. Giữ nguyên tiêu điểm và dữ liệu biểu mẫu khi chỉ đổi bộ lọc. [motion.css](styles/motion.css) chứa hiệu ứng điều khiển và trạng thái tải. Tôn trọng cả prefers-reduced-motion và tùy chọn Giảm chuyển động của web.
- Web dùng alias @enab/shared/* trong tsconfig để biên dịch trực tiếp các tệp *-contracts.ts, tránh tải hai phiên bản mô-đun xác thực dữ liệu. API tiếp tục dùng bản biên dịch của gói dùng chung.
- Xem [kịch bản kiểm tra 48 URL và kết quả đo](../../scripts/performance/README.md).

## Adding a feature

1. Put related components, styles and logic together. Add a subfolder when a feature develops its own workflow, as in business/quotes. Keep feature fixtures in a data subfolder.
2. Use same-folder imports such as `./SellerEntry` and cross-folder imports such as `@/features/catalog/model`. The alias starts at apps/web. Keep shared contracts in [packages/shared](../../packages/shared).
3. Keep route files small. Preserve public image URLs and avoid adding private records or credentials to browser data.
4. When moving data, check [browser scripts](../../scripts). From the repository root run `pnpm check`, `pnpm --filter web build`. Use the [root setup guide](../../README.md) for local browser checks.


## Tiếp nhận và trạng thái hiện hành

Đọc [CURRENT_STATE](../../docs/handover/CURRENT_STATE.md) trước các note lịch sử. Admin thực là các màn theo quyền, [route map](../../docs/phase1/admin-operations.md); /admin Production vẫn theo bản bàn giao; mã local đã có shell/dashboard mới nhưng chưa triển khai. Đọc [Admin WIP](../../docs/admin/IMPLEMENTATION.md) và [đối chiếu214 yêu cầu](../../docs/admin/TRACEABILITY.md). Business catalog/suppliers nối thật, còn business/quotes vẫn local demoStore. Header Seller guest kiểm session rồi chuyển URL signin có next=/seller; BuyerOrderFilters tự áp status qua replaceFilters, mã dùng Enter. Không cần phục hồi prototype/local auth hoặc DB local để chạy các luồng thật.

### Đăng ký người bán theo chủ thể

`features/workspace/SellerRegistration.tsx` giữ wizard bốn bước, câu trả lời riêng tư, lưu/mở lại bản nháp và CTA theo trạng thái. `SellerRegistrationInfo.tsx` giữ điều kiện/checklist/chính sách công bố; khi đang khai hồ sơ, thông tin này thu gọn để form không bị đẩy xuống sâu trên mobile. Dùng contract chung `packages/shared/seller-registration.ts`, không tạo bộ schema/form demo khác. Đọc [quy tắc nghiệp vụ](../../docs/phase1/seller-registration.md) và [QA](../../reviews/2026-12-23-seller-registration.md). `scripts/seller-registration-ui.mjs` ở root repo là harness browser cô lập, chặn cloud writes; kiểm thử thật DB dùng script API rollback riêng.

### Chi tiết sản phẩm

`features/marketplace/ProductDetail.tsx`, `product-detail.module.css` và `product-detail-model.ts` giữ bố cục45/55, gallery/zoom, tabs, quantity và public-claim scope. Giữ `MarketplaceViews` re-export để URL/import hiện có không đổi. Gallery/thông số/logo chính sách dùng optional public DTO từ `apps/api/src/catalog-presentation.ts`; không lấy draft hay private evidence để hiển thị. `features/account/PublicBuyerReviews.tsx` dùng chung review thật, lọc sao và xem thêm. Đọc [nghiệp vụ](../../docs/phase1/product-detail.md) và [QA](../../reviews/2026-12-23-product-detail.md).

### Hồ sơ bán hàng và menu hòa nhập

`features/workspace/SellerApplicationSummary.tsx` là phần metadata dùng chung owner/reviewer: code SEL, loại chủ thể, created/updated và nhãn trạng thái; UUID/revision tiếp tục dùng nội bộ. API cấp mã, frontend không suy từ UUID; không thay mã khi chỉnh/gửi lại. Quy tắc pending-subject ở UI là hỗ trợ UX, server vẫn kiểm khóa chủ thể ở create/update/submit/appeal/approval. Đọc [QA](../../reviews/2026-12-23-seller-application-identity.md) và migration `20261223165137_seller_application_identity.sql` đã apply, không chạy lại.

`features/marketplace/InclusiveMenu.tsx`/CSS module tách link tên `/inclusive` và button mũi tên; mouse hover mở/leave đóng, touch tap tên điều hướng và tap mũi tên toggle. Dùng ref đúng panel cho ArrowDown/Escape/focus restore. Đọc [QA menu](../../reviews/2026-12-23-inclusive-menu-navigation.md). [CURRENT_STATE](../../docs/handover/CURRENT_STATE.md) và release receipt là nguồn commit/deployment hiện hành.
