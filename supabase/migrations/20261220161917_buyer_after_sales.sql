-- BUY-08: additive private-schema migration. No browser grants or money writes.
ALTER TABLE enab.sales_order ADD COLUMN after_sales_policy jsonb NOT NULL DEFAULT '{"returnDays":7,"appealDays":7,"reviewDays":30,"version":1}'::jsonb;
-- Each order keeps the policy accepted when it was placed, including after policy changes.
CREATE FUNCTION enab.guard_after_sales_policy() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
BEGIN
 IF NEW.after_sales_policy IS DISTINCT FROM OLD.after_sales_policy THEN RAISE EXCEPTION 'Không thay đổi chính sách của đơn đã đặt';END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER freeze_after_sales_policy BEFORE UPDATE OF after_sales_policy ON enab.sales_order FOR EACH ROW EXECUTE FUNCTION enab.guard_after_sales_policy();
REVOKE ALL ON FUNCTION enab.guard_after_sales_policy() FROM PUBLIC,anon,authenticated;
ALTER TABLE enab.return_case ADD COLUMN request_key uuid, ADD COLUMN request_payload jsonb,
 ADD COLUMN appeal_status text CHECK(appeal_status IN ('open','resolved')),ADD COLUMN appealed_at timestamptz;
CREATE UNIQUE INDEX return_buyer_request ON enab.return_case(buyer_id,request_key) WHERE request_key IS NOT NULL;
ALTER TABLE enab.review ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK(version>0),ADD COLUMN created_at timestamptz;
ALTER TABLE enab.review ALTER COLUMN created_at SET DEFAULT clock_timestamp();
CREATE TABLE enab.after_sale_event(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),case_id uuid NOT NULL REFERENCES enab.return_case(id),
 actor_id uuid NOT NULL REFERENCES enab.account(id),actor_kind text NOT NULL CHECK(actor_kind IN('buyer','shop')),
 kind text NOT NULL,message text NOT NULL CHECK(length(message)<=3000),request_key uuid NOT NULL,payload jsonb NOT NULL,
 file_name text,mime_type text,body bytea CHECK(body IS NULL OR octet_length(body)<=524288),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),UNIQUE(case_id,request_key),
 CHECK((body IS NULL AND file_name IS NULL AND mime_type IS NULL) OR (body IS NOT NULL AND file_name IS NOT NULL AND mime_type='image/webp'))
);
CREATE INDEX after_sale_event_case ON enab.after_sale_event(case_id,created_at,id);
ALTER TABLE enab.after_sale_event ENABLE ROW LEVEL SECURITY;
CREATE POLICY after_sale_participant ON enab.after_sale_event FOR SELECT TO enab_app USING(EXISTS(
 SELECT FROM enab.return_case c JOIN enab.sales_order o ON o.id=c.order_id
 WHERE c.id=case_id AND (o.buyer_id=enab.api_actor() OR enab.has_permission(enab.api_actor(),'return.respond',o.shop_id))));
REVOKE ALL ON enab.after_sale_event FROM PUBLIC,anon,authenticated;
GRANT SELECT ON enab.after_sale_event,enab.return_case,enab.refund TO enab_app;
GRANT SELECT ON enab.shipment,enab.shipment_event TO enab_app;
CREATE FUNCTION enab.buyer_delivered(p_order uuid) RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path=pg_catalog,enab AS $$ SELECT max(at) FROM (
 SELECT delivered_at AS at FROM enab.shipment WHERE order_id=p_order AND status='delivered'
 UNION ALL SELECT occurred_at FROM enab.order_event WHERE order_id=p_order AND status='delivered') t $$;
CREATE FUNCTION enab.buyer_case_command(p_action text,p_target uuid,p_key uuid,p_payload jsonb,p_name text DEFAULT NULL,p_body bytea DEFAULT NULL)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,enab AS $$
DECLARE a uuid:=enab.api_actor();o enab.sales_order;i enab.order_item;c enab.return_case;e enab.after_sale_event;
 k uuid;delivered timestamptz;used integer;stage text;message text;role_kind text:='buyer';
