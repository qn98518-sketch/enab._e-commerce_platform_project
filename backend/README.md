# enab. backend

Run workspace commands from the repository root. The package name remains `@enab/api`.

- [Local demo](api/README.md) covers NestJS, Drizzle, test identities and the existing web app. Use `pnpm api:migrate`, `pnpm api:dev` and `pnpm api:test`.
- [PostgreSQL 2.0 installation and 2.1 target](database/phase1/README.md) covers the separate database contract and permission checks. It has no browser-facing routes.
- [Domain language](../GLOSSARY.md) distinguishes products, listings, SKUs and shops.

## Layout

The directory under `backend/api/src` follows the feature grouping used on Cuog (c3b704c) and do-hong-minh (b97ee32). The project keeps its Compose file at the workspace root. The schema extractor, verifier, connection and actor transaction code come from Minh’s branch, adapted for this location. Regenerating the contract from the 16 December Word file produced the same metadata.

| Module | Demo responsibility | Phase 1 records |
| --- | --- | --- |
| seller | Applications, shop authority, payout destination | application, shop, shop_role, payout_account |
| catalog | Drafts, images, category rules, review | category, product, listing, listing_image, sku |
| buyer | Favorites and followed shops | product_mark, shop_follow |
| support | Conversations, tickets and notifications | conversation, message, ticket, ticket_reply, notification |
| content | Versioned policies, consent and help | content, consent |
| database | Shared demo pool and migration runner | Separate connection and transaction code in phase1 |
| auth | Fictional identities | A verified issuer and subject must come from the team’s sign-in system |

These mappings describe the intended destination. Existing demo records have no automatic migration. Match shops by stable ID, preserve old product links through sku.legacy_id and review the mapping before import. Keep evidence private. The Word dictionary has no dedicated category-rule table, so the demo category rules stay local.

Run `pnpm check` and `pnpm build` after reorganizing a module. For a new route, register its controller in its feature module and include the feature module in AppModule. Keep the demo migration history intact.

