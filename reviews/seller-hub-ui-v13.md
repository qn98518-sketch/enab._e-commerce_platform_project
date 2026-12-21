# Seller Hub UI V1.3 adaptation

Implementation/UAT snapshot on `codex/test-merge-minh-quan`, prepared before release. Baseline: `35759bb657252186ceef79764ec428e8877b194e`. The user subsequently authorized commit/push and Vercel release; release IDs and verification are recorded in `../tools/seller-hub-v13/release/verification.md` from the repository root.

## Agreed scope

Use the supplied `enab_Seller_Hub_UI_V1.3.html` as layout/concept reference only. Adapt to existing Phase 1 features and design rules. The user clarified that personal/business switching selects a shop the current account is authorized to manage; it does not grant or change account roles.

## Implementation

- `SellerEntry` loads server capabilities and resolves an explicit shop URL. Invalid, foreign, closed or expired shop selection does not silently fall back to another shop.
- `SellerHub` provides sidebar groups, topbar, responsive drawer, accessible native shop chooser, account avatar, accessibility entry, and per-shop/section remounting. Shop chooser searches actual shop names and filters actual application subject types.
- Capabilities include subject type and application ID. Listing preserves the existing owner-only authorization boundary, and matches active-account, active-shop, approved-application and unexpired selling-authority checks used by workspace operations. Reviewer shops are never used as manageable shops.
- `SellerOverview` reads operations and completed/fully reconciled merchandise totals from existing APIs in parallel. Missing/failed data is not shown as zero. Operation periods are rolling server windows; revenue uses the requested calendar-date period. UI explains the distinction.
- Existing shop/product/onboarding forms are separated by view, preserving server validation, revision handling and autosave. Orders, fulfilment, finance, claims, after-sales, delegation, inbox and support reuse existing implementations.
- Seller Hub no longer waits on the public product catalog or displays the Marketplace header/footer.
- Shop ID stays in finance and delegation links. Owner finance cannot silently choose a different shop within the page while the Hub sidebar still shows the old shop. Independent finance review keeps its existing selector.
- Workspace requests capture shop scope before awaiting Auth; a switch before dispatch prevents a stale write. Results arriving after a scope change are rejected. Already dispatched requests may still finish for their original shop; switching does not cancel server transactions.
- The supplied prototype's sample data, artificial KPI, seeded role/demo behavior and unsupported business features are not used by the new entry. Legacy `Seller.tsx`/`SellerWorkspace.tsx` remain in source but the new entry no longer imports them.

No migrations, role grants, account creation, order creation, financial writes, environment changes or Production settings were performed for this redesign.

## Verification

- Six new tests passed: exact shop resolution with foreign/stale rejection; scope-preserving links; subject/section fallback; Auth-pending switch preventing writes; stale-response rejection; same-shop section navigation.
- Existing workspace/BFF tests: 7 passed.
- Existing seller-tools/BFF tests: 9 passed. Total automated cases: 22.
- API TypeScript check passed during implementation.
- Web production build/TypeScript/browser credential scan passed (28 browser assets); final rerun is recorded in the task result.
- Regression commands: `pnpm --filter @enab/api test:workspace` (includes the six new shop-scope cases) and `pnpm --filter @enab/api test:seller-tools`.
- Read-only SQL through configured runtime role `enab_app`: owner sees one active individual shop; closed UAT shop excluded; reviewer has zero owned shops and cannot obtain the owner's shop in this list. Transaction rolled back, zero mutations. Script outside repository: `../tools/seller-hub-v13/runtime-readonly.mts`.
- Local API health returned 200; guest capabilities returned 401.
- Native browser verified local guest Seller Hub login gate. Separate static render of the actual component was visually inspected at desktop size and 200% zoom/narrow width. This is layout evidence only, not authenticated UAT or hydrated interaction evidence.

## Authenticated UI verification

Completed with the existing owner account on local origin `http://127.0.0.1:3100` on 2026-12-22. Edge was minimized and could not be activated through the available native surface; the existing signed-in in-app browser tab was used instead, with identity confirmed through the profile UI. No session/cookie/token was copied. Details: [Authenticated UAT](2026-12-22-seller-hub-authenticated-uat.md).

There is only one active manageable shop. Recovery from a closed-shop URL to the authorized shop is tested; switching between two active shops/personal-and-business entities is not claimed tested. Do not reopen UAT shops or grant roles just for this UI work without authorization.

Release workflow: commit explicitly selected files on the test branch when requested, deploy both changed API and web through the established Vercel workflow, then verify the exact deployment and public alias. Pushing Git alone does not deploy this project's current Vercel setup.
