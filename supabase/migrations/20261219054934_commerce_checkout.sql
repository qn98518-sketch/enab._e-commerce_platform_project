-- Additive extension for existing enab v2.1. No local DB, demo users, role escalation or installer reset.
-- Apply before deploying commerceController. Rollback plan: docs/phase1/checkout.md.
BEGIN;
SET LOCAL lock_timeout='5s';
CREATE TABLE enab.checkout_quote (
 id uuid PRIMARY KEY,
 buyer_id uuid NOT NULL REFERENCES enab.account,
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL,
 request_key uuid,
 placed_at timestamptz,
 UNIQUE(id,buyer_id),
 UNIQUE(buyer_id,request_key),
 CHECK(expires_at>created_at),
 CHECK((placed_at IS NULL)=(request_key IS NULL))
);
CREATE INDEX checkout_quote_buyer_time ON enab.checkout_quote(buyer_id,created_at DESC);
ALTER TABLE enab.checkout_quote ENABLE ROW LEVEL SECURITY;
CREATE POLICY checkout_quote_owner ON enab.checkout_quote FOR ALL TO enab_app
 USING(buyer_id=enab.api_actor()) WITH CHECK(buyer_id=enab.api_actor());
REVOKE ALL ON enab.checkout_quote FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON enab.checkout_quote TO enab_app;
GRANT UPDATE(request_key,placed_at) ON enab.checkout_quote TO enab_app;
ALTER TABLE enab.sales_order ADD COLUMN checkout_quote_id uuid;
ALTER TABLE enab.sales_order ADD CONSTRAINT order_checkout_buyer
 FOREIGN KEY(checkout_quote_id,buyer_id) REFERENCES enab.checkout_quote(id,buyer_id);
CREATE UNIQUE INDEX order_checkout_shop ON enab.sales_order(checkout_quote_id,shop_id) WHERE checkout_quote_id IS NOT NULL;

-- Only trusted API runtime writes business rows; browser roles still have no enab schema access.
GRANT SELECT,INSERT ON enab.cart,enab.cart_item TO enab_app;
GRANT UPDATE(revision) ON enab.cart TO enab_app;
GRANT UPDATE(quantity,selected),DELETE ON enab.cart_item TO enab_app;
GRANT SELECT ON enab.voucher,enab.voucher_sku,enab.voucher_use,enab.reservation,enab.order_event,enab.inventory_event,enab.outbox,enab.listing_image TO enab_app;
-- FOR UPDATE needs a column UPDATE privilege. guard_voucher still rejects business edits without voucher permission.
GRANT UPDATE(updated_at) ON enab.voucher TO enab_app;
GRANT UPDATE(held,stock) ON enab.sku TO enab_app;
GRANT INSERT ON enab.sales_order,enab.order_item,enab.reservation,enab.inventory_event,enab.order_event,enab.outbox,enab.voucher_use TO enab_app;
GRANT UPDATE(status,cancel_reason) ON enab.sales_order TO enab_app;
GRANT UPDATE(status) ON enab.reservation,enab.voucher_use TO enab_app;
DO $$ DECLARE seq_name text; BEGIN
 FOR seq_name IN SELECT pg_get_serial_sequence(t,c) FROM (VALUES
  ('enab.sales_order','order_no'),('enab.inventory_event','id'),('enab.outbox','id')) s(t,c)
 LOOP
  IF seq_name IS NOT NULL THEN EXECUTE format('GRANT USAGE ON SEQUENCE %s TO enab_app',seq_name); END IF;
 END LOOP;
END $$;
COMMIT;
