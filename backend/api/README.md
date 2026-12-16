# Local development API

This API is a work-in-progress for the local enab. prototype. It uses NestJS and PostgreSQL. The buyer, seller, reviewer and policy-owner identities are deliberately simulated and the API refuses to start unless `NODE_ENV=development` and `ENAB_DEMO_MODE=1`. It binds to `127.0.0.1`; do not expose it to a network or use real personal, identity, payout or order data.

See [the v2.0 setup and v2.1 guide](../database/phase1/README.md) for the separate PostgreSQL contract. Demo startup and migrations require a loopback connection without URL options and refuse a database containing the enab schema.

## Start the database and API

With Docker installed, start PostgreSQL from the repository root:

```powershell
docker compose up -d postgres
```

If you already have PostgreSQL 15 or later, you can use a separate local development database instead. Set `DATABASE_URL` below to that database's connection string; the Docker example credentials only apply to the Compose database. The end-to-end checks used an isolated local PostgreSQL instance.

In a separate PowerShell terminal at the repository root:

```powershell
$env:DATABASE_URL = 'postgres://enab_dev:enab_dev_only@127.0.0.1:5432/enab_dev'
$env:NODE_ENV = 'development'
$env:ENAB_DEMO_MODE = '1'
$env:ENAB_DEMO_EVIDENCE_KEY = '<your base64-encoded 32-byte test key>'
pnpm api:migrate
pnpm api:dev
```

Run `pnpm dev` in another terminal and open `http://localhost:3000`. The API accepts the frontend at `localhost:3000` or `127.0.0.1:3000`. The sample seller account starts with an approved **fictional** shop so that its product review flow can be exercised. Choose a test identity on the sign-in page and use the **Hồ sơ & duyệt** or **Duyệt thử nghiệm** link in the session bar. Sign out to switch roles. The test session is scoped to the browser tab.

For local evidence testing, create a random key once with `node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"` and set it in the API terminal as above. Keep the same key for that test database or its encrypted sample evidence cannot be opened. Do not commit the key, and never upload real identity documents to this demo.

Run `pnpm api:test` for the API tests. `scripts/workflows.mjs` tests the guest cart and sample policy flow against the running local web app. `scripts/integrated.mjs`, `scripts/seller-ui.mjs`, `scripts/server-draft.mjs` and `scripts/categories.mjs` create sample records and test review, drafts, category rules, messaging and support against a running local API and an **isolated** local database; do not run them against shared or real data. `scripts/accessibility.mjs` and `scripts/policy-a11y.mjs` check selected mobile screens and keyboard access to the policy gate.

## Current boundaries

- Test identity headers are not authentication. Authorization and data isolation must be replaced with the team's real identity and permission service before deployment.
- Policy text is not client-approved. A separate test policy-owner can create and approve sample versions. The web app shows current sample versions, records acknowledgements locally and sends acceptance of API-managed versions to the API. Checkout and its order records remain browser-only simulations; the approval and acceptance workflow is not suitable for real legal terms.
- Product submissions and review decisions use the API. In **Hồ sơ & duyệt**, sellers can create server-backed drafts, autosave changes, recover unsaved browser edits, compare conflicting versions, upload private images and fictional origin evidence, submit for review, update published stock and stop or resume sales. Reviewers can configure sample category attributes and evidence requirements under **Quy tắc danh mục**. The sample food rule requires an ingredients field and origin document; it is not a client-approved rule. The original multi-step listing form still autosaves only on the device before its first submission and does not collect these extra fields; use the server-draft editor for category-specific requirements.
- Conversations and support tickets use the API. Only the existing Nhà Mây sample shop has a seller test identity. Attachments are stored in the local database and are intended for fictional test files only.
- Seller application forms and decisions are preliminary. Fictional evidence can be uploaded privately and is encrypted with the local test key. Sellers can edit and preview a shop profile and submit it for review; logo and banner inputs currently accept local sample image paths rather than uploads. Payout settings accept only fictional `TEST-` values, encrypt them and return only the last four digits; the confirmation phrase is a UI simulation, not real reauthentication or financial authorization. No payout is made. Required evidence categories and client-approved eligibility rules are not implemented. Verification-label work is deferred to Quân.
- This does not provide real payment, inventory reservations, public legal acceptance, email or production-grade file scanning, encryption, retention or backups. The remaining conditional features remain dependent on the team's services and approved rules.

