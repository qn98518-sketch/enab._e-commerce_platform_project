# Shared API route index

87 method and path combinations from the shared NestJS OpenAPI document at b14e574. [Setup and examples](frontend.md) · [Swagger](http://127.0.0.1:3100/docs) · [OpenAPI JSON](http://127.0.0.1:3100/docs-json)

Use a bearer token except for GET /api/health. Paths include the /api prefix. Replace path parameters with UUIDs. Route registration does not guarantee permission for the current actor. In shared mode the seller completion route returns 403. Operations completes delivered orders. Keep simulation routes out of the customer UI.

## Health and sessions

| Method | Path |
| --- | --- |
| DELETE | `/api/me/session` |
| GET | `/api/health` |
| GET | `/api/me` |
| GET | `/api/stores/{storeId}/access` |

## Growth

| Method | Path |
| --- | --- |
| GET | `/api/seller/analytics/products` |
| GET | `/api/seller/promotions` |
| GET | `/api/seller/reviews` |
| PATCH | `/api/seller/promotions/{id}` |
| POST | `/api/seller/promotions/{id}/publish` |
| POST | `/api/seller/promotions/{id}/stop` |
| POST | `/api/seller/promotions` |
| POST | `/api/seller/reviews/{id}/reply` |

## Preferences, assistance, drafts and tickets

| Method | Path |
| --- | --- |
| DELETE | `/api/seller/assistance/requests/{id}` |
| GET | `/api/seller/assistance/requests` |
| GET | `/api/seller/assistance/slots` |
| GET | `/api/seller/delegation-options` |
| GET | `/api/seller/delegations/{id}/audit` |
| GET | `/api/seller/delegations/{id}` |
| GET | `/api/seller/delegations` |
| GET | `/api/seller/drafts/{id}` |
| GET | `/api/seller/preferences` |
| GET | `/api/seller/tickets/{id}` |
| GET | `/api/seller/tickets` |
| PATCH | `/api/seller/drafts/{id}` |
| POST | `/api/delegations/{id}/accept` |
| POST | `/api/seller/assistance/requests` |
| POST | `/api/seller/delegations/{id}/revoke` |
| POST | `/api/seller/delegations` |
| POST | `/api/seller/drafts/{id}/complete` |
| POST | `/api/seller/drafts` |
| POST | `/api/seller/tickets/{id}/messages` |
| POST | `/api/seller/tickets` |
| PUT | `/api/seller/preferences` |

## Support agents

| Method | Path |
| --- | --- |
| GET | `/api/support/tickets/{id}` |
| POST | `/api/support/tickets/{id}/messages` |

## Returns and communication

| Method | Path |
| --- | --- |
| GET | `/api/seller/conversations/{id}/messages` |
| GET | `/api/seller/conversations` |
| GET | `/api/seller/notifications` |
| GET | `/api/seller/quick-replies` |
| GET | `/api/seller/returns/{id}` |
| GET | `/api/seller/returns` |
| PATCH | `/api/seller/conversations/{id}/messages/read` |
| PATCH | `/api/seller/notifications/{id}/read` |
| POST | `/api/seller/conversations/{id}/messages` |
| POST | `/api/seller/notifications/read-all` |
| POST | `/api/seller/quick-replies` |
| POST | `/api/seller/returns/{id}/evidence` |
| POST | `/api/seller/returns/{id}/respond` |

## Orders and shipping

| Method | Path |
| --- | --- |
| GET | `/api/seller/orders/{id}/shipments` |
| GET | `/api/seller/orders/{id}` |
| GET | `/api/seller/orders` |
| GET | `/api/seller/shipments/{id}/events` |
| GET | `/api/seller/shipments/{id}/pickup` |
| POST | `/api/seller/orders/{id}/complete` |
| POST | `/api/seller/orders/{id}/confirm` |
| POST | `/api/seller/orders/{id}/prepare` |
| POST | `/api/seller/orders/{id}/shipments` |
| POST | `/api/seller/shipments/{id}/handover` |
| POST | `/api/seller/shipments/{id}/pickup` |

## Finance and costs

| Method | Path |
| --- | --- |
| GET | `/api/seller/finance/expenses` |
| GET | `/api/seller/finance/payouts/{id}` |
| GET | `/api/seller/finance/payouts` |
| GET | `/api/seller/finance/profit` |
| GET | `/api/seller/finance/reconciliation-cases` |
| GET | `/api/seller/finance/settlements/{id}` |
| GET | `/api/seller/finance/settlements` |
| GET | `/api/seller/finance/summary` |
| GET | `/api/seller/finance/transactions` |
| PATCH | `/api/seller/finance/expenses/{id}` |
| POST | `/api/seller/finance/expenses` |
| POST | `/api/seller/finance/reconciliation-cases` |

## Local simulation only

| Method | Path |
| --- | --- |
| GET | `/api/local/buyer/conversations/{id}/messages` |
| PATCH | `/api/local/buyer/conversations/{id}/messages/read` |
| POST | `/api/local/buyer/conversations/{id}/messages` |
| POST | `/api/local/buyer/returns` |
| POST | `/api/local/buyer/reviews` |
| POST | `/api/local/carrier/{id}/events` |
| POST | `/api/local/finance/cases/{id}/resolve` |
| POST | `/api/local/finance/payouts/{id}/callback` |
| POST | `/api/local/finance/returns/{id}/settle` |
| POST | `/api/local/finance/settlements/{id}/approve` |
| POST | `/api/local/finance/settlements/{id}/payout` |
| POST | `/api/local/finance/settlements` |
| POST | `/api/local/operations/assistance/slots` |
| POST | `/api/local/operations/orders/{id}/complete` |
| POST | `/api/local/operations/returns/{id}/decision` |
| POST | `/api/local/operations/stores/{id}/verification` |
