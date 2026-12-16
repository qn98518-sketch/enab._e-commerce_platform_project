CREATE TABLE IF NOT EXISTS support_events (
  id text PRIMARY KEY,
  ticket_id text NOT NULL REFERENCES support_tickets(id),
  actor_id text NOT NULL,
  status text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
