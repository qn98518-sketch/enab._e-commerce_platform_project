-- Service supplies a server-validated quote. Prices are checked against the catalog.
CREATE FUNCTION place_order(p_key text,p_request jsonb,p_until timestamptz)
RETURNS uuid LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
DECLARE
 buyer uuid:=actor(); shop_key uuid:=(p_request->>'shop_id')::uuid;
 fingerprint text:=encode(sha256(convert_to(p_request::text,'UTF8')),'hex');
 prior sales_order; line record; offer voucher; basket cart;
 units jsonb:=p_request->'items'; origin text:=p_request->>'source';
 shipping_fee bigint:=(p_request->>'shipping')::bigint;
 order_key uuid:=gen_random_uuid(); item_key uuid;
 gross bigint:=0; eligible bigint:=0; reduction bigint:=0; prior_base bigint:=0;
 portion bigint; amount bigint; selected_rows jsonb;
BEGIN
 IF NOT has_permission(buyer,'order.place',buyer) OR p_key IS NULL OR btrim(p_key)='' THEN RAISE EXCEPTION 'Invalid checkout'; END IF;
 PERFORM pg_advisory_xact_lock(hashtext(buyer::text||':'||p_key));
 SELECT * INTO prior FROM sales_order WHERE buyer_id=buyer AND request_key=p_key;
 IF FOUND THEN
  IF prior.request_hash IS DISTINCT FROM fingerprint THEN RAISE EXCEPTION 'Conflicting retry'; END IF;
  RETURN prior.id;
 END IF;
 IF p_until IS NULL OR p_until<=clock_timestamp() OR jsonb_typeof(units) IS DISTINCT FROM 'array' OR jsonb_array_length(units) NOT BETWEEN 1 AND 100
 THEN RAISE EXCEPTION 'Invalid hold or empty order'; END IF;
 IF origin IN ('personal','shared') THEN
   SELECT * INTO STRICT basket FROM cart WHERE id=(p_request->>'cart_id')::uuid AND owner_id=buyer AND kind=origin
    AND revision=(p_request->>'cart_revision')::int AND status=CASE WHEN origin='shared' THEN 'review' ELSE 'open' END FOR UPDATE;
   PERFORM FROM cart_item WHERE cart_id=basket.id FOR UPDATE;
   SELECT jsonb_object_agg(sku_id,quantity) INTO selected_rows FROM cart_item
   WHERE cart_id=basket.id AND (origin='shared' OR selected);
   IF selected_rows IS DISTINCT FROM (SELECT jsonb_object_agg(sku_id,quantity) FROM jsonb_to_recordset(units) x(sku_id uuid,quantity int))
   THEN RAISE EXCEPTION 'Cart contents changed'; END IF;
 ELSIF origin IS DISTINCT FROM 'buy_now' OR jsonb_array_length(units)<>1 OR p_request->>'cart_id' IS NOT NULL THEN RAISE EXCEPTION 'Invalid source'; END IF;
 IF p_request->>'code' IS NOT NULL THEN
   SELECT * INTO STRICT offer FROM voucher WHERE code=upper(p_request->>'code') AND (shop_id=shop_key OR shop_id IS NULL) FOR UPDATE;
 END IF;
 FOR line IN SELECT * FROM jsonb_to_recordset(units) x(sku_id uuid,quantity int,price bigint) ORDER BY sku_id LOOP
   IF line.quantity IS NULL OR line.quantity<1 THEN RAISE EXCEPTION 'Quantity'; END IF;
   PERFORM FROM sku WHERE id=line.sku_id AND shop_id=shop_key AND price=line.price AND stock-held>=line.quantity AND active FOR UPDATE;
   IF NOT FOUND OR NOT EXISTS(SELECT FROM catalog WHERE id=line.sku_id) THEN RAISE EXCEPTION 'Stock, shop or price changed'; END IF;
   gross:=gross+line.price*line.quantity;
   IF offer.id IS NOT NULL AND (NOT EXISTS(SELECT FROM voucher_sku WHERE voucher_id=offer.id) OR EXISTS
    (SELECT FROM voucher_sku WHERE voucher_id=offer.id AND sku_id=line.sku_id)) THEN eligible:=eligible+line.price*line.quantity; END IF;
 END LOOP;
 IF offer.id IS NOT NULL THEN
   reduction:=least(offer.max_discount,floor(eligible::numeric*offer.percent_off/100)::bigint);
   IF eligible<offer.min_spend OR reduction<=0 THEN RAISE EXCEPTION 'Ineligible voucher'; END IF;
 END IF;
 IF gross+shipping_fee-reduction IS DISTINCT FROM (p_request->>'total')::bigint THEN RAISE EXCEPTION 'Total changed'; END IF;
 INSERT INTO sales_order(id,buyer_id,shop_id,request_key,request_hash,source,cart_id,cart_revision,voucher_id,recipient,delivery,method,subtotal,shipping,discount)
 VALUES(order_key,buyer,shop_key,p_key,fingerprint,origin,basket.id,basket.revision,offer.id,p_request->'recipient',p_request->>'delivery',p_request->>'method',gross,shipping_fee,reduction);
 FOR line IN SELECT * FROM jsonb_to_recordset(units) x(sku_id uuid,quantity int,price bigint) ORDER BY sku_id LOOP
   portion:=0;
   IF reduction>0 AND (NOT EXISTS(SELECT FROM voucher_sku WHERE voucher_id=offer.id) OR EXISTS
     (SELECT FROM voucher_sku WHERE voucher_id=offer.id AND sku_id=line.sku_id)) THEN
     amount:=line.price*line.quantity;
     -- Cumulative rounding keeps the final allocation exact to one VND.
     portion:=floor((prior_base+amount)::numeric*reduction/eligible)-floor(prior_base::numeric*reduction/eligible);
     prior_base:=prior_base+amount;
   END IF;
   INSERT INTO order_item(order_id,shop_id,sku_id,item_name,variant,image_key,unit_price,quantity,allocated_discount)
     SELECT order_key,shop_key,c.id,c.title,c.variant,c.object_key,line.price,line.quantity,portion FROM catalog c WHERE c.id=line.sku_id
     RETURNING id INTO STRICT item_key;
   INSERT INTO reservation VALUES(item_key,p_until,'held');
   UPDATE sku SET held=held+line.quantity WHERE id=line.sku_id;
   INSERT INTO inventory_event(sku_id,item_id,actor_id,event_key,action,stock_delta,held_delta)
     VALUES(line.sku_id,item_key,buyer,'hold:'||item_key,'hold',0,line.quantity);
 END LOOP;
 IF offer.id IS NOT NULL THEN INSERT INTO voucher_use(order_id,voucher_id,buyer_id,amount,status) VALUES(order_key,offer.id,buyer,reduction,'held'); END IF;
 IF origin='personal' THEN
   DELETE FROM cart_item WHERE cart_id=basket.id AND selected;
   UPDATE cart SET revision=revision+1 WHERE id=basket.id;
 ELSIF origin='shared' THEN
   UPDATE cart SET revision=revision+1,status='completed' WHERE id=basket.id;
   UPDATE cart_invite SET revoked_at=now(),closed_reason='completed' WHERE cart_id=basket.id AND revoked_at IS NULL;
 END IF;
 INSERT INTO order_event(order_id,event_key,actor_id,status) VALUES(order_key,'placed',buyer,'pending');
 INSERT INTO outbox(event_key,topic,entity_id,correlation_id) VALUES('placed:'||order_key,'order.placed',order_key,order_key);
 RETURN order_key;
