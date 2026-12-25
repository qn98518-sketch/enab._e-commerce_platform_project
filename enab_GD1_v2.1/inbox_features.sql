-- Additive extension for real messaging. Run once as schema owner on the existing
-- Supabase project, before deploying the API. No accounts/messages are seeded.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
LOCK TABLE enab.conversation, enab.message IN SHARE ROW EXCLUSIVE MODE;
ALTER TABLE enab.conversation
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS next_sequence bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS buyer_read_sequence bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS shop_read_sequence bigint NOT NULL DEFAULT 0;
ALTER TABLE enab.message ADD COLUMN IF NOT EXISTS sequence bigint;
-- Retain existing message contents and deterministic ordering on first install.
WITH numbered AS (
  SELECT id,row_number() OVER (PARTITION BY conversation_id ORDER BY sent_at,id) AS seq
  FROM enab.message
)
UPDATE enab.message m SET sequence=n.seq FROM numbered n
WHERE m.id=n.id AND m.sequence IS NULL;
UPDATE enab.conversation c SET
  next_sequence=greatest(c.next_sequence,x.seq),
  updated_at=greatest(c.updated_at,x.last_at)
FROM (SELECT conversation_id,max(sequence) AS seq,max(sent_at) AS last_at
      FROM enab.message GROUP BY conversation_id) x
WHERE c.id=x.conversation_id;
ALTER TABLE enab.message ALTER COLUMN sequence SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS message_conversation_sequence ON enab.message(conversation_id,sequence);
CREATE INDEX IF NOT EXISTS message_sender_recent ON enab.message(sender_id,sent_at DESC);
CREATE INDEX IF NOT EXISTS conversation_activity ON enab.conversation(updated_at DESC,id);

GRANT SELECT,INSERT ON enab.conversation,enab.message,enab.notification TO enab_app;
GRANT UPDATE(updated_at,next_sequence,buyer_read_sequence,shop_read_sequence) ON enab.conversation TO enab_app;
GRANT UPDATE(read_at) ON enab.notification TO enab_app;
DO $$ DECLARE r text; BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    IF EXISTS(SELECT FROM pg_roles WHERE rolname=r) THEN
      EXECUTE format('REVOKE ALL ON enab.conversation,enab.message,enab.notification FROM %I',r);
    END IF;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION enab.can_send_account_notification(p_user uuid,p_topic text,p_channel text)
RETURNS boolean LANGUAGE sql STABLE SET search_path=pg_catalog,enab AS $$
 SELECT EXISTS(SELECT FROM enab.account a WHERE a.id=p_user AND a.status='active')
 AND p_channel IN ('in_app','email') AND CASE
 WHEN p_topic='security' THEN true
 WHEN p_topic IN ('orders','messages') THEN coalesce((SELECT n.enabled FROM enab.notification_preference n WHERE n.user_id=p_user AND n.topic=p_topic AND n.channel=p_channel),true)
 WHEN p_topic='marketing' THEN coalesce((SELECT n.enabled FROM enab.notification_preference n WHERE n.user_id=p_user AND n.topic=p_topic AND n.channel=p_channel),false)
 AND coalesce((SELECT c.accepted AND c.content_id=(SELECT id FROM enab.content WHERE kind='policy' AND slug='account-marketing-consent' AND published_at<=now() AND (ends_at IS NULL OR ends_at>now()) ORDER BY version DESC LIMIT 1) FROM enab.consent c JOIN enab.content d ON d.id=c.content_id WHERE c.user_id=p_user AND d.slug='account-marketing-consent' ORDER BY c.recorded_at DESC,c.id DESC LIMIT 1),false)
 ELSE false END
$$;
REVOKE ALL ON FUNCTION enab.can_send_account_notification(uuid,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION enab.can_send_account_notification(uuid,text,text) TO enab_app;
COMMIT;
