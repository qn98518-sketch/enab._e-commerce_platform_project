# Backend handoff • enab. Stage 1

[Mục lục tiếng Việt theo vai trò](README.md) · [Bài trình bày tiếng Việt](presentation-guide.vi.md)

For a walkthrough with the team, see the [five-minute demonstration and questions](presentation-guide.md).

**Branch `Cuog` · Backend contact Cường · Shared PostgreSQL `2.1-cuog.2`**

Use this page for team review. Frontend developers can start with the [integration guide](../frontend/README.md) and [REST route index](../frontend/routes.md). The [database notes](../backend/database.md) explain how to install the schema. All tests here use fictional data.

## What the team can verify

| Area | Evidence and remaining work |
| --- | --- |
| A · Authentication and shop permissions | Cường reports manual checks passed. Local sessions last one hour. Production identity and Supabase integration remain open. |
| B · Drafts, delegation, preferences and support | Cường reports manual checks passed. The backend records edits, enforces revisions and revokes helper access. A completed assistance draft becomes archived. Publishing is a separate workflow. |
| B · SEL-09.03 listing and packing assistance | Mock slots, quotes, capacity, bookings, history and cancellation have automated coverage. Record [B23–B25](../backend/assistance.md) separately if they were outside the manual run. No real partner receives a request. |
| C · Orders and shipping | Automated coverage includes packing, handover and simulated delivery. Confirm the state labels and time display with frontend. |
| D · Returns and communication | Automated coverage includes private messages, partial refunds and excess quantity rejection. Check two browser sessions and live updates. |
| E · Finance | Local settlement, approval and simulated payout are covered by tests. Confirm fees, reconciliation and approval policy before using real money. |
| F · Growth | Local analytics, expenses, promotions and reviews. Confirm profit definitions and product IDs with frontend. |
| G · Integrated review | Regression checks run locally. Manual C–G review, browser accessibility and team acceptance remain open. |

The last recorded backend run at [b14e574](https://github.com/qn98518-sketch/enab._e-commerce_platform_project/commit/b14e574) passed **58 tests** across 15 unit, 14 shared database and 29 original database integration tests. These counts include both database modes. They do not establish full frontend coverage.

## Decisions for the lead

1. **Database ownership.** Review the [numbered migrations](../../apps/api/shared/sql) with the database owner. The team baseline is v2.0. The two Cuog migration versions are local supplements. Business records live in `enab`, additional metadata in `cuog`, and local credentials and operators in `public`. Original demo records do not sync to the shared tables.
2. **Frontend ownership.** Agree on one source of truth per screen. Start with preferences and orders, then connect drafts and support. Resolve the [existing client mismatches](../frontend/README.md#existing-client-gaps) before treating the seller page as an acceptance test.
3. **Business rules.** Confirm helper access duration, slot pricing and cancellation rules, carrier events, return eligibility and payout approvals. Assign owners for the live providers. Keep all `/local/` actions out of customer-facing builds.
4. **Acceptance.** Have one frontend teammate and one reviewer run the smoke checks below. Record which commit, database mode, actor, expected result, actual result and request ID were used. Redact credentials, invitation tokens and personal details.

## Short cross-team review

Use a fresh shop from the [setup steps](../frontend/README.md). Keep the same shop for the whole run.

- [ ] Owner can read two orders. Buyer sees 403 for the same request. An expired session gives 401 and refresh preserves the shop.
- [ ] Read an owner draft as a helper before and after invitation acceptance, then revoke. Expect 403, 200 and 403. A stale revision should give 409.
- [ ] Reserve the last available packing place. Refresh the schedule and verify full capacity. Cancel and verify that exactly one place returns.
- [ ] On a disposable order, confirm and prepare, pack two units, hand over and simulate delivery. Check that a seller cannot force completion.
- [ ] Approve one returned unit, reject an excessive claim and ensure the refund appears once in the settlement. Retry a simulated payout callback and check the total remains unchanged.
- [ ] Check keyboard navigation, screen-reader feedback, error recovery and data after reload. Capture any discrepancy before sign-off.

## Reproduce automated evidence

With the dependencies installed and Docker running, use PowerShell from the repository root with Node 22. The database script uses a temporary container on port 55439. It checks fresh installation, upgrade, repeat migrations and both API suites. It leaves the development database on 55432 alone.

```powershell
Set-Location apps/api
pnpm.cmd check
pnpm.cmd lint
pnpm.cmd build
pnpm.cmd test
Set-Location ../..
./scripts/test-fresh-db.ps1
```

For individual requirement IDs, see the [tracker](requirements-tracker.md). Earlier phase notes describe some legacy routes and payloads. Use the shared API and its tests when checking current behavior.
