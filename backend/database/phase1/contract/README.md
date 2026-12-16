# Phase 1 v2.1 database contract

The metadata is extracted from `enab_CSDL_GD1_v2_1.docx`, the agreed Phase 1 design. The JSON records 58 tables and 538 columns, including column nullability, PostgreSQL types and primary-key order.

Regenerate the files after editing the source document.

```sh
python3 backend/database/phase1/contract/extract.py ../enab_CSDL_GD1_v2_1.docx
```

After installing the official v2.1 SQL on a disposable PostgreSQL instance, verify its metadata.

```sh
psql -X -v ON_ERROR_STOP=1 -d "$ENAB_CONTRACT_DATABASE_URL" -f backend/database/phase1/contract/verify.sql
```

The verifier runs in a read-only transaction. It checks table and column names, types, nullability, primary keys, all three documented views, and the exact input signature of `enab.place_order`. The five other documented functions are checked by name and number of arguments because the source prose describes their inputs without explicit SQL types. Differences raise an error that reports up to 30 details. The checks cover the `enab` schema only. Use the official `check_2_1.sql` separately to verify transaction behavior, triggers and permissions.
