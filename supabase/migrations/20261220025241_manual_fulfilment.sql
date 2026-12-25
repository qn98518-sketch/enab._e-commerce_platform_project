-- APPLIED ONCE after explicit approval: cloud migration20261220025241. Do not rerun.
-- Followed by20261220025601 to fix a review-function variable ambiguity.
-- Additive manual delivery/COD proof, restricted command functions and in-app outbox.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
DO $$ BEGIN IF NOT EXISTS(SELECT FROM enab.schema_version WHERE version='2.1') THEN RAISE EXCEPTION 'Expected enab2.1'; END IF; END $$;
INSERT INTO enab.permissions(code,scope,label) VALUES('fulfilment.review','system','Đối soát chứng từ giao hàng và thu COD độc lập');
INSERT INTO enab.roles(code,scope,label) VALUES('manual_fulfilment_reviewer','system','Người đối soát giao hàng/COD thủ công');
INSERT INTO enab.role_permissions(role_code,permission_code,scope) VALUES('manual_fulfilment_reviewer','fulfilment.review','system');
-- No account role is granted by this migration.
CREATE TABLE enab.manual_order_proof(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES enab.sales_order,
 submitted_by uuid NOT NULL REFERENCES enab.account, request_key uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('delivery','cod_receipt')), amount bigint CHECK(amount>0),
 reference text NOT NULL CHECK(length(btrim(reference)) BETWEEN 1 AND 150),
 occurred_at timestamptz NOT NULL,note text NOT NULL CHECK(length(btrim(note)) BETWEEN 1 AND 500),
 file_name text NOT NULL CHECK(length(file_name) BETWEEN 1 AND 180), mime_type text NOT NULL CHECK(mime_type IN ('application/pdf','image/png','image/jpeg')),
 body bytea NOT NULL CHECK(octet_length(body) BETWEEN 1 AND 2097152),
 status text NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','approved','rejected')),
 submitted_at timestamptz NOT NULL DEFAULT clock_timestamp(),reviewed_by uuid REFERENCES enab.account,reviewed_at timestamptz,decision_reason text,
 UNIQUE(submitted_by,request_key),CHECK((kind='delivery')=(amount IS NULL)),
 CHECK((status='submitted' AND reviewed_by IS NULL AND reviewed_at IS NULL) OR (status<>'submitted' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND length(btrim(decision_reason))>0 AND reviewed_by<>submitted_by))
);
CREATE UNIQUE INDEX manual_order_proof_one_pending ON enab.manual_order_proof(order_id,kind) WHERE status IN ('submitted','approved');
CREATE INDEX manual_order_proof_queue ON enab.manual_order_proof(status,submitted_at,id);
CREATE INDEX manual_order_proof_order ON enab.manual_order_proof(order_id,submitted_at);
ALTER TABLE enab.manual_order_proof ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.manual_order_proof FROM PUBLIC,anon,authenticated;
GRANT SELECT ON enab.manual_order_proof TO enab_app;
GRANT SELECT(id,order_id,carrier,tracking_no,status) ON enab.shipment TO enab_app;

