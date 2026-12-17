-- D01 fixture rehearsal on the legacy local schema only.
BEGIN;
CREATE TEMP TABLE actors ON COMMIT DROP AS
  SELECT n,gen_random_uuid() AS store,gen_random_uuid() AS seller,gen_random_uuid() AS buyer
  FROM generate_series(1,50) n;
INSERT INTO users(id) SELECT seller FROM actors UNION ALL SELECT buyer FROM actors;
INSERT INTO stores(id,name) SELECT store,'Fixture '||n FROM actors;
INSERT INTO memberships(user_id,store_id,role) SELECT seller,store,'owner' FROM actors;
CREATE TEMP TABLE inventory_fixture ON COMMIT DROP AS
  SELECT a.store,a.buyer,a.n,i,gen_random_uuid() AS sku,gen_random_uuid() AS order_id
  FROM actors a CROSS JOIN generate_series(1,200) i;
INSERT INTO skus(id,store_id,product_id,name,stock,unit_price)
  SELECT sku,store,sku::text,'Fixture '||n||'-'||i,10000,150000 FROM inventory_fixture;
INSERT INTO seller_orders(id,store_id,buyer_id,reference,recipient,delivery_address,due_at,payment_status,captured)
  SELECT order_id,store,buyer,'TEST-'||order_id,'Fixture','Fixture',now()+interval '1 day','unpaid',0
  FROM inventory_fixture WHERE i<=20;
INSERT INTO order_lines(id,store_id,order_id,sku_id,quantity,unit_price)
  SELECT gen_random_uuid(),store,order_id,sku,1,150000 FROM inventory_fixture WHERE i<=20;
DO $$
BEGIN
  IF (SELECT count(*) FROM skus s JOIN inventory_fixture f ON f.sku=s.id)<>10000 OR
     (SELECT count(*) FROM seller_orders o JOIN inventory_fixture f ON f.order_id=o.id
       JOIN order_lines l ON l.order_id=o.id AND l.sku_id=f.sku)<>1000
  THEN RAISE EXCEPTION 'Invalid D01 fixture'; END IF;
  RAISE NOTICE 'Verified 50 actor pairs, 10000 SKUs and 1000 linked orders';
END $$;
ROLLBACK;
