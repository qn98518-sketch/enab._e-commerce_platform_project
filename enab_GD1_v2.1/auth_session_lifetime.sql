-- Trusted backend calls this only after Supabase verifies the JWT.
-- Session age is based on server-created auth.sessions.created_at, never token iat.
BEGIN;
CREATE OR REPLACE FUNCTION enab.auth_session_deadline(p_user_id uuid,p_session_id uuid)
RETURNS timestamptz
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
    SELECT least(s.created_at + interval '168 hours',
                 coalesce(s.not_after, s.created_at + interval '168 hours'))
    FROM auth.sessions s
    WHERE s.id=p_session_id AND s.user_id=p_user_id
      AND s.created_at + interval '168 hours'>statement_timestamp()
      AND (s.not_after IS NULL OR s.not_after>statement_timestamp())
$$;
REVOKE ALL ON FUNCTION enab.auth_session_deadline(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION enab.auth_session_deadline(uuid,uuid) TO enab_app;
COMMIT;
