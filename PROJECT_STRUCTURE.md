# Project structure

The workspace uses the existing pnpm monorepo. The Phase 1 database contract is shared by the team. Application code stays in the module responsible for the workflow.

| Path | Responsibility |
| --- | --- |
| [apps/web](apps/web/README.md) | Next.js storefront and Seller Hub prototype. The catalog and checkout use demo data. |
| [apps/api](apps/api) | NestJS server. Authentication, authorization, orders and inventory are separate modules. |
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

See the [database handoff](database/phase1/README.md) before connecting a host. Do not use the demo migrations to create or upgrade the agreed schema.
