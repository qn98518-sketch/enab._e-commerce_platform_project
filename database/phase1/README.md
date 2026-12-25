# Phase 1 PostgreSQL v2.1

> Integration branch update (18 December 2026): the current SQL and connection setup live in [enab_GD1_v2.1](../../enab_GD1_v2.1/LOCAL_DATABASE.md). The state below records Minh's historical handoff, not the current hosted schema. Do not install this package over the current database or run its strict baseline column counts against the optional account/verification extensions.

The agreed design is enab_CSDL_GD1_v2_1.docx dated 16 December 2026. The [dictionary](contract/schema.json) records 58 tables, 538 columns and three views in the enab schema. This is a metadata contract. It cannot recreate trigger bodies or permission policies.

## Current state

The [received SQL package and verification results](versions/README.md) cover v1.0 through v2.0. Both installation paths passed on disposable PostgreSQL 17. Four voucher columns, two voucher permissions and the order function required by v2.1 are absent. Keep the v2.1 adapter disabled for this package.

The local demo API still runs on its original Drizzle tables. These are not a v2.0 installation. Never run the v2.0 upgrade on them. The v2.1 adapter is isolated from the demo routes and is tested using a limited PostgreSQL fixture. No hosted database was provisioned.

The adapter resolves an already verified issuer and subject through account_identity. It checks an active account and uses a single transaction with a transaction-local enab.actor_id. The stock query checks stock.manage against the shop on the SKU and returns stock minus held. Order placement checks order.place, validates an already confirmed server quote, calls enab.place_order once and checks the order lines against the subtotal before committing. Only the database owns stock changes, reservations, vouchers, history and outbox events. Do not call the legacy inventory service for the same order.

## Connecting PostgreSQL or Supabase later

1. Obtain the official v2.1 SQL package. On an empty, isolated database use install_2_1.sql. Only use upgrade_2_0_to_2_1.sql on a confirmed v2.0 copy after backup and restore testing. Use check_2_1.sql on a disposable test database only. These files were referenced but not included in the Word document.
2. Keep the enab schema private. Use separate migration and runtime roles. The runtime needs permission to read schema_version and the scoped records, perform the documented row locks and call the approved functions. Do not grant it direct changes to stock or held. Verify effective permissions with the SQL owner. Do not grant browser roles access.
3. Supply ENAB_DATABASE_URL to the API process using a dedicated runtime credential. URL-encode credential components. Use the host and port provided by the database operator, without query parameters. Remote connections enforce certificate validation. Supply ENAB_DATABASE_CA_FILE if a private CA is required. Never put this URI in the web app, commit it or share it in chat.
4. From the repository root run `pnpm --filter @enab/api phase1:check`. This checks the runtime role, the latest schema_version and database metadata without migrating. The [standalone SQL check](contract/README.md) gives detailed differences. Resolve all differences before connecting application traffic.
5. Validate [catalog mappings](catalog/README.md) for the ten shops and 30 taxonomy codes before importing. Keep sku.legacy_id so existing product links work.
6. Before switching the HTTP routes, confirm the authentication issuer, active status, trusted quote shape, hold duration and trigger behavior against the supplied scripts. Test two simultaneous buyers, retries, cancellation, expiry and cross-shop denial against those scripts. Keep the existing session provider separate until the verified identity mapping is available.

Local checks use `bash apps/api/verify-phase1.sh` and a disposable PostgreSQL instance. They never connect to ENAB_DATABASE_URL. The adapter fixture is only a test double for database procedures. It does not prove the official functions or concurrency behavior.
