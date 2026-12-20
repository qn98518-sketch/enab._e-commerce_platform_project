-- APPLIED ONCE 2026-12-19 after explicit user approval for the 84,200 VND UAT.
-- Retained as evidence only; do not rerun. Fixture shop/SKU IDs are in the UAT report.
-- No Auth users, role grants, verification claims, schema changes or trigger bypass.
BEGIN;
DO $uat$
DECLARE
  owner_id uuid;
  reviewer_id uuid;
  app_id uuid;
  shop_id uuid;
  product_id uuid;
  listing_id uuid;
  sku_id uuid;
  source_row record;
BEGIN
  SELECT id INTO STRICT owner_id FROM enab.account WHERE email='qn98518@gmail.com' AND status='active';
  SELECT id INTO STRICT reviewer_id FROM enab.account WHERE email='quannmth03121@fpt.edu.vn' AND status='active';
  IF owner_id=reviewer_id OR NOT enab.has_permission(reviewer_id,'application.review')
     OR NOT enab.has_permission(reviewer_id,'listing.review') THEN
    RAISE EXCEPTION 'Two existing independent active test accounts and current review permissions required';
  END IF;
  IF EXISTS(SELECT FROM enab.shop WHERE slug='enab-uat-multi-shop')
     OR EXISTS(SELECT FROM enab.sku WHERE legacy_id='uat-multishop-nazarbattu') THEN
    RAISE EXCEPTION 'UAT fixture already exists; inspect it instead of rerunning';
  END IF;
  SELECT c.category_id,c.object_key,c.alt INTO STRICT source_row
    FROM enab.catalog c WHERE c.id='3178a55e-6c41-4954-8312-d6bbec296768';
  PERFORM set_config('enab.actor_id',reviewer_id::text,true);
  INSERT INTO enab.application(applicant_id,subject_type,legal_name,status,reason)
    VALUES(owner_id,'individual','Gian hàng UAT nhiều shop — KHÔNG GIAO HÀNG','draft',
      'Dữ liệu mẫu UAT được chủ dự án phê duyệt; không phải hồ sơ/chứng từ xác minh thương mại thật.') RETURNING id INTO app_id;
  UPDATE enab.application SET status='approved',reviewed_by=reviewer_id WHERE id=app_id;
  INSERT INTO enab.shop(owner_id,application_id,name,slug,status,description,profile,published_at)
    VALUES(owner_id,app_id,'Gian hàng UAT — KHÔNG GIAO HÀNG','enab-uat-multi-shop','active',
      'Gian hàng mẫu kiểm thử checkout nhiều shop. Không bán hoặc giao hàng thật. Không có nhãn xác minh thật.',
      jsonb_build_object('is_sample',true,'sample_import','multi-shop-uat-v1','uat_no_fulfilment',true),clock_timestamp()) RETURNING id INTO shop_id;
  INSERT INTO enab.product(shop_id,category_id,status,published_at)
    VALUES(shop_id,source_row.category_id,'live',clock_timestamp()) RETURNING id INTO product_id;
  INSERT INTO enab.listing(product_id,version,step,title,description,origin,attributes,status,created_by,updated_by)
    VALUES(product_id,1,3,'Móc khóa mẫu UAT shop B — KHÔNG GIAO HÀNG',
      'Dữ liệu mẫu chỉ dùng kiểm thử tách đơn nhiều shop; giá 10.000đ và tồn 2 là giả lập. Ảnh dùng lại dữ liệu mẫu DivyangKart đã được nhập; không phải chào bán thật và không có nhãn xác minh.',
      'Dữ liệu UAT',jsonb_build_object('is_sample',true,'uat_no_fulfilment',true,'source','https://divyangkart.uptoskills.org/'),
      'draft',owner_id,owner_id) RETURNING id INTO listing_id;
  INSERT INTO enab.listing_image(listing_id,position,object_key,alt,mime_type)
    VALUES(listing_id,0,source_row.object_key,'Ảnh sản phẩm mẫu dùng minh họa UAT, không giao hàng','image/webp');
  INSERT INTO enab.sku(product_id,shop_id,code,legacy_id,price,stock,unit)
    VALUES(product_id,shop_id,'UAT-MULTI-NAZAR','uat-multishop-nazarbattu',10000,2,'mẫu UAT') RETURNING id INTO sku_id;
  INSERT INTO enab.inventory_event(sku_id,actor_id,event_key,action,stock_delta,held_delta,reason)
    VALUES(sku_id,owner_id,'uat-opening:'||sku_id,'opening',2,0,'Tồn mẫu UAT, không phải tồn thương mại.');
  UPDATE enab.listing SET status='approved',reviewed_by=reviewer_id,
    reason='Chỉ công bố mẫu UAT đã được chủ dự án cho phép, không xác minh chủ thể/SKU.' WHERE id=listing_id;
END
$uat$;
SELECT id,name,status FROM enab.shop WHERE slug='enab-uat-multi-shop';
COMMIT;
-- After the approved browser UAT: cancel both new COD orders using buyer UI,
-- verify held/voucher released, then close ONLY this fixture shop (with a scoped
-- approved operation). Preserve the fixture, orders, quote and audit history.
