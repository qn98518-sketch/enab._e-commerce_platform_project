> Lịch sử trước bản Supabase-only ngày 18/12/2026: hướng dẫn chạy database/legacy local trong tài liệu này đã ngừng áp dụng. Xem README ở root và reviews/2026-12-18-supabase-only-audit.md.

# Minh · Phase 1 handoff

17 December 2026 · do-hong-minh

The storefront is a demo. Its order references and saved chats are local. The API enforces authorization and tests financial workflows separately on synthetic PostgreSQL records. A browser confirmation does not create a server payment. Keep the simulation disabled for real transactions.

## Verified locally

- [x] B01–B08 checks for access, sessions, private credentials, encrypted image quarantine, retention, audit protection and offline sign-out. See the [API guide](../../apps/api/PHASE1.md).
- [x] C01–C03 checks for stable IDs, one-shop stock reservations and ten retries each for orders, refunds and payouts.
- [x] C04–C08 checks for authenticated payment capture, bounded timeout recovery, ordered message replay, VND totals, Vietnam date boundaries and settlement controls. See the [contracts and drills](../../apps/api/OPERATIONS.md).
- [x] D01–D04 fixture, benchmark and monitoring tooling. The [performance report](../../scripts/performance/README.md) separates catalog smoke results from full workload acceptance.
- [x] D05–D08 local recovery, alert routing, browser regression and prior-version order replay. The previous reader opened a new draft, and replaying the original order deducted stock once.

The local verification run passed 48 integration tests across 14 suites and 17 unit tests across four suites. The web build scanned 23 static assets for credential markers. Local browser evidence covers narrow-screen checkout on three engines. See the [operations guide](../../apps/api/OPERATIONS.md) for versions and commands.

## Integration acceptance

- [ ] Obtain the [missing v2.1 SQL](../../database/phase1/versions/README.md). Never apply the demo Drizzle migrations to the agreed database. The two supplied install paths end at v2.0.
- [ ] Connect trusted identities, shop and SKU UUIDs, seller uploads, helper delivery, messaging, checkout and payment reconciliation to the integrated services. Recheck all cross-shop authorizations and payout reauthentication once account editing exists.
- [ ] Confirm the partner protocol, retention policy, background jobs, release review for quarantined files and deployed alert destinations.
- [ ] Verify hosted HTTPS, private storage, backup recovery and operational logs. Repeat rollback on staging.
- [ ] Run the mixed workload against shared synthetic data, test representative phones and branded browsers, and measure availability from two locations over a month.
