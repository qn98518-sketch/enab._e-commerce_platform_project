CREATE TABLE IF NOT EXISTS seller_applications (
  id text PRIMARY KEY,
  seller_id text NOT NULL,
  seller_type text NOT NULL CHECK (seller_type IN ('individual', 'representative', 'organization')),
  details jsonb NOT NULL DEFAULT '{}',
  status text NOT NULL CHECK (status IN ('draft', 'pending', 'needs_info', 'approved', 'rejected', 'appealed')),
  revision integer NOT NULL DEFAULT 1,
  decision_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS seller_application_events (
  id text PRIMARY KEY,
  application_id text NOT NULL REFERENCES seller_applications(id),
  actor_id text NOT NULL,
  kind text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS product_drafts (
  id text PRIMARY KEY,
  seller_id text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}',
  revision integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS product_images (
  id text PRIMARY KEY,
  seller_id text NOT NULL,
  content_type text NOT NULL,
  bytes bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS product_submissions (
  id text PRIMARY KEY,
  draft_id text NOT NULL REFERENCES product_drafts(id),
  seller_id text NOT NULL,
  draft_revision integer NOT NULL,
  snapshot jsonb NOT NULL,
  status text NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  decision_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);
CREATE TABLE IF NOT EXISTS published_products (
  draft_id text PRIMARY KEY REFERENCES product_drafts(id),
  seller_id text NOT NULL,
  submission_id text NOT NULL REFERENCES product_submissions(id),
  product jsonb NOT NULL,
  active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS conversation_threads (
  id text PRIMARY KEY,
  buyer_id text NOT NULL,
  shop_id text NOT NULL,
  seller_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (buyer_id, shop_id)
);
CREATE TABLE IF NOT EXISTS conversation_messages (
  id text PRIMARY KEY,
  thread_id text NOT NULL REFERENCES conversation_threads(id),
  sender_id text NOT NULL,
  body text NOT NULL,
  context jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS support_tickets (
  id text PRIMARY KEY,
  owner_id text NOT NULL,
  assignee_id text,
  topic text NOT NULL,
  status text NOT NULL CHECK (status IN ('received', 'in_progress', 'waiting_customer', 'resolved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS support_messages (
  id text PRIMARY KEY,
  ticket_id text NOT NULL REFERENCES support_tickets(id),
  sender_id text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS support_attachments (
  id text PRIMARY KEY,
  ticket_id text NOT NULL REFERENCES support_tickets(id),
  sender_id text NOT NULL,
  filename text NOT NULL,
  content_type text NOT NULL,
  bytes bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS notifications (
  id text PRIMARY KEY,
  user_id text NOT NULL,
  title text NOT NULL,
  target text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS policy_versions (
  id text PRIMARY KEY,
  policy_key text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  version text NOT NULL,
  owner text NOT NULL,
  effective_at timestamptz NOT NULL,
  status text NOT NULL CHECK (status IN ('draft', 'approved')),
  UNIQUE (policy_key, version)
);
CREATE TABLE IF NOT EXISTS policy_acceptances (
  user_id text NOT NULL,
  policy_version_id text NOT NULL REFERENCES policy_versions(id),
  accepted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, policy_version_id)
);

-- The prototype already has an approved sample shop. This is not real identity evidence.
INSERT INTO seller_applications (id,seller_id,seller_type,details,status)
VALUES ('demo-existing-shop','demo-seller','individual','{"name":"Nhà Mây (thử nghiệm)"}','approved')
ON CONFLICT (id) DO NOTHING;
