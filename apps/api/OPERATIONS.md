> Lịch sử trước bản Supabase-only ngày 18/12/2026: hướng dẫn chạy database/legacy local trong tài liệu này đã ngừng áp dụng. Xem README ở root và reviews/2026-12-18-supabase-only-audit.md.

# Phase 1 local operations

> Integration update: this guide describes the isolated legacy backend, not the default Supabase API. Legacy development uses port 55438 and disposable tests use 55439. Do not run these migrations or fixtures against enab 2.1/port 55432 or the hosted database.

These drills use synthetic identities, references and money. The team lead owns merging and database provisioning. The supplied SQL is v2.0. Keep the legacy demo migrations and provider simulator away from the shared database.

## Verification

From the repo root install the locked dependencies using Node 22 and pnpm. Run the following with Docker available and commit b97ee32 in local Git history.

```sh
pnpm --filter @enab/api check
pnpm --filter @enab/api lint
pnpm --filter @enab/api test
ENAB_TEST_ROLLBACK=1 bash apps/api/verify-phase1.sh
pnpm --filter web build
node --test scripts/operations/availability.test.mjs
```

The rollback test compiles the prior API into a temporary directory. It reserves stock with the previous API, creates a draft with the current API, retries the same order across versions and checks the earlier reader can open the draft. It checks exactly one stock decrement. Keep the upgraded schema during application rollback. Do not revert data by running an old installation script. This drill covers the order and draft paths only. Pause writes for new functionality before an actual deployment rollback.

The recovery drill seeds two orders, a seller role, a draft, a payment receipt and a ledger entry, renames the shop and restores an encrypted dump into a second database. It compares the linked records, checks privileges and replays an insert. The timer covers the local dump and restore. Production evidence needs a quarterly drill with timestamps of the last restored write and the return to service. Compare with the proposed 15-minute loss and four-hour recovery targets.

## Payment and message contracts

- Only the signed local partner endpoint records cash received. Its API path is POST /api/local/partner/payment-events. Generate a separate 32-byte key in ENAB_PARTNER_KEY for a pre-existing local setup. Fresh setup generates it. Keep it out of the web environment. Use the [signature fixture](test/settlement.integration.ts) and [canonical field order](src/settlement/contracts.ts). The signature must match within five minutes. The event, order and provider references must identify one capture in VND.
- The buyer can GET /api/local/buyer/orders/:id/payment. The finance simulator records timeouts with POST /api/local/finance/orders/:id/payment-timeouts and a unique attemptId. Repeat the same ID on transport retry.
- Finance can GET /api/local/finance/orders/:id/reconciliation for reference IDs and discrepancy codes. A missing payout is expected before initiation. Other discrepancies block settlement and payout. A failed callback check rolls back both status updates. Investigate missing references before retrying. Legacy demo orders seeded as already captured without partner evidence cannot pass payment reconciliation.
- Preserve an order's Idempotency-Key on retry. Refund settlement accepts a UUID Idempotency-Key and defaults to the return ID. Payout creation uses the request body ID. A changed target or payload under the same key is a conflict.
- Treat socket notifications as hints. Fetch messages for each authorized conversation using ?after=0 and then the last acknowledged sequence as a decimal string. Persist the cursor only after accepting the page. Merge by message ID. Recheck on reconnect and stop on 401 or 403.

## Alerts

The API emits structured local logs with recipient, code, requestId and runbook link. Connect the deployed log collector to the team's selected recipients before release. No external messages are sent by these tests.

### PAYMENT_TIMEOUT

Finance checks the buyer status and payment event request ID. Retry only when retryDue is true. Three separate timeouts at least 30 seconds apart require manual verification. Reconcile the original partner reference before accepting a signed recovery event. Never charge again based on a page refresh.

### DRAFT_WRITE_FAILED

Seller support traces the request ID, checks the session and database health, and reads the latest draft revision before a retry. Retain the original draft ID. Do not log draft text or private attachments.

### NEGATIVE_STOCK

Inventory operations pauses the affected SKU, checks the failed transaction rolled back and reconciles reservations, cancellations and available stock. Resume sales after the inventory owner verifies the quantity. A normal out-of-stock conflict needs no incident.

## Availability

Run the following probe once per minute from each of two separate locations using distinct site labels. Replace the sample origin with the approved environment. Append one JSON line to a file per site. Combine both files before reporting. The end timestamp is exclusive.

```sh
node scripts/operations/availability.mjs probe http://127.0.0.1:3294 site-a >> /tmp/site-a.jsonl
node scripts/operations/availability.mjs report /tmp/combined.jsonl 2026-12-01T00:00:00+07:00 2027-01-01T00:00:00+07:00 site-a site-b
```

A minute succeeds only if both probes validate the home title and a nonempty catalog. Any failure counts once. Missing coverage is listed separately. Compare successful minutes divided by measured minutes with the proposed 99.5% target and report gaps alongside it. A single loopback smoke cannot establish monthly availability.

## Browser checks

Use a clean local production web build with the demo catalog. Start the server on port 3294, then run from the repository root. Set EVIDENCE to a writable folder if screenshots are needed. Use a different folder per engine. The default Chromium executable is /usr/bin/brave, overridden with BROWSER_BIN. Firefox and WebKit use Playwright's installed browser builds.

```sh
export APP_URL=http://127.0.0.1:3294
node scripts/catalog-api.mjs
node scripts/catalog-browser.mjs
node scripts/logout-b08.mjs
node scripts/operations/restart.mjs
node scripts/voucher-p1.cjs
ENGINE=chromium node scripts/operations/checkout.mjs
ENGINE=firefox node scripts/operations/checkout.mjs
ENGINE=webkit node scripts/operations/checkout.mjs
```

On 17 December the narrow-screen path from product to chat, search, checkout, offline rejection and single retry passed in Brave Chromium 159.0.8154.59, Playwright Firefox 162.0 and Playwright WebKit 27.2. The offline restart drill used a disposable persistent Brave profile and a local proxy that shut down before the second browser launch. These runs do not cover actual Safari, branded Edge or physical phones.

For performance runs follow the [workload guide](../../scripts/performance/README.md). The SQL volume test runs before integration tests and rolls back the fixture. Its counts do not represent data available through the public web gateway.
