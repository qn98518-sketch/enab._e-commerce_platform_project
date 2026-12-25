> **Released and real UAT completed:** See [shared-cart-release.md](2026-12-20-shared-cart-release.md). The local/pending descriptions and zero-fixture counts below describe the pre-release/rollback-test stage, not current Production.

# GC01–GC08 — implementation and verification

Date: 2026-12-20. Branch codex/test-merge-minh-quan, base e1240f9. User has now requested commit/push/deploy and approved the bounded84,200VND UAT. Release in progress; pre-release Production web/API is avatar deployment dpl_C4F8Mx47DBD5LuSzokBJVgbuTGWG.

## Scope

Existing Next16/React/TypeScript + NestJS/pg + hosted Supabase stack. No dependency, account, admin role or local DB added. Separate shared carts; verified recipient acceptance within24h; support expires30days from invitation. Server revisions, helper handoff, explicit owner approval, immediate revoke, private owner checkout, atomic completion and COD idempotency. In-app notification plus direct link only, per user decision. No business email transport.

## Migration and authorization

User explicitly approved the described migration and two rollback test suites after automatic approval review initially rejected the unapproved Production DDL. Applied exactly once: remote20261220051634/shared_cart_workflow. Local file renamed from20261220044449 to match. Nine columns across existing cart/cart_invite; state/actor/order guards; minimum runtime grants; shared order uniqueness per cart/shop plus one approved checkout per cart. Browser roles still have no USAGE of enab.

## Evidence

- Workspace build3/3, type checks, browser credential-marker scan28assets passed.
- Regression45tests passed including8shared tests, commerce, inbox, BFF, auth and session. Last API-only adjustment passed API build +8shared again. Last retry UX adjustment passed web build/scan again.
- UI fixture11cases passed; mobile390px/200%, lost response on invitation/checkout, third-party denials, frozen handoff, stale revision, revoked open quote, completed helper privacy. Private helper account-address requests0, placePosts1, pageErrors0. See 2026-12-20-shared-cart-ui.json. Browser APIs mocked on loopback; this is not live Production UAT.
- Runtime cloud suite apps/api/scripts/shared-cart-cloud.test.ts passed using existing enab_app credentials and existing verified QA accounts. Service transactions map to savepoints inside outer SERIALIZABLE transaction. All fixtures always ROLLBACK; personal carts unchanged and stock restored. Covers invitation retry, verified recipient visibility, self/third denial, expiry immutability, SKU changes, handoff lock/dedup, DB helper approval denial, old quote invalidation, owner COD, lost-response retry, completion privacy, revoke blocking open quote and helper writes.
- scripts/shared-cart-multishop-rollback.sql passed: existing closed sample shop temporarily active only in transaction, two existing SKUs/two shops create exactly two shared orders in one trusted owner quote; helper approval/write and duplicate placement denied. Entire transaction rolled back. Connector cannot SET ROLE enab_app; initial attempt failed and rolled back. Final SQL uses the existing management role, without granting membership, and tests actor guards. Restricted runtime permissions are verified separately by TS suite. This does not prove a live browser multi-shop checkout.
- Existing commerce cloud regression passed after migration: personal cart merge/unselected preservation/revision, COD unpaid, response replay/reload, owner scope, cancellation releasing stock/voucher, voucher cap/quota, repricing/expiry requiring consent, no-stock denial and recipient recheck. Always rollback. Multi-shop uses the separate shared SQL fixture, not this one-shop service suite.
- Final cloud read: shared carts0, invites0, shared orders0, shared notifications0; UAT shop closed, UAT SKU stock2/held0; anon/authenticated schema access false. No committed test payment or order.
- Supabase security advisor: no new warning; only pre-existing auth_leaked_password_protection (S02). Guidance: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection

## Release limits

User requested release and approved at most3 invitations plus one84,200VND two-shop COD checkout, immediate cancellation/restoration and closure of the reused sample shop. Additive database migration is already applied. Release/UAT results will be recorded separately. Do not claim mock UI or rollback SQL is live financial UAT. Do not rerun applied migration or reopen the sample shop permanently.
