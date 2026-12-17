-- Parameterized query reference for authenticated backend services.
-- $1, $2... are driver parameters, not literal values for pasting into a SQL editor.
-- Run each section independently with the indicated parameters.

-- Public catalog. $1 = page size (API must bound it), $2 = offset.
SELECT * FROM enab.catalog ORDER BY id LIMIT $1 OFFSET $2;

-- A buyer's orders. $1 = account ID resolved from the authenticated session.
SELECT id,order_no,status,total,created_at FROM enab.sales_order
WHERE buyer_id=$1 ORDER BY created_at DESC,id DESC LIMIT 50;

-- Seller orders. $1 = actor ID, $2 = shop ID. Do not trust either from request bodies.
SELECT id,order_no,status,total,created_at FROM enab.sales_order
WHERE shop_id=$2 AND enab.has_permission($1,'order.fulfill',shop_id)
ORDER BY created_at DESC,id DESC LIMIT 50;

-- Checkout, one transaction and one connection. Set $1 from the verified session.
BEGIN ISOLATION LEVEL READ COMMITTED;
SELECT set_config('enab.actor_id',$1::text,true);
-- Separate command parameters: $1 request key, $2 trusted confirmed quote JSON, $3 hold expiry.
SELECT enab.place_order($1::text,$2::jsonb,$3::timestamptz);
COMMIT;

-- Optimistic draft save. $1 listing, $2 actor, $3 expected revision, $4 title, $5 description.
-- Trigger increments revision. No rows updated means stale revision or missing permission.
UPDATE enab.listing l SET title=$4,description=$5,updated_by=$2,updated_at=now()
FROM enab.product p JOIN enab.shop s ON s.id=p.shop_id
WHERE l.id=$1 AND l.product_id=p.id AND l.revision=$3 AND l.status IN ('draft','needs_info')
AND (enab.has_permission($2,'catalog.edit',s.id) OR enab.can_assist_draft($2,l.id,true))
RETURNING l.id,l.revision;

-- Settlement report. $1 actor, $2 shop.
SELECT t.* FROM enab.settlement_total t
WHERE t.shop_id=$2 AND enab.has_permission($1,'finance.read',t.shop_id)
ORDER BY starts_on DESC;

-- Operations: expired holds. A worker must reconcile payment before cancelling an order.
SELECT DISTINCT o.id,o.status FROM enab.sales_order o
JOIN enab.order_item i ON i.order_id=o.id JOIN enab.reservation r ON r.item_id=i.id
WHERE r.status='held' AND r.expires_at<=now();
