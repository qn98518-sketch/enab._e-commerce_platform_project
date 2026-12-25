-- Administrator-run data import, not an application migration.
-- Run in a transaction with transaction-local enab.sample_owner, enab.sample_reviewer
-- (existing business account UUIDs) and enab.sample_products (the adjacent JSON array).
-- No Auth users, claims, RLS changes or trigger bypasses are created.
DO $import$
DECLARE
  v_owner uuid := current_setting('enab.sample_owner')::uuid;
  reviewer_id uuid := current_setting('enab.sample_reviewer')::uuid;
  data jsonb := current_setting('enab.sample_products')::jsonb;
  app_id uuid; store_id uuid; category_id uuid; product_id uuid; listing_id uuid; sku_id uuid;
  item jsonb; source_url text; source_note text;
BEGIN
  IF v_owner=reviewer_id OR NOT EXISTS(SELECT FROM enab.account WHERE id=v_owner AND status='active')
    OR NOT EXISTS(SELECT FROM enab.account WHERE id=reviewer_id AND status='active') THEN
    RAISE EXCEPTION 'Two different active accounts are required';
  END IF;
  IF jsonb_array_length(data)<>6 THEN RAISE EXCEPTION 'Expected six reviewed source products'; END IF;
  INSERT INTO enab.roles(code,scope,label) VALUES('catalog_reviewer','system','Xét duyệt hồ sơ mở bán và sản phẩm')
    ON CONFLICT(code) DO NOTHING;
  INSERT INTO enab.role_permissions(role_code,permission_code,scope)
    VALUES('catalog_reviewer','application.review','system'),('catalog_reviewer','listing.review','system')
    ON CONFLICT DO NOTHING;
  IF (SELECT count(*) FROM enab.role_permissions WHERE role_code='catalog_reviewer')<>2
    OR NOT EXISTS(SELECT FROM enab.roles WHERE code='catalog_reviewer' AND scope='system' AND enabled) THEN
    RAISE EXCEPTION 'Unexpected existing role configuration';
  END IF;
  INSERT INTO enab.account_roles(user_id,role_code,granted_by,reason)
    SELECT reviewer_id,'catalog_reviewer',v_owner,
      'Chủ dự án chỉ định qua tác vụ nhập dữ liệu mẫu; chỉ application.review và listing.review, không quản trị tài khoản hoặc cấp quyền.'
    WHERE NOT EXISTS(SELECT FROM enab.account_roles WHERE user_id=reviewer_id AND role_code='catalog_reviewer' AND revoked_at IS NULL);
  IF NOT enab.has_permission(reviewer_id,'application.review') OR NOT enab.has_permission(reviewer_id,'listing.review') THEN
    RAISE EXCEPTION 'Reviewer permissions unavailable';
  END IF;
  PERFORM set_config('enab.actor_id',reviewer_id::text,true);
  SELECT id,application_id INTO store_id,app_id FROM enab.shop WHERE slug='enab-mau-divyangkart';
  IF store_id IS NULL THEN
    INSERT INTO enab.application(applicant_id,subject_type,legal_name,status,reason)
      VALUES(v_owner,'individual','Gian hàng mẫu enab. — dữ liệu tham khảo DivyangKart','draft',
        'Nhập dữ liệu mẫu theo yêu cầu chủ dự án, không phải hồ sơ xác minh chứng từ thương mại thực tế.') RETURNING id INTO app_id;
    UPDATE enab.application SET status='approved',reviewed_by=reviewer_id WHERE id=app_id;
    INSERT INTO enab.shop(owner_id,application_id,name,slug,status,description,profile,published_at)
      VALUES(v_owner,app_id,'Gian hàng mẫu enab.','enab-mau-divyangkart','active',
        'Gian hàng dữ liệu mẫu phục vụ trải nghiệm enab.; tham khảo sản phẩm Hathon ka Hunar trên DivyangKart. Không phải gian hàng chính thức của đơn vị gốc.',
        jsonb_build_object('is_sample',true,'sample_import','divyangkart-v1','source','https://divyangkart.uptoskills.org/'),now()) RETURNING id INTO store_id;
  ELSIF NOT EXISTS(SELECT FROM enab.shop s WHERE s.id=store_id AND s.owner_id=v_owner AND s.profile->>'sample_import'='divyangkart-v1') THEN
    RAISE EXCEPTION 'Sample shop identity does not match';
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(data) LOOP
    IF EXISTS(SELECT FROM enab.sku WHERE legacy_id='divyangkart-'||(item->>'key')) THEN CONTINUE; END IF;
    SELECT id INTO category_id FROM enab.category WHERE name=item->>'category' AND active ORDER BY id LIMIT 1;
    IF category_id IS NULL THEN
      INSERT INTO enab.category(name) VALUES(item->>'category') RETURNING id INTO category_id;
    END IF;
    source_url := 'https://divyangkart.uptoskills.org/products/'||(item->>'key');
    source_note := format('%s Dữ liệu mẫu phục vụ thử nghiệm giao diện, không phải chào bán hoặc tồn kho thực tế. Nguồn: Hathon ka Hunar, Dehradun, Ấn Độ — %s. Giá nguồn: %s INR; giá VND chỉ để minh họa, quy đổi theo 283,112 VND/INR ngày 18/12/2026 và làm tròn nghìn đồng.',item->>'description',source_url,item->>'priceInr');
    INSERT INTO enab.product(shop_id,category_id,status,published_at) VALUES(store_id,category_id,'live',now()) RETURNING id INTO product_id;
    INSERT INTO enab.listing(product_id,version,step,title,description,origin,attributes,status,created_by,updated_by)
      VALUES(product_id,1,3,item->>'title',source_note,'Ấn Độ',
        jsonb_build_object('is_sample',true,'import_key','divyangkart-v1','source_url',source_url,'source_shop','Hathon ka Hunar','source_price',item->'priceInr','source_currency','INR','exchange_rate',283.112,'rate_date','2026-12-18','rate_source','https://freecurrencyrates.com/en/convert-INR-VND'),
        'draft',v_owner,v_owner) RETURNING id INTO listing_id;
    INSERT INTO enab.listing_image(listing_id,position,object_key,alt,mime_type)
      VALUES(listing_id,0,item->>'image',item->>'alt','image/webp');
    INSERT INTO enab.sku(product_id,shop_id,code,legacy_id,price,stock,unit)
      VALUES(product_id,store_id,'DK-'||(item->>'key'),'divyangkart-'||(item->>'key'),(item->>'priceVnd')::bigint,10,'sản phẩm') RETURNING id INTO sku_id;
    INSERT INTO enab.inventory_event(sku_id,actor_id,event_key,action,stock_delta,held_delta,reason)
      VALUES(sku_id,v_owner,'sample-opening:'||sku_id,'opening',10,0,'Tồn kho minh họa cho dữ liệu mẫu DivyangKart, không phải tồn kho thương mại thực tế.');
    UPDATE enab.listing SET status='approved',reviewed_by=reviewer_id,
      reason='Xuất bản dữ liệu mẫu được chủ dự án yêu cầu, nguồn và giá tham khảo ghi rõ; không tạo nhãn xác minh.' WHERE id=listing_id;
  END LOOP;
END
$import$;
