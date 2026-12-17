ALTER TABLE product_drafts ADD COLUMN editor_step integer NOT NULL DEFAULT 1 CHECK(editor_step BETWEEN 1 AND 4);
ALTER TABLE product_submissions DROP CONSTRAINT product_submissions_status_check;
ALTER TABLE product_submissions ADD CONSTRAINT product_submissions_status_check CHECK(status IN ('pending','approved','rejected','needs_info'));
