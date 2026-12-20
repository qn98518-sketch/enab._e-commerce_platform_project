-- Hosted Supabase SQL integration. DML fixtures only; always ROLLBACK.
-- Run through the connector after migration. Never COMMIT.
-- Connector cannot SET ROLE enab_app. Commands still enforce api_actor permissions;
-- grants are inspected explicitly. Actual enab_app execution/RLS is tested separately
-- by apps/api/scripts/buyer-cloud.test.ts; this SQL suite does not claim RLS execution.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
DO $$
DECLARE buyer uuid;seller uuid;sku enab.sku;shop uuid;oid uuid;line uuid;cid uuid;idx int;ids jsonb:='[]';
BEGIN
 SELECT id INTO STRICT buyer FROM enab.account WHERE lower(email)='quannmth03121@fpt.edu.vn' AND status='active';
 SELECT id INTO STRICT seller FROM enab.account WHERE lower(email)='qn98518@gmail.com' AND status='active';
 SELECT k.* INTO STRICT sku FROM enab.sku k JOIN enab.catalog v ON v.id=k.id JOIN enab.shop s ON s.id=k.shop_id WHERE s.owner_id=seller ORDER BY k.id LIMIT 1;
 shop:=sku.shop_id;
 IF NOT enab.has_permission(seller,'return.respond',shop) THEN RAISE EXCEPTION 'Selected shop owner lacks existing return.respond';END IF;
 -- Delivered fixtures are isolated test preconditions, not an end-to-end delivery UAT.
 -- The separate buyer-cloud.test.ts goes through real independent fulfilment guards.
 FOR idx IN 0..3 LOOP
  INSERT INTO enab.sales_order(buyer_id,shop_id,request_key,source,recipient,delivery,method,subtotal,shipping,status)
   VALUES(buyer,shop,gen_random_uuid()::text,'buy_now','{"name":"BUY08 ROLLBACK ONLY","phone":"0000000000","city":"Hà Nội","address":"KHÔNG GIAO HÀNG"}', 'standard','cod',sku.price*2,25000,'delivered') RETURNING id INTO oid;
  INSERT INTO enab.order_item(order_id,shop_id,sku_id,item_name,unit_price,quantity,allocated_discount)
   VALUES(oid,shop,sku.id,'BUY08 rollback snapshot',sku.price,2,0) RETURNING id INTO line;
  IF idx<3 THEN INSERT INTO enab.order_event(order_id,event_key,status,occurred_at)VALUES(oid,gen_random_uuid()::text,'delivered',clock_timestamp()-make_interval(days=>CASE idx WHEN 0 THEN 0 WHEN 1 THEN 8 ELSE 31 END));END IF;
  ids:=ids||jsonb_build_array(jsonb_build_object('order',oid,'line',line));
 END LOOP;
 -- A historical rejected case is used only to exercise the exact appeal deadline.
 INSERT INTO enab.return_case(item_id,order_id,buyer_id,quantity,reason,requested_resolution,status,decision_at,decision_by,decision_reason)
 VALUES((ids->1->>'line')::uuid,(ids->1->>'order')::uuid,buyer,1,'Expired appeal fixture','return','rejected',clock_timestamp()-interval '8 days',seller,'Historical rollback fixture') RETURNING id INTO cid;
 PERFORM set_config('qa.buyer',buyer::text,true);PERFORM set_config('qa.seller',seller::text,true);PERFORM set_config('qa.fixtures',ids::text,true);PERFORM set_config('qa.expired_case',cid::text,true);
END $$;

DO $$
DECLARE buyer uuid:=current_setting('qa.buyer')::uuid;seller uuid:=current_setting('qa.seller')::uuid;fixtures jsonb:=current_setting('qa.fixtures')::jsonb;
 line uuid:=(fixtures->0->>'line')::uuid;oid uuid:=(fixtures->0->>'order')::uuid;cid uuid;key uuid:=gen_random_uuid();action_key uuid;payload jsonb:=jsonb_build_object('reason','Hàng không đúng mô tả','detail','Rollback only','resolution','return','quantity',1);r enab.review;
