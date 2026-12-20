-- Avatar media only. Reuse account.avatar_key; no new business table or admin role.
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('account-avatars','account-avatars',true,131072,ARRAY['image/webp']);

-- This narrow definer is necessary for Storage RLS to check private account and
-- auth-session state without granting browser roles USAGE/SELECT on enab/auth.
CREATE FUNCTION enab.avatar_object_writable(object_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
  SELECT auth.uid() IS NOT NULL
    AND object_name=auth.uid()::text||'/avatar.webp'
    AND EXISTS (
      SELECT 1 FROM enab.account_identity i
      JOIN enab.account a ON a.id=i.account_id
      WHERE i.subject=auth.uid()::text AND i.issuer=auth.jwt()->>'iss'
        AND i.disabled_at IS NULL AND a.status='active'
    )
    AND enab.auth_session_deadline(auth.uid(), CASE
      WHEN auth.jwt()->>'session_id' ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      THEN (auth.jwt()->>'session_id')::uuid ELSE NULL END)>statement_timestamp();
$fn$;
REVOKE ALL ON FUNCTION enab.avatar_object_writable(text) FROM PUBLIC,anon,enab_app;
GRANT EXECUTE ON FUNCTION enab.avatar_object_writable(text) TO authenticated;
GRANT UPDATE(avatar_key) ON enab.account TO enab_app;

CREATE POLICY enab_avatar_read_own ON storage.objects FOR SELECT TO authenticated
USING(bucket_id='account-avatars' AND enab.avatar_object_writable(name));
CREATE POLICY enab_avatar_insert_own ON storage.objects FOR INSERT TO authenticated
WITH CHECK(bucket_id='account-avatars' AND enab.avatar_object_writable(name));
CREATE POLICY enab_avatar_update_own ON storage.objects FOR UPDATE TO authenticated
USING(bucket_id='account-avatars' AND enab.avatar_object_writable(name))
WITH CHECK(bucket_id='account-avatars' AND enab.avatar_object_writable(name));
CREATE POLICY enab_avatar_delete_own ON storage.objects FOR DELETE TO authenticated
USING(bucket_id='account-avatars' AND enab.avatar_object_writable(name));
