> Lịch sử trước bản Supabase-only ngày 18/12/2026: hướng dẫn chạy database/legacy local trong tài liệu này đã ngừng áp dụng. Xem README ở root và reviews/2026-12-18-supabase-only-audit.md.

# Phase 1 API · Minh
> Integration update: the default API uses Supabase Auth and enab v2.1. These local-token results are retained for isolated legacy testing only; see the root README. Legacy commands now use the explicit `legacy:*` names and development database port 55438.
This guide covers the legacy local demo. For the agreed v2.1 schema, use the [database handoff](../../database/phase1/README.md). Never point these demo migrations at the hosted schema.

This branch uses the shared NestJS and PostgreSQL foundation from Cuog at c3b704c. Minh’s work covers server access checks, session handling and one-shop inventory reservations. The Next.js storefront still uses demo identity and local checkout. Its sample product IDs are not database SKU UUIDs. Never send a demo email or a browser-selected role as authorization.

See the [local operations guide](OPERATIONS.md) for payment verification, retries, reconciliation, message replay, rollback and monitoring.

## Verify in isolation

Use Node 22, pnpm and Docker. From the repository root run the following commands.

```sh
pnpm install --frozen-lockfile
pnpm --filter @enab/api check
pnpm --filter @enab/api lint
pnpm --filter @enab/api test
bash apps/api/verify-phase1.sh
```

The last command starts PostgreSQL 17 on loopback port 55439 with fresh credentials and temporary storage, runs the migrations and integration suites, and stops that instance on exit. It needs Bash and OpenSSL. A port conflict stops the run. No persistent database is required.

## Run the local API

From apps/api, run the following commands. Run setup once in a new development environment. It refuses to overwrite existing environment files. If a teammate has already initialized the local database, confirm the target before applying migrations 0006–0011.

```sh
node setup-local.mjs
docker compose up -d --wait
pnpm db:migrate
pnpm local:demo
pnpm build
pnpm start
```

The seed, local session command and helper invitation service print only a temporary file path. The private JSON file contains synthetic credentials. Read it locally and delete it after use. Never commit or share it. The server binds to 127.0.0.1 on port 3100. Only use synthetic data. Each request needs an Authorization header with Bearer followed by that actor's token. The response includes an X-Request-Id. The database stores token digests. Logging out with DELETE /api/me/session revokes the current session and disconnects its local sockets.

## Contract

| Request | Access and behavior |
| --- | --- |
| GET /api/me | Current valid session only |
| GET /api/stores/:storeId/access | Current owner or staff member |
| GET /api/seller/inventory/:id | Shop owner only. Supply the SKU UUID and X-Store-Id for the selected store |
| POST /api/buyer/orders | Authenticated buyer. Include a new UUID in Idempotency-Key and reuse it only for retries |
| GET /api/buyer/orders/:id | Only the buyer who created this reservation |
| POST /api/buyer/orders/:id/cancel | Same buyer, pending unpaid orders only. Repeating a cancellation does not add stock again |

An example request body follows. Replace both UUIDs with values from the same demo fixture.

```json
{
  "storeId": "a0b91637-900f-403a-a33a-d640fe016afa",
  "recipient": "Demo recipient",
  "deliveryAddress": "Demo address",
  "lines": [{"skuId":"61b620a0-7865-4db5-98ab-1930c1759f03","quantity":1}]
}
```

A reservation records an unpaid pending order with a one-day handling deadline. It does not collect payment. The response total is the merchandise subtotal in integer VND. It excludes shipping and promotions. The API accepts up to 50 distinct SKU lines with 1–999 units per line. Existing SKUs need a trusted unit_price before they can be ordered. The API rejects client prices, disabled items and unavailable stores. Row locks follow SKU order, and one transaction covers the order, lines, stock and audit event. Use 409 to prompt a review of available stock or a conflicting retry. An unrelated actor receives 403. An invalid or expired session receives 401.

## B03–B07 local verification

New local setups generate a separate 32-byte key in .env.runtime. For an existing setup, add ENAB_PRIVATE_KEY with 64 random hexadecimal characters to that private file before using encrypted features. Keep the key separate from backups. Replacing it loses access to existing encrypted records. Legacy plaintext audit entries are not backfilled.

| Check | Implemented and tested locally | Release dependency |
| --- | --- | --- |
| B03 | Validation errors retain field names with generic messages. Helper codes go to the local credential file. The public catalog test checks 77 sample SKUs. | Connect private invitation delivery and repeat the privacy review on integrated API responses and hosted logs. |
| B04 | AES-256-GCM protects new draft edit snapshots, audit reasons, hold reasons and quarantined images. The test runner encrypts a disposable database dump in memory with a separate key, decrypts and restores it in a second database. The web build checks static assets for known credential markers and available secret values. | Verify deployed HTTPS, key management, storage and scheduled backup restoration. The test runner does not configure hosted backups. |
| B05 | Owners can POST one image field to /api/seller/drafts/:id/image-uploads. JPEG, PNG and WebP are decoded, stripped of metadata and converted to WebP. Limits are 2 MiB, 12 megapixels and five quarantined images per open draft. Browser checks cover literal markup in descriptions and messages. | Connect the seller UI and approved review or scanning service. No image release or public download endpoint exists. |
| B06 | GET and POST /api/me/consents list and grant the current demo marketing policy. DELETE /api/me/consents/:id withdraws it. Operations can GET or PATCH /api/operations/privacy/consents/:id/retention. Holds require a reason and future review date. | Obtain approved purposes, retention dates and a scheduler. The policy fixture is synthetic. |
| B07 | Successful actions use transactional audit inserts. Authenticated rejected writes use separate best-effort inserts with route template, actor, request ID, status and path UUID when available. Runtime update and deletion are denied. | Verify all publishing and approval actions once their services are connected. The local demo cannot attest to hosted audit integrity. |

For a cleanup preview, operations can POST to /api/operations/privacy/consents/cleanup with an ISO timestamp in cutoff. The default dry run counts up to 100 eligible rows. Explicit dryRun=false deletes only due, withdrawn, approved entries without a hold. A review date never automatically releases a hold.

Run the web build through the package script to include the static scan. With the local web server running, use node scripts/catalog-api.mjs and node scripts/catalog-browser.mjs from the repository root. Set APP_URL to the loopback server address and EVIDENCE to an existing screenshot folder. The browser check uses an isolated demo session.

## Limits of this phase

AUTH_FAILURE_LIMIT defaults to 12 failures within AUTH_FAILURE_WINDOW_MS of 60000. HTTP and socket authentication share the limit per connection address in one process. A blocked request returns 429. Logs contain an event name and request ID. This is a local test session system, with no production identity provider, distributed rate limiter or payout-account edit endpoint. The prototype does not implement automatic reservation expiry. Confirm the handling deadline and limits with the BA before release.
