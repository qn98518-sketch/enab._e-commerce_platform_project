# Phase F · Seller growth

Use the local demo owner token with /api/seller endpoints and the buyer token only for the review fixture.

- SEL-08.01. GET analytics/products?productId=1 with optional ISO from and to. From is inclusive and to is exclusive. Completed units and distinct completed orders are based on placement time. Returned units count approved quantities. No matching lines yields null metrics and has_data false. Unfinished lines yield zero completed sales.
- SEL-08.02. POST promotions using a new UUID id, title, from, to, percent, positive whole VND budget, funding seller and an array of in-stock SKU IDs in skus. PATCH the ID with the replacement fields and current revision instead of id. POST stop under that ID. Platform funding and live activation are unavailable until policy approval. Check wrong store, duplicate SKU, invalid dates and invalid budget.
- SEL-07.05. POST finance/expenses with id, incurredAt, amount and description. PATCH with revision to amend. Compare finance/profit with finance/summary before and after. Profit subtracts costs in the date range from net for fully included settlement periods. Use whole periods for comparisons. Costs do not change the ledger.
- SEL-06.03. Use a completed order. POST /api/local/buyer/reviews with lineId, rating, body and optional publicName. GET reviews as owner and POST reviews/{id}/reply with body. Verify one reply, unchanged original rating, no private identity and rejection of another seller.
