# Cường · Stage 1

Local implementation and automated checks cover Phases A–G. See the [test guide](phase-g.md). No business requirement has passed acceptance. Baseline is Cuog at 9e1dfa0. The FR/NFR draft references another frontend revision. Reconcile changes before integration.

| Phase | IDs | Priority | Status |
| --- | --- | --- | --- |
| B · Simple mode, tickets, grants and audit | SEL-09.01, .02, .04, .05 | P0 | FRONTEND INTEGRATION |
| B · Invitation and draft restrictions | UQ01–04 | Proposed | Local tests passed. BLOCKED – BA/CLIENT DECISION for final rules |
| B · Assisted fulfilment | SEL-09.03 | P1 | Shared backend with mock partner slots. Pending manual acceptance, official pricing and partner integration |
| C · Orders and delivery | SEL-05.01–05 | P0 | FRONTEND INTEGRATION |
| C · Pickup | SEL-05.06 | P1 | Mock tested. BLOCKED – BA/CLIENT DECISION |
| D · Returns, messaging and alerts | SEL-06.01, .02, .04 | P0 | FRONTEND INTEGRATION |
| E · Revenue and payouts | SEL-07.01–04 | P0 | FRONTEND INTEGRATION |
| E · Disputes and payout deduplication | TC01–02 | Proposed | Local tests passed. BLOCKED – BA/CLIENT DECISION |
| F · Costs, analytics, promotions and review replies | SEL-07.05, SEL-08.01, .02, SEL-06.03 | P1 | MANUAL TESTING (local only) |
| B–G · Both frontend areas | A01–09 | NFR | MANUAL TESTING |

Use the linked phase guides and tests under apps/api/test to review each workflow. [Test SEL-09.03](assistance.md) with shared PostgreSQL.

## Gaps and decisions

- Seller.tsx currently owns demo drafts, helper permissions and seller orders. Checkout.tsx stores buyer orders. Portals.tsx stores conversations and notification state. Agree on shared identities, draft ownership and order references before replacing local storage.
- The existing shared package defines products, cart and the catalog gateway. Preserve its product IDs. Phase A adds only users, stores, memberships, local sessions and audit events. A membership grants no automatic access to future finance or draft operations.
- Confirm invitation validity, grant duration, draft lifecycle and retention. The suggested 24 hours and 1, 7 or 30 days are provisional.
- Confirm inventory timing, carrier events, refund policy, monetary rules and settlement ownership. Use controlled adapters until provider approval. Socket.IO authenticates local sessions and sends inbox refresh signals only.
- Verify A01–A09 throughout frontend work, including manual keyboard, assistive technology and visual checks. No UI acceptance is claimed here.
