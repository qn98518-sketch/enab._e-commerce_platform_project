-- Synthetic local fixture only. Never run against a pilot or production database.
BEGIN;
SET LOCAL search_path=enab,pg_catalog;
DO $$
DECLARE
    seller uuid; reviewer uuid; app uuid; store uuid; cat uuid;
    prod uuid; draft uuid; item uuid;
BEGIN
    IF EXISTS (SELECT FROM account WHERE auth_subject='local-fixture-seller') THEN
        RAISE NOTICE 'Local fixture already exists'; RETURN;
    END IF;
    INSERT INTO account(auth_subject,email,display_name,email_verified_at)
        VALUES('local-fixture-seller','seller@example.test','Shop thử nghiệm',now()) RETURNING id INTO seller;
    INSERT INTO account(auth_subject,email,display_name,email_verified_at)
        VALUES('local-fixture-reviewer','reviewer@example.test','Người duyệt thử nghiệm',now()) RETURNING id INTO reviewer;
    INSERT INTO account_roles(user_id,role_code,granted_by,reason)
        VALUES(reviewer,'verification_officer',seller,'Local fixture'),(reviewer,'moderator',seller,'Local fixture');
    PERFORM set_config('enab.actor_id',reviewer::text,true);
    INSERT INTO application(applicant_id,subject_type,legal_name,status,reviewed_by)
        VALUES(seller,'individual','Shop mẫu local','approved',reviewer) RETURNING id INTO app;
    INSERT INTO shop(owner_id,application_id,name,status)
        VALUES(seller,app,'Nhà Mây local','active') RETURNING id INTO store;
    INSERT INTO category(name) VALUES('Thủ công') RETURNING id INTO cat;
    INSERT INTO product(shop_id,category_id,status,published_at)
        VALUES(store,cat,'live',now()) RETURNING id INTO prod;
    INSERT INTO listing(product_id,version,title,description,status,created_by)
        VALUES(prod,1,'Túi xách đan họa tiết','Sản phẩm giả để kiểm tra kết nối local.','draft',seller) RETURNING id INTO draft;
    INSERT INTO listing_image(listing_id,position,object_key,alt)
        VALUES(draft,0,'/art/686.jpg','Túi xách đan họa tiết');
    INSERT INTO sku(product_id,shop_id,code,legacy_id,price,stock)
        VALUES(prod,store,'LOCAL-BAG','local-bag',259000,13) RETURNING id INTO item;
    INSERT INTO inventory_event(sku_id,actor_id,event_key,action,stock_delta,held_delta)
        VALUES(item,seller,'local-opening:'||item,'opening',13,0);
    UPDATE listing SET status='approved',reviewed_by=reviewer WHERE id=draft;
END $$;
COMMIT;
