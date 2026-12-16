-- Run as the schema owner after creating the separate enab_runtime login.
BEGIN;
DO $$
BEGIN
  IF (SELECT version FROM enab.schema_version ORDER BY applied_at DESC LIMIT 1) IS DISTINCT FROM '2.0'
    OR to_regclass('public.product_drafts') IS NOT NULL THEN
    RAISE EXCEPTION 'Expected isolated enab 2.0';
  END IF;
END $$;
GRANT USAGE ON SCHEMA enab TO enab_runtime;
GRANT SELECT ON enab.schema_version, enab.roles, enab.role_permissions,
  enab.account_roles, enab.shop_role, enab.product, enab.draft_grant,
  enab.conversation, enab.message TO enab_runtime;
GRANT SELECT(id,status) ON enab.account TO enab_runtime;
GRANT SELECT(id,status,owner_id) ON enab.shop TO enab_runtime;
GRANT SELECT(id,product_id,status,revision,attributes),
  UPDATE(title,description,origin,attributes,revision,updated_by,updated_at)
  ON enab.listing TO enab_runtime;
GRANT INSERT(actor_id,entity_id,correlation_id,shop_id,action,entity_type,result,created_at)
  ON enab.audit_event TO enab_runtime;
GRANT INSERT(conversation_id,sender_id,client_key,body,sent_at) ON enab.message TO enab_runtime;
GRANT EXECUTE ON FUNCTION enab.has_permission(uuid,text,uuid),
  enab.can_assist_draft(uuid,uuid,boolean) TO enab_runtime;

-- Row locks need UPDATE rights. Keep those rights off the runtime login.
CREATE SCHEMA IF NOT EXISTS enab_access;
REVOKE ALL ON SCHEMA enab_access FROM PUBLIC;
CREATE OR REPLACE FUNCTION enab_access.actor(text,text,timestamptz)
RETURNS TABLE(id uuid) LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT a.id FROM enab.account_identity i JOIN enab.account a ON a.id=i.account_id
  WHERE i.issuer=$1 AND i.subject=$2 AND i.disabled_at IS NULL AND a.status='active'
    AND a.closed_at IS NULL AND clock_timestamp()<$3 FOR SHARE OF a,i
$$;
CREATE OR REPLACE FUNCTION enab_access.participant(uuid,uuid)
RETURNS TABLE(id uuid) LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
  SELECT c.id FROM enab.conversation c WHERE c.id=$1 AND $2::text=current_setting('enab.actor_id',true)
   AND (c.buyer_id=$2 OR enab.has_permission($2,'inbox.reply',c.shop_id)) FOR SHARE OF c
$$;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA enab_access FROM PUBLIC;
GRANT USAGE ON SCHEMA enab_access TO enab_runtime;
GRANT EXECUTE ON FUNCTION enab_access.actor(text,text,timestamptz),enab_access.participant(uuid,uuid) TO enab_runtime;
COMMIT;