END $$;

CREATE FUNCTION guard_order_total() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
DECLARE o sales_order; key_id uuid;
BEGIN
 IF TG_TABLE_NAME='sales_order' THEN key_id:=NEW.id;
 ELSE key_id:=CASE WHEN TG_OP='DELETE' THEN OLD.order_id ELSE NEW.order_id END;
 END IF;
 SELECT * INTO o FROM sales_order WHERE id=key_id;
 IF FOUND AND (SELECT (sum(line_total),sum(allocated_discount)) IS DISTINCT FROM (o.subtotal::numeric,o.discount::numeric)
   FROM order_item WHERE order_id=key_id) THEN RAISE EXCEPTION 'Line totals do not reconcile'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER order_balanced AFTER INSERT OR UPDATE OF subtotal,discount ON sales_order
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION guard_order_total();
CREATE CONSTRAINT TRIGGER items_balanced AFTER INSERT OR UPDATE OR DELETE ON order_item
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION guard_order_total();

CREATE FUNCTION check_shipment_item() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM sales_order WHERE id=NEW.order_id AND status='processing' FOR UPDATE)
 OR NOT EXISTS(SELECT FROM shipment WHERE id=NEW.shipment_id AND status IN ('created','packed')) THEN RAISE EXCEPTION 'Order not ready to pack'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER pack_ready BEFORE INSERT OR UPDATE ON shipment_item FOR EACH ROW EXECUTE FUNCTION check_shipment_item();

CREATE FUNCTION check_participant() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
BEGIN
 IF NEW.sender_id IS DISTINCT FROM actor() OR NOT EXISTS(
 SELECT FROM conversation c WHERE c.id=NEW.conversation_id AND
 ((c.buyer_id=actor() AND has_permission(actor(),'order.mine',actor())) OR has_permission(actor(),'inbox.reply',c.shop_id))
 ) THEN RAISE EXCEPTION 'Not a conversation participant'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER conversation_member BEFORE INSERT ON message FOR EACH ROW EXECUTE FUNCTION check_participant();
CREATE FUNCTION check_review_timing() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM sales_order WHERE id=NEW.order_id AND buyer_id=NEW.buyer_id AND status IN ('delivered','completed'))
 THEN RAISE EXCEPTION 'Order not delivered'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER after_delivery BEFORE INSERT ON review FOR EACH ROW EXECUTE FUNCTION check_review_timing();
