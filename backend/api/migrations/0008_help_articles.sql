CREATE TABLE IF NOT EXISTS help_articles (
  id text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('faq', 'guide')),
  category text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  status text NOT NULL CHECK (status IN ('draft', 'published')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
