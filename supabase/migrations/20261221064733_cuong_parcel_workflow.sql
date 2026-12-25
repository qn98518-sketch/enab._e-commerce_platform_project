-- Existing shipment/items/events; one private proof table for manual parcel events.
SET LOCAL lock_timeout='5s';
ALTER TABLE enab.shipment ADD COLUMN workspace_request_hash text;
CREATE TABLE enab.manual_shipment_proof(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),order_id uuid NOT NULL REFERENCES enab.sales_order(id),shipment_id uuid,
 submitted_by uuid NOT NULL REFERENCES enab.account(id),request_key uuid NOT NULL,request_hash text NOT NULL,
 event text NOT NULL CHECK(event IN('handover','delivered','failed','shipping','returned')),
 restock boolean NOT NULL DEFAULT false,reference text NOT NULL,note text NOT NULL,occurred_at timestamptz NOT NULL,
 file_name text NOT NULL,mime_type text NOT NULL CHECK(mime_type IN('image/webp','application/pdf')),body bytea NOT NULL CHECK(octet_length(body) BETWEEN 1 AND 2097152),
 status text NOT NULL DEFAULT 'submitted' CHECK(status IN('submitted','recorded','approved','rejected')),applied boolean NOT NULL DEFAULT false,
 submitted_at timestamptz NOT NULL DEFAULT clock_timestamp(),decided_by uuid REFERENCES enab.account(id),decided_at timestamptz,decision_reason text,
 UNIQUE(submitted_by,request_key),FOREIGN KEY(shipment_id,order_id) REFERENCES enab.shipment(id,order_id),
 CHECK((event='handover')=(shipment_id IS NULL)),CHECK(NOT restock OR event='returned'),CHECK(event='handover' OR decided_by IS NULL OR decided_by<>submitted_by)
);
CREATE INDEX shipment_proof_order ON enab.manual_shipment_proof(order_id,submitted_at DESC);
ALTER TABLE enab.manual_shipment_proof ENABLE ROW LEVEL SECURITY;
CREATE POLICY shipment_proof_read ON enab.manual_shipment_proof FOR SELECT TO enab_app USING(enab.has_permission(enab.api_actor(),'order.fulfill',(SELECT shop_id FROM enab.sales_order WHERE id=order_id)) OR enab.can_review_manual_order(enab.api_actor(),order_id));
CREATE POLICY shipment_proof_insert ON enab.manual_shipment_proof FOR INSERT TO enab_app WITH CHECK(submitted_by=enab.api_actor() AND status='submitted' AND NOT applied AND decided_by IS NULL AND decided_at IS NULL AND decision_reason IS NULL AND enab.has_permission(enab.api_actor(),'order.fulfill',(SELECT shop_id FROM enab.sales_order WHERE id=order_id)));
GRANT SELECT,INSERT ON enab.manual_shipment_proof TO enab_app;

