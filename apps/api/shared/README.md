# Shared PostgreSQL schema on Cuog

The supplied PostgreSQL.sql is v1.0. The upgrade file takes that structure to 2.0. The v2 SQL installs 2.0 directly. The team design document is v2.1. The supplied SQL ends at 534 columns across 58 tables, with 22 permissions. The local compatibility migration adds voucher title, creator, publication timestamp and suspension reason, plus voucher.shop and voucher.platform. The resulting enab namespace has 538 columns, 11 roles, 24 permissions and 3 views. The version label 2.1-cuog.1 distinguishes our implementation from an official team release. Matching counts do not prove functional equivalence.

## Local setup

Version 2.1-cuog.2 adds the SEL-09.03 schedule and request tables in cuog. Run shared:migrate on existing 2.1-cuog.1 databases before starting the updated API. [Manual tests and mock partner setup](../../../docs/backend/assistance.md).

Use the existing Node 22 and Docker setup for the API, with PostgreSQL running on localhost port 55432. From apps/api run these commands in PowerShell.

```powershell
pnpm.cmd db:migrate
pnpm.cmd shared:migrate
pnpm.cmd build
pnpm.cmd shared:demo
pnpm.cmd shared:start
```

The demo creates new local accounts, one active shop, a published product, one paid pending order and a cancellation. Each run creates another fixture. Keep the one-hour bearer tokens private. With the owner token, GET /api/seller/orders should list the two orders. With the buyer token, expect 403. Use X-Store-Id when selecting among multiple shops. The ordinary start command continues to use the original tables. Restart the server to switch. There is no automatic copying or synchronization of legacy business records. Local bearer sessions and operator fixtures still use public. Business records use enab. Additional invitation, package, revision and support metadata lives in cuog.

## Resume a demo after one hour

In apps/api, use the local database owner CLI. Keep the shop UUID from your original demo so you can recover it after restarting PowerShell. Replace `$s.storeId` with that quoted UUID if the variable is gone.

```powershell
$store = $s.storeId
$raw = pnpm.cmd --silent shared:refresh --store $store
if ($LASTEXITCODE -eq 0) { $s = $raw | ConvertFrom-Json }
Remove-Variable raw -ErrorAction SilentlyContinue
$s.other.token | Set-Clipboard
```

In Swagger, clear the old authorization and paste the new token for the account under test. Verify GET /api/me against that account ID. Repeat for each role switch. Keep the JSON private. The command emits six new one-hour bearer sessions and the original demo resource IDs. It leaves prior sessions unchanged, including revoked and expired sessions. Invitation tokens have separate lifetimes. Keep draft, grant and ticket IDs in their own variables.

This command requires the local owner credentials and is never exposed as a web endpoint. It recognizes the original demo by its active shop, exact account creation timestamp, verified local identities, operator roles and seeded orders. Missing, locked or ambiguous groups fail as a unit. Running shared:demo creates another shop.

## Migration and verification

Run ./scripts/test-fresh-db.ps1 from the repository root with PowerShell. It uses a disposable PostgreSQL 17 container on port 55439, verifies fresh v2 and v1 upgrade paths including a legacy voucher, repeats migrations, then runs shared and legacy tests. shared:verify is a rollback-only comparison requiring an empty enab namespace. The installer supports a fresh namespace or the supplied v2 baseline. Do not run all three source scripts in sequence. Do not use this installer for an existing v1 or independently modified database.

The checkout function takes a server-validated quote. The local fixture exercises buy-now checkout and cancellation. Real payment confirmation, carrier integration, Supabase authentication and public client database access are outside this local setup. The backend must set actor context from the verified session. The application role is a trusted server credential. It must never be exposed to a browser. The SQL permissions alone do not isolate individual users.

Shared mode introduces separate voucher publication, settlement approval and order completion routes. The latter two require local operator sessions. Old response field names and state values can differ. Verify frontend mappings and reconcile any historical data before switching environments. Keep the supplied source scripts intact and review the numbered SQL files separately with the team.
