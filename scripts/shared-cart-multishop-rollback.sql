-- SQL-only DB guard integration via management connector. Explicit approval required. ALWAYS ROLLBACK.
-- Actor guards and multi-shop uniqueness are tested here; restricted runtime grants
-- are separately exercised by apps/api/scripts/shared-cart-cloud.test.ts.
-- The connector cannot SET ROLE enab_app; never grant membership merely for testing.
-- Temporarily reuses the existing closed UAT fixture only inside this transaction;
-- other sessions cannot see it active. No new users/roles or disabled guards.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='20s';
DO $preflight$ BEGIN
 IF NOT EXISTS(SELECT FROM enab.shop s JOIN enab.application a ON a.id=s.application_id
  WHERE s.id='18f016db-c5d6-4dbc-8e46-d6b618c11812' AND s.status='closed'
   AND s.profile->>'is_sample'='true' AND a.status='approved')
 THEN RAISE EXCEPTION 'Expected existing approved closed sample shop; do not change real shops';END IF;
END $preflight$;
UPDATE enab.shop SET status='active' WHERE id='18f016db-c5d6-4dbc-8e46-d6b618c11812';
DO $test$
DECLARE
 v_owner uuid;v_helper uuid;v_email text;v_cart uuid:=gen_random_uuid();v_invite uuid:=gen_random_uuid();v_quote uuid:=gen_random_uuid();v_key uuid:=gen_random_uuid();v_revision integer;v_input jsonb;v_groups jsonb;v_snapshot jsonb;v_denied boolean;
