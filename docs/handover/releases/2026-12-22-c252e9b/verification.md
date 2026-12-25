# Supplier pagination / buyer filters / seller sign-in — Production release

Commit: c252e9b176746b5edd651a893ab86836e9b470a5
Branch: codex/test-merge-minh-quan (test)
Deployment: dpl_JAHyx9oLwwSLypNF5cT9dtfwm26M — READY, production
Production: https://enab-e-commerce-platform.vercel.app
Immutable: https://enab-e-commerce-platform-6mykexgz0-hms-343f.vercel.app
Rollback: dpl_8EdJpbX3scb3eiCKsQxm4HdzFXMa

## Git and source

All 15 pending source/documentation files were committed and pushed, including five historical audit/UAT reports after credential-pattern review. Historical reports remain dated snapshots, not assertions that old test results describe this release. Supabase CLI cache is now ignored. Local HEAD and GitHub SHA matched twice; working tree clean.

477 build-source files from Git; 7 changed files uploaded. 315 unchanged cached source files reused only after proving LF/CRLF equivalence against Git blobs. Source digest recorded in deployment.json and source-manifest.json. Reports outside apps/packages are not part of runtime deployment. No credentials, local environment files or build outputs uploaded (tracked .env.example templates retained).

Vercel Services project/team retained, Node 24, web + private API, arn1. No Git integration was added; this was an explicit source-manifest deploy of the pushed commit. Both public aliases point to the new deployment. No migrations, DB role grants, Auth/bucket/environment/protection changes; protection remains all_except_custom_domains.

## Validation before release

Latest web build/TypeScript + 28 browser asset credential scan passed. 26 focused tests passed across the implementation steps: Business 5, buyer/proxy 13, return/session/seller model 8. No application edits after final successful build.

Supplier paging local browser QA: 25 suppliers / 50 products, one card per supplier, 12 cards per page, 3 columns × 4 rows, pages 12/12/1. Filters reset page 1; clear restored all; mobile one column without overflow. Temporary QA route removed before build.

Buyer filter local component QA: no search submit button, status applies once using the new status, preserves typed code, Enter submits code, offset omitted. Seller guest local browser: top/footer click goes to real sign-in URL with next=/seller; registration/back-to-sign-in preserve it; browser Back returns home. No password entered or new account created.

## Production verification

16 HTTP smoke checks passed: home, catalogs, orders/messages/Seller/sign-in shells, health and public products; guest buyer orders/inbox/notices/workspace and invalid bearer rejected with 401; cross-origin write rejected with 403; invalid same-origin bearer write rejected with 401. Private responses remain no-store/nosniff. No Vercel login or bypass used.

Existing authenticated Production account buyer orders:
- Default 3 orders; no Find/Search button in order filter.
- Selecting shipping automatically returned 0 results, URL status=shipping.
- Selecting cancelled automatically returned 3 rows, every displayed row marked cancelled.
- EN-0 + Enter preserved cancelled, returned empty, and URL contained code/status without offset.
- Reload kept code/status. Clear link restored 3 orders. No order or status mutation performed.

Production supplier directory: 1 real supplier, count and range 1–1/1, CSS 3 desktop columns. Technology filter returned 0; clear restored 1. Production cannot demonstrate multiple pages with current data; the 25-supplier local QA covers page boundaries without adding fake database records.

Authenticated homepage Seller link opened the real scoped Seller Hub overview directly, without sign-in form. Guest browser on Production was not separately signed out/retested; exact guest code path was verified locally before release. No fresh password-entry UAT performed.

Browser console error list empty. Deployment-scoped runtime error/fatal aggregation returned no groups in the last 15-minute window; bounded observation only. Monitoring/drains were retained, not changed or fully audited.

No product writes, invitations, messages, accounts, orders, financial actions or role changes created for this release. Deliverable browser tab left on Seller Hub overview. See deployment.json/http-result.json/source-manifest.json for IDs, timestamps and checks.
