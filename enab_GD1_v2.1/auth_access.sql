-- Run as schema owner. Identity values are supplied by the trusted backend after Supabase verification.
BEGIN;
CREATE OR REPLACE FUNCTION enab.bind_auth_account(p_issuer text,p_subject text,p_email text,p_name text)
RETURNS TABLE(id uuid,email text,display_name text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,enab AS $$
DECLARE found_id uuid;
BEGIN
    IF nullif(btrim(p_subject),'') IS NULL OR nullif(btrim(p_email),'') IS NULL
       OR p_issuer NOT LIKE '%/auth/v1' THEN RAISE EXCEPTION 'Invalid identity'; END IF;
    PERFORM pg_advisory_xact_lock(hashtextextended(p_issuer||':'||p_subject,0));
    SELECT i.account_id INTO found_id FROM account_identity i
    WHERE i.issuer=p_issuer AND i.subject=p_subject AND i.disabled_at IS NULL;
    IF found_id IS NULL THEN
        IF EXISTS(SELECT FROM account_identity i WHERE i.issuer=p_issuer AND i.subject=p_subject) THEN RETURN; END IF;
        INSERT INTO account(auth_subject,email,display_name,email_verified_at)
        VALUES(p_issuer||':'||p_subject,lower(btrim(p_email)),p_name,now()) RETURNING account.id INTO found_id;
        INSERT INTO account_identity(account_id,issuer,subject) VALUES(found_id,p_issuer,p_subject);
    END IF;
    -- Only the backend supplies a verified Auth email. No email-only identity linking.
    UPDATE account a SET email=lower(btrim(p_email)),updated_at=now()
      WHERE a.id=found_id AND a.status='active' AND lower(btrim(a.email))<>lower(btrim(p_email));
    UPDATE account a SET email_verified_at=now()
      WHERE a.id=found_id AND a.status='active' AND a.email_verified_at IS NULL;
    RETURN QUERY SELECT a.id,a.email,a.display_name FROM account a WHERE a.id=found_id AND a.status='active';
END $$;
REVOKE ALL ON FUNCTION enab.bind_auth_account(text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION enab.bind_auth_account(text,text,text,text) TO enab_app;
GRANT SELECT ON enab.shop TO enab_app;
COMMIT;