CREATE FUNCTION enab.seller_pack_parcel(p_id uuid,p_order uuid,p_carrier text,p_tracking text,p_items jsonb,p_hash text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,enab AS $fn$
DECLARE o sales_order;old shipment;v jsonb;item order_item;n integer;actor uuid:=api_actor();
BEGIN
 SELECT * INTO STRICT o FROM sales_order WHERE id=p_order FOR UPDATE;
 IF NOT has_permission(actor,'order.fulfill',o.shop_id) THEN RAISE EXCEPTION 'Shop scope' USING ERRCODE='42501';END IF;
 SELECT * INTO old FROM shipment WHERE id=p_id;
 IF FOUND THEN IF old.order_id<>o.id OR old.workspace_request_hash IS DISTINCT FROM p_hash THEN RAISE EXCEPTION 'Request key reused';END IF;RETURN old.id;END IF;
 IF o.status<>'processing' OR length(btrim(p_carrier)) NOT BETWEEN 1 AND 100 OR length(btrim(p_tracking)) NOT BETWEEN 1 AND 100 OR jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid packing';END IF;
 INSERT INTO shipment(id,order_id,carrier,tracking_no,status,workspace_request_hash)VALUES(p_id,o.id,p_carrier,p_tracking,'packed',p_hash);
 FOR v IN SELECT value FROM jsonb_array_elements(p_items) LOOP
  SELECT * INTO STRICT item FROM order_item WHERE id=(v->>'itemId')::uuid AND order_id=o.id;
  n:=(v->>'quantity')::integer;IF n IS NULL OR n<=0 THEN RAISE EXCEPTION 'Invalid quantity';END IF;
  INSERT INTO shipment_item(shipment_id,order_id,item_id,quantity)VALUES(p_id,o.id,item.id,n);
 END LOOP;
 INSERT INTO shipment_event(shipment_id,event_key,status,reason)VALUES(p_id,'packed:'||p_id,'packed','Người bán xác nhận đóng gói');
 RETURN p_id;
END $fn$;
CREATE FUNCTION enab.seller_apply_shipment_proof(p_id uuid,p_decision text,p_reason text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,enab AS $fn$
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
    IF NOT ((p.status='shipping' AND f.event IN('delivered','failed')) OR (p.status='failed' AND f.event IN('shipping','returned'))) THEN RAISE EXCEPTION 'Invalid parcel transition';END IF;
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
CREATE FUNCTION enab.delivery_evidence_complete(p_order uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,enab AS $fn$
 SELECT EXISTS(SELECT FROM manual_order_proof WHERE order_id=p_order AND kind='delivery' AND status='approved') OR
 (EXISTS(SELECT FROM shipment WHERE order_id=p_order) AND NOT EXISTS(SELECT FROM shipment p WHERE p.order_id=p_order AND (p.status<>'delivered' OR NOT EXISTS(SELECT FROM manual_shipment_proof f WHERE f.shipment_id=p.id AND f.event='delivered' AND f.applied AND f.status='approved'))));
$fn$;
REVOKE ALL ON FUNCTION enab.seller_pack_parcel(uuid,uuid,text,text,jsonb,text),enab.seller_apply_shipment_proof(uuid,text,text),enab.delivery_evidence_complete(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION enab.seller_pack_parcel(uuid,uuid,text,text,jsonb,text),enab.seller_apply_shipment_proof(uuid,text,text) TO enab_app;
GRANT SELECT ON enab.shipment_item,enab.shipment_event TO enab_app;
CREATE OR REPLACE FUNCTION enab.decide_manual_order_proof(p_id uuid, p_decision text, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'enab'
AS $function$
DECLARE a uuid:=enab.api_actor();p enab.manual_order_proof;o enab.sales_order;target_order uuid;parcel uuid;previous_source text:=current_setting('enab.event_source',true);
BEGIN
 SELECT m.order_id INTO target_order FROM enab.manual_order_proof m WHERE id=p_id;
 SELECT * INTO o FROM enab.sales_order WHERE id=target_order FOR UPDATE;
 SELECT * INTO p FROM enab.manual_order_proof WHERE id=p_id FOR UPDATE;
 IF p.id IS NULL OR NOT enab.can_review_manual_order(a,p.order_id) OR p.submitted_by=a THEN RAISE EXCEPTION 'Cần người đối soát độc lập, đúng quyền' USING ERRCODE='42501'; END IF;
 IF p_decision NOT IN ('approved','rejected') OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'Thiếu kết quả/lý do đối soát' USING ERRCODE='22023'; END IF;
 IF p.status<>'submitted' THEN IF p.status=p_decision AND p.reviewed_by=a AND p.decision_reason=p_reason THEN RETURN; END IF; RAISE EXCEPTION 'Chứng từ đã có kết quả, hãy tải lại' USING ERRCODE='40001'; END IF;
 IF p_decision='approved' THEN
  IF p.kind='delivery' THEN
   IF o.status<>'shipping' OR NOT EXISTS(SELECT FROM enab.shipment WHERE shipment.order_id=o.id) OR EXISTS(SELECT FROM enab.shipment WHERE shipment.order_id=o.id AND status<>'shipping') THEN RAISE EXCEPTION 'Đơn/kiện không ở bước giao hàng' USING ERRCODE='22023'; END IF;
   UPDATE enab.shipment SET status='delivered',delivered_at=p.occurred_at,updated_at=clock_timestamp() WHERE shipment.order_id=o.id;
   INSERT INTO enab.shipment_event(shipment_id,event_key,status,reason,occurred_at) SELECT id,'manual-proof:'||p.id,'delivered',p_reason,p.occurred_at FROM enab.shipment WHERE shipment.order_id=o.id;
  ELSE
   IF o.status<>'delivered' OR o.method<>'cod' OR p.amount<>o.total OR NOT enab.delivery_evidence_complete(o.id) OR EXISTS(SELECT FROM enab.payment WHERE payment.order_id=o.id AND status='succeeded') THEN RAISE EXCEPTION 'Chưa đủ điều kiện đối soát COD' USING ERRCODE='22023'; END IF;
   INSERT INTO enab.payment(order_id,provider,external_ref,amount,status,settled_at) VALUES(o.id,'manual_cod',p.id::text,p.amount,'succeeded',p.occurred_at);
  END IF;
  -- This narrow function, after independent authorization/evidence, is the only new backend transition.
  PERFORM set_config('enab.actor_id','',true); PERFORM set_config('enab.event_source','backend',true);
  UPDATE enab.sales_order SET status=CASE WHEN p.kind='delivery' THEN 'delivered' ELSE 'completed' END WHERE id=o.id;
  PERFORM set_config('enab.actor_id',a::text,true); PERFORM set_config('enab.event_source',coalesce(previous_source,''),true);
  UPDATE enab.outbox SET payload=payload||'{"notify_version":1}'::jsonb WHERE entity_id=o.id AND created_at>=transaction_timestamp() AND topic IN ('order.delivered','order.completed');
 END IF;
 UPDATE enab.manual_order_proof SET status=p_decision,reviewed_by=a,reviewed_at=clock_timestamp(),decision_reason=p_reason WHERE id=p.id;
 IF p_decision='approved' THEN
  UPDATE enab.order_event SET event_key='proof:'||p.id,actor_id=a,reason='Đối soát '||p.kind||': '||p_decision||'. '||p_reason
  WHERE id=(SELECT id FROM enab.order_event WHERE order_id=o.id AND status=CASE WHEN p.kind='delivery' THEN 'delivered' ELSE 'completed' END AND actor_id IS NULL AND occurred_at>=transaction_timestamp() ORDER BY occurred_at DESC,id LIMIT 1);
  IF NOT FOUND THEN RAISE EXCEPTION 'Thiếu sự kiện đối soát'; END IF;
 ELSE
  INSERT INTO enab.order_event(order_id,event_key,actor_id,status,reason) VALUES(o.id,'proof:'||p.id,a,o.status,'Đối soát '||p.kind||': '||p_decision||'. '||p_reason);
 END IF;
END $function$
;
