-- Run as schema owner after install. enab_app is created by postgres-local.ps1.
-- This initial API serves only the public catalog. Extend grants alongside authenticated endpoints.
BEGIN;
GRANT USAGE ON SCHEMA enab TO enab_app;
GRANT SELECT ON enab.schema_version, enab.catalog, enab.category,
    enab.review, enab.order_item, enab.sales_order TO enab_app;
COMMIT;
