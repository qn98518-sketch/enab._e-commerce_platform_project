# Authenticated Seller Hub UI UAT — 2026-12-22

Environment: local production build at `http://127.0.0.1:3100`, local API using existing Supabase runtime `enab_app`. Branch `codex/test-merge-minh-quan`, uncommitted redesign; public Production remains unchanged.

## Session and scope

User reported Edge QA signed in. The Edge window was minimized and the available native API could not activate it. Continued in the existing local Seller Hub in-app browser tab; profile UI confirmed the expected owner account `qn98518@gmail.com`. No credentials, cookies, access tokens or refresh tokens were read or copied.

Only one active manageable shop exists. No new shop, role, invitation, order, payout, evidence or application was submitted for this UI UAT. Shop-name edits were confined to the unsaved form and explicitly reverted/discarded; rereading the shop showed the original name. Database probes used BEGIN READ ONLY / ROLLBACK.

## UI and navigation checks

| Area | Observed result |
| --- | --- |
| Overview | Real data loaded: 2 pending orders, 1 draft, no completed reconciled revenue in the selected period. Missing-data placeholders clear when data arrives. |
| Shop chooser | Only active authorized individual shop listed; closed UAT shop excluded. Organization filter shows an honest empty state. Search/type filters reset on close/reopen. |
| Modal and mobile drawer | Open, close, nested chooser, Escape and focus return checked. At 375px, controls and UUID wrap inside the popup and Close stays on one line after fix. |
| Invalid shop URL | Closed UAT shop URL shows denial without management forms. Selecting the valid shop restores overview and explicit shopId; reload retains it. |
| Shop profile | Real profile loads; previews, policies and payout form remain available. Unsaved edits trigger confirmation on section navigation; Back preserves edits, Leave discards them. |
| Products | Actual server drafts/live products loaded. Live-status filter excludes the UAT draft. Review history is collapsed by default and can be expanded; six imported listings now have proper names/descriptions. |
| Orders | Overview shortcut verified opening EN-42 detail. A historical order from another closed owned shop was denied by API (404), with no detail rendered. Real list and an existing order detail loaded. List filters have full-height selects and responsive columns. No confirm/cancel/handover/payment action submitted. |
| Finance | All six tabs loaded: reconciliation, private expenses, analytics, shop vouchers, review replies and message templates. Inner shop selector is locked to the selected Hub shop; related links retain shopId. |
| Verification | Subject-specific label eligibility and existing empty history render correctly; no claim/consent submitted. |
| Onboarding | Current approved application and new-draft form render; no application submitted. |
| After-sales | Empty authorized queue has a card, readable toolbar, full-height disabled case selector and functional refresh UI. No case decision submitted. |
| Delegation | Existing revoked invitations and eligible draft selector loaded; no invite created or permission changed. |
| Accessibility | Global accessibility dialog opens from Hub. Heading focus verified after section data load. No preferences changed. |
| Responsive | Desktop 1440px and mobile 375px inspected. Shop, products, orders, finance, claims, onboarding, after-sales and delegation show no horizontal document overflow at 375px. |

## Fixes discovered during UAT

1. Imported listing review history had empty draft_data and rendered anonymous products/blank values. API now falls back only to the same listing's stored title/description/origin/attributes, preserving any existing snapshot values. No current SKU prices or stock are substituted for missing historical values. UI marks those fields as not stored and shows only category-defined business attributes, excluding raw import metadata.
2. Review history crowded out the product management list. It is now a collapsible section for the seller products view; reviewer workflow remains expanded.
3. Order-filter selects were approximately 23px high and the desktop filter consumed a large vertical block. Selects now measure 48px and the filter uses responsive columns.
4. Route focus was overwritten by the Marketplace wrapper, then lost when the loading heading unmounted. Seller navigation now focuses its heading and profile/product forms restore heading focus after loading.
5. Leaving an edited shop/product form via Hub section navigation could silently drop local changes. The same unsaved-change dialog now guards section and shop navigation.
6. After-sales controls relied on checkout-scoped CSS and rendered as unstyled inline controls. Added a seller-only toolbar, filters, control styles and empty-state card.
7. Mobile popup Close button wrapped into two lines. Its footer button no longer shrinks.
8. Overview's per-order shortcut opened the generic order list. It now includes the selected order UUID, using the existing detail route. Detail rendering is additionally restricted to the Hub's selected shop, including when a different owned shop's historical order ID is entered manually.
9. A denied order deep link showed raw “Not Found”. Order-detail 404/403 messages are now localized without exposing private details.
10. Seller bootstrap always ran two review-permission transactions and a default-shop lookup even with an explicit shopId. Removed those redundant startup transactions from the seller path; scoped service/DB authorization remains in place. The separate review path still checks review permissions.

## Technical verification

- Web production build + TypeScript + credential marker scan: passed; 28 browser assets scanned.
- API TypeScript check: passed.
- Workspace regression including six new shop-scope/race cases: 13 passed.
- Fulfilment regression: 8 passed.
- Buyer/after-sales regression: 13 passed. Total unique automated cases run in this UAT: 34 (repeated runs are not counted twice).
- Runtime read-only submission SQL: 6 records have names restored; source snapshot price/stock/SKU/category preserved or left absent; no current-SKU fallback; zero probe mutations. Script: `../tools/seller-hub-v13/submissions-readonly.mts`.
- Existing runtime shop-list probe verifies active/closed-shop exclusion and reviewer separation.
- Browser console errors were empty during final section navigation; any later fix-specific rerun is recorded in the task result.

## Boundaries

This is authenticated UI/navigation UAT, not a new end-to-end test of financial or fulfilment writes. Only one active shop is available, so actual switching between two active personal/business shops remains unverified. Unit tests cover explicit selection, foreign/stale rejection, scope reset and async switch races; UI covers recovery from invalid to valid selection. No changes were pushed or deployed in this request.

## Final rerun

- Final web build/TypeScript/28-asset credential scan passed after localizing denied-order errors.
- Overview shortcut opened the actual EN-42 detail with the matching order UUID in the URL.
- Historical order from the owner's other closed shop was rejected by API; UI showed the Vietnamese permitted-scope message, with zero order-detail headings rendered.
- Restored the browser viewport override and left the existing tab on the authorized shop overview with no visible page alert.
- Final local services remain available at web port 3100 and API port 4000. No commit, push or Vercel deployment was performed.
