-- Correct the correlated attachment target; preserve requester/assignment and all other private-file scopes.
ALTER POLICY workspace_file_read ON enab.workspace_file USING (((owner_id = enab.api_actor()) OR ((purpose = 'application'::text) AND enab.has_permission(enab.api_actor(), 'application.review'::text) AND (EXISTS ( SELECT
   FROM enab.application a
  WHERE ((a.id = workspace_file.target_id) AND (a.applicant_id <> enab.api_actor()) AND (a.status <> 'draft'::text))))) OR ((purpose = ANY (ARRAY['origin'::text, 'product_image'::text])) AND enab.has_permission(enab.api_actor(), 'listing.review'::text) AND (EXISTS ( SELECT
   FROM ((enab.product p
     JOIN enab.shop s ON ((s.id = p.shop_id)))
     JOIN enab.listing l ON ((l.product_id = p.id)))
  WHERE ((p.id = workspace_file.target_id) AND (s.owner_id <> enab.api_actor()) AND (l.status = ANY (ARRAY['submitted'::text, 'approved'::text])) AND (((l.draft_data -> 'originEvidenceIds'::text) ? (workspace_file.id)::text) OR ((l.draft_data ->> 'image'::text) = ('image:'::text || (workspace_file.id)::text))))))) OR ((purpose = 'ticket'::text) AND enab.has_permission(enab.api_actor(), 'support.manage'::text) AND (EXISTS ( SELECT
   FROM enab.ticket t
  WHERE ((t.id = workspace_file.target_id) AND ((t.assigned_to IS NULL) OR (t.assigned_to = enab.api_actor())))))) OR ((purpose = 'shop_image'::text) AND enab.has_permission(enab.api_actor(), 'application.review'::text) AND (EXISTS ( SELECT
   FROM enab.shop s
  WHERE ((s.id = workspace_file.target_id) AND (s.owner_id <> enab.api_actor()) AND (s.pending_status = 'submitted'::text)))))));
