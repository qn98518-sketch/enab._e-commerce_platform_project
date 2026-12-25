CREATE FUNCTION order_transition(p_order uuid,p_next text,p_reason text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
DECLARE
 o sales_order; row_item record; trusted boolean:=actor() IS NULL AND coalesce(current_setting('enab.event_source',true),'')='backend';
 operation text;
BEGIN
 SELECT * INTO STRICT o FROM sales_order WHERE id=p_order FOR UPDATE;
 IF NOT trusted AND NOT has_permission(actor(),'order.fulfill',o.shop_id)
    AND NOT (p_next='cancelled' AND o.buyer_id IS NOT DISTINCT FROM actor() AND has_permission(actor(),'order.mine',o.buyer_id))
 THEN RAISE EXCEPTION 'Not authorized'; END IF;
 IF p_next IN ('delivered','completed','failed_delivery') OR o.status='failed_delivery' THEN
    IF NOT trusted THEN RAISE EXCEPTION 'Trusted service required'; END IF;
 END IF;
 IF p_next='cancelled' THEN
    IF nullif(btrim(p_reason),'') IS NULL OR o.status NOT IN ('pending','confirmed','processing','failed_delivery')
    OR EXISTS(SELECT FROM payment WHERE order_id=o.id AND status='pending')
    OR EXISTS(SELECT FROM shipment sh WHERE order_id=o.id AND (sh.handed_over_at IS NOT NULL OR o.status='failed_delivery')
      AND (sh.status<>'returned' OR NOT EXISTS (SELECT FROM shipment_event e WHERE e.shipment_id=sh.id AND e.status='returned')))
    THEN RAISE EXCEPTION 'Cancellation blocked'; END IF;
    operation:='release';
 ELSIF p_next='shipping' AND o.status='processing' THEN
    IF o.method='online' AND o.total>0 AND NOT EXISTS(SELECT FROM payment WHERE order_id=o.id AND status='succeeded' AND amount=o.total)
    THEN RAISE EXCEPTION 'Payment required'; END IF;
    IF NOT EXISTS(SELECT FROM order_item WHERE order_id=o.id) OR EXISTS(
      SELECT FROM order_item i WHERE i.order_id=o.id AND (i.quantity<>(SELECT coalesce(sum(si.quantity),0) FROM shipment_item si WHERE si.item_id=i.id)
       OR NOT EXISTS(SELECT FROM reservation WHERE item_id=i.id AND status='held' AND expires_at>clock_timestamp())))
     OR EXISTS(SELECT FROM shipment sh WHERE sh.order_id=o.id AND (sh.status<>'packed' OR nullif(btrim(sh.handover_ref),'') IS NULL
      OR NOT EXISTS(SELECT FROM shipment_item WHERE shipment_id=sh.id)))
    THEN RAISE EXCEPTION 'Incomplete package, evidence or reservation'; END IF;
    UPDATE shipment SET status='shipping',handed_over_at=clock_timestamp() WHERE order_id=o.id;
    operation:='ship';
 ELSIF p_next='delivered' AND o.status='shipping' THEN
    IF NOT EXISTS(SELECT FROM shipment WHERE order_id=o.id) OR EXISTS(SELECT FROM shipment WHERE order_id=o.id AND status<>'delivered')
    THEN RAISE EXCEPTION 'Waiting for parcels'; END IF;
 ELSIF NOT ((p_next='confirmed' AND o.status='pending') OR (p_next='processing' AND o.status='confirmed')
   OR (p_next='shipping' AND o.status='failed_delivery') OR (p_next='failed_delivery' AND o.status='shipping')
   OR (p_next='completed' AND o.status='delivered' AND NOT EXISTS(SELECT FROM return_case WHERE order_id=o.id AND status IN ('opened','reviewing','disputed','needs_info'))))
 THEN RAISE EXCEPTION 'Invalid lifecycle change'; END IF;
 IF operation IS NOT NULL THEN
   FOR row_item IN SELECT i.* FROM order_item i JOIN reservation r ON r.item_id=i.id
     WHERE i.order_id=o.id AND r.status='held' ORDER BY i.sku_id FOR UPDATE OF r LOOP
     UPDATE sku SET held=held-row_item.quantity,stock=stock-CASE WHEN operation='ship' THEN row_item.quantity ELSE 0 END WHERE id=row_item.sku_id;
     UPDATE reservation SET status=CASE WHEN operation='ship' THEN 'consumed' ELSE 'released' END WHERE item_id=row_item.id;
     INSERT INTO inventory_event(sku_id,item_id,actor_id,event_key,action,stock_delta,held_delta)
     VALUES(row_item.sku_id,row_item.id,actor(),operation||':'||row_item.id,operation,CASE WHEN operation='ship' THEN -row_item.quantity ELSE 0 END,-row_item.quantity);
   END LOOP;
   UPDATE voucher_use SET status=CASE WHEN operation='ship' THEN 'redeemed' ELSE 'released' END WHERE order_id=o.id AND status='held';
 END IF;
 UPDATE sales_order SET status=p_next,cancel_reason=CASE WHEN p_next='cancelled' THEN p_reason END,
   cancelled_at=CASE WHEN p_next='cancelled' THEN now() END,completed_at=CASE WHEN p_next='completed' THEN now() END WHERE id=o.id;
 INSERT INTO order_event(order_id,event_key,actor_id,status,reason) VALUES(o.id,gen_random_uuid()::text,actor(),p_next,p_reason);
 INSERT INTO outbox(event_key,topic,entity_id,correlation_id) VALUES(gen_random_uuid()::text,'order.'||p_next,o.id,o.id);
 RETURN p_next;
END $$;

-- Session context is set only inside an authenticated backend transaction.
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA enab FROM PUBLIC;
INSERT INTO schema_version(version) VALUES ('2.1-cuog.1');
