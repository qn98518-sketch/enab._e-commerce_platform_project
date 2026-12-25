-- A refund retains the key used for its first successful settlement.
ALTER TABLE refunds ADD COLUMN settlement_key uuid;
UPDATE refunds SET settlement_key = return_id WHERE status = 'paid';
CREATE UNIQUE INDEX refund_settlement_key ON refunds(settlement_key) WHERE settlement_key IS NOT NULL;
GRANT UPDATE(settlement_key) ON refunds TO enab_app;

-- A forward cursor starts with the existing chronological message history.
CREATE SEQUENCE message_cursor_seq AS bigint;
ALTER TABLE messages ADD COLUMN sequence bigint;
WITH history AS (
  SELECT id, row_number() OVER (ORDER BY sent_at, id) AS position FROM messages
)
UPDATE messages AS m SET sequence = history.position FROM history WHERE m.id = history.id;
SELECT setval('message_cursor_seq', COALESCE(max(sequence), 1), count(*) > 0) FROM messages;
ALTER SEQUENCE message_cursor_seq OWNED BY messages.sequence;
ALTER TABLE messages ALTER COLUMN sequence SET DEFAULT nextval('message_cursor_seq'),
  ALTER COLUMN sequence SET NOT NULL;
CREATE UNIQUE INDEX thread_message_cursor ON messages(conversation_id, sequence);
GRANT USAGE ON SEQUENCE message_cursor_seq TO enab_app;
