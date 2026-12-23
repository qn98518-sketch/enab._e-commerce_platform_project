# Checkout delivery addresses — 23/12/2026

## Release state

Implemented on codex/test-merge-minh-quan, based on c252e9b. The user subsequently requested commit/push and Vercel Production release. Deployment status and the exact released commit are recorded separately in the local tools/checkout-address/release receipts; this implementation report alone is not proof of a completed deployment. Pre-existing handover documentation and registration-diagnostic test files are outside this feature commit.

## Behavior

Checkout accepts recipient name/phone/province/ward/street details, loads the account default, allows selecting another saved address or starting a cleared new form. It supports optional save/update and explicit default selection. Editing a saved address for this order only detaches the quote from the original address ID and leaves the account record untouched. Updating the book retains its label/delivery note.

Validation of the whole checkout precedes the optional address write. A failed address save leaves input intact and does not request a quote. After a successful address write the UI records the returned ID before asking for the quote, so a later quote failure does not create another copy during the same acknowledged save/retry. This is not a new general-purpose idempotency guarantee for an address POST whose response itself is lost.

Address edits/selection and delivery changes invalidate review; a fresh server quote is required before placing an order. Shipping policy remains 25,000 VND/shop standard or 40,000 express. Changing location can therefore keep the same shipping amount; no carrier/distance pricing was invented. The API rechecks ward along with name, phone, province and detail for an address-bound quote.

Address book CRUD/default also includes ward. For an older record without a ward, choosing default opens the editor with default already selected and requests the missing ward. Deleting the default does not silently choose another record. Existing order snapshots stay independent; older snapshots lacking a ward still render.

No new migration, table, grant, dependency or environment variable. Uses existing enab.address.ward_name; enab_app column SELECT/INSERT/UPDATE were verified read-only before implementation. Quote and sales_order recipient JSON carry the ward snapshot. New quotes/addresses require it server-side; a pending legacy quote without it requires a new review, while consumed quotes still return their historical result.

## Checks

- pnpm --filter @enab/api test:commerce: **25 passed**, including 10 new address contract/planning/controller cases and a legacy-quote regression, plus existing commerce/BFF protection tests.
- Related shared-cart and verification contract tests: **9 passed** in the focused combined run (overlapping commerce tests are not counted again).
- Web production build, TypeScript and **28 browser-asset credential-marker checks passed**. API TypeScript check passed.
- node scripts/checkout-ui.mjs on the final localhost production build passed: first purchase, optional save, unchecked/checked default, default autofill, alternate selection, clear-new, order-only changes, persistent changes, save failure/retained fields, account edit/delete, old-address ward completion/default intent, deleted-default re-selection, old-recipient snapshots, desktop/mobile/200% and existing voucher/COD/multi-shop/changed-quote/response-loss flows. Auth/API are mocked in isolated browser contexts; no real user browser session is reused.
- Real Supabase controller/service integration: **passed**, including account GET ward mapping. Outer SERIALIZABLE transaction uses per-request SAVEPOINTs and always ROLLBACKs. It tests ward read/write, default choice, stale address quote rejection, fresh shipping quote, COD unpaid recipient snapshot, and unchanged order recipients after address edit/delete. No email, outbox dispatch, Auth identity or business-row commit. PostgreSQL sequence gaps after rollback are possible and are not reset.

The initial combined backend/frontend test command used the web tsconfig and could not transform Nest decorators; rerunning with the API tsconfig passed. The old browser harness also expected /orders to still mount CloudCheckout; it was updated to reflect the existing separate BuyerPurchases route. Neither harness mismatch was an application defect.

Visual QA screenshots (local ignored cache): node_modules/.cache/checkout-address-desktop.png and checkout-address-mobile.png. Both inspected; no horizontal overflow in the responsive checks.

## Files and next step

CloudCheckout.tsx and checkout-address.ts handle draft/save/review behavior; AccountSettings.tsx handles the book; API account.ts/commerce.ts and shared account/checkout contracts enforce fields, ownership and snapshots. BuyerPurchases/Fulfilment use the shared recipient formatter. Existing cloud fixtures were updated to include ward for new quotes.

The user has requested release to the test branch and existing Vercel Production project. Stage this feature explicitly; retain unrelated handover/auth-diagnostic changes. Release the pushed commit through the existing web/private-API Services configuration, then verify the public alias and protected API boundaries. No database migration, role, Auth or environment/protection change is needed. The release receipt records the actual result and any authenticated UAT limitations.
