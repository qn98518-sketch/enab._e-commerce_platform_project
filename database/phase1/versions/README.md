# Phase 1 SQL package version checks

These files are byte-for-byte copies of the supplied scripts.

| File | Intended input | Result |
| --- | --- | --- |
| [v1.0 install](v1.0/enab_GD1_PostgreSQL.sql) | Empty test database | v1.0 baseline |
| [v2.0 install](v2.0/enab_GD1_PostgreSQL_v2.sql) | Empty test database | v2.0 |
| [v1.0-to-v2.0 migration](v2.0/enab_GD1_upgrade_v1_to_v2.sql) | Existing v1.0 database | v2.0 |

## Kiểm thử lịch sử đã ngừng dùng

Script verify.sh đã chuyển sang archive/local-database/database/phase1/versions/verify.sh.txt ở root. Hướng dẫn bên dưới mô tả lần kiểm tra cũ, không còn là lệnh hoạt động của branch Supabase-only. Dùng README ở root và báo cáo Supabase-only ngày 18/12/2026.

Run from the repository root with Bash, Python 3, Docker and the PostgreSQL 17 Alpine image.

```sh
bash database/phase1/versions/verify.sh
```

The script creates two fresh databases in a temporary PostgreSQL 17 container. It uses the container's local socket, with no published ports or external network. It installs v2.0 directly in the first database, and installs and upgrades v1.0 in the second. It verifies the recorded schema version and checks that the migration preserves a synthetic account. It compares table and column metadata, primary keys, constraint definitions, view names, function signatures, and the role and permission catalogs. Function bodies and production data migrations require separate checks.

Both paths completed on PostgreSQL 17 and produced the same metadata for the objects checked. Both have 58 tables and 534 columns, and both report version 2.0.

## Differences from the agreed v2.1 design

Both v2.0 paths lack the same seven items.

- Voucher columns `created_by`, `published_at`, `suspended_reason` and `title`.
- Permissions `voucher.shop` and `voucher.platform`.
- Function `enab.place_order(text, jsonb, timestamptz)`.

The attached SQL confirms the v2.0 baseline. The Phase 1 design also calls for the v2.1 reservation and voucher lifecycle behavior. Use `install_2_1.sql` or `upgrade_2_0_to_2_1.sql` as appropriate once supplied, then validate the [v2.1 contract](../contract/README.md) and run the official `check_2_1.sql` on a fresh test database. The v2.1 procedure adapter still requires verification against that SQL.
