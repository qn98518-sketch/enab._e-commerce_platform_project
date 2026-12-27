-- Secondary images are private until approval, scoped to their own listing.
CREATE POLICY listing_gallery_review ON enab.workspace_file FOR SELECT TO enab_app
USING (purpose='product_image' AND enab.has_permission(enab.api_actor(),'listing.review')
 AND EXISTS (
 SELECT 1 FROM enab.listing l JOIN enab.product p ON p.id=l.product_id JOIN enab.shop s ON s.id=p.shop_id
 WHERE l.product_id=target_id AND l.status IN ('submitted','approved')
 AND s.owner_id<>enab.api_actor()
 AND l.draft_data->'gallery' @> jsonb_build_array(jsonb_build_object('image','image:'||workspace_file.id::text))
 ));
CREATE POLICY listing_gallery_publish ON enab.workspace_file FOR UPDATE TO enab_app
USING (purpose='product_image' AND enab.has_permission(enab.api_actor(),'listing.review'))
WITH CHECK (purpose='product_image' AND enab.has_permission(enab.api_actor(),'listing.review')
 AND EXISTS (SELECT 1 FROM enab.listing l JOIN enab.listing_image i ON i.listing_id=l.id
 WHERE l.product_id=target_id AND l.status='approved' AND i.position>0
 AND i.object_key='/api/backend/workspace/media/'||workspace_file.id::text
 AND l.draft_data->'gallery' @> jsonb_build_array(jsonb_build_object('image','image:'||workspace_file.id::text))));