BEGIN
 IF a IS NULL OR NOT EXISTS(SELECT FROM enab.account WHERE id=a AND status='active') THEN RAISE EXCEPTION 'Không có phiên hợp lệ' USING ERRCODE='42501'; END IF;
 IF p_key IS NULL OR p_payload IS NULL OR (p_body IS NOT NULL AND (octet_length(p_body)>524288 OR p_name IS NULL)) THEN RAISE EXCEPTION 'Dữ liệu không hợp lệ' USING ERRCODE='22023'; END IF;
 IF p_action='open' THEN
  SELECT * INTO c FROM enab.return_case WHERE buyer_id=a AND request_key=p_key;
  IF FOUND THEN IF c.request_payload<>p_payload THEN RAISE EXCEPTION 'Mã yêu cầu đã dùng cho nội dung khác' USING ERRCODE='22023'; END IF; RETURN c.id; END IF;
  SELECT x.* INTO o FROM enab.sales_order x JOIN enab.order_item l ON l.order_id=x.id WHERE l.id=p_target AND x.buyer_id=a FOR UPDATE OF x;
  IF NOT FOUND THEN RAISE EXCEPTION 'Không tìm thấy dòng hàng của bạn' USING ERRCODE='P0002'; END IF;
  SELECT * INTO STRICT i FROM enab.order_item WHERE id=p_target AND order_id=o.id FOR UPDATE;
  -- Recheck after the order lock so concurrent retries cannot create duplicates.
  SELECT * INTO c FROM enab.return_case WHERE buyer_id=a AND request_key=p_key;
  IF FOUND THEN IF c.request_payload<>p_payload THEN RAISE EXCEPTION 'Mã yêu cầu khác nội dung' USING ERRCODE='22023'; END IF; RETURN c.id; END IF;
  delivered:=enab.buyer_delivered(o.id);
  IF o.status NOT IN('delivered','completed') OR delivered IS NULL OR clock_timestamp()>=delivered+make_interval(days=>(o.after_sales_policy->>'returnDays')::int) THEN RAISE EXCEPTION 'Đơn chưa giao thành công hoặc đã hết hạn hậu mãi' USING ERRCODE='22023'; END IF;
  IF length(btrim(coalesce(p_payload->>'reason','')))<3 OR length(p_payload->>'reason')>500 OR length(coalesce(p_payload->>'detail',''))>2000 OR coalesce(p_payload->>'resolution','') NOT IN('return','refund','exchange') OR p_payload->>'quantity' IS NULL OR (p_payload->>'quantity')::int NOT BETWEEN 1 AND 999 THEN RAISE EXCEPTION 'Nội dung không hợp lệ' USING ERRCODE='22023'; END IF;
  IF EXISTS(SELECT FROM enab.return_case WHERE item_id=i.id AND status NOT IN('closed','rejected')) THEN RAISE EXCEPTION 'Dòng hàng đã có hồ sơ đang xử lý' USING ERRCODE='22023'; END IF;
  SELECT coalesce(sum(quantity),0) INTO used FROM enab.return_case WHERE item_id=i.id AND status<>'rejected';
  IF used+(p_payload->>'quantity')::int>i.quantity THEN RAISE EXCEPTION 'Vượt số lượng còn được yêu cầu' USING ERRCODE='22023'; END IF;
  INSERT INTO enab.return_case(item_id,order_id,buyer_id,quantity,reason,detail,requested_resolution,status,request_key,request_payload)
   VALUES(i.id,o.id,a,(p_payload->>'quantity')::int,p_payload->>'reason',p_payload->>'detail',p_payload->>'resolution','opened',p_key,p_payload) RETURNING * INTO c;
  message:=c.reason;stage:='opened';
 ELSE
  SELECT x.* INTO o FROM enab.sales_order x JOIN enab.return_case r ON r.order_id=x.id WHERE r.id=p_target AND
   (x.buyer_id=a OR (p_action='seller' AND enab.has_permission(a,'return.respond',x.shop_id) AND x.buyer_id<>a)) FOR UPDATE OF x;
  IF NOT FOUND THEN RAISE EXCEPTION 'Không tìm thấy hồ sơ' USING ERRCODE='P0002'; END IF;
  SELECT * INTO STRICT c FROM enab.return_case WHERE id=p_target FOR UPDATE;
  SELECT * INTO e FROM enab.after_sale_event WHERE case_id=c.id AND request_key=p_key;
  IF FOUND THEN IF e.actor_id<>a OR e.payload<>p_payload THEN RAISE EXCEPTION 'Mã yêu cầu khác nội dung' USING ERRCODE='22023'; END IF;RETURN c.id;END IF;
  message:=btrim(coalesce(p_payload->>'message',''));
  IF length(message)<3 OR length(message)>2000 THEN RAISE EXCEPTION 'Nhập nội dung 3–2000 ký tự' USING ERRCODE='22023'; END IF;
  IF p_action='supplement' THEN
   IF c.buyer_id<>a OR c.status NOT IN('opened','reviewing','needs_info','disputed') THEN RAISE EXCEPTION 'Không thể bổ sung ở trạng thái này' USING ERRCODE='22023'; END IF;
   UPDATE enab.return_case SET status='reviewing' WHERE id=c.id;stage:='supplement';
  ELSIF p_action='appeal' THEN
   IF c.buyer_id<>a OR c.decision_at IS NULL OR c.appeal_status IS NOT NULL OR clock_timestamp()>=c.decision_at+make_interval(days=>(o.after_sales_policy->>'appealDays')::int) THEN RAISE EXCEPTION 'Hồ sơ chưa có quyết định, đã khiếu nại hoặc đã hết hạn' USING ERRCODE='22023'; END IF;
   UPDATE enab.return_case SET appeal_status='open',appealed_at=clock_timestamp() WHERE id=c.id;stage:='appeal';
  ELSIF p_action='seller' THEN
   role_kind:='shop';stage:=p_payload->>'action';
   IF o.buyer_id=a OR NOT enab.has_permission(a,'return.respond',o.shop_id) THEN RAISE EXCEPTION 'Không được tự xử lý hồ sơ mua của mình' USING ERRCODE='42501'; END IF;
   IF c.status IS DISTINCT FROM p_payload->>'expectedStatus' THEN RAISE EXCEPTION 'Hồ sơ đã đổi trạng thái' USING ERRCODE='40001'; END IF;
   IF NOT ((c.status IN('opened','reviewing','needs_info') AND stage IN('reviewing','needs_info','approved','rejected')) OR (c.status='approved' AND stage IN('received','closed')) OR (c.status='received' AND stage='closed') OR (c.appeal_status='open' AND stage IN('approved','rejected'))) THEN RAISE EXCEPTION 'Sai bước xử lý' USING ERRCODE='22023'; END IF;
   IF stage='closed' AND c.requested_resolution='return' AND c.received_at IS NULL THEN RAISE EXCEPTION 'Chưa xác nhận nhận lại hàng' USING ERRCODE='22023'; END IF;
   UPDATE enab.return_case SET status=stage,reply=message,
    decision_by=CASE WHEN stage IN('approved','rejected') THEN a ELSE decision_by END,
    decision_at=CASE WHEN stage IN('approved','rejected') THEN clock_timestamp() ELSE decision_at END,
    decision_reason=CASE WHEN stage IN('approved','rejected') THEN message ELSE decision_reason END,
    received_at=CASE WHEN stage='received' THEN clock_timestamp() ELSE received_at END,
    appeal_status=CASE WHEN appeal_status='open' AND stage IN('approved','rejected') THEN 'resolved' ELSE appeal_status END WHERE id=c.id;
  ELSE RAISE EXCEPTION 'Thao tác không hợp lệ' USING ERRCODE='22023';END IF;
 END IF;
 IF (SELECT count(*) FROM enab.after_sale_event WHERE case_id=c.id)>=100 THEN RAISE EXCEPTION 'Hồ sơ vượt giới hạn bổ sung' USING ERRCODE='22023';END IF;
 IF p_body IS NOT NULL AND (SELECT coalesce(sum(octet_length(body)),0) FROM enab.after_sale_event WHERE case_id=c.id)+octet_length(p_body)>5242880 THEN RAISE EXCEPTION 'Tổng chứng cứ tối đa 5 MB mỗi hồ sơ' USING ERRCODE='22023';END IF;
 INSERT INTO enab.after_sale_event(case_id,actor_id,actor_kind,kind,message,request_key,payload,file_name,mime_type,body)
 VALUES(c.id,a,role_kind,stage,message,p_key,p_payload,CASE WHEN p_body IS NOT NULL THEN p_name END,CASE WHEN p_body IS NOT NULL THEN 'image/webp' END,p_body);
 RETURN c.id;
