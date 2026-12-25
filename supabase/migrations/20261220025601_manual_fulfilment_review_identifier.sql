-- Narrow fix for a PLpgSQL identifier ambiguity found by rollback integration.
BEGIN;
SET LOCAL lock_timeout='5s';
CREATE OR REPLACE FUNCTION enab.decide_manual_order_proof(p_id uuid,p_decision text,p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,enab AS $$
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
   IF o.status<>'delivered' OR o.method<>'cod' OR p.amount<>o.total OR NOT EXISTS(SELECT FROM enab.manual_order_proof m WHERE m.order_id=o.id AND m.kind='delivery' AND m.status='approved') OR EXISTS(SELECT FROM enab.payment WHERE payment.order_id=o.id AND status='succeeded') THEN RAISE EXCEPTION 'Chưa đủ điều kiện đối soát COD' USING ERRCODE='22023'; END IF;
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
END $$;


REVOKE ALL ON FUNCTION enab.decide_manual_order_proof(uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION enab.decide_manual_order_proof(uuid,text,text) TO enab_app;
COMMIT;
