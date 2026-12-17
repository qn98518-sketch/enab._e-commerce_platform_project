-- Chỉ chạy trên CSDL thử nghiệm riêng, bằng chủ sở hữu schema.
-- ROLLBACK xóa bản ghi mẫu. Các sequence vẫn có thể tăng.
BEGIN;
SET LOCAL search_path=enab,pg_catalog;
SET LOCAL plpgsql.check_asserts=on;
DO $test$
DECLARE
    seller uuid:=gen_random_uuid();
    buyer uuid:=gen_random_uuid();
    worker uuid:=gen_random_uuid();
    reviewer uuid:=gen_random_uuid();
    app uuid;
    store uuid;
    cat uuid;
    prod uuid;
    draft uuid;
    sku_a uuid;
    sku_b uuid;
    promo uuid;
    order_a uuid;
    order_b uuid;
    item uuid;
    parcel uuid;
    pay uuid;
    claim_case uuid;
    period_id uuid;
    dest uuid;
    cart_key uuid;
    room uuid;
    invitation uuid;
    quote jsonb;
    quote_cart jsonb;
    expiry timestamptz:=now()+interval '1 hour';
    discount_code text:='GD1'||upper(left(seller::text,8));
BEGIN
    INSERT INTO account(id,auth_subject,email,display_name,email_verified_at)
        SELECT x,x::text,x||'@example.test','Demo',now()
        FROM unnest(ARRAY[seller,buyer,worker,reviewer]) x;
    INSERT INTO account_roles(user_id,role_code,granted_by,reason)
        VALUES(reviewer,'moderator',seller,'fixture'),(reviewer,'admin',seller,'fixture'),
              (reviewer,'verification_officer',seller,'fixture');
    PERFORM set_config('enab.actor_id',reviewer::text,true);
    BEGIN
        INSERT INTO application(applicant_id,subject_type,legal_name,status,reviewed_by)
            VALUES(seller,'individual','Demo','approved',seller);
        ASSERT false,'Tự duyệt hồ sơ';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Thiếu người xét duyệt độc lập'; END;
    INSERT INTO application(applicant_id,subject_type,legal_name,status,reviewed_by)
        VALUES(seller,'individual','Demo','approved',reviewer) RETURNING id INTO app;
    INSERT INTO shop(owner_id,application_id,name,status)
        VALUES(seller,app,'Shop demo','active') RETURNING id INTO store;
    INSERT INTO shop_role(shop_id,user_id,role,granted_by,reason) VALUES(store,worker,'orders',seller,'fixture');
    ASSERT has_permission(worker,'order.fulfill',store);
    ASSERT NOT has_permission(worker,'voucher.shop',store);
    ASSERT NOT has_permission(seller,'voucher.platform');
    INSERT INTO category(name) VALUES('Thủ công') RETURNING id INTO cat;
    INSERT INTO product(shop_id,category_id,status,published_at)
        VALUES(store,cat,'live',now()) RETURNING id INTO prod;
    INSERT INTO listing(product_id,version,title,description,status,created_by)
        VALUES(prod,1,'Túi','Mẫu thử','draft',seller) RETURNING id INTO draft;
    INSERT INTO listing_image VALUES(draft,0,'demo.jpg','Ảnh túi');
    INSERT INTO sku(product_id,shop_id,code,price,stock)
        VALUES(prod,store,'A',259000,3) RETURNING id INTO sku_a;
    INSERT INTO sku(product_id,shop_id,code,price,stock)
        VALUES(prod,store,'B',80000,2) RETURNING id INTO sku_b;
    BEGIN
        UPDATE listing SET status='approved',reviewed_by=seller WHERE id=draft;
        ASSERT false,'Tự duyệt';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Cần người duyệt độc lập'; END;
    UPDATE listing SET status='approved',reviewed_by=reviewer WHERE id=draft;
    ASSERT (SELECT count(*) FROM catalog WHERE product_id=prod)=2;
    INSERT INTO claim(shop_id,sku_id,kind,status,evidence_ref,consent_version,consent_at,valid_from,valid_until,
                      submitted_by,consent_by)
        VALUES(store,sku_a,'made','submitted','demo','v1',now(),now(),now()+interval '1 day',seller,seller)
        RETURNING id INTO claim_case;
    IF EXISTS(SELECT FROM information_schema.columns WHERE table_schema='enab' AND table_name='claim' AND column_name='public_summary') THEN
        EXECUTE 'UPDATE enab.claim SET public_summary=$1 WHERE id=$2' USING 'Test production scope',claim_case;
    END IF;
    UPDATE claim SET status='approved',reviewed_by=reviewer WHERE id=claim_case;
    ASSERT (SELECT made FROM catalog WHERE id=sku_a);
    UPDATE claim SET withdrawn_at=now() WHERE shop_id=store;
    ASSERT NOT (SELECT made FROM catalog WHERE id=sku_a);
    PERFORM set_config('enab.actor_id',worker::text,true);
    BEGIN
        INSERT INTO voucher(shop_id,title,code,percent_off,max_discount,starts_at,ends_at)
            VALUES(store,'Mẫu',discount_code,10,30000,now(),expiry);
        ASSERT false,'Nhân viên đơn hàng tạo mã';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Thiếu quyền quản lý mã ở phạm vi này'; END;
    PERFORM set_config('enab.actor_id',seller::text,true);
    INSERT INTO voucher(shop_id,title,code,percent_off,max_discount,min_spend,budget_vnd,max_uses,starts_at,ends_at)
        VALUES(store,'Mẫu',discount_code,10,30000,100000,30000,1,now(),expiry) RETURNING id INTO promo;
    INSERT INTO voucher_sku VALUES(promo,sku_a);
    UPDATE voucher SET enabled=true WHERE id=promo;
    BEGIN
        DELETE FROM voucher_sku WHERE voucher_id=promo;
        ASSERT false,'Đổi SKU sau công bố';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Không được thay đổi phạm vi mã'; END;
    PERFORM set_config('enab.actor_id',reviewer::text,true);
    UPDATE voucher SET enabled=false,suspended_reason='Kiểm tra' WHERE id=promo;
    PERFORM set_config('enab.actor_id',seller::text,true);
    BEGIN
        UPDATE voucher SET enabled=true WHERE id=promo;
        ASSERT false,'Tự mở khóa';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Không đủ điều kiện bật mã'; END;
    PERFORM set_config('enab.actor_id',reviewer::text,true);
    UPDATE voucher SET suspended_reason=NULL WHERE id=promo;
    PERFORM set_config('enab.actor_id',seller::text,true);
    UPDATE voucher SET enabled=true WHERE id=promo;

    PERFORM set_config('enab.actor_id',buyer::text,true);
    quote:=jsonb_build_object('source','buy_now','shop_id',store,'code',lower(discount_code),
      'items',jsonb_build_array(jsonb_build_object('sku_id',sku_a,'qty',1,'price',259000)),
      'discount',25900,'shipping',25000,'total',258100,'delivery','standard','method','cod',
      'recipient',jsonb_build_object('name','Mẫu','phone','000','city','Hà Nội','address','Demo'));
    BEGIN
        PERFORM place_order('bad',quote||'{"total":100}',expiry);
        ASSERT false,'Sai tổng';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Cần duyệt lại tổng tiền'; END;
    ASSERT (SELECT held FROM sku WHERE id=sku_a)=0;
    BEGIN
        PERFORM place_order('stock',jsonb_set(quote,'{items,0,qty}','4'),expiry);
        ASSERT false,'Thiếu hàng';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Không đủ tồn khả dụng'; END;
    BEGIN
        PERFORM place_order('price',jsonb_set(quote,'{items,0,price}','258000'),expiry);
        ASSERT false,'Sai giá';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Giá hoặc số lượng đã thay đổi'; END;
    order_a:=place_order('a',quote,expiry);
    ASSERT order_a=place_order('a',quote,expiry);
    ASSERT (SELECT total FROM sales_order WHERE id=order_a)=258100;
    ASSERT (SELECT held FROM sku WHERE id=sku_a)=1;
    BEGIN
        PERFORM place_order('a',quote||'{"note":"changed"}',expiry);
        ASSERT false,'Khóa trùng khác nội dung';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Khóa gửi lại khác nội dung'; END;
    BEGIN
        PERFORM place_order('b',quote,expiry);
        ASSERT false,'Vượt hạn mức';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Mã đã hết lượt hoặc ngân sách'; END;
    UPDATE sales_order SET status='cancelled',cancel_reason='Mẫu' WHERE id=order_a;
    ASSERT (SELECT held FROM sku WHERE id=sku_a)=0;
    ASSERT (SELECT status FROM voucher_use WHERE order_id=order_a)='released';
    INSERT INTO cart(owner_id,kind) VALUES(buyer,'personal') RETURNING id INTO cart_key;
    BEGIN
        INSERT INTO cart_item VALUES(cart_key,sku_a,4,true);
        ASSERT false,'Giỏ vượt tồn';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Hàng trong giỏ vượt tồn khả dụng'; END;
    INSERT INTO cart_item VALUES(cart_key,sku_a,1,true),(cart_key,sku_b,1,true);
    quote_cart:=quote||jsonb_build_object('source','personal','cart_id',cart_key,'revision',2,
        'total',338100,'items',(quote->'items')||jsonb_build_object('sku_id',sku_b,'qty',1,'price',80000));
    BEGIN
        PERFORM place_order('b',quote_cart||'{"revision":0}',expiry);
        ASSERT false,'Phiên bản cũ';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Giỏ đã thay đổi hoặc chưa bàn giao'; END;
    order_b:=place_order('b',quote_cart,expiry);
    ASSERT (SELECT count(*) FROM cart_item WHERE cart_id=cart_key)=0;
    ASSERT (SELECT sum(allocated_discount) FROM order_item WHERE order_id=order_b)=25900;
    ASSERT (SELECT allocated_discount FROM order_item WHERE order_id=order_b AND sku_id=sku_b)=0;
    SELECT id INTO item FROM order_item WHERE order_id=order_b AND sku_id=sku_a;
    BEGIN
        INSERT INTO review(item_id,order_id,buyer_id,stars) VALUES(item,order_b,buyer,5);
        ASSERT false,'Đánh giá sớm';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Đơn chưa giao thành công'; END;
    PERFORM set_config('enab.actor_id',worker::text,true);
    UPDATE sales_order SET status='confirmed' WHERE id=order_b;
    UPDATE sales_order SET status='processing' WHERE id=order_b;
    INSERT INTO shipment(order_id,carrier,tracking_no,status)
        VALUES(order_b,'demo',order_b::text,'packed') RETURNING id INTO parcel;
    INSERT INTO shipment_item SELECT parcel,order_b,id,quantity FROM order_item WHERE order_id=order_b;
    BEGIN
        UPDATE shipment_item SET quantity=2 WHERE item_id=item;
        ASSERT false,'Giao thừa';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Vượt số lượng đã mua'; END;
    UPDATE sales_order SET status='shipping' WHERE id=order_b;
    ASSERT (SELECT status FROM voucher_use WHERE order_id=order_b)='redeemed';
    ASSERT (SELECT stock=2 AND held=0 FROM sku WHERE id=sku_a);
    BEGIN
        UPDATE sales_order SET status='cancelled',cancel_reason='Trễ' WHERE id=order_b;
        ASSERT false,'Hủy muộn';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Sai bước chuyển trạng thái đơn'; END;
    BEGIN
        UPDATE sales_order SET status='delivered' WHERE id=order_b;
        ASSERT false,'Shop tự báo đã giao';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Không có quyền chuyển đơn'; END;
    PERFORM set_config('enab.actor_id','',true);
    PERFORM set_config('enab.event_source','backend',true);
    UPDATE shipment SET status='delivered' WHERE id=parcel;
    UPDATE sales_order SET status='delivered' WHERE id=order_b;
    INSERT INTO review(item_id,order_id,buyer_id,stars) VALUES(item,order_b,buyer,5);
    INSERT INTO return_case(item_id,order_id,buyer_id,quantity,reason,status)
        VALUES(item,order_b,buyer,1,'Demo','approved') RETURNING id INTO claim_case;
    BEGIN
        INSERT INTO return_case(item_id,order_id,buyer_id,quantity,reason,status)
            VALUES(item,order_b,buyer,1,'Demo','opened');
        ASSERT false,'Trả vượt lượng mua';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Vượt số lượng đã mua'; END;
    INSERT INTO payment(order_id,provider,external_ref,amount,status)
        VALUES(order_b,'demo',order_b::text,338100,'succeeded') RETURNING id INTO pay;
    INSERT INTO refund(order_id,payment_id,case_id,request_key,amount,status)
        VALUES(order_b,pay,claim_case,pay::text,50000,'pending');
    BEGIN
        INSERT INTO refund(order_id,payment_id,case_id,request_key,amount,status)
            VALUES(order_b,pay,claim_case,gen_random_uuid()::text,300000,'pending');
        ASSERT false,'Hoàn vượt tiền thu';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Vượt khoản đã thu'; END;
    BEGIN
        INSERT INTO refund(order_id,payment_id,case_id,request_key,amount,status)
            VALUES(order_b,pay,claim_case,gen_random_uuid()::text,190000,'pending');
        ASSERT false,'Hoàn vượt tiền dòng đã giảm';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Vượt tiền hàng sau giảm'; END;
    UPDATE refund SET status='succeeded' WHERE payment_id=pay;
    INSERT INTO settlement(shop_id,starts_on,ends_on,status)
        VALUES(store,'2026-12-01','2027-01-01','open') RETURNING id INTO period_id;
    BEGIN
        INSERT INTO settlement(shop_id,starts_on,ends_on,status)
            VALUES(store,'2026-12-20','2027-01-10','open');
        ASSERT false,'Trùng kỳ';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Kỳ đối soát trùng thời gian'; END;
    INSERT INTO ledger_entry(settlement_id,shop_id,order_id,source_key,kind,amount)
        VALUES(period_id,store,order_b,order_b::text,'sale',313100),
              (period_id,store,order_b,pay::text,'refund',-50000);
    UPDATE settlement SET status='approved' WHERE id=period_id;
    INSERT INTO payout_account(shop_id,recipient_ref,masked_label,verified_at)
        VALUES(store,'demo','***',now()) RETURNING id INTO dest;
    BEGIN
        INSERT INTO payout(settlement_id,shop_id,destination_id,request_key,amount,status)
            VALUES(period_id,store,dest,dest::text,999999,'pending');
        ASSERT false,'Chi sai số tiền';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Khoản chi chưa khớp kỳ đã duyệt'; END;
    INSERT INTO payout(settlement_id,shop_id,destination_id,request_key,amount,status)
        VALUES(period_id,store,dest,dest::text,263100,'succeeded');
    UPDATE settlement SET status='paid' WHERE id=period_id;
    PERFORM set_config('enab.actor_id',worker::text,true);
    INSERT INTO conversation(shop_id,buyer_id) VALUES(store,buyer) RETURNING id INTO room;
    BEGIN
        INSERT INTO message(conversation_id,sender_id,client_key,body) VALUES(room,worker,'1','demo');
        ASSERT false,'Không có quyền hội thoại';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Người gửi không thuộc hội thoại'; END;
    PERFORM set_config('enab.actor_id',buyer::text,true);
    INSERT INTO message(conversation_id,sender_id,client_key,body) VALUES(room,buyer,'2','demo');
    ASSERT (SELECT count(*) FROM outbox WHERE entity_id=order_b)=5;
    INSERT INTO cart(owner_id,kind) VALUES(buyer,'shared') RETURNING id INTO cart_key;
    INSERT INTO cart_invite(cart_id,owner_id,email,invite_until,expires_at)
        VALUES(cart_key,buyer,worker||'@example.test',expiry,expiry+interval '1 day') RETURNING id INTO invitation;
    ASSERT NOT accept_cart_invite(seller,invitation);
    ASSERT accept_cart_invite(worker,invitation);
    ASSERT can_assist_cart(worker,cart_key);
    PERFORM set_config('enab.actor_id',worker::text,true);
    INSERT INTO cart_item VALUES(cart_key,sku_a,1,true);
    UPDATE cart SET status='review' WHERE id=cart_key;
    ASSERT NOT can_assist_cart(worker,cart_key);
    quote_cart:=(quote-'code')||jsonb_build_object('source','shared','cart_id',cart_key,
        'revision',1,'total',284000,'discount',0,'method','online');
    PERFORM set_config('enab.actor_id',worker::text,true);
    BEGIN
        PERFORM place_order('shared',quote_cart,expiry);
        ASSERT false,'Trợ giúp tự mua';
    EXCEPTION WHEN no_data_found THEN NULL; END;
    PERFORM set_config('enab.actor_id',buyer::text,true);
    order_a:=place_order('shared',quote_cart,expiry);
    ASSERT (SELECT status FROM cart WHERE id=cart_key)='completed';
    ASSERT order_a=place_order('shared',quote_cart,expiry);
    PERFORM set_config('enab.actor_id',worker::text,true);
    UPDATE sales_order SET status='confirmed' WHERE id=order_a;
    UPDATE sales_order SET status='processing' WHERE id=order_a;
    INSERT INTO shipment(order_id,carrier,tracking_no,status)
        VALUES(order_a,'demo',order_a::text,'packed') RETURNING id INTO parcel;
    INSERT INTO shipment_item SELECT parcel,order_a,id,quantity FROM order_item WHERE order_id=order_a;
    BEGIN
        UPDATE sales_order SET status='shipping' WHERE id=order_a;
        ASSERT false,'Chưa thu trực tuyến';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Chưa xác nhận thanh toán trực tuyến'; END;
    INSERT INTO payment(order_id,provider,external_ref,amount,status)
        VALUES(order_a,'demo',order_a::text,284000,'succeeded') RETURNING id INTO pay;
    UPDATE sales_order SET status='shipping' WHERE id=order_a;
    PERFORM set_config('enab.actor_id','',true);
    PERFORM set_config('enab.event_source','backend',true);
    UPDATE sales_order SET status='failed_delivery' WHERE id=order_a;
    BEGIN
        UPDATE sales_order SET status='cancelled',cancel_reason='Chưa có chứng từ' WHERE id=order_a;
        ASSERT false,'Chưa hoàn hàng';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Cần chứng từ hoàn về của từng kiện'; END;
    UPDATE shipment SET status='returned' WHERE id=parcel;
    INSERT INTO shipment_event(shipment_id,event_key,status,occurred_at)
        VALUES(parcel,'return_1','returned',now());
    UPDATE sales_order SET status='cancelled',cancel_reason='Đã nhận lại' WHERE id=order_a;
    ASSERT (SELECT stock=1 AND held=0 FROM sku WHERE id=sku_a);
    INSERT INTO refund(order_id,payment_id,request_key,amount,status)
        VALUES(order_a,pay,pay::text,284000,'pending');
    ASSERT (SELECT sum(amount) FROM refund WHERE order_id=order_a)=284000;
    PERFORM set_config('enab.actor_id',reviewer::text,true);
    INSERT INTO voucher(title,code,percent_off,max_discount,budget_vnd,starts_at,ends_at)
        VALUES('Sàn','P'||discount_code,10,30000,25000,now(),expiry) RETURNING id INTO promo;
    UPDATE voucher SET enabled=true WHERE id=promo;
    PERFORM set_config('enab.actor_id',buyer::text,true);
    BEGIN
        PERFORM place_order('overbudget',quote||jsonb_build_object('code','P'||discount_code),expiry);
        ASSERT false,'Vượt riêng ngân sách sàn';
    EXCEPTION WHEN raise_exception THEN ASSERT SQLERRM='Mã đã hết lượt hoặc ngân sách'; END;
    ASSERT (SELECT held FROM sku WHERE id=sku_a)=0;
END $test$;
ROLLBACK;
