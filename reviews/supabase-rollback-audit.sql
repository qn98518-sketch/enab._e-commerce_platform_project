-- Supabase business-rule audit. No Auth users, emails or schema changes.
-- All fixture DML is rolled back inside a subtransaction, then again explicitly.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='20s';
DO $audit$
DECLARE
 seller uuid:=gen_random_uuid(); other_owner uuid:=gen_random_uuid();
 officer uuid:=gen_random_uuid(); dispatcher uuid:=gen_random_uuid();
 own_shop uuid; other_shop uuid; application_id uuid; owner_id uuid;
 category_id uuid; product_id uuid; listing_id uuid; sku_a uuid; sku_b uuid;
 made_id uuid:=gen_random_uuid(); owned_id uuid:=gen_random_uuid(); expired_id uuid:=gen_random_uuid();
 rejected boolean; address_id uuid;
BEGIN
 BEGIN
  INSERT INTO enab.account(id,auth_subject,email,display_name)
   SELECT id,'qa-supabase-only:'||id,id||'@example.invalid','QA rolled-back fixture'
   FROM unnest(ARRAY[seller,other_owner,officer,dispatcher]) id;
  INSERT INTO enab.account_roles(user_id,role_code,granted_by,reason) VALUES
   (officer,'verification_officer',seller,'Rolled-back QA'),
   (officer,'moderator',seller,'Rolled-back QA'),
   (dispatcher,'admin',seller,'Rolled-back QA');
  IF NOT enab.has_permission(dispatcher,'claim.assign',NULL)
    OR enab.has_permission(dispatcher,'claim.review',NULL)
    OR NOT enab.has_permission(officer,'claim.review',NULL)
    OR enab.has_permission(officer,'claim.assign',NULL)
    OR enab.has_permission(seller,'claim.review',NULL)
   THEN RAISE EXCEPTION 'Dispatch/review separation failed'; END IF;
  PERFORM set_config('enab.actor_id',officer::text,true);
  FOREACH owner_id IN ARRAY ARRAY[seller,other_owner] LOOP
   INSERT INTO enab.application(applicant_id,subject_type,legal_name,organization_name,registration_ref,status,reviewed_by)
    VALUES(owner_id,'organization','QA','QA organization','QA-REG','approved',officer) RETURNING id INTO application_id;
   INSERT INTO enab.shop(owner_id,application_id,name,status)
    VALUES(owner_id,application_id,'QA rolled-back shop','active')
    RETURNING id INTO application_id;
   IF owner_id=seller THEN own_shop:=application_id; ELSE other_shop:=application_id; END IF;
  END LOOP;
  INSERT INTO enab.category(name) VALUES('QA rolled-back category') RETURNING id INTO category_id;
  INSERT INTO enab.product(shop_id,category_id,status,published_at) VALUES(own_shop,category_id,'live',now()) RETURNING id INTO product_id;
  INSERT INTO enab.listing(product_id,version,title,description,status,created_by)
   VALUES(product_id,1,'QA product','QA description','draft',seller) RETURNING id INTO listing_id;
  INSERT INTO enab.listing_image(listing_id,position,object_key,alt) VALUES(listing_id,0,'/logo.svg','QA fixture');
  INSERT INTO enab.sku(product_id,shop_id,code,price,stock) VALUES(product_id,own_shop,'QA-A',100,1) RETURNING id INTO sku_a;
  INSERT INTO enab.sku(product_id,shop_id,code,price,stock) VALUES(product_id,own_shop,'QA-B',100,1) RETURNING id INTO sku_b;
  UPDATE enab.listing SET status='approved',reviewed_by=officer WHERE id=listing_id;
  rejected:=false;
  BEGIN
   INSERT INTO enab.claim(shop_id,sku_id,kind,status,evidence_ref,public_summary,submitted_by,valid_from,valid_until)
    VALUES(other_shop,sku_a,'made','submitted','qa','QA wrong shop',seller,now(),now()+interval '1 day');
  EXCEPTION WHEN foreign_key_violation THEN rejected:=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Cross-shop SKU accepted'; END IF;
  rejected:=false;
  BEGIN
   INSERT INTO enab.claim(shop_id,kind,status,evidence_ref,public_summary,submitted_by,valid_from)
    VALUES(own_shop,'made','submitted','qa','QA missing SKU',seller,now());
  EXCEPTION WHEN check_violation THEN rejected:=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Made without SKU accepted'; END IF;
  INSERT INTO enab.claim(id,shop_id,sku_id,kind,status,evidence_ref,public_summary,submitted_by,valid_from,valid_until)
   VALUES(made_id,own_shop,sku_a,'made','submitted','qa','QA made statement',seller,now(),now()+interval '1 day');
  IF EXISTS(SELECT FROM enab.visible_claim WHERE id=made_id) THEN RAISE EXCEPTION 'Pending claim visible'; END IF;
  rejected:=false;
  BEGIN
   INSERT INTO enab.claim(shop_id,sku_id,kind,status,evidence_ref,public_summary,submitted_by,valid_from)
    VALUES(own_shop,sku_a,'made','submitted','qa','QA duplicate',seller,now());
  EXCEPTION WHEN unique_violation THEN rejected:=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Duplicate pending scope accepted'; END IF;
  PERFORM set_config('enab.actor_id',seller::text,true);
  rejected:=false;
  BEGIN
   UPDATE enab.claim SET status='approved',reviewed_by=seller WHERE id=made_id;
  EXCEPTION WHEN raise_exception THEN rejected:=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Self-review accepted'; END IF;
  PERFORM set_config('enab.actor_id',officer::text,true);
  UPDATE enab.claim SET status='approved',reviewed_by=officer,assigned_to=officer WHERE id=made_id;
  IF EXISTS(SELECT FROM enab.visible_claim WHERE id=made_id) THEN RAISE EXCEPTION 'Unconsented approval visible'; END IF;
  UPDATE enab.claim SET consent_version='qa-v1',consent_by=seller,consent_at=now() WHERE id=made_id;
  IF NOT EXISTS(SELECT FROM enab.visible_claim WHERE id=made_id) THEN RAISE EXCEPTION 'Eligible approved claim hidden'; END IF;
  IF NOT (SELECT made FROM enab.catalog WHERE id=sku_a) OR (SELECT made FROM enab.catalog WHERE id=sku_b)
   THEN RAISE EXCEPTION 'Made label inherited by sibling SKU'; END IF;
  INSERT INTO enab.claim(id,shop_id,kind,status,evidence_ref,public_summary,submitted_by,reviewed_by,valid_from,valid_until,consent_version,consent_by,consent_at)
   VALUES(owned_id,own_shop,'owned','approved','qa','QA owned',seller,officer,now(),now()+interval '1 day','qa-v1',seller,now());
  UPDATE enab.claim SET status='revoked' WHERE id=owned_id;
  IF EXISTS(SELECT FROM enab.visible_claim WHERE id=owned_id) OR NOT EXISTS(SELECT FROM enab.visible_claim WHERE id=made_id)
   THEN RAISE EXCEPTION 'Independent claim decisions failed'; END IF;
  rejected:=false;
  BEGIN UPDATE enab.claim SET public_summary='Tampered approved summary' WHERE id=made_id;
  EXCEPTION WHEN raise_exception THEN rejected:=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Approved statement was mutable'; END IF;
  UPDATE enab.claim SET withdrawn_at=now() WHERE id=made_id;
  IF EXISTS(SELECT FROM enab.visible_claim WHERE id=made_id) OR (SELECT made FROM enab.catalog WHERE id=sku_a)
   THEN RAISE EXCEPTION 'Withdrawal still visible'; END IF;
  INSERT INTO enab.claim(id,shop_id,sku_id,kind,status,evidence_ref,public_summary,submitted_by,reviewed_by,valid_from,valid_until,consent_version,consent_by,consent_at)
   VALUES(expired_id,own_shop,sku_a,'made','approved','qa','QA expired',seller,officer,now()-interval '2 day',now()-interval '1 day','qa-v1',seller,now()-interval '3 day');
  IF EXISTS(SELECT FROM enab.visible_claim WHERE id=expired_id) THEN RAISE EXCEPTION 'Expired claim visible'; END IF;
  INSERT INTO enab.address(account_id,recipient,phone,city,detail,is_default) VALUES(seller,'QA','0901234567','QA','QA',true) RETURNING id INTO address_id;
  rejected:=false;
  BEGIN INSERT INTO enab.address(account_id,recipient,phone,city,detail,is_default) VALUES(seller,'QA','0901234567','QA','QA',true);
  EXCEPTION WHEN unique_violation THEN rejected:=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Multiple default addresses accepted'; END IF;
  IF enab.can_send_account_notification(seller,'marketing','email') THEN RAISE EXCEPTION 'Marketing without consent accepted'; END IF;
  INSERT INTO enab.notification_preference(user_id,topic,channel,enabled) VALUES(seller,'orders','email',false);
  IF enab.can_send_account_notification(seller,'orders','email') OR NOT enab.can_send_account_notification(seller,'security','email')
   THEN RAISE EXCEPTION 'Notification channel rule failed'; END IF;
  RAISE SQLSTATE 'Z0001' USING MESSAGE='Rollback successful QA fixtures';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
 END;
 IF EXISTS(SELECT FROM enab.account WHERE id IN (seller,other_owner,officer,dispatcher))
  THEN RAISE EXCEPTION 'Fixture rollback failed'; END IF;
END $audit$;
SELECT 'passed' AS result, 'business constraints, RBAC separation, exact-SKU publication, consent, withdrawal, expiry, address defaults, notification predicates; fixtures rolled back' AS checks;
ROLLBACK;
