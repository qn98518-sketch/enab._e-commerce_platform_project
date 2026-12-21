CREATE OR REPLACE FUNCTION enab.seller_apply_shipment_proof(p_id uuid,p_decision text,p_reason text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,enab AS $fn$
DECLARE f manual_shipment_proof;o sales_order;p shipment;actor uuid:=api_actor();prior_source text:=current_setting('enab.event_source',true);v record;oldtime timestamptz;effective boolean:=false;
BEGIN
 SELECT order_id INTO STRICT v FROM manual_shipment_proof WHERE id=p_id;
 SELECT * INTO STRICT o FROM sales_order WHERE id=v.order_id FOR UPDATE;
 SELECT * INTO STRICT f FROM manual_shipment_proof WHERE id=p_id FOR UPDATE;
 IF f.event='handover' THEN
  IF actor<>f.submitted_by OR NOT has_permission(actor,'order.fulfill',o.shop_id) OR p_decision<>'recorded' THEN RAISE EXCEPTION 'Handover owner only' USING ERRCODE='42501';END IF;
 ELSE
  IF NOT can_review_manual_order(actor,o.id) OR actor=f.submitted_by THEN RAISE EXCEPTION 'Independent reviewer only' USING ERRCODE='42501';END IF;
  IF p_decision NOT IN('approved','rejected') THEN RAISE EXCEPTION 'Invalid decision';END IF;
 END IF;
 IF length(btrim(p_reason)) NOT BETWEEN 3 AND 2000 THEN RAISE EXCEPTION 'Reason required';END IF;
 IF f.status<>'submitted' THEN IF f.status=p_decision AND f.decided_by=actor AND f.decision_reason=p_reason THEN RETURN f.id;END IF;RAISE EXCEPTION 'Already decided';END IF;
 IF p_decision IN('approved','recorded') THEN
  IF f.occurred_at<o.created_at OR f.occurred_at>clock_timestamp()+interval '5 minutes' THEN RAISE EXCEPTION 'Invalid event time';END IF;
  IF f.event='handover' THEN
   IF o.status<>'processing' OR NOT EXISTS(SELECT FROM shipment WHERE order_id=o.id) OR EXISTS(SELECT FROM shipment WHERE order_id=o.id AND status<>'packed') THEN RAISE EXCEPTION 'Complete packing before handover';END IF;
   UPDATE shipment SET status='shipping',handed_over_at=f.occurred_at,handover_ref=f.reference,updated_at=clock_timestamp() WHERE order_id=o.id;
   INSERT INTO shipment_event(shipment_id,event_key,status,reason,occurred_at) SELECT id,'handover:'||f.id,'shipping',f.note,f.occurred_at FROM shipment WHERE order_id=o.id;
   -- The existing order guard verifies full allocation and consumes stock exactly once.
   UPDATE sales_order SET status='shipping' WHERE id=o.id;effective:=true;
  ELSE
   SELECT * INTO STRICT p FROM shipment WHERE id=f.shipment_id AND order_id=o.id FOR UPDATE;
   IF f.occurred_at<coalesce(p.handed_over_at,o.created_at) THEN RAISE EXCEPTION 'Before physical handover';END IF;
   SELECT max(occurred_at) INTO oldtime FROM shipment_event WHERE shipment_id=p.id AND status<>'packed';
   IF oldtime IS NULL OR f.occurred_at>=oldtime THEN
    IF NOT ((p.status='shipping' AND f.event IN('delivered','failed')) OR (p.status='failed' AND f.event IN('shipping','returned')) OR (p.status='delivered' AND o.status='failed_delivery' AND o.method='cod' AND f.event='returned' AND NOT EXISTS(SELECT FROM payment WHERE order_id=o.id AND status='succeeded'))) THEN RAISE EXCEPTION 'Invalid parcel transition';END IF;
    UPDATE shipment SET status=f.event,delivered_at=CASE WHEN f.event='delivered' THEN f.occurred_at ELSE delivered_at END,failure_reason=CASE WHEN f.event='failed' THEN f.note ELSE failure_reason END,updated_at=clock_timestamp() WHERE id=p.id;
    effective:=true;
   END IF;
   INSERT INTO shipment_event(shipment_id,event_key,status,reason,occurred_at)VALUES(p.id,'parcel-proof:'||f.id,f.event,CASE WHEN effective THEN f.note ELSE 'Sự kiện đến muộn, giữ trạng thái hiện tại: '||f.note END,f.occurred_at);
   IF effective THEN
    IF f.event='returned' AND f.restock THEN
     FOR v IN SELECT i.sku_id,si.quantity,si.item_id FROM shipment_item si JOIN order_item i ON i.id=si.item_id WHERE si.shipment_id=p.id ORDER BY i.sku_id LOOP
      UPDATE sku SET stock=stock+v.quantity WHERE id=v.sku_id;
      INSERT INTO inventory_event(sku_id,actor_id,event_key,action,stock_delta,held_delta,reason)VALUES(v.sku_id,actor,'parcel-return:'||p.id||':'||v.item_id,'adjust',v.quantity,0,'Chứng từ hoàn kiện, kiểm hàng đủ điều kiện bán lại: '||f.id);
     END LOOP;
    END IF;
    PERFORM set_config('enab.actor_id','',true);PERFORM set_config('enab.event_source','backend',true);
    IF f.event='failed' AND o.status='shipping' THEN UPDATE sales_order SET status='failed_delivery' WHERE id=o.id;
    ELSIF NOT EXISTS(SELECT FROM shipment WHERE order_id=o.id AND status<>'returned') AND o.status='failed_delivery' THEN UPDATE sales_order SET status='cancelled',cancel_reason=f.note WHERE id=o.id;
    ELSIF NOT EXISTS(SELECT FROM shipment WHERE order_id=o.id AND status NOT IN('shipping','delivered')) THEN
     IF o.status='failed_delivery' THEN UPDATE sales_order SET status='shipping' WHERE id=o.id;END IF;
     IF NOT EXISTS(SELECT FROM shipment WHERE order_id=o.id AND status<>'delivered') THEN UPDATE sales_order SET status='delivered' WHERE id=o.id;END IF;
    END IF;
    PERFORM set_config('enab.actor_id',actor::text,true);PERFORM set_config('enab.event_source',coalesce(prior_source,''),true);
   END IF;
  END IF;
  UPDATE outbox SET payload=payload||'{"notify_version":1}'::jsonb WHERE entity_id=o.id AND created_at>=transaction_timestamp() AND topic LIKE 'order.%';
 END IF;
 UPDATE manual_shipment_proof SET status=p_decision,applied=effective,decided_by=actor,decided_at=clock_timestamp(),decision_reason=p_reason WHERE id=f.id;
 INSERT INTO audit_event(actor_id,action,entity_type,entity_id,correlation_id,result,shop_id,reason)VALUES(actor,'workspace.shipment.'||p_decision,'manual_shipment_proof',f.id,gen_random_uuid(),'ok',o.shop_id,p_reason);
 RETURN f.id;
END $fn$;
