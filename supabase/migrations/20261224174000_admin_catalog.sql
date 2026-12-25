-- Admin catalog controls. No product/category/review/stock data is modified by this migration.
BEGIN;
GRANT INSERT(name,parent_id,active,rules),UPDATE(name,parent_id,active,rules) ON enab.category TO enab_app;
GRANT UPDATE(status,workspace_revision) ON enab.product TO enab_app;
GRANT UPDATE(active,stock,updated_at) ON enab.sku TO enab_app;
GRANT UPDATE(visibility,version) ON enab.review TO enab_app;
-- Existing row validation, foreign keys and inventory_event ledger remain in force.
COMMIT;
