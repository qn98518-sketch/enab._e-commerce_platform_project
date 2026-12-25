-- Exercise the prior reader's columns after a restore, then retry the new write.
BEGIN;
INSERT INTO local_payment_captures
  SELECT * FROM local_payment_captures ON CONFLICT DO NOTHING;
DO $$
BEGIN
  IF (SELECT count(*) FROM local_payment_captures) <> 1 OR
     (SELECT count(*) FROM seller_drafts WHERE name='New draft') <> 1 OR
     (SELECT count(*) FROM seller_orders WHERE reference LIKE 'DEMO-%') <> 2 OR
     NOT has_table_privilege('enab_app','seller_orders','SELECT') OR
     has_table_privilege('enab_app','audit_events','DELETE')
  THEN RAISE EXCEPTION 'Unexpected restored records or roles'; END IF;
END $$;
SELECT md5(string_agg(row_to_json(x)::text,',' ORDER BY x.id))
FROM (
  SELECT o.id, o.reference, o.buyer_id, m.user_id, s.id AS shop, k.product_id,
    k.id AS sku, l.id AS line, d.id AS draft, d.name, e.id AS entry,
    e.amount, p.event_id, p.provider_reference
  FROM seller_orders o JOIN stores s ON s.id=o.store_id
  JOIN memberships m ON m.store_id=s.id AND m.role='owner'
  JOIN order_lines l ON l.order_id=o.id JOIN skus k ON k.id=l.sku_id
  JOIN seller_drafts d ON d.store_id=s.id JOIN ledger e ON e.order_id=o.id
  JOIN local_payment_captures p ON p.order_id=o.id
  WHERE s.name='Renamed' AND p.amount=e.amount AND e.amount=l.quantity*l.unit_price
) x;
ROLLBACK;
