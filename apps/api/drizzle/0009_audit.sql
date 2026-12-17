ALTER TABLE audit_events ADD COLUMN result text NOT NULL DEFAULT 'success'
  CHECK (result IN ('success', 'denied', 'failed'));
--> statement-breakpoint
CREATE INDEX audit_events_request_idx ON audit_events(request_id);
