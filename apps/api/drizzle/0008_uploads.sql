-- Sanitized draft images stay in private quarantine as authenticated ciphertext.
CREATE TABLE draft_image_uploads (
  id uuid PRIMARY KEY,
  draft_id uuid NOT NULL REFERENCES seller_drafts(id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES users(id),
  ciphertext bytea NOT NULL CHECK (octet_length(ciphertext) BETWEEN 1 AND 2097408),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX draft_image_uploads_draft ON draft_image_uploads(draft_id);
REVOKE ALL ON draft_image_uploads FROM PUBLIC;
GRANT INSERT (id, draft_id, actor_id, ciphertext), SELECT (draft_id) ON draft_image_uploads TO enab_app;