BEGIN
 SELECT id INTO STRICT v_owner FROM enab.account WHERE lower(email)='qn98518@gmail.com' AND status='active';
 SELECT id,email INTO STRICT v_helper,v_email FROM enab.account WHERE lower(email)='quannmth03121@fpt.edu.vn' AND status='active' AND email_verified_at IS NOT NULL;
 PERFORM set_config('enab.actor_id',v_owner::text,true);
 INSERT INTO enab.cart(id,owner_id,kind) VALUES(v_cart,v_owner,'shared');
 INSERT INTO enab.cart_invite(id,cart_id,owner_id,email,request_key,invite_until,expires_at)
 VALUES(v_invite,v_cart,v_owner,v_email,gen_random_uuid(),clock_timestamp()+interval '24h',clock_timestamp()+interval '30 days');
 PERFORM set_config('enab.actor_id',v_helper::text,true);
 UPDATE enab.cart_invite SET accepted_at=clock_timestamp(),helper_id=v_helper WHERE id=v_invite;
 INSERT INTO enab.cart_item(cart_id,sku_id,quantity,selected)
 SELECT v_cart,k.id,1,true FROM enab.catalog k WHERE k.id IN ('3178a55e-6c41-4954-8312-d6bbec296768','47ab1406-4f53-4b9d-911d-144536d8a2b4') AND k.available>=1;
 IF (SELECT count(*) FROM enab.cart_item WHERE cart_id=v_cart)<>2 THEN RAISE EXCEPTION 'Two existing UAT SKUs required';END IF;
 SELECT revision INTO v_revision FROM enab.cart WHERE id=v_cart;
 UPDATE enab.cart SET status='review',submitted_revision=revision,review_requested_at=clock_timestamp() WHERE id=v_cart;
 v_denied:=false;BEGIN
  UPDATE enab.cart SET approved_revision=revision,approved_by=v_owner,approved_at=clock_timestamp() WHERE id=v_cart;
 EXCEPTION WHEN raise_exception THEN v_denied:=true;END;
 IF NOT v_denied THEN RAISE EXCEPTION 'Helper approval unexpectedly succeeded';END IF;
 PERFORM set_config('enab.actor_id',v_owner::text,true);
 UPDATE enab.cart SET approved_revision=revision,approved_by=v_owner,approved_at=clock_timestamp() WHERE id=v_cart;
 v_input:=jsonb_build_object('source','shared','sharedInviteId',v_invite,'sharedRevision',v_revision,'recipient',jsonb_build_object('name','ROLLBACK GC multi-shop','phone','0000000000','city','Không giao hàng','address','Fixture rollback, không giao hàng'),'delivery','standard','method','cod','code','');
 SELECT jsonb_agg(g) INTO v_groups FROM (
  SELECT jsonb_build_object('shopId',k.shop_id,'shopName',min(k.shop_name),'subtotal',sum(k.price),'shipping',25000,'discount',0,'extraFees',0,'total',sum(k.price)+25000,
   'lines',jsonb_agg(jsonb_build_object('skuId',k.id,'productId',k.id,'shopId',k.shop_id,'shopName',k.shop_name,'name',k.title,'quantity',1,'unitPrice',k.price,'discount',0,'available',k.available,'purchasable',true,'selected',true,'variant',k.variant,'image',k.object_key,'lineTotal',k.price))) AS g
  FROM enab.catalog k JOIN enab.cart_item ci ON ci.sku_id=k.id AND ci.cart_id=v_cart GROUP BY k.shop_id
 ) q;
 IF jsonb_array_length(v_groups)<>2 THEN RAISE EXCEPTION 'Expected distinct shops';END IF;
 v_snapshot:=jsonb_build_object('id',v_quote,'source','shared','cartId',v_cart,'revision',v_revision,'input',v_input,'groups',v_groups,'canConfirm',true,'issues','[]'::jsonb);
 INSERT INTO enab.checkout_quote(id,buyer_id,snapshot,expires_at) VALUES(v_quote,v_owner,v_snapshot,clock_timestamp()+interval '10 minutes');
 UPDATE enab.sku SET held=held+1 WHERE id IN ('3178a55e-6c41-4954-8312-d6bbec296768','47ab1406-4f53-4b9d-911d-144536d8a2b4');
 INSERT INTO enab.sales_order(id,buyer_id,shop_id,request_key,request_hash,source,cart_id,cart_revision,recipient,delivery,method,subtotal,shipping,discount,extra_fees,checkout_quote_id)
 SELECT gen_random_uuid(),v_owner,(g->>'shopId')::uuid,v_key::text||':'||(g->>'shopId'),v_quote::text,'shared',v_cart,v_revision,v_input->'recipient','standard','cod',(g->>'subtotal')::bigint,25000,0,0,v_quote FROM jsonb_array_elements(v_groups) g;
 IF (SELECT count(*) FROM enab.sales_order WHERE checkout_quote_id=v_quote)<>2 THEN RAISE EXCEPTION 'Shared checkout must create two orders';END IF;
 INSERT INTO enab.order_item(order_id,shop_id,sku_id,item_name,variant,image_key,unit_price,quantity,allocated_discount)
 SELECT o.id,o.shop_id,(l->>'skuId')::uuid,l->>'name',l->>'variant',l->>'image',(l->>'unitPrice')::bigint,1,0
 FROM enab.sales_order o CROSS JOIN LATERAL jsonb_array_elements(v_groups) g CROSS JOIN LATERAL jsonb_array_elements(g->'lines') l
 WHERE o.checkout_quote_id=v_quote AND g->>'shopId'=o.shop_id::text;
 INSERT INTO enab.reservation(item_id,expires_at,status) SELECT id,'9999-12-31T00:00:00Z','held' FROM enab.order_item WHERE order_id IN(SELECT id FROM enab.sales_order WHERE checkout_quote_id=v_quote);
 INSERT INTO enab.inventory_event(sku_id,item_id,actor_id,event_key,action,stock_delta,held_delta)
 SELECT sku_id,id,v_owner,'hold:'||id,'hold',0,quantity FROM enab.order_item WHERE order_id IN(SELECT id FROM enab.sales_order WHERE checkout_quote_id=v_quote);
 UPDATE enab.checkout_quote SET placed_at=clock_timestamp(),request_key=v_key WHERE id=v_quote;
 UPDATE enab.cart SET status='completed',completed_checkout_id=v_quote,completed_at=clock_timestamp(),completed_by=v_owner WHERE id=v_cart;
 UPDATE enab.cart_invite SET revoked_at=clock_timestamp(),revoked_by=v_owner,closed_reason='completed' WHERE id=v_invite;
 IF NOT EXISTS(SELECT FROM enab.cart WHERE id=v_cart AND status='completed' AND completed_by=v_owner AND completed_checkout_id=v_quote) THEN RAISE EXCEPTION 'Missing completion ownership';END IF;
 PERFORM set_config('enab.actor_id',v_helper::text,true);
 v_denied:=false;BEGIN UPDATE enab.cart_item SET quantity=2 WHERE cart_id=v_cart;EXCEPTION WHEN raise_exception THEN v_denied:=true;END;
 IF NOT v_denied THEN RAISE EXCEPTION 'Closed helper write unexpectedly succeeded';END IF;
 PERFORM set_config('enab.actor_id',v_owner::text,true);
 v_denied:=false;BEGIN
  INSERT INTO enab.sales_order(buyer_id,shop_id,request_key,request_hash,source,cart_id,cart_revision,recipient,delivery,method,subtotal,shipping,discount,extra_fees,checkout_quote_id)
  SELECT buyer_id,shop_id,gen_random_uuid()::text,v_quote::text,'shared',cart_id,cart_revision,recipient,delivery,method,subtotal,shipping,discount,extra_fees,v_quote FROM enab.sales_order WHERE checkout_quote_id=v_quote LIMIT 1;
 EXCEPTION WHEN raise_exception OR unique_violation THEN v_denied:=true;END;
 IF NOT v_denied THEN RAISE EXCEPTION 'Second placement unexpectedly succeeded';END IF;
 IF (SELECT count(*) FROM enab.sales_order WHERE checkout_quote_id=v_quote)<>2 OR EXISTS(SELECT FROM enab.payment WHERE order_id IN(SELECT id FROM enab.sales_order WHERE checkout_quote_id=v_quote)) THEN RAISE EXCEPTION 'Unexpected duplicate or payment';END IF;
END $test$;
ROLLBACK;
SELECT jsonb_build_object('kind','shared-multishop-db-rollback','passed',true,'sample_shop_closed',(SELECT status='closed' FROM enab.shop WHERE id='18f016db-c5d6-4dbc-8e46-d6b618c11812'),'shared_carts_remaining',(SELECT count(*) FROM enab.cart WHERE kind='shared'),'invites_remaining',(SELECT count(*) FROM enab.cart_invite),'orders_committed',0) AS result;
