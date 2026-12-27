# Admin V1.3 · local acceptance guide

**Bản tích hợp /admin** · [Theo dõi 214 yêu cầu](outputs/R00-aa61644/Admin-integrated.xlsx) · [Đối chiếu nhánh](integration-status.vi.md). Bản tích hợp dùng tài khoản enab và quyền máy chủ. Thử nghiệm riêng ở cổng 4320 dùng mã tạm và dữ liệu giả.

[Kế hoạch triển khai R01–R15](r01-plan.vi.md) · [Phân đợt 214 yêu cầu](r01-work-items.vi.md) · [Ma trận theo dõi](outputs/R01-59ad6da/Admin-R01.xlsx)

**Fresh clone or merge:** [Start the self-contained Admin demo](khoi-dong-nhanh.vi.md) with Docker Desktop, Node.js 24 and pnpm 12.25.1. Run `pnpm install --frozen-lockfile` then `pnpm admin:demo`. Open http://127.0.0.1:4320/admin/portal and use a role key from that terminal. Press Enter to discard the demo.

**[Tiếng Việt · Bắt đầu với Admin Portal trên nhánh Cuog](ban-giao.vi.md)** — cách đăng nhập, chuẩn bị máy, kiểm thử và xử lý lỗi.

**For Admin-01 through Admin-10, start with the [Next.js manual testing guide](manual-testing.md).** The instructions below run the separate Admin-00 HTML reference preview.

Cuog incorporates main aaa26eb. The previous standalone API is preserved in [archive/cuog-api](../../archive/cuog-api) from a86ba39. The active API follows main. The older shared:* commands belong to the previous tree. For an exact prior checkout use a separate worktree at a86ba39. Do not run schema resets on the existing seller database.

## What runs

The [original HTML](../../apps/api/admin-local/portal.html) supplies the layout and browser workflows. The standalone NestJS process injects the workspace and replaces browser storage with local PostgreSQL. The portal is separate from Next.js /admin and the marketplace. Its role selector, accounts, dates, payment events, and financial outcomes are simulations. Use fictional data only. Anyone with the startup URL can operate the entire preview. Do not share that URL or expose the service to a network.

[150 screens and transitions](screens.md) · [11-role matrix](permissions.md) · [Desktop reference](dashboard-1440.png) · [Mobile reference](dashboard-390.png)

## Start in PowerShell

Use Node 22.12+ and pnpm 12.25.1 with project dependencies installed. On this computer keep the existing apps/api/.env, Docker volume and PG_PASSWORD. Start Docker Desktop, then from the repository root run

```powershell
docker start enab-cuong-postgres-1
docker exec enab-cuong-postgres-1 pg_isready -U enab_owner -d enab_local
pnpm --dir apps/api admin:local
```

Expect “accepting connections”. Open the private 127.0.0.1 port 4311 link printed by Nest. It sets an HTTP-only session cookie and redirects to /. A bare address without a session returns 401. Restarting rotates the link. Stop with Ctrl+C. No Supabase credentials or migrations are needed.

## Manual checks

1. On first launch expect Tổng quan vận hành. Compare the sidebar, header and cards at 1440 and 390 pixels with the screenshots above. At mobile width use the menu to navigate.
2. In the overview role append #buyers to the address after the redirect. Open an available status action. Submit an empty reason. The status should stay unchanged. Enter a fictional reason, confirm and wait for the success message. Reload and verify the status and #audit entry.
3. Switch to the catalog role. Expect #stores to be readable and #buyers to be denied. Return to the overview role for the remaining checks.
4. Use each route pair below. Check the expected outcome. For editable records use [screens](screens.md) to select an allowed starting status and verify the resulting status. Some actions need related records or extra fields. A missing prerequisite should block the action.
5. Open the same session in two tabs. Save a change in the first. Change a different setting in the stale tab. Expect a 409 warning. Reload that tab and check that the first change remains. Unsaved changes in the stale tab must be re-entered.

|Module|Routes|Expected preview behavior|Main integration to verify before release|
|---|---|---|---|
|Identity|#seller-app, #seller-evidence|Inspect application and evidence|workspace, verification.ts, application.review and claim.review|
|Catalog|#products, #variants|Compare product and variant details|workspace/products.ts, listing.review and admin_catalog migration|
|B2B|#rfqs, #quotes|Review request and quote statuses|b2b_rfq, b2b_quote, b2b_order and reservations|
|Orders|#orders, #order-timeline|Compare order and event history|orders, fulfilment.ts and fulfilment.review|
|Finance|#payments, #refunds|Inspect amounts and available refund actions|seller-tools/finance.ts, finance.review and settlement|
|CMS|#banners, #cms-versions|Inspect draft and publication history|content, cms_revision_snapshot and publication_consent|
|Support|#tickets, #support-messages|Inspect queue and messages|workspace/support.ts and support.manage|
|Academy|#courses, #lessons|Review course publishing prerequisites|academy/service.ts and academy_resource_version|
|Community|#posts, #reports|Inspect moderation and report status|community_record and community_membership|
|Impact|#consents, #impact-report|Review consent and report fields|publication_consent and privacy.ts, reporting contract pending|
|System|#staff, #permissions|Compare screen permissions with matrix|authorization, session-policy.ts and admin_command|

## Technical boundaries and automated checks

GET / reads admin_preview.workspace in enab_local on loopback port 55432. PUT /workspace checks the cookie, origin, snapshot shape and revision. A single SQL statement stores a new snapshot and appends changed screen names to admin_preview.history. This journal is separate from the simulated audit screen. The server accepts whole demo state from the authenticated operator. Business roles are enforced in the UI only. The preview uses the local database owner to bootstrap its schema.

Before deployment replace snapshot writes with per-operation APIs enforcing staff identity, permission, row scope, prerequisites, reason, idempotency and audit in a transaction. Connect the Next.js portal to those APIs and verify cross-role denials and marketplace side effects. Existing review routes are listed in [main operations](../phase1/admin-operations.md).

Run pnpm --dir apps/api admin:check for type checking. For browser tests run the following in one terminal. This resets only admin_preview_test.

```powershell
pnpm --dir apps/api exec tsx --tsconfig admin-local/tsconfig.json admin-local/server.ts --test-preview
```

In a second terminal at the repository root use the printed test link on port 4312. Edge is required by default.

```powershell
$env:ADMIN_TEST_URL = Read-Host 'Paste test link'
node scripts/admin-preview.test.mjs
Remove-Item Env:ADMIN_TEST_URL
```

Expect 1440 and 390 route checks, buyer action, role, persistence and API checks to pass. Run against a fresh test process each time. Set ADMIN_REFERENCE=1 only when intentionally regenerating the inventory, matrix and four screenshots. The comparison checks route, title, text length and dimensions for all pages, plus screenshot equality for the dashboard and products. It does not exercise every transition.
