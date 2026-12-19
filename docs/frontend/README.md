# Frontend integration • shared seller API

[Lead handoff](../overall/handoff.md) · [All routes](routes.md) · [Live Swagger](http://127.0.0.1:3100/docs) · [OpenAPI JSON](http://127.0.0.1:3100/docs-json)

## Run a fresh checkout

Use the `Cuog` branch, Docker Desktop with Linux containers, Node.js 22 in the API terminals and pnpm 12.25.1. Compose supplies PostgreSQL 17. The [workspace manifest](../../package.json), [API manifest](../../apps/api/package.json) and [pnpm lockfile](../../pnpm-lock.yaml) define the dependencies. No Python, host PostgreSQL installation or Supabase key is required.

In PowerShell, clone into a new folder if needed. For an existing checkout, start at the repository root and skip cloning.

```powershell
git clone --branch Cuog https://github.com/qn98518-sketch/enab._e-commerce_platform_project.git
Set-Location enab._e-commerce_platform_project
```

**Terminal 1** — Run each step in order. Stop on errors.

```powershell
node -v
pnpm.cmd -v
pnpm.cmd install --frozen-lockfile
Set-Location apps/api
if (!(Test-Path .env) -and !(Test-Path .env.runtime)) { node setup-local.mjs }
docker compose up -d --wait
pnpm.cmd db:migrate
pnpm.cmd shared:migrate
pnpm.cmd build
pnpm.cmd shared:start
```

Expect PostgreSQL healthy on port 55432, migration version 2.1-cuog.2 and the API on 3100. If only one environment file exists, restore its matching partner before starting. Never replace credentials for an existing Docker volume. The first migration supplies local identities and sessions. The second installs the team schema. Keep both environment files private.

**Terminal 2** — From the repository root, check the API and generate one fictional shop. Each demo run creates another shop.

```powershell
Set-Location apps/api
$api = 'http://127.0.0.1:3100/api'
(Invoke-RestMethod "$api/health").data.status
$s = node dist/shared/demo.js | Out-String | ConvertFrom-Json
$s.storeId
$headers = @{ Authorization = "Bearer $($s.owner.token)" }
(Invoke-RestMethod "$api/me" -Headers $headers).data.userId -eq $s.owner.id
(Invoke-RestMethod "$api/seller/orders" -Headers $headers).data
```

Expect `ok`, a shop UUID, `True` and two orders with one pending. Copy the owner token with `$s.owner.token | Set-Clipboard`. In Swagger use **Authorize** and paste the raw value. GET /api/seller/assistance/slots should return 200, possibly with an empty list. If the route is missing, check out the latest Cuog revision, rebuild and restart in shared mode.

Accounts include owner, buyer, other (invited helper), operations (also local support), carrier and finance. Use only fictional data. Save the shop UUID. After one hour, [refresh the existing identities](../backend/database.md#resume-a-demo-after-one-hour) and recreate the headers above. Clear old Swagger authorization. DELETE /api/me/session actually revokes the current session.

**Terminal 3** — For the web prototype, use the root README's Node 24 setup, run `pnpm.cmd dev` from the repository root and open [localhost:3000](http://localhost:3000). The browser origin must match `WEB_ORIGIN` in the API runtime file exactly. Restart Nest after changing it. Stop servers with Ctrl+C, then use `docker compose stop` in apps/api to retain PostgreSQL data.

## Existing client gaps

- [The prototype catalogue](../../apps/web/app/model.ts) calls /products when NEXT_PUBLIC_API_BASE is set. Leave that setting unset. The shared seller API has no matching products route. Demo browser records do not appear automatically in PostgreSQL.
- [The local seller client](../../apps/web/app/local-seller/client.ts) hardcodes port 3100. Its profit parser expects `estimated_profit` while shared mode returns `{ net, costs, profit }`. Its promotions parser expects an array while shared mode returns `{ items }`. Either mismatch can reject the entire dashboard load. Adapt both at the client boundary and test the actual response before relying on that page.
- The client currently groups 401 and 403 into one session error. Distinguish them so a denied shop or draft does not sign the user out.

## First frontend request

Use a client-side helper with the demo token supplied in memory. This example uses the web workspace's existing Zod dependency. Add handling for network failures in the calling screen. Never bundle database credentials, log tokens or store them in URLs.

```ts
import { z } from "zod";

const orders = z.object({
  pending: z.number(),
  items: z.array(z.object({
    id: z.uuid(),
    reference: z.string(),
    status: z.string(),
    placed_at: z.string(),
    due_at: z.string().nullable(),
  })),
});

export async function loadOrders(token: string, storeId: string) {
  const response = await fetch("http://127.0.0.1:3100/api/seller/orders?limit=25&offset=0", {
    headers: { Authorization: "Bearer " + token, "X-Store-Id": storeId },
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
  });
  const body = await response.json();
  if (!response.ok) {
    return { ok: false as const, status: response.status, error: body.error,
      requestId: response.headers.get("X-Request-Id") };
  }
  return { ok: true as const, data: orders.parse(body.data) };
}
```

## Screen contracts

All paths below are relative to /api. Successful responses contain `success`, `data` and `message`. Send JSON with Content-Type application/json. Use the exact fields in Swagger. Strict schemas reject extra fields. Where supported, pagination defaults to limit 25 and offset 0, with a maximum limit of 100. Send X-Store-Id for shop-scoped lists if the actor owns multiple shops. Include storeId in bodies that require it.

| Screen | Request and UI behavior |
| --- | --- |
| Session | GET /me returns userId. Check GET /stores/{storeId}/access before opening seller views. A delegated helper can access an invited draft without shop membership. |
| Simple mode | GET and PUT /seller/preferences use `{ "simple": true }`. Keep keyboard focus and screen position when toggling. |
| Drafts | POST /seller/drafts with id, storeId and name. PATCH /seller/drafts/{id} with the current revision and changed fields. On conflict reload and let the seller reconcile edits. Completion archives the assistance draft. |
| Invitations | GET /seller/delegation-options before choosing days. POST /seller/delegations with draftId, email, permission and days. Only the initial local response contains localToken. The intended helper posts it as token to /delegations/{id}/accept while authenticated as themselves. Never use an invitation as the bearer token. |
| Assistance | GET /seller/assistance/slots returns items. Show partner, service, feeVnd, startsAt, endsAt and remaining. Disable full slots. POST /seller/assistance/requests with slotId, expectedFeeVnd and a new requestKey. Reuse that key on retries. [Sample slots and cancellation](../backend/assistance.md). |
| Support | GET /seller/tickets returns an array. Ticket detail contains messages. Agent answered maps to needs_info. A seller reply returns it to open. Closed tickets reject replies. |
| Orders | GET /seller/orders returns pending and items. Confirm and prepare lead to confirmed and processing. A shipment needs lineId and quantity. Use a distinct requestKey per partial package and reuse it for retries. Shared delivery uses shipping and delivered. Hide seller completion. |
| Returns and inbox | GET /seller/returns returns an array. GET /seller/notifications returns unread and items. Connect Socket.IO at the server origin with auth.token and refetch REST data on inbox.changed. Keep a manual refresh option. |
| Finance | GET /seller/finance/summary includes net, paid and pending. Treat database money strings as exact VND values. Keep empty balances distinct from failed requests. Local operations use simulated payouts. |
| Growth | Expenses, promotions and reviews return items. Creating a promotion saves a draft. Publish through POST /seller/promotions/{id}/publish. Use ISO timestamps with offsets and show local time to the seller. |

## Failure handling

| HTTP | Frontend action |
| --- | --- |
| 400 | Show error.fields next to each invalid input and preserve entered values. |
| 401 | Request a fresh login or local demo session. |
| 403 | Keep the session. Explain missing access and remove restricted actions. |
| 409 | Inspect error.fields, refresh availability or revision, then ask the user to review. |
| 429 | Pause repeated requests and offer retry later. |
| 5xx or connection error | Preserve the form and check existing records before repeating a write. Capture X-Request-Id if available. |

For a reproducible example, see the [shared API tests](../../apps/api/test/schema.shared.ts) and [assistance tests](../../apps/api/test/assistance.shared.ts). Include the route, actor role, expected and actual status and request ID in bug reports. Redact tokens and personal information.
