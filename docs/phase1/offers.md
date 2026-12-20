# Public offers read model

The `/offers` page reads real published promotions through `GET /api/backend/offers` → private Nest API `GET /offers` → hosted Supabase with the restricted `enab_app` role. It no longer reads the prototype voucher array or stores a simulated voucher wallet in localStorage.

## Eligibility and privacy

- Read-only, single-statement snapshot and database time; enabled, published, not suspended, `starts_at <= now < ends_at`.
- Respect maximum uses and budget. Usage counts held/redeemed checkouts, grouping split shop orders by `checkout_quote_id`; released uses do not count.
- Match shop and exact SKU restrictions against `enab.catalog`; list only public, in-stock products. Closed shops/private SKU identifiers never enter the DTO.
- A public voucher is not a promise that a particular account can redeem it. The page states the per-account limit; existing authenticated checkout checks stock, eligible subtotal, remaining budget, user usage and exact discount again under its existing locks.
- No discount is invented from product price. Product cards show the catalog price with an applicable-code badge. Voucher reductions apply to eligible merchandise, not shipping.
- Explicit strict public DTO: code, title, percentage, minimum, cap, validity, per-user term, scope and public product summaries. No buyer, creator, order, budget, credential or usage-history fields.
- GET only; writes are not exposed. Existing cart/order endpoints still require login. No DB migrations, grants or browser DB access added.
- Payload bound: up to 50 promotions and 600 public product summaries. This is a discovery list; checkout remains authoritative.

## UX

Responsive ticket cards provide copy-code, expiry in Vietnam time, expandable terms, product filtering and a cart link that prefills the code. Applying the code remains explicit in the cart. No fake saved-wallet action.

The page fetches independently of the catalog loading barrier, displays loading/error/empty states, refreshes on focus and every visible minute, and hides expired vouchers using elapsed time relative to the server clock. Reduced-motion preference and keyboard focus are respected.

## Validation

- `pnpm --filter @enab/api test:offers`: public contract, generic failures/release, read-only transaction, GET allowlist and private cart/order regression.
- `pnpm --filter @enab/api test:offers:cloud`: SELECT-only synthetic fixtures on hosted PostgreSQL; no fixture rows, orders, redemptions or grants are written. Covers timing boundaries, publication, suspension, stock, scope privacy, quota, budget, released uses and split-order counting, then reads the real public response.
- `pnpm --filter @enab/api build`, `pnpm --filter web build`; browser QA on the built app.

The legacy `features/checkout/vouchers.ts` remains for the isolated prototype flow; it is not the source for the public offers page or real checkout pricing. No deployment is implied by this implementation.

## Verification snapshot — 2026-12-20T09:36:03.475242+00:00

API and web builds passed; browser bundle scan checked 28 assets. Seven unit/BFF checks passed. Seventeen SQL fixtures passed using SELECT-only CTEs on hosted Supabase; live public response contained ENAB10 and six products. Ten browser groups passed on the built app, including real BFF/API reads, copy/clipboard denial, terms, filters, guest cart return URL, empty/error/retry, invalid code, server-clock expiry and mobile390/200% font; zero page errors and zero business writes. Artifacts are in workspace `tools/offers-ui-result.json` and `tools/offers-*.png`. These are local implementation checks, not a Production deployment.
