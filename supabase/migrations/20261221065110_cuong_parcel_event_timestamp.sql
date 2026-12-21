CREATE OR REPLACE FUNCTION enab.seller_pack_parcel(p_id uuid,p_order uuid,p_carrier text,p_tracking text,p_items jsonb,p_hash text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,enab AS $fn$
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
 INSERT INTO shipment_event(shipment_id,event_key,status,reason,occurred_at)VALUES(p_id,'packed:'||p_id,'packed','Người bán xác nhận đóng gói',clock_timestamp());
 RETURN p_id;
END $fn$;
