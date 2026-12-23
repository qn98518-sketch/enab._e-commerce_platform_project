# Project structure

The workspace uses the existing pnpm monorepo. The Phase 1 database contract is shared by the team. Application code stays in the module responsible for the workflow.

| Path | Responsibility |
| --- | --- |
| [apps/web](apps/web/README.md) | Next.js Marketplace/Seller Hub. Catalog/account/verification connect to the API; checkout and other workflows retain documented prototype limits. |
| [apps/api](apps/api) | Default Supabase Auth + enab v2.1 entrypoint is src/main.ts. Local-token demo modules are only mounted by the separate legacy-main.ts entrypoint. |
| [enab_GD1_v2.1](enab_GD1_v2.1/LOCAL_DATABASE.md) | Authoritative current schema, Auth/session, account and verification extensions. |
| [packages/shared](packages/shared) | Browser-safe types and validation. Database credentials stay on the server. |
| [database/phase1/contract](database/phase1/contract) | Version 2.1 dictionary, extractor and read-only validation SQL. |
| [database/phase1/catalog](database/phase1/catalog) | Legacy SKU checks and dry-run import mapping. |
| [apps/api/src/database/phase1](apps/api/src/database/phase1) | PostgreSQL connection, verified actor transaction and readiness check. |
| [apps/api/src/inventory/phase1.ts](apps/api/src/inventory/phase1.ts) | v2.1 stock and order procedure adapter. No direct inventory writes. |
| [apps/api/test/phase1](apps/api/test/phase1) | Isolated PostgreSQL adapter tests. |
| [apps/api/src/inventory/legacy](apps/api/src/inventory/legacy) | Existing local demo HTTP handlers, using the separate Drizzle schema under apps/api/drizzle. |
| [database/phase1/versions](database/phase1/versions/README.md) | Received SQL installations, migration and isolated comparison. |
| [apps/api/src/settlement](apps/api/src/settlement) | Local signed payment events, timeout handling and reconciliation. |
| [apps/api/src/privacy](apps/api/src/privacy) and [uploads](apps/api/src/uploads) | Consent, retention and private image quarantine. |
| [scripts/performance](scripts/performance/README.md) and [operations](apps/api/OPERATIONS.md) | Benchmarks, availability probe, incident drills and browser checks. |
| [scripts](scripts) | Storefront, browser and API contract checks. |
| [docs](docs) | Feature notes and review guides. |

See the [current database guide](enab_GD1_v2.1/LOCAL_DATABASE.md) before connecting a host. The database/phase1 contract is historical handoff material. Do not use demo migrations to create or upgrade the agreed schema.

### Đăng ký người bán

- `packages/shared/seller-registration.ts`: draft/submit contract, câu hỏi A/B/C, chuẩn hóa và khóa định danh chủ thể.
- `apps/web/features/workspace/SellerRegistration.tsx`, `SellerRegistrationInfo.tsx`: wizard, checklist, CTA theo trạng thái; tích hợp Seller Hub hiện hành.
- `apps/api/scripts/seller-registration.test.ts`, `seller-registration-cloud.test.ts`: hồi quy và integration luôn rollback.
- `scripts/seller-registration-ui.mjs`: browser QA cô lập; ảnh/kết quả ngoài Git ở `../tools/seller-registration/`.
- `docs/phase1/seller-registration.md`: quy tắc đã chốt và phạm vi phát hành. Không cần migration mới; xem release receipt để biết ID triển khai.
