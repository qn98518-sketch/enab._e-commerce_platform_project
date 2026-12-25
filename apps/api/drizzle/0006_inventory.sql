-- Unknown prices and disabled offers cannot be ordered.
ALTER TABLE stores ADD COLUMN sales_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE skus ADD COLUMN unit_price bigint CHECK (unit_price BETWEEN 0 AND 100000000000),
  ADD COLUMN sale_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE seller_orders ADD COLUMN reservation_key uuid,
  ADD COLUMN reservation_hash text,
  ADD CONSTRAINT reservation_identity CHECK ((reservation_key IS NULL) = (reservation_hash IS NULL)),
  ADD CONSTRAINT buyer_reservation_unique UNIQUE (buyer_id, reservation_key);
GRANT INSERT (id, store_id, buyer_id, reference, recipient, delivery_address, due_at,
  payment_status, captured, reservation_key, reservation_hash) ON seller_orders TO enab_app;
GRANT UPDATE (cancellation_reason) ON seller_orders TO enab_app;
GRANT INSERT (id, store_id, order_id, sku_id, quantity, unit_price) ON order_lines TO enab_app;
GRANT SELECT (id, sales_enabled) ON stores TO enab_app;
