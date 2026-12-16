# Cường · Stage 1

Phase A provides local infrastructure. [Phase B](phase-b.md) has passed local backend tests and awaits frontend and manual verification. No business requirement has passed acceptance. Baseline is Cuog at 9e1dfa0. The FR/NFR draft references another frontend revision. Reconcile changes before integration.

| Phase | IDs | Priority | Status |
| --- | --- | --- | --- |
| B · Simple mode, tickets, grants and audit | SEL-09.01, .02, .04, .05 | P0 | FRONTEND INTEGRATION |
| B · Invitation and draft restrictions | UQ01–04 | Proposed | Local tests passed. BLOCKED – BA/CLIENT DECISION for final rules |
| B · Assisted fulfilment | SEL-09.03 | P1 | BLOCKED – BA/CLIENT DECISION |
| C · Orders and delivery | SEL-05.01–05 | P0 | NOT STARTED |
| C · Pickup | SEL-05.06 | P1 | BLOCKED – BA/CLIENT DECISION |
| D · Returns, messaging and alerts | SEL-06.01, .02, .04 | P0 | NOT STARTED |
| E · Revenue and payouts | SEL-07.01–04 | P0 | NOT STARTED |
| E · Disputes and payout deduplication | TC01–02 | Proposed | BLOCKED – BA/CLIENT DECISION |
| F · Costs, analytics, promotions and review replies | SEL-07.05, SEL-08.01, .02, SEL-06.03 | P1 | NOT STARTED |
| B–G · Both frontend areas | A01–09 | NFR | NOT STARTED |

Before implementing each row, split it into individual cases with schema, API, permissions, failure handling, automated evidence, manual checks and integration status.

## Gaps and decisions

- Seller.tsx currently owns demo drafts, helper permissions and seller orders. Checkout.tsx stores buyer orders. Portals.tsx stores conversations and notification state. Agree on shared identities, draft ownership and order references before replacing local storage.
- The existing shared package defines products, cart and the catalog gateway. Preserve its product IDs. Phase A adds only users, stores, memberships, local sessions and audit events. A membership grants no automatic access to future finance or draft operations.
- Confirm invitation validity, grant duration, draft lifecycle and retention. The suggested 24 hours and 1, 7 or 30 days are provisional.
- Confirm inventory timing, carrier events, refund policy, monetary rules and settlement ownership. Use controlled adapters until provider approval. Add Socket.IO authorization with messaging.
- Verify A01–A09 throughout frontend work, including manual keyboard, assistive technology and visual checks. No UI acceptance is claimed here.