BEGIN
 IF has_table_privilege('anon','enab.after_sale_event','SELECT') OR has_table_privilege('authenticated','enab.after_sale_event','SELECT') OR has_function_privilege('authenticated','enab.buyer_case_command(text,uuid,uuid,jsonb,text,bytea)','EXECUTE') OR has_function_privilege('anon','enab.buyer_submit_review(uuid,integer,integer,text)','EXECUTE') THEN RAISE EXCEPTION 'Browser must not access private data/functions';END IF;
 IF has_table_privilege('enab_app','enab.return_case','INSERT') OR has_table_privilege('enab_app','enab.review','UPDATE') OR has_table_privilege('enab_app','enab.refund','INSERT') OR has_table_privilege('enab_app','enab.after_sale_event','DELETE') THEN RAISE EXCEPTION 'Excessive runtime write privilege';END IF;
 PERFORM set_config('enab.actor_id',buyer::text,true);
 IF (SELECT after_sales_policy FROM enab.sales_order WHERE id=oid) <> '{"returnDays":7,"appealDays":7,"reviewDays":30,"version":1}'::jsonb THEN RAISE EXCEPTION 'Policy default mismatch';END IF;
 BEGIN UPDATE enab.sales_order SET after_sales_policy='{}' WHERE id=oid;RAISE EXCEPTION 'Policy changed unexpectedly' USING ERRCODE='ZX001';EXCEPTION WHEN raise_exception THEN NULL;END;
 -- Verified delivery and all three deadlines.
 FOR i IN 1..3 LOOP
  BEGIN PERFORM enab.buyer_case_command('open',(fixtures->i->>'line')::uuid,gen_random_uuid(),payload);RAISE EXCEPTION 'Expired/undelivered case unexpectedly accepted' USING ERRCODE='ZX001';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 END LOOP;
 PERFORM enab.buyer_submit_review((fixtures->1->>'line')::uuid,0,4,'Day eight still reviewable');
 FOR i IN 2..3 LOOP
  BEGIN PERFORM enab.buyer_submit_review((fixtures->i->>'line')::uuid,0,5,'Too late or no timestamp');RAISE EXCEPTION 'Review unexpectedly accepted' USING ERRCODE='ZX001';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 END LOOP;
 BEGIN PERFORM enab.buyer_case_command('appeal',current_setting('qa.expired_case')::uuid,gen_random_uuid(),'{"message":"Too late to appeal"}');RAISE EXCEPTION 'Expired appeal accepted' USING ERRCODE='ZX001';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 PERFORM enab.buyer_submit_review(line,0,4,'First review');PERFORM enab.buyer_submit_review(line,0,4,'First review');PERFORM enab.buyer_submit_review(line,1,5,'Updated review');
 BEGIN PERFORM enab.buyer_submit_review(line,1,3,'Stale review');RAISE EXCEPTION 'Stale review accepted' USING ERRCODE='ZX001';EXCEPTION WHEN serialization_failure THEN NULL;END;
 SELECT * INTO STRICT r FROM enab.review WHERE item_id=line;IF r.version<>2 OR r.stars<>5 THEN RAISE EXCEPTION 'Review uniqueness/version failed';END IF;
 PERFORM set_config('enab.actor_id',seller::text,true);
 BEGIN PERFORM enab.buyer_submit_review(line,0,5,'Foreign review');RAISE EXCEPTION 'Foreign review accepted' USING ERRCODE='ZX001';EXCEPTION WHEN SQLSTATE 'P0002' THEN NULL;END;
 PERFORM set_config('enab.actor_id',buyer::text,true);
 cid:=enab.buyer_case_command('open',line,key,payload,'fixture.webp',decode('52494646','hex'));
 IF enab.buyer_case_command('open',line,key,payload,'fixture.webp',decode('52494646','hex'))<>cid THEN RAISE EXCEPTION 'Retry created another case';END IF;
 BEGIN PERFORM enab.buyer_case_command('open',line,key,payload||'{"quantity":2}');RAISE EXCEPTION 'Changed retry accepted' USING ERRCODE='ZX001';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 BEGIN PERFORM enab.buyer_case_command('open',line,gen_random_uuid(),payload);RAISE EXCEPTION 'Duplicate active case accepted' USING ERRCODE='ZX001';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 PERFORM set_config('enab.actor_id',seller::text,true);
 IF (SELECT count(*) FROM enab.after_sale_event WHERE case_id=cid)<>1 THEN RAISE EXCEPTION 'Seller RLS denied authorized history';END IF;
 BEGIN PERFORM enab.buyer_case_command('seller',cid,gen_random_uuid(),'{"expectedStatus":"rejected","action":"approved","message":"Stale status"}');RAISE EXCEPTION 'Stale seller status accepted' USING ERRCODE='ZX001';EXCEPTION WHEN serialization_failure THEN NULL;END;
 PERFORM enab.buyer_case_command('seller',cid,gen_random_uuid(),'{"expectedStatus":"opened","action":"needs_info","message":"Cần ảnh rõ hơn"}');
 PERFORM set_config('enab.actor_id',buyer::text,true);action_key:=gen_random_uuid();
 PERFORM enab.buyer_case_command('supplement',cid,action_key,'{"action":"supplement","message":"Đã bổ sung ảnh"}');PERFORM enab.buyer_case_command('supplement',cid,action_key,'{"action":"supplement","message":"Đã bổ sung ảnh"}');
 BEGIN PERFORM enab.buyer_case_command('seller',cid,gen_random_uuid(),'{"expectedStatus":"reviewing","action":"approved","message":"Self process denied"}');RAISE EXCEPTION 'Buyer self handling accepted' USING ERRCODE='ZX001';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 PERFORM set_config('enab.actor_id',seller::text,true);PERFORM enab.buyer_case_command('seller',cid,gen_random_uuid(),'{"expectedStatus":"reviewing","action":"rejected","message":"Cần đối chiếu thêm"}');
 PERFORM set_config('enab.actor_id',buyer::text,true);PERFORM enab.buyer_case_command('appeal',cid,gen_random_uuid(),'{"action":"appeal","message":"Đề nghị xem lại chứng cứ"}');
 BEGIN PERFORM enab.buyer_case_command('appeal',cid,gen_random_uuid(),'{"action":"appeal","message":"Khiếu nại lần hai"}');RAISE EXCEPTION 'Repeated appeal accepted' USING ERRCODE='ZX001';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 PERFORM set_config('enab.actor_id',seller::text,true);PERFORM enab.buyer_case_command('seller',cid,gen_random_uuid(),'{"expectedStatus":"rejected","action":"approved","message":"Chấp thuận sau đối chiếu"}');
 BEGIN PERFORM enab.buyer_case_command('seller',cid,gen_random_uuid(),'{"expectedStatus":"approved","action":"closed","message":"Chưa nhận lại hàng"}');RAISE EXCEPTION 'Return closed before receive' USING ERRCODE='ZX001';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 PERFORM enab.buyer_case_command('seller',cid,gen_random_uuid(),'{"expectedStatus":"approved","action":"received","message":"Đã nhận lại đúng hàng"}');
 PERFORM enab.buyer_case_command('seller',cid,gen_random_uuid(),'{"expectedStatus":"received","action":"closed","message":"Kết thúc hồ sơ"}');
 IF (SELECT appeal_status FROM enab.return_case WHERE id=cid)<>'resolved' OR (SELECT count(*) FROM enab.refund WHERE case_id=cid)<>0 THEN RAISE EXCEPTION 'Case/refund separation failed';END IF;
 PERFORM set_config('enab.actor_id',buyer::text,true);
 BEGIN PERFORM enab.buyer_case_command('open',line,gen_random_uuid(),payload||'{"quantity":2}');RAISE EXCEPTION 'Over remaining quantity accepted' USING ERRCODE='ZX001';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
 PERFORM set_config('enab.actor_id',gen_random_uuid()::text,true);
 BEGIN PERFORM enab.buyer_case_command('supplement',cid,gen_random_uuid(),'{"message":"Inactive actor"}');RAISE EXCEPTION 'Unknown actor accepted' USING ERRCODE='ZX001';EXCEPTION WHEN insufficient_privilege THEN NULL;END;
 PERFORM set_config('qa.case',cid::text,true);