END $$;
CREATE FUNCTION enab.buyer_submit_review(p_item uuid,p_version integer,p_stars integer,p_body text)
 RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,enab AS $$
DECLARE a uuid:=enab.api_actor();o enab.sales_order;i enab.order_item;r enab.review;delivered timestamptz;used integer;
BEGIN
 IF a IS NULL OR NOT EXISTS(SELECT FROM enab.account WHERE id=a AND status='active') THEN RAISE EXCEPTION 'Phiên không hợp lệ' USING ERRCODE='42501';END IF;
 SELECT x.* INTO o FROM enab.sales_order x JOIN enab.order_item l ON l.order_id=x.id WHERE l.id=p_item AND x.buyer_id=a FOR UPDATE OF x;
 IF NOT FOUND THEN RAISE EXCEPTION 'Không tìm thấy dòng hàng của bạn' USING ERRCODE='P0002';END IF;
 SELECT * INTO STRICT i FROM enab.order_item WHERE id=p_item;
 IF p_version IS NULL OR p_version<0 OR p_stars IS NULL OR p_stars NOT BETWEEN 1 AND 5 OR p_body IS NULL OR length(p_body)>3000 THEN RAISE EXCEPTION 'Đánh giá không hợp lệ' USING ERRCODE='22023';END IF;
 SELECT * INTO r FROM enab.review WHERE item_id=p_item FOR UPDATE;
 IF FOUND AND r.stars=p_stars AND coalesce(r.body,'')=p_body THEN RETURN p_item;END IF;
 delivered:=enab.buyer_delivered(o.id);
 IF o.status NOT IN('delivered','completed') OR delivered IS NULL OR clock_timestamp()>=delivered+make_interval(days=>(o.after_sales_policy->>'reviewDays')::int) THEN RAISE EXCEPTION 'Chưa nhận hàng hoặc đã hết hạn đánh giá' USING ERRCODE='22023';END IF;
 SELECT coalesce(sum(quantity),0) INTO used FROM enab.return_case WHERE item_id=p_item AND requested_resolution IN('return','exchange') AND status IN('approved','received','closed');
 IF used>=i.quantity THEN RAISE EXCEPTION 'Dòng hàng đã được trả toàn bộ' USING ERRCODE='22023';END IF;
 IF p_stars IS NULL OR p_version IS NULL OR p_version<0 OR p_body IS NULL OR p_stars NOT BETWEEN 1 AND 5 OR length(coalesce(p_body,''))>3000 OR p_version<>coalesce(r.version,0) THEN RAISE EXCEPTION 'Điểm đánh giá hoặc phiên bản không hợp lệ' USING ERRCODE='40001';END IF;
 INSERT INTO enab.audit_event(actor_id,action,entity_type,entity_id,result,changed_fields) VALUES(a,'buyer.review','review',p_item,'success',jsonb_build_object('previous',CASE WHEN r.item_id IS NOT NULL THEN jsonb_build_object('stars',r.stars,'body',r.body,'version',r.version) END));
 INSERT INTO enab.review(item_id,order_id,buyer_id,stars,body,version) VALUES(p_item,o.id,a,p_stars,p_body,1)
 ON CONFLICT(item_id) DO UPDATE SET stars=EXCLUDED.stars,body=EXCLUDED.body,version=enab.review.version+1,updated_at=clock_timestamp();
 RETURN p_item;
END $$;
REVOKE ALL ON FUNCTION enab.buyer_delivered(uuid),enab.buyer_case_command(text,uuid,uuid,jsonb,text,bytea),enab.buyer_submit_review(uuid,integer,integer,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION enab.buyer_delivered(uuid),enab.buyer_case_command(text,uuid,uuid,jsonb,text,bytea),enab.buyer_submit_review(uuid,integer,integer,text) TO enab_app;
