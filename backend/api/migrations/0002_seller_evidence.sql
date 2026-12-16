CREATE TABLE IF NOT EXISTS seller_application_evidence (
  id text PRIMARY KEY,
  application_id text NOT NULL REFERENCES seller_applications(id),
  uploaded_by text NOT NULL,
  filename text NOT NULL,
  content_type text NOT NULL,
  ciphertext bytea NOT NULL,
  nonce bytea NOT NULL,
  auth_tag bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
