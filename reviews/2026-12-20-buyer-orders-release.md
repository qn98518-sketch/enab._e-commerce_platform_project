# BUY08/DH01 — pre-release verification

User approved 7-day return / 7-day appeal / 30-day review/edit and Supabase migration + test branch push + Vercel Production deploy. See docs/phase1/buyer-orders.md for full behavior and limits.

Applied once: 20261220161917, 20261220162548, 20261220162829. Runtime readiness passes. The two audit schema incompatibilities were found and corrected before release, always in rollback integration tests.

Evidence: API/web production build + 28 browser-asset credential scan pass; account22/22, commerce14/14, buyer13/13, shared8/8, fulfilment8/8 pass. Nine browser fixture groups pass, zero page errors. Hosted runtime API integration passes incl. independent delivery and two-connection row lock. SQL after-sales rollback suite passes seller workflow/deadlines/idempotency/quantity/refund separation. Metadata confirms private functions/evidence permissions, no browser or money write grants. Existing Auth leaked-password warning remains; no new advisor warnings.

After rollback: 5 prior orders, 0 cases/reviews/refunds/case events, 1 active shop. No persistent business fixtures or role/account creation. Seller positive/deadline fixtures are isolated SQL preconditions, not delivered orders actually sent to customers. No authenticated browser UAT claimed.

Release commit/deployment and Production smoke receipt will be recorded in docs/phase1/buyer-orders.md and ../tools/production-buyer-orders/deployment.json after deployment. Previous app rollback: 8675e07 / dpl_9fcCc5kXngHT28YxiyN74f6MrxAR; keep additive schema and audit history.
