# Phase 1 API · Minh
This guide covers the legacy local demo. For the agreed v2.1 schema, use the [database handoff](../../database/phase1/README.md). Never point these demo migrations at the hosted schema.

This branch uses the shared NestJS and PostgreSQL foundation from Cuog at c3b704c. Minh’s work covers server access checks, session handling and one-shop inventory reservations. The Next.js storefront still uses demo identity and local checkout. Its sample product IDs are not database SKU UUIDs. Never send a demo email or a browser-selected role as authorization.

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

From apps/api, run the following commands. Run setup once in a new development environment. It refuses to overwrite existing environment files. If a teammate has already initialized the local database, confirm the target before applying migration 0006.

```sh
node setup-local.mjs
docker compose up -d --wait
pnpm db:migrate
pnpm local:demo
pnpm build
pnpm start
```

The seed prints temporary test identities and tokens. Keep them private. The server binds to 127.0.0.1 on port 3100. Only use synthetic data. Each request needs an Authorization header with Bearer followed by that actor's token. The response includes an X-Request-Id. The database stores token digests. Logging out with DELETE /api/me/session revokes the current session and disconnects its local sockets.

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

## Limits of this phase

AUTH_FAILURE_LIMIT defaults to 12 failures within AUTH_FAILURE_WINDOW_MS of 60000. HTTP and socket authentication share the limit per connection address in one process. A blocked request returns 429. Logs contain an event name and request ID. This is a local test session system, with no production identity provider, distributed rate limiter or payout-account edit endpoint. The prototype does not implement automatic reservation expiry. Confirm the handling deadline and limits with the BA before release.
