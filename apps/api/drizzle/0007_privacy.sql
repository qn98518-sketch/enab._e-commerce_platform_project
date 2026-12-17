CREATE TABLE privacy_policies (
  purpose text NOT NULL,
  version text NOT NULL,
  current boolean NOT NULL DEFAULT true,
  PRIMARY KEY (purpose, version)
);
CREATE UNIQUE INDEX privacy_current_policy ON privacy_policies(purpose) WHERE current;
INSERT INTO privacy_policies(purpose, version) VALUES ('marketing', 'phase1-demo-1');

CREATE TABLE privacy_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  purpose text NOT NULL,
  version text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  withdrawn_at timestamptz,
  delete_at timestamptz,
  hold_reason text,
  review_at timestamptz,
  FOREIGN KEY (purpose, version) REFERENCES privacy_policies(purpose, version),
  CHECK (withdrawn_at IS NULL OR withdrawn_at >= granted_at),
  CHECK (delete_at IS NULL OR (withdrawn_at IS NOT NULL AND delete_at >= withdrawn_at)),
  CHECK ((hold_reason IS NULL) = (review_at IS NULL)),
  CHECK (hold_reason IS NULL OR (withdrawn_at IS NOT NULL AND length(btrim(hold_reason)) BETWEEN 1 AND 2048))
);
CREATE UNIQUE INDEX privacy_active_consent ON privacy_consents(user_id, purpose, version)
  WHERE withdrawn_at IS NULL;
CREATE INDEX privacy_due_consent ON privacy_consents(delete_at, id) WHERE hold_reason IS NULL;

REVOKE ALL ON privacy_consents, privacy_policies FROM PUBLIC;
GRANT SELECT ON privacy_policies TO enab_app;
GRANT SELECT, DELETE ON privacy_consents TO enab_app;
GRANT INSERT (user_id, purpose, version) ON privacy_consents TO enab_app;
GRANT UPDATE (withdrawn_at, delete_at, hold_reason, review_at) ON privacy_consents TO enab_app;
