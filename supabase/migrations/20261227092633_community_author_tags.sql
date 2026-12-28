-- Return active approved Community verification tag kinds ('pwd', 'support_center') for public post/comment author badges without exposing private evidence or consent rows across RLS.
BEGIN;
CREATE OR REPLACE FUNCTION enab.community_author_tags(p_account uuid)
RETURNS text[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, enab
AS $$
  SELECT COALESCE(
    ARRAY(
      SELECT DISTINCT t.kind
      FROM enab.community_tag t
      JOIN enab.account a ON a.id = t.account_id
      WHERE t.account_id = p_account
        AND a.status = 'active'
        AND a.closed_at IS NULL
        AND t.status = 'approved'
        AND t.valid_until > clock_timestamp()
        AND t.consent_until > clock_timestamp()
      ORDER BY t.kind
    ),
    ARRAY[]::text[]
  );
$$;

REVOKE ALL ON FUNCTION enab.community_author_tags(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION enab.community_author_tags(uuid) TO enab_app;
COMMIT;
