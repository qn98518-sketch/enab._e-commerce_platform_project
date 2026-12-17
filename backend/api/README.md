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
- Seller registration uses fictional applicants and encrypted documents. Save the applicant before attaching files. Changing the name, type, organization, representative, authority scope or expiry requires matching evidence again. Reviewers inspect document contents manually. Priority has its own decision and reason. The local payout flow requires a finance grant and a two-minute single-use token after simulated confirmation. Use only TEST- numbers. No payment is made.
- The /label-sample page uses one fictional badge, two sample document references and one preview item in a separate demo table. It has no connection to Quân’s verification data or live search.

### Registration checks

Use an empty disposable local demo database with migrations through 0013, a demo evidence key and the development API and web app. From the repository root, set DATABASE_URL to that same database, DEMO_API_URL to the local API including /api, APP_URL to the local web app and ENAB_DISPOSABLE=1. Run node scripts/registration-api.mjs then node scripts/registration-browser.mjs. The tests change the demo finance grant, challenges, label and applications. Run node scripts/integrated.mjs separately for the policy gate and end-to-end review. Chrome can be selected with BROWSER_BIN.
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


### Shop operations checks

Use the same disposable environment variables as the registration checks and migrate through 0014. Open /review as the sample seller. The shop overview uses fictional orders with fixed shop IDs and rolling 7 or 30 day windows. Draft counts use the latest saved revision. The shipping, return and contact options are demo choices pending client approval. The seller declaration of origin is public and separate from private evidence and verification labels.

Run these from the repository root on a fresh local demo database. These scripts create sample records, review profiles and change the demo storefront.

1. node scripts/integrated.mjs
2. node scripts/categories.mjs
3. node scripts/shop-api.mjs
4. node scripts/shop-browser.mjs

The browser test uses the five product states created by shop-api.mjs. The API and web app must point to the same database and local API for the checks to agree.

### Drafts and publication

Apply demo migration 0015. Open Seller Hub and choose **Mở bản nháp trên máy chủ và gửi duyệt** or visit /review?focus=drafts. The server editor stores the active step independently of the product revision. A seller must compare conflicting edits before choosing a copy. Draft support tickets require the draft ID and step and grant no permissions. The review dialog shows the saved product and private evidence names before confirmation.

Use the disposable environment described above. Run node scripts/server-draft.mjs, node scripts/draft-conflict.mjs and node scripts/publication.mjs sequentially. The last test changes the sample shop authority, creates sample orders in a browser, and restores active status. The conflict test uses two browser sessions of the same demo seller. Orders and checkout remain local simulations.

### Combined review of the 44 requirements

Use a **fresh disposable** PostgreSQL demo database named review44 or prefixed with test_ or demo_test. Apply migrations through 0015. Point the local development API and web app at this instance. Do not use a shared database or the separate enab contract. The suites intentionally mutate data, including policy versions, grants, test files, vouchers, shop names and selling status.

From the repository root, keep DATABASE_URL set to the same database as the running API and set the two local URLs to the running servers. For example, with the default ports use the following PowerShell commands.

```powershell
$env:ENAB_DISPOSABLE = "1"
$env:APP_URL = "http://127.0.0.1:3000"
$env:DEMO_API_URL = "http://127.0.0.1:4000/api"
node scripts/review-all.mjs
```

Chrome uses the default Windows installation or BROWSER_BIN. The runner executes 18 suites sequentially with no database reset between them, including separate 390 px and desktop passes for the buyer and public policy flows. It reports failures at the end and exits nonzero if any suite fails. The separate backend tests use an in-memory database. Run pnpm api:test, pnpm check and pnpm build separately.

| Scope | Checks |
| --- | --- |
| Messaging, support, personalization | buyer-api, buyer-browser on two viewports, buyer-a11y |
| Public information, consent, vouchers | public-api, public-browser on two viewports including interrupted order storage, policy-a11y |
| Registration and fictional label exercise | registration-api, registration-browser |
| Shop management | integrated, seller-ui, categories, shop-api, shop-browser |
| Drafts and publication | server-draft, draft-conflict, publication |

Reviewers must send the pending_revision when deciding a shop profile. Evidence uploads, seller decisions, priority decisions and appeals require the application revision that was displayed. After a conflict, reload the record and review it again. Editing a rejected application starts a new draft and clears any earlier priority decision. An appeal applies to the unchanged rejected application.
For the supplemental 390 px personal and shared cart check, run node scripts/cart-recovery.mjs against the same local demo. It creates a separate browser context for each cart.
