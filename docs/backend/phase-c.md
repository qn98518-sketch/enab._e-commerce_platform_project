# Phase C · Orders and shipping

Run `pnpm db:migrate` and `pnpm local:demo` in apps/api. The command prints private fictional sessions valid for one hour. Use the owner token with Swagger at http://127.0.0.1:3100/docs. X-Store-Id is optional for single-store owners. Store staff and draft helpers do not inherit access.

1. SEL-05.01–02. GET /api/seller/orders with reference, status and ISO from/to filters (end exclusive). Check the pending count across the whole store. Open the orderId and verify only that store's lines. The other token should receive 403. Confirm twice and expect 409 on repetition. The cancelled ID also returns 409. Prepare the confirmed order.
2. SEL-05.03. POST shipments under the order with lineId and quantity 2. Each local parcel holds one entire line. Repeat to recover the same tracking reference. MOCK_CARRIER_DOWN=true in .env.runtime simulates an unavailable service on new bookings. Handover needs receivedBy and a unique fictional receipt reference.
3. SEL-05.06. Before handover, optionally set MOCK_PICKUP=true and restart. This explicitly simulates service at all demo shops. GET /api/seller/shipments/{id}/pickup and POST an offered slot. The fee and slots are simulated. Disabled by default.
4. SEL-05.04–05. Use only the carrier session for POST /api/local/carrier/{id}/events with a fresh eventId UUID, ISO time later than handover and type in_transit. Follow with failed and reason, then returned or in_transit followed by delivered. Replay an identical event and check the event count. Reuse with a different payload must fail. Complete only after delivery.

Order summaries and parcel state are separate from payment and refund records. Cancellation originates upstream. Returned parcels never trigger automatic inventory changes. Warehouse evidence and restocking policy require team approval. There are no real carrier requests or unsigned public callbacks.