## Messaging, support and personalization acceptance tests

Run these checks only against a fresh disposable local demo, after applying migrations through 0011. Use the same DATABASE_URL in the API and test terminals. Start the development API and web app as described above. The tests create records, including one inaccessible notification, change buyer preferences and pause a sample listing. Never run them against a shared database.

From the repository root in PowerShell, with Chrome installed and the default local ports available, run the scripts in order.

```powershell
$env:ENAB_DISPOSABLE = "1"
$env:APP_URL = "http://127.0.0.1:3000"
$env:DEMO_API_URL = "http://127.0.0.1:4000/api"
node scripts/buyer-api.mjs
node scripts/buyer-browser.mjs
$env:MOBILE = "1"
node scripts/buyer-browser.mjs
node scripts/buyer-a11y.mjs
```

| Requirements | Checks |
| --- | --- |
| BUY-11.01–03 | Shop routing from a product and order, blank messages, lost response and concurrent retries, notification permissions, read counts, private ticket history |
| BUY-13.01–03 | Vietnamese search, topic selection, no results, clear filters, opening support, guide steps, date and links |
| BUY-13.04–05 | Atomic receipt and attachment, invalid files, order references, reviewer changes, history, replies and concurrent reopening |
| BUY-09.01–02 | Card and detail saves, paused listings, removal, follow and unfollow, persistence and concurrent counts |

Only Nhà Mây has an interactive seller identity. The order picker reads fictional browser orders and registers just the order code and shop names under the demo buyer. This cannot prove order ownership. A real deployment must resolve orders through authenticated records. Notification targets created before these changes lack object IDs and fail closed. Run the accessibility script after creating sample tickets. It checks specific keyboard operations and serious or critical axe violations at a 390 px viewport.

## Public policies, viewing history and voucher wallet

Apply demo migration 0012 with `pnpm api:migrate`. The migration seeds seven fictional policies, skipping any policy that already has a current approved version. New orders keep a local copy of the versions displayed at checkout. Older orders without a snapshot link to current information only. The sample policy owner can publish replacements. Reading the accessibility statement is required in the demo, but it does not create a consent record. The other six versions are recorded against the simulated account when the user accepts. Checkout requires the API to check the current versions.

The account menu links to /history and /wallet. History is limited to the past 30 days, with expired rows removed when history is queried. Each account can use a code once. ENAB10 gives 10% off goods worth at least 100,000 VND, capped at 30,000 VND. ENAB20 requires 500,000 VND and caps the discount at 80,000 VND. Shipping is excluded. Prices come from the sample web catalog and approved demo listings. Cart changes invalidate the quote.

Voucher redemption runs in PostgreSQL, while the simulated order is stored in the browser. Retry an interrupted confirmation on the same checkout page to reuse the same order ID. Closing the page before local storage succeeds can leave a used voucher without a local order. Production requires the shared transactional order workflow. The policy deadlines, privacy examples and accessibility target need client review.

For repeatable checks, follow the disposable database setup above on a fresh migrated cluster with the same DATABASE_URL and ENAB_DISPOSABLE=1 in the test terminal. Run from the repository root. These checks publish sample terms, create vouchers, clear sample viewing history and create sample disputes.

```powershell
node scripts/public-api.mjs
$env:MOBILE = ""
node scripts/public-browser.mjs
$env:MOBILE = "1"
node scripts/public-browser.mjs
node scripts/workflows.mjs
node scripts/policy-a11y.mjs
```