CREATE FUNCTION enab.can_review_manual_order(p_actor uuid,p_order uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,enab AS $$
 SELECT enab.has_permission(p_actor,'fulfilment.review',NULL) AND EXISTS(
 SELECT FROM enab.sales_order o JOIN enab.shop s ON s.id=o.shop_id
 WHERE o.id=p_order AND s.owner_id<>p_actor AND o.buyer_id<>p_actor
 AND NOT EXISTS(SELECT FROM enab.shop_role r WHERE r.shop_id=o.shop_id AND r.user_id=p_actor AND r.revoked_at IS NULL AND (r.expires_at IS NULL OR r.expires_at>clock_timestamp())))
$$;
CREATE POLICY manual_order_proof_runtime_read ON enab.manual_order_proof FOR SELECT TO enab_app USING (
 EXISTS(SELECT FROM enab.sales_order o WHERE o.id=order_id AND (
 enab.has_permission(enab.api_actor(),'order.fulfill',o.shop_id)
 OR (submitted_by<>enab.api_actor() AND enab.can_review_manual_order(enab.api_actor(),o.id))))
);

CREATE FUNCTION enab.command_seller_order(p_order uuid,p_expected text,p_target text,p_reason text,p_carrier text,p_tracking text,p_key uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,enab AS $$
DECLARE a uuid:=enab.api_actor();o enab.sales_order;fingerprint text;prior text;parcel uuid;
BEGIN
 SELECT * INTO o FROM enab.sales_order WHERE id=p_order FOR UPDATE;
 IF NOT FOUND OR NOT enab.has_permission(a,'order.fulfill',o.shop_id) THEN RAISE EXCEPTION 'Không có quyền xử lý đơn' USING ERRCODE='42501'; END IF;
 IF p_key IS NULL OR p_target NOT IN ('confirmed','processing','shipping','cancelled') OR p_expected NOT IN ('pending','confirmed','processing')
 OR p_reason IS NULL OR p_carrier IS NULL OR p_tracking IS NULL OR length(p_reason)>500 OR length(p_carrier)>100 OR length(p_tracking)>100 THEN RAISE EXCEPTION 'Sai yêu cầu chuyển đơn' USING ERRCODE='22023'; END IF;
 fingerprint:='seller:'||p_key||':'||encode(sha256(convert_to(jsonb_build_array(p_expected,p_target,p_reason,p_carrier,p_tracking)::text,'UTF8')),'hex');
 SELECT event_key INTO prior FROM enab.order_event WHERE order_id=p_order AND event_key LIKE 'seller:'||p_key||':%' LIMIT 1;
 IF prior IS NOT NULL THEN IF prior<>fingerprint THEN RAISE EXCEPTION 'Mã gửi đã dùng với yêu cầu khác' USING ERRCODE='23505'; END IF; RETURN; END IF;
 IF o.status<>p_expected THEN RAISE EXCEPTION 'Đơn đã thay đổi, hãy tải lại' USING ERRCODE='40001'; END IF;
 IF NOT ((p_expected='pending' AND p_target IN ('confirmed','cancelled')) OR (p_expected='confirmed' AND p_target IN ('processing','cancelled')) OR (p_expected='processing' AND p_target IN ('shipping','cancelled'))) THEN RAISE EXCEPTION 'Sai bước chuyển đơn' USING ERRCODE='22023'; END IF;
 IF p_target='cancelled' AND btrim(p_reason)='' THEN RAISE EXCEPTION 'Thiếu lý do hủy' USING ERRCODE='22023'; END IF;
 IF p_target='shipping' THEN
  IF btrim(p_carrier)='' OR btrim(p_tracking)='' OR EXISTS(SELECT FROM enab.shipment WHERE order_id=p_order) THEN RAISE EXCEPTION 'Vận đơn không hợp lệ hoặc đã có kiện' USING ERRCODE='22023'; END IF;
  INSERT INTO enab.shipment(order_id,carrier,tracking_no,status,handed_over_at,handover_ref,service_level)
   VALUES(p_order,p_carrier,p_tracking,'shipping',clock_timestamp(),p_reason,o.delivery) RETURNING id INTO parcel;
  INSERT INTO enab.shipment_item(shipment_id,order_id,item_id,quantity) SELECT parcel,p_order,id,quantity FROM enab.order_item WHERE order_id=p_order;
  INSERT INTO enab.shipment_event(shipment_id,event_key,status,reason,occurred_at) VALUES(parcel,'handover:'||p_key,'shipping',p_reason,clock_timestamp());
 ELSIF p_carrier<>'' OR p_tracking<>'' THEN RAISE EXCEPTION 'Vận đơn chỉ dùng lúc bàn giao' USING ERRCODE='22023'; END IF;
 UPDATE enab.sales_order SET status=p_target,cancel_reason=CASE WHEN p_target='cancelled' THEN p_reason ELSE cancel_reason END WHERE id=p_order;
 UPDATE enab.order_event SET event_key=fingerprint,reason=coalesce(nullif(p_reason,''),reason)
 WHERE id=(SELECT id FROM enab.order_event WHERE order_id=p_order AND status=p_target AND actor_id=a AND occurred_at>=transaction_timestamp() ORDER BY occurred_at DESC,id LIMIT 1);
 IF NOT FOUND THEN RAISE EXCEPTION 'Thiếu sự kiện chuyển đơn'; END IF;
 UPDATE enab.outbox SET payload=payload||'{"notify_version":1}'::jsonb WHERE entity_id=p_order AND created_at>=transaction_timestamp() AND topic='order.'||p_target;
END $$;

CREATE FUNCTION enab.submit_manual_order_proof(p_order uuid,p_key uuid,p_kind text,p_amount bigint,p_reference text,p_occurred timestamptz,p_note text,p_name text,p_mime text,p_body bytea)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,enab AS $$
DECLARE a uuid:=enab.api_actor();o enab.sales_order;prior enab.manual_order_proof;new_id uuid;
BEGIN
 SELECT * INTO o FROM enab.sales_order WHERE id=p_order FOR UPDATE;
 IF NOT FOUND OR NOT enab.has_permission(a,'order.fulfill',o.shop_id) THEN RAISE EXCEPTION 'Không có quyền gửi chứng từ' USING ERRCODE='42501'; END IF;
 SELECT * INTO prior FROM enab.manual_order_proof WHERE submitted_by=a AND request_key=p_key;
 IF FOUND THEN
  IF (prior.order_id,prior.kind,prior.amount,prior.reference,prior.occurred_at,prior.note,prior.file_name,prior.mime_type,prior.body) IS DISTINCT FROM (p_order,p_kind,p_amount,p_reference,p_occurred,p_note,p_name,p_mime,p_body) THEN RAISE EXCEPTION 'Mã gửi đã dùng với chứng từ khác' USING ERRCODE='23505'; END IF;
  RETURN prior.id;
 END IF;
 IF p_kind NOT IN ('delivery','cod_receipt') OR (p_kind='delivery' AND (o.status<>'shipping' OR p_amount IS NOT NULL)) OR (p_kind='cod_receipt' AND (o.status<>'delivered' OR o.method<>'cod' OR p_amount IS DISTINCT FROM o.total)) THEN RAISE EXCEPTION 'Chứng từ không khớp trạng thái hoặc tổng đơn' USING ERRCODE='22023'; END IF;
 IF p_occurred<o.created_at OR p_occurred>clock_timestamp()+interval '5 minutes' THEN RAISE EXCEPTION 'Thời điểm chứng từ không hợp lệ' USING ERRCODE='22023'; END IF;
 IF p_body IS NULL OR octet_length(p_body) NOT BETWEEN 1 AND 2097152 OR NOT (
  (p_mime='application/pdf' AND substring(p_body FROM 1 FOR 5)=convert_to('%PDF-','UTF8')) OR
  (p_mime='image/png' AND substring(p_body FROM 1 FOR 8)=decode('89504e470d0a1a0a','hex')) OR
  (p_mime='image/jpeg' AND substring(p_body FROM 1 FOR 3)=decode('ffd8ff','hex'))) THEN RAISE EXCEPTION 'Tệp chứng từ không hợp lệ' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('manual-proof:'||a,0));
 IF (SELECT count(*) FROM enab.manual_order_proof WHERE submitted_by=a AND submitted_at>clock_timestamp()-interval '1 day')>=20 OR (SELECT coalesce(sum(octet_length(body)),0) FROM enab.manual_order_proof WHERE submitted_by=a)+octet_length(p_body)>52428800 THEN RAISE EXCEPTION 'Đã đạt giới hạn lưu chứng từ' USING ERRCODE='54000'; END IF;
 INSERT INTO enab.manual_order_proof(order_id,submitted_by,request_key,kind,amount,reference,occurred_at,note,file_name,mime_type,body)
 VALUES(p_order,a,p_key,p_kind,p_amount,p_reference,p_occurred,p_note,p_name,p_mime,p_body) RETURNING id INTO new_id;
 RETURN new_id;
END $$;

CREATE FUNCTION enab.decide_manual_order_proof(p_id uuid,p_decision text,p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,enab AS $$
DECLARE a uuid:=enab.api_actor();p enab.manual_order_proof;o enab.sales_order;order_id uuid;parcel uuid;previous_source text:=current_setting('enab.event_source',true);
BEGIN
 SELECT m.order_id INTO order_id FROM enab.manual_order_proof m WHERE id=p_id;
 SELECT * INTO o FROM enab.sales_order WHERE id=order_id FOR UPDATE;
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

CREATE FUNCTION enab.tag_order_notifications(p_order uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,enab AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM enab.sales_order o WHERE o.id=p_order AND (o.buyer_id=enab.api_actor() OR enab.has_permission(enab.api_actor(),'order.fulfill',o.shop_id))) THEN RAISE EXCEPTION 'Không có quyền' USING ERRCODE='42501'; END IF;
 UPDATE enab.outbox SET payload=payload||'{"notify_version":1}'::jsonb WHERE entity_id=p_order AND created_at>=transaction_timestamp() AND topic IN ('order.created','order.cancelled');
END $$;
REVOKE ALL ON FUNCTION enab.tag_order_notifications(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION enab.tag_order_notifications(uuid) TO enab_app;

-- Only new tagged events are dispatched. Historical outbox is NOT replayed.
CREATE FUNCTION enab.dispatch_order_notifications(p_limit integer DEFAULT 10) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,enab AS $$
DECLARE e enab.outbox;o enab.sales_order;u uuid;n integer:=0;
BEGIN
 IF NOT EXISTS(SELECT FROM enab.account WHERE id=enab.api_actor() AND status='active') THEN RAISE EXCEPTION 'Thiếu tài khoản hoạt động' USING ERRCODE='42501'; END IF;
 FOR e IN SELECT * FROM enab.outbox WHERE sent_at IS NULL AND available_at<=clock_timestamp() AND payload->>'notify_version'='1' AND topic IN ('order.created','order.confirmed','order.processing','order.shipping','order.delivered','order.completed','order.cancelled') AND attempts<8 ORDER BY id LIMIT greatest(1,least(p_limit,20)) FOR UPDATE SKIP LOCKED LOOP
  BEGIN
   SELECT * INTO STRICT o FROM enab.sales_order WHERE id=e.entity_id;
   FOR u IN SELECT o.buyer_id UNION SELECT owner_id FROM enab.shop WHERE id=o.shop_id UNION SELECT r.user_id FROM enab.shop_role r WHERE r.shop_id=o.shop_id AND enab.has_permission(r.user_id,'order.fulfill',o.shop_id) LOOP
    IF enab.can_send_account_notification(u,'orders','in_app') THEN
     INSERT INTO enab.notification(recipient_id,event_key,body) VALUES(u,'outbox:'||e.event_key,jsonb_build_object('kind','order','orderId',o.id,'orderNumber',o.order_no::text,'status',substring(e.topic FROM 7),'seller',u<>o.buyer_id)::text) ON CONFLICT(recipient_id,event_key) DO NOTHING;
    END IF;
   END LOOP;
   UPDATE enab.outbox SET sent_at=clock_timestamp(),attempts=attempts+1,locked_until=NULL,last_error_code=NULL WHERE id=e.id;n:=n+1;
  EXCEPTION WHEN OTHERS THEN
   UPDATE enab.outbox SET attempts=attempts+1,available_at=clock_timestamp()+interval '1 minute'*least(60,power(2,attempts)::integer),last_error_code=SQLSTATE WHERE id=e.id;
  END;
 END LOOP;
 RETURN n;
END $$;

REVOKE ALL ON FUNCTION enab.can_review_manual_order(uuid,uuid),enab.command_seller_order(uuid,text,text,text,text,text,uuid),enab.submit_manual_order_proof(uuid,uuid,text,bigint,text,timestamptz,text,text,text,bytea),enab.decide_manual_order_proof(uuid,text,text),enab.dispatch_order_notifications(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION enab.can_review_manual_order(uuid,uuid),enab.command_seller_order(uuid,text,text,text,text,text,uuid),enab.submit_manual_order_proof(uuid,uuid,text,bigint,text,timestamptz,text,text,text,bytea),enab.decide_manual_order_proof(uuid,text,text),enab.dispatch_order_notifications(integer) TO enab_app;
-- No direct payment/shipment/proof-write grant for enab_app; no owner/reviewer grant.
COMMIT;
