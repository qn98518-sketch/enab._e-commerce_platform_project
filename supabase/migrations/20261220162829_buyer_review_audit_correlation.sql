-- Complete audit metadata for review writes; correlate by the immutable order ID.
CREATE OR REPLACE FUNCTION enab.buyer_submit_review(p_item uuid,p_version integer,p_stars integer,p_body text)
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
 INSERT INTO enab.audit_event(actor_id,action,entity_type,entity_id,correlation_id,shop_id,actor_kind,result,reason,changed_fields) VALUES(a,'buyer.review','review',p_item,o.id,o.shop_id,'account','ok',jsonb_build_object('previous',CASE WHEN r.item_id IS NOT NULL THEN jsonb_build_object('stars',r.stars,'body',r.body,'version',r.version) END)::text,ARRAY['stars','body','version']);
 INSERT INTO enab.review(item_id,order_id,buyer_id,stars,body,version) VALUES(p_item,o.id,a,p_stars,p_body,1)
 ON CONFLICT(item_id) DO UPDATE SET stars=EXCLUDED.stars,body=EXCLUDED.body,version=enab.review.version+1,updated_at=clock_timestamp();
 RETURN p_item;
END $$;
