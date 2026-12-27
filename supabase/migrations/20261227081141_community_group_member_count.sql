-- Aggregate active member count for published Community groups without exposing individual member rows across RLS.
BEGIN;
CREATE OR REPLACE FUNCTION enab.community_group_member_count(p_group uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, enab
AS $$
  SELECT CASE
    WHEN EXISTS (
      SELECT 1
      FROM enab.community_record r
      WHERE r.id = p_group
        AND r.kind = 'group'
        AND r.status = 'published'
    )
    THEN (
      SELECT count(*)::integer
      FROM enab.community_membership m
      WHERE m.group_id = p_group
        AND m.status = 'active'
    )
    ELSE 0
  END;
$$;

REVOKE ALL ON FUNCTION enab.community_group_member_count(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION enab.community_group_member_count(uuid) TO enab_app;
COMMIT;
