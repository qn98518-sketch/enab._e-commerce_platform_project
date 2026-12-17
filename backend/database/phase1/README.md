# Phase 1 PostgreSQL

## Installed locally for Lâm

PostgreSQL 19 runs on 127.0.0.1 port 55439. The database enab_phase1 uses the supplied 2.0 schema. The default test uses enab_v2_test for fictional records. The optional legacy rehearsal uses enab_upgrade_test. The Drizzle demo, Docker volume and browser routes remain independent. Use a separate PowerShell 7.2+ terminal with ENAB_DEMO_MODE unset. Run from the repository root after pnpm install.

```powershell
./backend/database/phase1/local.ps1 check
./backend/database/phase1/local.ps1 test
```

Use the same script with stop to shut down this cluster and start to bring it back after reboot. It is a local process, not a Windows service. On a new machine, install PostgreSQL 19 and use the install action once. Override -PgBin for another installation path. The installer refuses to replace an existing directory. Data, logs and two randomly generated password files are under %LOCALAPPDATA%\enab\phase1-v2. Keep these private. The check command uses only runtime.secret. Never commit credentials or use this development setup with real data.

## SQL paths

New installs and the default test use the [v2.0 installer](sql/enab_GD1_PostgreSQL_v2.sql), followed by [runtime grants](runtime-2.0.sql) and the [v2.0 verifier](contract/verify-2.0.sql). The test creates its database only when absent and adds unique fictional records each time. The demo API migrations are separate and must never run in a Phase 1 database.

### Optional v1.0 upgrade rehearsal

Only projects starting from v1.0 need the archived SQL pair. To rehearse an upgrade in a disposable database, supply a trusted directory containing the unchanged team files `enab_GD1_PostgreSQL.sql` and `enab_GD1_upgrade_v1_to_v2.sql`. The following example uses the original local document folder.

```powershell
./backend/database/phase1/local.ps1 test -LegacySqlDir "$HOME\Downloads\enab docs"
```

On first use the script creates enab_upgrade_test, installs v1.0, applies the upgrade, and runs the same grants and verification checks. Subsequent runs reuse that test database. For an existing v1.0 database, back up and rehearse restoration first. Use only the upgrade file on a confirmed v1.0 installation.

### Permissions

The enab_access functions hold the row locks needed by the adapter without granting the runtime login direct updates to identities or conversations. The role is backend-only. It can read messages and permission records across accounts, so application authorization is essential.

The backend defaults to 2.1. Only explicit ENAB_SCHEMA_VERSION=2.0 on loopback enables the 2.0 path. The local script supplies that setting and a separate ENAB_DATABASE_URL. The [2.0 verifier](contract/verify-2.0.sql) checks 58 tables, 534 columns, three views and the required permission and invitation functions. Regenerate with Python 3.10+ using `python -B backend/database/phase1/contract/generate_v2.py`. The installed-schema tests cover listing edits, conflicts, audit records, message retries, shop suspension, locked accounts and denied direct writes. They use synthetic identities. No browser login is connected to this database.

## Pending 2.1 upgrade

The supplied SQL ends at 2.0. Compared to the Word dictionary, voucher still lacks title, created_by, published_at and suspended_reason. The two voucher management permissions and enab.place_order are also absent. Do not route checkout, voucher or stock mutations through 2.0. The metadata verifier cannot certify trigger semantics or permission seed data. Keep the 2.1 verifier and role checks enabled for future deployments.

The [metadata contract](contract/README.md) comes from enab_CSDL_GD1_v2_1.docx dated 16 December 2026. It describes 58 tables, 538 columns and three views. It cannot recreate the documented triggers, constraints, grants or stored procedures.

## Installation and preflight

1. Obtain the official SQL package from the database owner. The Word file names the scripts but does not contain them. Use `psql -X -v ON_ERROR_STOP=1 -d enab_test -f install_2_1.sql` for a new empty test database. Only use `upgrade_2_0_to_2_1.sql` on a confirmed 2.0 installation after a backup and restore rehearsal. The Drizzle demo is a separate design. Run `check_2_1.sql` only on a disposable test copy.
2. Keep the enab schema private. Separate schema ownership from runtime access and keep credentials out of the browser. Configure `ENAB_DATABASE_URL` in the backend process with a dedicated PostgreSQL login. Use a plain URL without query parameters and URL-encode credentials. Remote connections validate TLS. Set `ENAB_DATABASE_CA_FILE` for a private CA.
3. From the repository root run `pnpm --filter @enab/api phase1:check`. This verifies metadata, latest schema version and selected privileges. It never installs or upgrades the database. Resolve differences with the SQL owner before connecting traffic.
4. Review the team's verified identity provider before enabling routes. Never construct a verified identity from request fields or a demo header. Resolve one active account via account_identity and set enab.actor_id locally in the same transaction. Check permissions again for each object on reads and writes.
5. Confirm the official functions and grants against live integration tests. For ordering, only the database owns reservations, stock, voucher use, order history and outbox effects. A future checkout must call enab.place_order once per confirmed shop quote and reconcile line totals before commit. Keep Quân’s verification work separate.

## Current coverage

The demo HTTP routes still use the demo schema. The isolated listing edit supports draft text and category attributes, with optimistic revision checks. It preserves other draft fields and never writes price, stock, evidence or review state. The conversation adapter checks buyer ownership or inbox.reply for the specific shop before reading or sending. Message retries use the sender, conversation and client key.

Confirm the listing.attributes.category convention, audit action and result values, identity status, grant semantics, uniqueness rules and permissions for row locks with the SQL owner. The older 2.1 fixture implements only the fields needed to test these assumptions. The 2.0 test uses the supplied SQL. It cannot certify the official SQL, provider authentication or production readiness.

## Local permission tests

Use a disposable PostgreSQL cluster on 127.0.0.1 with a fresh empty database called `enab_phase1_test`. The test uses the local postgres administrator to create a small fixture and a random login. It refuses a database that already contains user tables. Discard the cluster after the run, including its test login. Keep fixture grants out of deployment scripts.

From the repository root in PowerShell, set the port of that cluster and set `ENAB_TEST_PASSWORD` privately if its administrator needs a password.

```powershell
$env:ENAB_TEST_PORT = "56491"
createdb -h 127.0.0.1 -p $env:ENAB_TEST_PORT -U postgres enab_phase1_test
pnpm --filter @enab/api phase1:test
```

The five scenarios cover login and database isolation, expired and disabled identities, rollback and pooled actor cleanup, concurrent listing edits and helper expiry, and conversation permissions with retries and revocation. This fixture intentionally fails the full schema check.

## Runtime restrictions

Run the check from a separate terminal with demo mode unset. The transaction also verifies the runtime login on each request. It rejects elevated roles, inherited ownership of the database or enab objects, schema creation, direct updates to stock or held, the demo product_drafts table, and a version different from the configured target (2.1 by default). The database owner still needs to review function execution, role memberships and row-level policies. A successful metadata check alone does not authorize a rollout.