END $$;

-- Refund fixture only, no transfer to a gateway and no persisted financial data.
DO $$
DECLARE cid uuid:=current_setting('qa.case')::uuid;oid uuid;pid uuid;amount bigint;
BEGIN
 SELECT order_id INTO oid FROM enab.return_case WHERE id=cid;
 INSERT INTO enab.payment(order_id,provider,external_ref,amount,status) SELECT id,'cod','BUY08-ROLLBACK-'||id,total,'succeeded' FROM enab.sales_order WHERE id=oid RETURNING id INTO pid;
 SELECT i.unit_price INTO amount FROM enab.return_case c JOIN enab.order_item i ON i.id=c.item_id WHERE c.id=cid;
 -- A closed case only allows settling an existing pending refund; create a separate received fixture.
 INSERT INTO enab.return_case(item_id,order_id,buyer_id,quantity,reason,requested_resolution,status,received_at)
 SELECT item_id,order_id,buyer_id,1,'Second received rollback fixture','return','received',clock_timestamp() FROM enab.return_case WHERE id=cid RETURNING id INTO cid;
 INSERT INTO enab.refund(order_id,payment_id,case_id,request_key,amount,status) VALUES(oid,pid,cid,gen_random_uuid()::text,amount,'pending');
 PERFORM set_config('qa.refund_case',cid::text,true);
END $$;

DO $$
BEGIN
 PERFORM set_config('enab.actor_id',current_setting('qa.buyer'),true);
 IF NOT EXISTS(SELECT FROM enab.refund WHERE case_id=current_setting('qa.refund_case')::uuid AND status='pending' AND settled_at IS NULL) THEN RAISE EXCEPTION 'Refund pending progress mismatch';END IF;
 BEGIN PERFORM enab.buyer_submit_review((current_setting('qa.fixtures')::jsonb->0->>'line')::uuid,2,4,'Fully returned');RAISE EXCEPTION 'Fully returned review accepted' USING ERRCODE='ZX001';EXCEPTION WHEN invalid_parameter_value THEN NULL;END;
END $$;

ROLLBACK;
SELECT 'passed' AS result,'seller workflow, deadlines7/7/30, actor permissions, runtime grant metadata, retry/version, quantities, appeal, case/refund separation; all fixtures rolled back' AS coverage;
